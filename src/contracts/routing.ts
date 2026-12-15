/**
 * Person C <-> Person A Integration Contract
 * Shared room/corridor graph, hazards, and local hazard-aware routing results.
 */

export type HazardType =
  | 'fire'
  | 'smoke'
  | 'structural_collapse'
  | 'high_heat'
  | 'gas_leak'
  | 'blocked';

export type HazardSeverity = 'low' | 'medium' | 'high' | 'blocked';

export interface HazardReport {
  id: string;
  buildingId: string;
  floorId: string;
  nodeId: string;
  edgeId?: string | null;
  type: HazardType;
  severity: HazardSeverity;
  description: string;
  active: boolean;
  reportedAt: string;
  reportedBy: string;
}

export interface GraphNode {
  id: string;
  label: string;
  floorId: string;
  kind: 'room' | 'corridor_junction' | 'exit' | 'stairwell';
  x: number;
  y: number;
  z: number;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  floorId: string;
  corridorId: string;
  baseDistanceMeters: number;
  widthMeters: number;
  bidirectional: boolean;
}

export interface BuildingGraph {
  buildingId: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/**
 * Person C requirement: clearly distinguish a suggested route
 * (passes near/through degraded hazard edges or unverified conditions)
 * from a verified safe route (all traversed nodes/corridors hazard-free).
 */
export type RouteClassification = 'verified_safe' | 'suggested';

export interface RouteWaypoint {
  nodeId: string;
  label: string;
  floorId: string;
  x: number;
  y: number;
  z: number;
}

export interface RouteResult {
  id: string;
  responderId: string | null;
  startNodeId: string;
  targetNodeId: string;
  classification: RouteClassification;
  classificationReason: string;
  waypoints: RouteWaypoint[];
  edgeIds: string[];
  totalDistanceMeters: number;
  totalCost: number;
  hazardEncounters: string[];
  blockedEdgesAvoided: string[];
  calculatedAt: string;
  engineName: string;
}

export interface RouteCalculationRequest {
  graph: BuildingGraph;
  startNodeId: string;
  targetNodeId: string;
  hazards: HazardReport[];
  responderId?: string | null;
}

export interface RouteCalculationOutput {
  primary: RouteResult | null;
  alternative: RouteResult | null;
  unreachableReason?: string;
}

export interface RoutingEngine {
  readonly id: string;
  readonly displayName: string;
  calculateRoutes(request: RouteCalculationRequest): RouteCalculationOutput;
}
