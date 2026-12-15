/**
 * Person B2 <-> Person A Integration Contract
 * Embedded 3D indoor visualization component props & adapter contract.
 */

import type { ComponentType } from 'react';
import type { BuildingModel, IndoorPosition } from './positioning';
import type { HazardReport, RouteResult } from './routing';
import type { ResponderWithState } from './incidents';

export interface Visualization3DProps {
  building: BuildingModel;
  responders: ResponderWithState[];
  positions: Record<string, IndoorPosition>;
  hazards: HazardReport[];
  primaryRoute: RouteResult | null;
  alternativeRoute: RouteResult | null;
  selectedResponderId: string | null;
  selectedFloorId: string | 'all';
  showAnchors: boolean;
  showLabels: boolean;
  onSelectResponder?: (responderId: string) => void;
  onSelectNode?: (nodeId: string, floorId: string) => void;
}

export interface Visualization3DModule {
  readonly id: string;
  readonly displayName: string;
  readonly version: string;
  Component: ComponentType<Visualization3DProps>;
}
