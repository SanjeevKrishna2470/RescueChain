import type {
  AlertSeverity,
  CommanderNote,
  Incident,
  IncidentAlert,
  IncidentPriority,
  IncidentStatus,
  NoteCategory,
  ResponderWithState,
} from '@/contracts/incidents';
import type { HazardReport } from '@/contracts/routing';
import type { AlertCandidate } from '@/modules/health/thresholds';

export interface CreateIncidentInput {
  title: string;
  locationName: string;
  buildingId: string;
  priority: IncidentPriority;
  commanderName: string;
  responderIds: string[];
  summary: string;
}

export function createIncident(input: CreateIncidentInput, existingCount: number): Incident {
  const now = new Date().toISOString();
  const num = String(existingCount + 1).padStart(3, '0');
  return {
    id: `INC-${Date.now().toString(36).toUpperCase()}`,
    code: `INC-${num}`,
    title: input.title.trim(),
    locationName: input.locationName.trim(),
    buildingId: input.buildingId,
    status: 'open',
    priority: input.priority,
    commanderName: input.commanderName.trim(),
    responderIds: input.responderIds,
    summary: input.summary.trim(),
    createdAt: now,
    updatedAt: now,
    resolvedAt: null,
  };
}

export function transitionIncidentStatus(
  incident: Incident,
  nextStatus: IncidentStatus,
): Incident {
  const now = new Date().toISOString();
  const isDone = nextStatus === 'resolved' || nextStatus === 'closed';
  return {
    ...incident,
    status: nextStatus,
    updatedAt: now,
    resolvedAt: isDone ? (incident.resolvedAt ?? now) : null,
  };
}

export function mergeAlertCandidates(
  existingAlerts: IncidentAlert[],
  candidates: AlertCandidate[],
  activeIncidentId: string | null,
): IncidentAlert[] {
  if (candidates.length === 0) return existingAlerts;
  const now = new Date().toISOString();
  const next = [...existingAlerts];

  for (const cand of candidates) {
    const duplicate = next.find(
      (a) => a.dedupeKey === cand.dedupeKey && a.status !== 'resolved',
    );
    if (duplicate) continue;

    next.unshift({
      id: `ALT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      incidentId: activeIncidentId,
      responderId: cand.responderId,
      deviceId: cand.deviceId,
      dedupeKey: cand.dedupeKey,
      source: cand.source,
      severity: cand.severity,
      title: cand.title,
      message: cand.message,
      status: 'active',
      createdAt: now,
      acknowledgedAt: null,
      acknowledgedBy: null,
      resolvedAt: null,
      resolutionNote: null,
    });
  }

  return next.slice(0, 200);
}

export function createManualAlert(params: {
  incidentId: string | null;
  responderId: string | null;
  severity: AlertSeverity;
  title: string;
  message: string;
}): IncidentAlert {
  return {
    id: `ALT-${Date.now().toString(36).toUpperCase()}`,
    incidentId: params.incidentId,
    responderId: params.responderId,
    deviceId: null,
    source: 'manual',
    severity: params.severity,
    title: params.title.trim(),
    message: params.message.trim(),
    status: 'active',
    createdAt: new Date().toISOString(),
    acknowledgedAt: null,
    acknowledgedBy: null,
    resolvedAt: null,
    resolutionNote: null,
  };
}

export function acknowledgeAlert(
  alert: IncidentAlert,
  commanderName: string,
): IncidentAlert {
  if (alert.status !== 'active') return alert;
  return {
    ...alert,
    status: 'acknowledged',
    acknowledgedAt: new Date().toISOString(),
    acknowledgedBy: commanderName,
  };
}

export function resolveAlert(
  alert: IncidentAlert,
  commanderName: string,
  resolutionNote: string,
): IncidentAlert {
  const now = new Date().toISOString();
  return {
    ...alert,
    status: 'resolved',
    acknowledgedAt: alert.acknowledgedAt ?? now,
    acknowledgedBy: alert.acknowledgedBy ?? commanderName,
    resolvedAt: now,
    resolutionNote: resolutionNote.trim() || 'Resolved by Incident Commander',
  };
}

export function createCommanderNote(params: {
  incidentId: string;
  author: string;
  category: NoteCategory;
  body: string;
}): CommanderNote {
  return {
    id: `NOTE-${Date.now().toString(36).toUpperCase()}`,
    incidentId: params.incidentId,
    author: params.author.trim() || 'Commander',
    category: params.category,
    body: params.body.trim(),
    createdAt: new Date().toISOString(),
  };
}

export function buildMarkdownIncidentReport(params: {
  incident: Incident;
  responders: ResponderWithState[];
  alerts: IncidentAlert[];
  notes: CommanderNote[];
  hazards: HazardReport[];
}): string {
  const { incident, responders, alerts, notes, hazards } = params;
  const assignedResponders = responders.filter((r) =>
    incident.responderIds.includes(r.profile.id),
  );
  const incidentAlerts = alerts.filter(
    (a) => a.incidentId === incident.id || a.incidentId === null,
  );
  const incidentNotes = notes.filter((n) => n.incidentId === incident.id);
  const activeHazards = hazards.filter((h) => h.buildingId === incident.buildingId && h.active);

  const lines: string[] = [
    `# Rescue-Chain Incident Report — ${incident.code}: ${incident.title}`,
    '',
    `- **Generated:** ${new Date().toISOString()}`,
    `- **Status:** ${incident.status.toUpperCase()}`,
    `- **Priority:** ${incident.priority.toUpperCase()}`,
    `- **Location:** ${incident.locationName} (${incident.buildingId})`,
    `- **Incident Commander:** ${incident.commanderName}`,
    `- **Created:** ${incident.createdAt}`,
    `- **Resolved:** ${incident.resolvedAt ?? 'Ongoing'}`,
    '',
    '## Summary',
    incident.summary || '_No summary recorded._',
    '',
    '## Assigned Responders & Last-Known Telemetry',
    ...(assignedResponders.length === 0
      ? ['_No responders assigned._']
      : assignedResponders.map((r) => {
          const t = r.latestTelemetry;
          const pos = r.position;
          const vitals = t
            ? `HR ${t.vitals.heartRateBpm ?? '--'} BPM | SpO2 ${t.vitals.spo2Pct ?? '--'}% | Skin ${t.vitals.skinTempC ?? '--'}°C | Bat ${t.power.batteryPct ?? '--'}%`
            : 'No telemetry recorded';
          const loc = pos
            ? `${pos.floorId} (${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}) [${pos.status}]`
            : 'Unavailable';
          return `- **${r.profile.callsign}** (${r.profile.name}, ${r.profile.role}) — Status: \`${r.status}\` | ${vitals} | Loc: ${loc}`;
        })),
    '',
    '## Active Hazards',
    ...(activeHazards.length === 0
      ? ['_No active hazards recorded._']
      : activeHazards.map(
          (h) =>
            `- **[${h.severity.toUpperCase()}] ${h.type}** at \`${h.nodeId}\` (${h.floorId}): ${h.description} — Reported by ${h.reportedBy}`,
        )),
    '',
    '## Alerts Log',
    ...(incidentAlerts.length === 0
      ? ['_No alerts recorded._']
      : incidentAlerts.map(
          (a) =>
            `- **[${a.severity.toUpperCase()} / ${a.status.toUpperCase()}]** ${a.title} — ${a.message} (${a.createdAt})${a.resolutionNote ? ` | Resolution: ${a.resolutionNote}` : ''}`,
        )),
    '',
    '## Commander Notes',
    ...(incidentNotes.length === 0
      ? ['_No commander notes recorded._']
      : incidentNotes.map(
          (n) => `- **[${n.category.toUpperCase()}]** (${n.createdAt}, ${n.author}): ${n.body}`,
        )),
  ];

  return lines.join('\n');
}
