import type { RoutingEngine } from '@/contracts/routing';
import { LocalHazardRoutingEngine } from './localAStarEngine';

/**
 * Person C Integration Registry:
 * Swap `activeRoutingEngine` with Person C's module implementation
 * once ready, without changing any UI or state-management code.
 */
let activeRoutingEngine: RoutingEngine = new LocalHazardRoutingEngine();

export function getRoutingEngine(): RoutingEngine {
  return activeRoutingEngine;
}

export function registerRoutingEngine(engine: RoutingEngine): void {
  activeRoutingEngine = engine;
}
