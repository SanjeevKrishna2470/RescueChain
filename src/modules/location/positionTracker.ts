import type { BuildingModel, IndoorPosition } from '@/contracts/positioning';
import type { BuildingGraph, GraphNode } from '@/contracts/routing';

export const POSITION_STALE_TIMEOUT_SEC = 10;

export function resolvePositionWithFreshness(
  position: IndoorPosition | null,
  nowMs = Date.now(),
  staleTimeoutSec = POSITION_STALE_TIMEOUT_SEC,
): IndoorPosition | null {
  if (!position) return null;
  const ageSec = (nowMs - new Date(position.timestamp).getTime()) / 1000;
  if (!Number.isFinite(ageSec) || ageSec > staleTimeoutSec) {
    return {
      ...position,
      status: position.status === 'unavailable' ? 'unavailable' : 'stale',
    };
  }
  return position;
}

export function findNearestGraphNode(
  position: IndoorPosition,
  graph: BuildingGraph,
): GraphNode | null {
  const floorNodes = graph.nodes.filter((n) => n.floorId === position.floorId);
  const pool = floorNodes.length > 0 ? floorNodes : graph.nodes;
  let best: GraphNode | null = null;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const node of pool) {
    const dx = node.x - position.x;
    const dy = node.y - position.y;
    const dz = node.z - position.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = node;
    }
  }
  return best;
}

export function formatLocationSummary(
  position: IndoorPosition | null,
  building: BuildingModel,
): string {
  if (!position) return 'Position Unavailable';
  const floor = building.floors.find((f) => f.id === position.floorId);
  const floorLabel = floor ? `F${floor.level}` : position.floorId;

  if (position.roomId) {
    const room = floor?.rooms.find((r) => r.id === position.roomId);
    return `${floorLabel} · ${room?.name ?? position.roomId}`;
  }
  if (position.corridorId) {
    const corridor = floor?.corridors.find((c) => c.id === position.corridorId);
    return `${floorLabel} · ${corridor?.name ?? position.corridorId}`;
  }
  return `${floorLabel} · (${position.x.toFixed(1)}, ${position.z.toFixed(1)})m`;
}
