import type { ResponderProfile, ResponderWithState } from '@/contracts/incidents';
import type { IndoorPosition } from '@/contracts/positioning';
import type { TelemetryPacket } from '@/contracts/telemetry';
import { evaluateResponderHealth } from '@/modules/health/thresholds';
import { resolvePositionWithFreshness } from '@/modules/location/positionTracker';

export interface CreateResponderInput {
  name: string;
  callsign: string;
  role: string;
  squad: string;
  deviceId: string;
  uwbTagId: string;
  notes?: string;
}

export function createResponderProfile(input: CreateResponderInput): ResponderProfile {
  const now = new Date().toISOString();
  const id = `RESP-${Date.now().toString(36).toUpperCase()}`;
  return {
    id,
    name: input.name.trim(),
    callsign: input.callsign.trim().toUpperCase(),
    role: input.role.trim() || 'Firefighter',
    squad: input.squad.trim() || 'Squad Alpha',
    deviceId: input.deviceId.trim().toUpperCase(),
    uwbTagId: input.uwbTagId.trim().toUpperCase(),
    active: true,
    notes: input.notes?.trim() ?? '',
    createdAt: now,
    updatedAt: now,
  };
}

export function buildResponderStates(
  profiles: ResponderProfile[],
  latestTelemetryByDevice: Record<string, TelemetryPacket>,
  historyByDevice: Record<string, TelemetryPacket[]>,
  positionsByResponder: Record<string, IndoorPosition>,
  nowMs = Date.now(),
): ResponderWithState[] {
  return profiles.map((profile) => {
    const packet = latestTelemetryByDevice[profile.deviceId] ?? null;
    const lastPacketAgeSec = packet
      ? Math.max(0, (nowMs - new Date(packet.receivedAt).getTime()) / 1000)
      : null;
    const evaluation = evaluateResponderHealth(profile, packet, lastPacketAgeSec);
    const position = resolvePositionWithFreshness(
      positionsByResponder[profile.id] ?? null,
      nowMs,
    );

    return {
      profile,
      status: evaluation.status,
      latestTelemetry: packet,
      telemetryHistory: historyByDevice[profile.deviceId] ?? (packet ? [packet] : []),
      position,
      lastPacketAgeSec,
    };
  });
}
