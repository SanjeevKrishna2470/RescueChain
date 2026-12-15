import type {
  AlertSeverity,
  AlertSource,
  ResponderOperationalStatus,
  ResponderProfile,
} from '@/contracts/incidents';
import type { HealthThresholds, TelemetryPacket } from '@/contracts/telemetry';

export const DEFAULT_HEALTH_THRESHOLDS: HealthThresholds = {
  hrHighWarn: 145,
  hrHighCritical: 165,
  hrLowCritical: 45,
  spo2Warn: 94,
  spo2Critical: 90,
  skinTempWarnC: 38.5,
  skinTempCriticalC: 39.5,
  ambientTempWarnC: 55,
  ambientTempCriticalC: 70,
  batteryLowWarn: 25,
  batteryLowCritical: 12,
  packetLossWarnPct: 10,
  signalLostTimeoutSec: 10,
};

export interface AlertCandidate {
  dedupeKey: string;
  responderId: string;
  deviceId: string;
  source: AlertSource;
  severity: AlertSeverity;
  title: string;
  message: string;
}

export interface HealthEvaluation {
  status: ResponderOperationalStatus;
  candidates: AlertCandidate[];
}

export function evaluateResponderHealth(
  responder: ResponderProfile,
  packet: TelemetryPacket | null,
  packetAgeSec: number | null,
  thresholds: HealthThresholds = DEFAULT_HEALTH_THRESHOLDS,
): HealthEvaluation {
  if (!responder.active) {
    return { status: 'standby', candidates: [] };
  }

  const candidates: AlertCandidate[] = [];

  if (!packet || (packetAgeSec !== null && packetAgeSec > thresholds.signalLostTimeoutSec)) {
    const ageLabel = packetAgeSec !== null ? `${Math.round(packetAgeSec)}s ago` : 'never received';
    candidates.push({
      dedupeKey: `signal_lost:${responder.id}`,
      responderId: responder.id,
      deviceId: responder.deviceId,
      source: 'packet_loss',
      severity: 'critical',
      title: `${responder.callsign} — Wearable Signal Lost`,
      message: `No LoRa telemetry from ${responder.deviceId} (${ageLabel}). Displaying last known state.`,
    });
    return { status: 'signal_lost', candidates };
  }

  let status: ResponderOperationalStatus = 'nominal';
  const elevate = (next: 'warning' | 'critical') => {
    if (next === 'critical') status = 'critical';
    else if (status === 'nominal') status = 'warning';
  };

  const { vitals, kinematics, power, radio } = packet;

  if (kinematics.movement === 'fall_detected') {
    elevate('critical');
    candidates.push({
      dedupeKey: `fall:${responder.id}`,
      responderId: responder.id,
      deviceId: responder.deviceId,
      source: 'fall_detection',
      severity: 'critical',
      title: `${responder.callsign} — Fall / Impact Detected`,
      message: `High-G impact (${kinematics.accelG.toFixed(2)}G) reported by ${responder.deviceId}. Immediate check required.`,
    });
  }

  if (vitals.heartRateBpm !== null) {
    if (vitals.heartRateBpm >= thresholds.hrHighCritical || vitals.heartRateBpm <= thresholds.hrLowCritical) {
      elevate('critical');
      candidates.push({
        dedupeKey: `hr_crit:${responder.id}`,
        responderId: responder.id,
        deviceId: responder.deviceId,
        source: 'health_threshold',
        severity: 'critical',
        title: `${responder.callsign} — Critical Heart Rate (${vitals.heartRateBpm} BPM)`,
        message: `Heart rate reached ${vitals.heartRateBpm} BPM on ${responder.deviceId}.`,
      });
    } else if (vitals.heartRateBpm >= thresholds.hrHighWarn) {
      elevate('warning');
      candidates.push({
        dedupeKey: `hr_warn:${responder.id}`,
        responderId: responder.id,
        deviceId: responder.deviceId,
        source: 'health_threshold',
        severity: 'warning',
        title: `${responder.callsign} — Elevated Heart Rate (${vitals.heartRateBpm} BPM)`,
        message: `Heart rate exceeds ${thresholds.hrHighWarn} BPM threshold.`,
      });
    }
  }

  if (vitals.spo2Pct !== null) {
    if (vitals.spo2Pct <= thresholds.spo2Critical) {
      elevate('critical');
      candidates.push({
        dedupeKey: `spo2_crit:${responder.id}`,
        responderId: responder.id,
        deviceId: responder.deviceId,
        source: 'health_threshold',
        severity: 'critical',
        title: `${responder.callsign} — Critical SpO₂ (${vitals.spo2Pct}%)`,
        message: `Blood oxygen saturation dropped to ${vitals.spo2Pct}% (threshold ≤ ${thresholds.spo2Critical}%).`,
      });
    } else if (vitals.spo2Pct <= thresholds.spo2Warn) {
      elevate('warning');
      candidates.push({
        dedupeKey: `spo2_warn:${responder.id}`,
        responderId: responder.id,
        deviceId: responder.deviceId,
        source: 'health_threshold',
        severity: 'warning',
        title: `${responder.callsign} — Low SpO₂ (${vitals.spo2Pct}%)`,
        message: `SpO₂ below ${thresholds.spo2Warn}% warning level.`,
      });
    }
  }

  if (vitals.skinTempC !== null) {
    if (vitals.skinTempC >= thresholds.skinTempCriticalC) {
      elevate('critical');
      candidates.push({
        dedupeKey: `skintemp_crit:${responder.id}`,
        responderId: responder.id,
        deviceId: responder.deviceId,
        source: 'health_threshold',
        severity: 'critical',
        title: `${responder.callsign} — Hyperthermia Risk (${vitals.skinTempC.toFixed(1)}°C)`,
        message: `Skin temperature reached ${vitals.skinTempC.toFixed(1)}°C.`,
      });
    } else if (vitals.skinTempC >= thresholds.skinTempWarnC) {
      elevate('warning');
      candidates.push({
        dedupeKey: `skintemp_warn:${responder.id}`,
        responderId: responder.id,
        deviceId: responder.deviceId,
        source: 'health_threshold',
        severity: 'warning',
        title: `${responder.callsign} — Elevated Body Temp (${vitals.skinTempC.toFixed(1)}°C)`,
        message: `Skin temperature exceeded ${thresholds.skinTempWarnC}°C.`,
      });
    }
  }

  if (vitals.ambientTempC !== null) {
    if (vitals.ambientTempC >= thresholds.ambientTempCriticalC) {
      elevate('critical');
      candidates.push({
        dedupeKey: `ambient_crit:${responder.id}`,
        responderId: responder.id,
        deviceId: responder.deviceId,
        source: 'health_threshold',
        severity: 'critical',
        title: `${responder.callsign} — Extreme Ambient Heat (${vitals.ambientTempC.toFixed(1)}°C)`,
        message: `Ambient thermal sensor reads ${vitals.ambientTempC.toFixed(1)}°C.`,
      });
    } else if (vitals.ambientTempC >= thresholds.ambientTempWarnC) {
      elevate('warning');
    }
  }

  if (power.batteryPct !== null) {
    if (power.batteryPct <= thresholds.batteryLowCritical) {
      elevate('critical');
      candidates.push({
        dedupeKey: `bat_crit:${responder.id}`,
        responderId: responder.id,
        deviceId: responder.deviceId,
        source: 'battery',
        severity: 'critical',
        title: `${responder.callsign} — Critical Wearable Battery (${power.batteryPct}%)`,
        message: `${responder.deviceId} battery at ${power.batteryPct}%.`,
      });
    } else if (power.batteryPct <= thresholds.batteryLowWarn) {
      elevate('warning');
      candidates.push({
        dedupeKey: `bat_warn:${responder.id}`,
        responderId: responder.id,
        deviceId: responder.deviceId,
        source: 'battery',
        severity: 'warning',
        title: `${responder.callsign} — Low Battery (${power.batteryPct}%)`,
        message: `${responder.deviceId} battery below ${thresholds.batteryLowWarn}%.`,
      });
    }
  }

  if (radio.packetLossPct >= thresholds.packetLossWarnPct) {
    elevate('warning');
    candidates.push({
      dedupeKey: `pktloss:${responder.id}`,
      responderId: responder.id,
      deviceId: responder.deviceId,
      source: 'packet_loss',
      severity: 'warning',
      title: `${responder.callsign} — LoRa Packet Loss (${radio.packetLossPct.toFixed(1)}%)`,
      message: `RSSI ${radio.rssiDbm} dBm / SNR ${radio.snrDb} dB with elevated packet loss.`,
    });
  }

  return { status, candidates };
}
