import { describe, expect, it } from 'vitest';
import buildingData from '@/assets/building-default.json';
import type { BuildingGraph, HazardReport } from '@/contracts/routing';
import type { ResponderProfile } from '@/contracts/incidents';
import type { TelemetryPacket } from '@/contracts/telemetry';
import { evaluateResponderHealth } from '@/modules/health/thresholds';
import {
  acknowledgeAlert,
  buildMarkdownIncidentReport,
  createIncident,
  mergeAlertCandidates,
  resolveAlert,
  transitionIncidentStatus,
} from '@/modules/incidents/incidentService';
import { resolvePositionWithFreshness } from '@/modules/location/positionTracker';
import { RaspberryPiClient } from '@/modules/communication/piClient';
import { LocalHazardRoutingEngine } from '@/modules/routing/localAStarEngine';

const GRAPH = buildingData.graph as BuildingGraph;

const SAMPLE_RESPONDER: ResponderProfile = {
  id: 'RESP-TEST-1',
  name: 'Capt. Test',
  callsign: 'ALPHA-1',
  role: 'Entry Lead',
  squad: 'Squad A',
  deviceId: 'WEARABLE-01',
  uwbTagId: 'UWB-TAG-01',
  active: true,
  notes: '',
  createdAt: '2026-12-12T10:00:00.000Z',
  updatedAt: '2026-12-12T10:00:00.000Z',
};

function makePacket(overrides: Partial<TelemetryPacket> = {}): TelemetryPacket {
  return {
    deviceId: 'WEARABLE-01',
    sequence: 10,
    timestamp: '2026-12-12T10:00:00.000Z',
    receivedAt: '2026-12-12T10:00:00.000Z',
    vitals: {
      heartRateBpm: 95,
      spo2Pct: 98,
      skinTempC: 37.0,
      ambientTempC: 32.0,
    },
    kinematics: {
      movement: 'walking',
      accelG: 1.05,
      stepCount: 100,
      distanceMeters: 75,
    },
    power: { batteryPct: 85 },
    radio: { rssiDbm: -75, snrDb: 8.5, packetLossPct: 0.5 },
    ...overrides,
  };
}

describe('Health & Telemetry Evaluation', () => {
  it('marks responder nominal when all readings are safe', () => {
    const res = evaluateResponderHealth(SAMPLE_RESPONDER, makePacket(), 1);
    expect(res.status).toBe('nominal');
    expect(res.candidates).toHaveLength(0);
  });

  it('triggers critical alerts on fall detection and low SpO2', () => {
    const pkt = makePacket({
      vitals: { heartRateBpm: 172, spo2Pct: 87, skinTempC: 39.8, ambientTempC: 75 },
      kinematics: { movement: 'fall_detected', accelG: 3.4, stepCount: 100, distanceMeters: 75 },
    });
    const res = evaluateResponderHealth(SAMPLE_RESPONDER, pkt, 1);
    expect(res.status).toBe('critical');
    expect(res.candidates.some((c) => c.source === 'fall_detection')).toBe(true);
    expect(res.candidates.some((c) => c.title.includes('Critical SpO₂'))).toBe(true);
  });

  it('marks responder signal_lost when telemetry packet times out', () => {
    const res = evaluateResponderHealth(SAMPLE_RESPONDER, makePacket(), 25);
    expect(res.status).toBe('signal_lost');
    expect(res.candidates[0]?.source).toBe('packet_loss');
  });
});

describe('Incident, Alert Lifecycle & Reports', () => {
  it('deduplicates active alerts, acknowledges, and resolves them', () => {
    const evalRes = evaluateResponderHealth(SAMPLE_RESPONDER, null, null);
    const inc = createIncident(
      {
        title: 'Test Fire',
        locationName: 'Sector 7',
        buildingId: 'BLD-SECTOR-7',
        priority: 'high',
        commanderName: 'Cmdr. Test',
        responderIds: [SAMPLE_RESPONDER.id],
        summary: 'Initial dispatch',
      },
      0,
    );

    const firstMerge = mergeAlertCandidates([], evalRes.candidates, inc.id);
    const secondMerge = mergeAlertCandidates(firstMerge, evalRes.candidates, inc.id);
    expect(firstMerge).toHaveLength(1);
    expect(secondMerge).toHaveLength(1);

    const acked = acknowledgeAlert(secondMerge[0], 'Cmdr. Test');
    expect(acked.status).toBe('acknowledged');
    expect(acked.acknowledgedBy).toBe('Cmdr. Test');

    const resolved = resolveAlert(acked, 'Cmdr. Test', 'Comms restored');
    expect(resolved.status).toBe('resolved');
    expect(resolved.resolutionNote).toBe('Comms restored');

    const closedInc = transitionIncidentStatus(inc, 'resolved');
    expect(closedInc.resolvedAt).not.toBeNull();

    const md = buildMarkdownIncidentReport({
      incident: closedInc,
      responders: [],
      alerts: [resolved],
      notes: [],
      hazards: [],
    });
    expect(md).toContain('Rescue-Chain Incident Report');
    expect(md).toContain('Comms restored');
  });
});

describe('Location Freshness & Hazard-Aware Routing', () => {
  it('marks old positions as stale while preserving last-known coordinates', () => {
    const now = Date.parse('2026-12-12T10:01:00.000Z');
    const pos = resolvePositionWithFreshness(
      {
        responderId: 'RESP-1',
        uwbTagId: 'UWB-1',
        buildingId: 'BLD-SECTOR-7',
        floorId: 'F1',
        roomId: 'R-F1-CONTROL',
        corridorId: null,
        x: 14,
        y: 0,
        z: 18,
        uncertaintyMeters: 0.5,
        timestamp: '2026-12-12T10:00:00.000Z',
        source: 'uwb',
        status: 'live',
      },
      now,
    );
    expect(pos?.status).toBe('stale');
    expect(pos?.x).toBe(14);
  });

  it('distinguishes verified_safe vs suggested routes and avoids blocked corridors', () => {
    const engine = new LocalHazardRoutingEngine();

    // Clear graph -> verified_safe route
    const clearOut = engine.calculateRoutes({
      graph: GRAPH,
      startNodeId: 'R-F1-STAIR-E',
      targetNodeId: 'R-F1-LOBBY',
      hazards: [],
    });
    expect(clearOut.primary?.classification).toBe('verified_safe');

    // Block main corridor junction J-F1-C -> routes via North bypass and remains verified_safe
    const blockedMain: HazardReport = {
      id: 'HAZ-BLK',
      buildingId: 'BLD-SECTOR-7',
      floorId: 'F1',
      nodeId: 'J-F1-C',
      edgeId: 'E-F1-JC-JE',
      type: 'structural_collapse',
      severity: 'blocked',
      description: 'Collapsed ceiling',
      active: true,
      reportedAt: '2026-12-12T10:00:00.000Z',
      reportedBy: 'ALPHA-1',
    };
    const rerouted = engine.calculateRoutes({
      graph: GRAPH,
      startNodeId: 'R-F1-STAIR-E',
      targetNodeId: 'R-F1-LOBBY',
      hazards: [blockedMain],
    });
    expect(rerouted.primary).not.toBeNull();
    expect(rerouted.primary?.blockedEdgesAvoided).toContain('E-F1-JC-JE');
    expect(rerouted.primary?.waypoints.some((w) => w.nodeId === 'J-F1-CN')).toBe(true);

    // Smoke on North bypass too -> primary must pass through a non-blocked hazard -> classified as 'suggested'
    const smokeNorth: HazardReport = {
      id: 'HAZ-SMK',
      buildingId: 'BLD-SECTOR-7',
      floorId: 'F1',
      nodeId: 'J-F1-CN',
      type: 'smoke',
      severity: 'medium',
      description: 'Smoke bank',
      active: true,
      reportedAt: '2026-12-12T10:00:00.000Z',
      reportedBy: 'ALPHA-1',
    };
    const suggestedOut = engine.calculateRoutes({
      graph: GRAPH,
      startNodeId: 'R-F1-STAIR-E',
      targetNodeId: 'R-F1-LOBBY',
      hazards: [blockedMain, smokeNorth],
    });
    expect(suggestedOut.primary?.classification).toBe('suggested');
    expect(suggestedOut.primary?.hazardEncounters.length).toBeGreaterThan(0);
  });
});

describe('Raspberry Pi LAN Client Error States', () => {
  it('returns offline state gracefully when Raspberry Pi URL is missing or unreachable', async () => {
    const client = new RaspberryPiClient();
    const emptyRes = await client.pollLatest(
      {
        baseUrl: '',
        apiToken: '',
        pollIntervalMs: 1500,
        requestTimeoutMs: 500,
        useWebSocket: false,
      },
      '2026-12-12T10:00:00.000Z',
    );
    expect(emptyRes.connection.status).toBe('offline');
    expect(emptyRes.connection.lastSuccessfulSyncAt).toBe('2026-12-12T10:00:00.000Z');
    expect(emptyRes.telemetryPackets).toHaveLength(0);

    const unreachableRes = await client.probeHealth({
      baseUrl: 'http://127.0.0.1:59999',
      apiToken: '',
      pollIntervalMs: 1500,
      requestTimeoutMs: 400,
      useWebSocket: false,
    });
    expect(unreachableRes.status).toBe('offline');
    expect(unreachableRes.errorMessage).toBeTruthy();
  });
});
