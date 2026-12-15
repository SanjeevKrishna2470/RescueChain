/**
 * Person B1 <-> Person A Integration Contract
 * Shared building coordinate system, UWB positioning payload, and quality metadata.
 */

export type PositionSource = 'simulated' | 'uwb';
export type PositionStatus = 'live' | 'stale' | 'unavailable';

export interface IndoorPosition {
  responderId: string;
  uwbTagId: string;
  buildingId: string;
  floorId: string;
  roomId: string | null;
  corridorId: string | null;
  /** Building-frame coordinates in meters: X=East, Y=Elevation(Up), Z=South */
  x: number;
  y: number;
  z: number;
  uncertaintyMeters: number;
  timestamp: string;
  source: PositionSource;
  status: PositionStatus;
}

export interface BuildingRoom {
  id: string;
  name: string;
  floorId: string;
  kind: 'room' | 'stairwell' | 'exit' | 'utility';
  /** Center position in meters */
  center: { x: number; z: number };
  /** Bounding size in meters */
  size: { width: number; depth: number };
  entryNodeId: string;
}

export interface BuildingCorridor {
  id: string;
  name: string;
  floorId: string;
  start: { x: number; z: number };
  end: { x: number; z: number };
  widthMeters: number;
}

export interface BuildingWall {
  id: string;
  floorId: string;
  start: { x: number; z: number };
  end: { x: number; z: number };
  heightMeters: number;
  thicknessMeters: number;
}

export interface UwbAnchor {
  id: string;
  label: string;
  floorId: string;
  x: number;
  y: number;
  z: number;
}

export interface BuildingFloor {
  id: string;
  name: string;
  level: number;
  elevationMeters: number;
  heightMeters: number;
  widthMeters: number;
  depthMeters: number;
  rooms: BuildingRoom[];
  corridors: BuildingCorridor[];
  walls: BuildingWall[];
  anchors: UwbAnchor[];
}

export interface BuildingModel {
  id: string;
  name: string;
  originNote: string;
  floors: BuildingFloor[];
}
