import type {
  BuildingGraph,
  GraphEdge,
  GraphNode,
  HazardReport,
  HazardSeverity,
  RouteCalculationOutput,
  RouteCalculationRequest,
  RouteResult,
  RoutingEngine,
} from '@/contracts/routing';

const SEVERITY_PENALTY: Record<HazardSeverity, number> = {
  low: 12,
  medium: 35,
  high: 90,
  blocked: Number.POSITIVE_INFINITY,
};

function heuristicMeters(a: GraphNode, b: GraphNode): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function edgeMatchesHazard(edge: GraphEdge, hazard: HazardReport): boolean {
  if (!hazard.active) return false;
  if (hazard.edgeId && hazard.edgeId === edge.id) return true;
  if (hazard.nodeId === edge.from || hazard.nodeId === edge.to) return true;
  return false;
}

function runAStar(
  graph: BuildingGraph,
  startNodeId: string,
  targetNodeId: string,
  hazards: HazardReport[],
  excludedEdgeIds: Set<string>,
  responderId: string | null,
  engineName: string,
): { route: RouteResult | null; blockedAvoided: string[] } {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const startNode = nodeMap.get(startNodeId);
  const targetNode = nodeMap.get(targetNodeId);
  if (!startNode || !targetNode) {
    return { route: null, blockedAvoided: [] };
  }

  const blockedAvoided = new Set<string>();
  const adjacency = new Map<string, { to: string; edge: GraphEdge; cost: number; edgeHazards: HazardReport[] }[]>();

  for (const edge of graph.edges) {
    if (excludedEdgeIds.has(edge.id)) continue;

    const matchedHazards = hazards.filter((h) => edgeMatchesHazard(edge, h));
    const isBlocked = matchedHazards.some((h) => h.severity === 'blocked');
    if (isBlocked) {
      blockedAvoided.add(edge.id);
      continue;
    }

    let penalty = 0;
    for (const h of matchedHazards) {
      penalty += SEVERITY_PENALTY[h.severity];
    }
    const cost = edge.baseDistanceMeters + penalty;

    if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
    adjacency.get(edge.from)!.push({ to: edge.to, edge, cost, edgeHazards: matchedHazards });

    if (edge.bidirectional) {
      if (!adjacency.has(edge.to)) adjacency.set(edge.to, []);
      adjacency.get(edge.to)!.push({ to: edge.from, edge, cost, edgeHazards: matchedHazards });
    }
  }

  const openSet = new Set<string>([startNodeId]);
  const cameFrom = new Map<string, { prevNode: string; edge: GraphEdge; edgeHazards: HazardReport[] }>();
  const gScore = new Map<string, number>([[startNodeId, 0]]);
  const fScore = new Map<string, number>([[startNodeId, heuristicMeters(startNode, targetNode)]]);

  while (openSet.size > 0) {
    let current = '';
    let bestF = Number.POSITIVE_INFINITY;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Number.POSITIVE_INFINITY;
      if (f < bestF) {
        bestF = f;
        current = id;
      }
    }

    if (!current) break;
    if (current === targetNodeId) {
      const waypointNodes: GraphNode[] = [];
      const edgeIds: string[] = [];
      const hazardEncounters: string[] = [];
      let totalDistanceMeters = 0;

      let cursor: string | undefined = targetNodeId;
      while (cursor) {
        const node = nodeMap.get(cursor);
        if (node) waypointNodes.unshift(node);
        const step = cameFrom.get(cursor);
        if (!step) break;
        edgeIds.unshift(step.edge.id);
        totalDistanceMeters += step.edge.baseDistanceMeters;
        for (const h of step.edgeHazards) {
          hazardEncounters.push(`${h.type.toUpperCase()} (${h.severity}) at ${h.nodeId}`);
        }
        cursor = step.prevNode;
      }

      const uniqueHazards = Array.from(new Set(hazardEncounters));
      const isVerifiedSafe = uniqueHazards.length === 0;

      return {
        blockedAvoided: Array.from(blockedAvoided),
        route: {
          id: `RTE-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
          responderId,
          startNodeId,
          targetNodeId,
          classification: isVerifiedSafe ? 'verified_safe' : 'suggested',
          classificationReason: isVerifiedSafe
            ? 'All traversed corridors and junctions are clear of active hazards.'
            : `Suggested route traverses ${uniqueHazards.length} active hazard zone(s) with elevated cost.`,
          waypoints: waypointNodes.map((n) => ({
            nodeId: n.id,
            label: n.label,
            floorId: n.floorId,
            x: n.x,
            y: n.y,
            z: n.z,
          })),
          edgeIds,
          totalDistanceMeters: Number(totalDistanceMeters.toFixed(1)),
          totalCost: Number((gScore.get(targetNodeId) ?? 0).toFixed(1)),
          hazardEncounters: uniqueHazards,
          blockedEdgesAvoided: Array.from(blockedAvoided),
          calculatedAt: new Date().toISOString(),
          engineName,
        },
      };
    }

    openSet.delete(current);
    const neighbors = adjacency.get(current) ?? [];
    for (const neighbor of neighbors) {
      const tentativeG = (gScore.get(current) ?? Number.POSITIVE_INFINITY) + neighbor.cost;
      if (tentativeG < (gScore.get(neighbor.to) ?? Number.POSITIVE_INFINITY)) {
        cameFrom.set(neighbor.to, {
          prevNode: current,
          edge: neighbor.edge,
          edgeHazards: neighbor.edgeHazards,
        });
        gScore.set(neighbor.to, tentativeG);
        const nextNode = nodeMap.get(neighbor.to);
        const hVal = nextNode ? heuristicMeters(nextNode, targetNode) : 0;
        fScore.set(neighbor.to, tentativeG + hVal);
        openSet.add(neighbor.to);
      }
    }
  }

  return { route: null, blockedAvoided: Array.from(blockedAvoided) };
}

export class LocalHazardRoutingEngine implements RoutingEngine {
  readonly id = 'local-hazard-astar';
  readonly displayName = 'Local Hazard-Aware A* Engine';

  calculateRoutes(request: RouteCalculationRequest): RouteCalculationOutput {
    const { graph, startNodeId, targetNodeId, hazards, responderId = null } = request;
    const primaryRes = runAStar(
      graph,
      startNodeId,
      targetNodeId,
      hazards,
      new Set(),
      responderId,
      this.displayName,
    );

    if (!primaryRes.route) {
      return {
        primary: null,
        alternative: null,
        unreachableReason:
          primaryRes.blockedAvoided.length > 0
            ? `No passable route found: ${primaryRes.blockedAvoided.length} corridor edge(s) blocked by active hazards.`
            : 'No path exists between selected start and destination nodes.',
      };
    }

    // Compute an alternative route by penalizing/excluding an intermediate edge of primary
    let alternative: RouteResult | null = null;
    if (primaryRes.route.edgeIds.length > 1) {
      const midIdx = Math.floor(primaryRes.route.edgeIds.length / 2);
      const altRes = runAStar(
        graph,
        startNodeId,
        targetNodeId,
        hazards,
        new Set([primaryRes.route.edgeIds[midIdx]]),
        responderId,
        this.displayName,
      );
      if (altRes.route && altRes.route.edgeIds.join(',') !== primaryRes.route.edgeIds.join(',')) {
        alternative = altRes.route;
      }
    }

    return {
      primary: primaryRes.route,
      alternative,
    };
  }
}
