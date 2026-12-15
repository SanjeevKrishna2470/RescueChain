/**
 * Person D <-> Person A Integration Contract
 * Telemetry packets, Raspberry Pi LAN API settings, and link-health models.
 */

export type MovementState =
  | 'stationary'
  | 'walking'
  | 'running'
  | 'crawling'
  | 'fall_detected'
  | 'immobile';

export interface TelemetryVitals {
  heartRateBpm: number | null;
  spo2Pct: number | null;
  skinTempC: number | null;
  ambientTempC: number | null;
}

export interface TelemetryKinematics {
  movement: MovementState;
  accelG: number;
  stepCount: number;
  distanceMeters: number;
}

export interface TelemetryPower {
  batteryPct: number | null;
  voltageV?: number;
}

export interface TelemetryRadio {
  rssiDbm: number;
  snrDb: number;
  packetLossPct: number;
}

export interface TelemetrySecurity {
  authenticated: boolean;
  replayValid: boolean;
}

export interface TelemetryPacket {
  deviceId: string;
  sequence: number;
  timestamp: string;
  receivedAt: string;
  vitals: TelemetryVitals;
  kinematics: TelemetryKinematics;
  power: TelemetryPower;
  radio: TelemetryRadio;
  security?: TelemetrySecurity;
}

export type DataSourceMode = 'simulator' | 'raspberry_pi';

export type LinkHealthStatus =
  | 'simulator'
  | 'connected'
  | 'degraded'
  | 'offline';

export interface PiConnectionConfig {
  baseUrl: string;
  apiToken: string;
  pollIntervalMs: number;
  requestTimeoutMs: number;
  useWebSocket: boolean;
}

export interface BackendConnectionState {
  mode: DataSourceMode;
  status: LinkHealthStatus;
  lastSuccessfulSyncAt: string | null;
  latencyMs: number | null;
  errorMessage: string | null;
  piVersion?: string;
}

export interface HealthThresholds {
  hrHighWarn: number;
  hrHighCritical: number;
  hrLowCritical: number;
  spo2Warn: number;
  spo2Critical: number;
  skinTempWarnC: number;
  skinTempCriticalC: number;
  ambientTempWarnC: number;
  ambientTempCriticalC: number;
  batteryLowWarn: number;
  batteryLowCritical: number;
  packetLossWarnPct: number;
  signalLostTimeoutSec: number;
}
