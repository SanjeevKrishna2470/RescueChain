/**
 * Person A Core Domain Contracts
 * Responders, incidents, alerts, commander notes, and offline storage state.
 */

import type { IndoorPosition } from './positioning';
import type { HazardReport } from './routing';
import type { PiConnectionConfig, DataSourceMode, TelemetryPacket } from './telemetry';

export type ResponderOperationalStatus =
  | 'nominal'
  | 'warning'
  | 'critical'
  | 'signal_lost'
  | 'standby';

export interface ResponderProfile {
  id: string;
  name: string;
  callsign: string;
  role: string;
  squad: string;
  deviceId: string;
  uwbTagId: string;
  active: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResponderWithState {
  profile: ResponderProfile;
  status: ResponderOperationalStatus;
  latestTelemetry: TelemetryPacket | null;
  telemetryHistory: TelemetryPacket[];
  position: IndoorPosition | null;
  lastPacketAgeSec: number | null;
}

export type AlertSeverity = 'info' | 'warning' | 'critical';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';
export type AlertSource =
  | 'health_threshold'
  | 'packet_loss'
  | 'fall_detection'
  | 'battery'
  | 'positioning'
  | 'manual';

export interface IncidentAlert {
  id: string;
  incidentId: string | null;
  responderId: string | null;
  deviceId: string | null;
  dedupeKey?: string;
  source: AlertSource;
  severity: AlertSeverity;
  title: string;
  message: string;
  status: AlertStatus;
  createdAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
}

export type NoteCategory = 'tactical' | 'medical' | 'comms' | 'general';

export interface CommanderNote {
  id: string;
  incidentId: string;
  author: string;
  category: NoteCategory;
  body: string;
  createdAt: string;
}

export type IncidentStatus =
  | 'open'
  | 'active'
  | 'contained'
  | 'resolved'
  | 'closed';

export type IncidentPriority = 'low' | 'medium' | 'high' | 'critical';

export interface Incident {
  id: string;
  code: string;
  title: string;
  locationName: string;
  buildingId: string;
  status: IncidentStatus;
  priority: IncidentPriority;
  commanderName: string;
  responderIds: string[];
  summary: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface PersistedAppState {
  schemaVersion: number;
  dataSourceMode: DataSourceMode;
  piConfig: PiConnectionConfig;
  commanderName: string;
  activeIncidentId: string | null;
  responders: ResponderProfile[];
  incidents: Incident[];
  alerts: IncidentAlert[];
  notes: CommanderNote[];
  hazards: HazardReport[];
  lastTelemetryByDevice: Record<string, TelemetryPacket>;
  lastPositionsByResponder: Record<string, IndoorPosition>;
}
