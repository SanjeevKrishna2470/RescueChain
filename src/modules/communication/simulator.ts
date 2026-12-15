import buildingData from '@/assets/building-default.json';
import type { ResponderProfile } from '@/contracts/incidents';
import type { BuildingModel, IndoorPosition } from '@/contracts/positioning';
import type { MovementState, TelemetryPacket } from '@/contracts/telemetry';

const DEFAULT_BUILDING = buildingData.building as BuildingModel;

interface SimWaypoint {
  floorId: string;
  roomId: string | null;
  corridorId: string | null;
  x: number;
  y: number;
  z: number;
}

const PATROL_PATHS: SimWaypoint[][] = [
  [
    { floorId: 'F1', roomId: 'R-F1-LOBBY', corridorId: null, x: 4, y: 0, z: 18 },
    { floorId: 'F1', roomId: null, corridorId: 'C-F1-MAIN', x: 8, y: 0, z: 12 },
    { floorId: 'F1', roomId: 'R-F1-CONTROL', corridorId: null, x: 14, y: 0, z: 17 },
    { floorId: 'F1', roomId: null, corridorId: 'C-F1-MAIN', x: 20, y: 0, z: 12 },
    { floorId: 'F1', roomId: 'R-F1-STORAGE', corridorId: null, x: 24, y: 0, z: 17 },
    { floorId: 'F1', roomId: null, corridorId: 'C-F1-MAIN', x: 14, y: 0, z: 12 },
  ],
  [
    { floorId: 'F1', roomId: 'R-F1-EXIT-N', corridorId: null, x: 4, y: 0, z: 5 },
    { floorId: 'F1', roomId: null, corridorId: 'C-F1-NORTH', x: 9, y: 0, z: 8 },
    { floorId: 'F1', roomId: 'R-F1-LAB', corridorId: null, x: 14, y: 0, z: 5.5 },
    { floorId: 'F1', roomId: null, corridorId: 'C-F1-NORTH', x: 22, y: 0, z: 8 },
    { floorId: 'F1', roomId: 'R-F1-STAIR-E', corridorId: null, x: 31, y: 0, z: 12 },
    { floorId: 'F1', roomId: null, corridorId: 'C-F1-NORTH', x: 14, y: 0, z: 8 },
  ],
  [
    { floorId: 'F2', roomId: 'R-F2-STAIR-E', corridorId: null, x: 31.5, y: 3.6, z: 12 },
    { floorId: 'F2', roomId: null, corridorId: 'C-F2-MAIN', x: 25, y: 3.6, z: 12 },
    { floorId: 'F2', roomId: 'R-F2-MECH', corridorId: null, x: 25, y: 3.6, z: 17.5 },
    { floorId: 'F2', roomId: null, corridorId: 'C-F2-MAIN', x: 15, y: 3.6, z: 12 },
    { floorId: 'F2', roomId: 'R-F2-SERVER', corridorId: null, x: 15, y: 3.6, z: 17.5 },
    { floorId: 'F2', roomId: 'R-F2-OFFICE', corridorId: null, x: 15, y: 3.6, z: 6.5 },
  ],
];

interface SimResponderState {
  tick: number;
  sequence: number;
  batteryPct: number;
  stepCount: number;
  distanceMeters: number;
  distressInjected: boolean;
  signalLostInjected: boolean;
  uwbUnavailableInjected: boolean;
}

export interface SimulationTickOutput {
  telemetryPackets: TelemetryPacket[];
  positions: IndoorPosition[];
}

export class LocalTelemetrySimulator {
  private states = new Map<string, SimResponderState>();

  private getOrCreateState(responderId: string, idx: number): SimResponderState {
    let existing = this.states.get(responderId);
    if (!existing) {
      existing = {
        tick: idx * 7,
        sequence: 100 + idx * 10,
        batteryPct: Math.max(55, 92 - idx * 9),
        stepCount: 240 + idx * 80,
        distanceMeters: 165 + idx * 55,
        distressInjected: false,
        signalLostInjected: false,
        uwbUnavailableInjected: false,
      };
      this.states.set(responderId, existing);
    }
    return existing;
  }

  injectDistress(responderId: string, active: boolean): void {
    const state = this.getOrCreateState(responderId, 0);
    state.distressInjected = active;
  }

  injectSignalLoss(responderId: string, active: boolean): void {
    const state = this.getOrCreateState(responderId, 0);
    state.signalLostInjected = active;
  }

  injectUwbUnavailable(responderId: string, active: boolean): void {
    const state = this.getOrCreateState(responderId, 0);
    state.uwbUnavailableInjected = active;
  }

  getFaultFlags(responderId: string): {
    distress: boolean;
    signalLost: boolean;
    uwbUnavailable: boolean;
  } {
    const s = this.states.get(responderId);
    return {
      distress: Boolean(s?.distressInjected),
      signalLost: Boolean(s?.signalLostInjected),
      uwbUnavailable: Boolean(s?.uwbUnavailableInjected),
    };
  }

  step(responders: ResponderProfile[]): SimulationTickOutput {
    const now = new Date().toISOString();
    const telemetryPackets: TelemetryPacket[] = [];
    const positions: IndoorPosition[] = [];

    responders.forEach((responder, idx) => {
      if (!responder.active) return;

      const sim = this.getOrCreateState(responder.id, idx);
      sim.tick += 1;

      if (sim.signalLostInjected) {
        return;
      }

      sim.sequence += 1;
      sim.batteryPct = Math.max(5, Number((sim.batteryPct - 0.04).toFixed(1)));

      const path = PATROL_PATHS[idx % PATROL_PATHS.length];
      const segProgress = (sim.tick % 40) / 40;
      const wpIndex = Math.floor(sim.tick / 40) % path.length;
      const nextIndex = (wpIndex + 1) % path.length;
      const a = path[wpIndex];
      const b = path[nextIndex];

      const x = Number((a.x + (b.x - a.x) * segProgress).toFixed(2));
      const y = Number((a.y + (b.y - a.y) * segProgress).toFixed(2));
      const z = Number((a.z + (b.z - a.z) * segProgress).toFixed(2));
      const midpoint = segProgress < 0.5 ? a : b;

      const wave = Math.sin(sim.tick * 0.35 + idx);
      const distress = sim.distressInjected;

      const heartRateBpm = distress
        ? Math.round(166 + wave * 6)
        : Math.round(98 + idx * 6 + wave * 8);
      const spo2Pct = distress ? Math.round(88 + wave * 1.5) : Math.round(97 + wave * 1.2);
      const skinTempC = Number((distress ? 39.4 + wave * 0.2 : 37.1 + wave * 0.25).toFixed(1));
      const ambientTempC = Number(
        (distress ? 68.5 + wave * 2.5 : 34.0 + idx * 3 + wave * 1.8).toFixed(1),
      );
      const movement: MovementState = distress
        ? 'fall_detected'
        : sim.tick % 19 === 0
          ? 'stationary'
          : idx === 1 && sim.tick % 9 === 0
            ? 'crawling'
            : 'walking';

      if (movement !== 'stationary' && movement !== 'fall_detected') {
        sim.stepCount += 2;
        sim.distanceMeters = Number((sim.distanceMeters + 1.4).toFixed(1));
      }

      telemetryPackets.push({
        deviceId: responder.deviceId,
        sequence: sim.sequence,
        timestamp: now,
        receivedAt: now,
        vitals: {
          heartRateBpm,
          spo2Pct,
          skinTempC,
          ambientTempC,
        },
        kinematics: {
          movement,
          accelG: distress ? 3.4 : movement === 'stationary' ? 1.0 : Number((1.15 + Math.abs(wave) * 0.25).toFixed(2)),
          stepCount: sim.stepCount,
          distanceMeters: sim.distanceMeters,
        },
        power: {
          batteryPct: Math.round(sim.batteryPct),
          voltageV: Number((3.5 + (sim.batteryPct / 100) * 0.68).toFixed(2)),
        },
        radio: {
          rssiDbm: Math.round(-76 - idx * 4 + wave * 3),
          snrDb: Number((8.5 - idx * 0.8 + wave * 0.6).toFixed(1)),
          packetLossPct: Number((distress ? 4.5 : 0.4 + idx * 0.3).toFixed(1)),
        },
        security: {
          authenticated: true,
          replayValid: true,
        },
      });

      if (!sim.uwbUnavailableInjected) {
        positions.push({
          responderId: responder.id,
          uwbTagId: responder.uwbTagId,
          buildingId: DEFAULT_BUILDING.id,
          floorId: midpoint.floorId,
          roomId: midpoint.roomId,
          corridorId: midpoint.corridorId,
          x,
          y,
          z,
          uncertaintyMeters: Number((0.45 + Math.abs(wave) * 0.25).toFixed(2)),
          timestamp: now,
          source: 'simulated',
          status: 'live',
        });
      }
    });

    return { telemetryPackets, positions };
  }
}
