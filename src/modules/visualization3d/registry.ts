import type { Visualization3DModule } from '@/contracts/visualization3d';
import { BuiltinBuilding3DView } from './BuiltinBuilding3DView';

/**
 * Person B2 Integration Registry:
 * Person B can register their final 3D indoor visualization component here
 * implementing `Visualization3DProps` without changing Person A's command UI.
 */
let activeVisualizationModule: Visualization3DModule = {
  id: 'local-threejs-building-viewer',
  displayName: 'Local Three.js Tactical Building View',
  version: '1.0.0',
  Component: BuiltinBuilding3DView,
};

export function getVisualization3DModule(): Visualization3DModule {
  return activeVisualizationModule;
}

export function registerVisualization3DModule(mod: Visualization3DModule): void {
  activeVisualizationModule = mod;
}
