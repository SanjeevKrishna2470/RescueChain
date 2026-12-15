import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, ShieldAlert } from 'lucide-react';
import { AlertSeverityPill } from '@/components/StatusPill';
import type { AlertSeverity, IncidentPriority, IncidentStatus } from '@/contracts/incidents';
import { useRescueStore } from '@/state/useRescueStore';

export function IncidentsPage() {
  const {
    building,
    persisted,
    responders,
    activeIncident,
    addIncident,
    updateIncident,
    changeIncidentStatus,
    setActiveIncidentId,
    ackAlert,
    resolveAlertById,
    addManualAlert,
  } = useRescueStore();

  const [title, setTitle] = useState('');
  const [locationName, setLocationName] = useState('Sector 7 Industrial Complex');
  const [priority, setPriority] = useState<IncidentPriority>('high');
  const [summary, setSummary] = useState('');
  const [selectedRespIds, setSelectedRespIds] = useState<string[]>(
    responders.map((r) => r.profile.id),
  );

  const [alertTitle, setAlertTitle] = useState('');
  const [alertMsg, setAlertMsg] = useState('');
  const [alertSeverity, setAlertSeverity] = useState<AlertSeverity>('warning');
  const [alertRespId, setAlertRespId] = useState<string>('');
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  const handleCreateIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addIncident({
      title,
      locationName,
      buildingId: building.id,
      priority,
      commanderName: persisted.commanderName,
      responderIds: selectedRespIds,
      summary,
    });
    setTitle('');
    setSummary('');
  };

  const handleManualAlert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTitle.trim()) return;
    addManualAlert({
      responderId: alertRespId || null,
      severity: alertSeverity,
      title: alertTitle,
      message: alertMsg || 'Commander-issued tactical alert.',
    });
    setAlertTitle('');
    setAlertMsg('');
  };

  const toggleAssignResponder = (respId: string) => {
    setSelectedRespIds((prev) =>
      prev.includes(respId) ? prev.filter((id) => id !== respId) : [...prev, respId],
    );
  };

  return (
    <div className="grid-2">
      {/* Left: Incident Creation & Tracking */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <ShieldAlert size={16} color="#38bdf8" /> Create New Incident
            </h3>
          </div>
          <form
            onSubmit={handleCreateIncident}
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div>
              <label className="field-label">Incident Title</label>
              <input
                className="input"
                placeholder="e.g. Basement Chemical Leak & Extraction"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="form-grid">
              <div>
                <label className="field-label">Location</label>
                <input
                  className="input"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Priority</label>
                <select
                  className="select"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as IncidentPriority)}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>
            <div>
              <label className="field-label">Assign Responders</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {responders.map((r) => {
                  const checked = selectedRespIds.includes(r.profile.id);
                  return (
                    <button
                      type="button"
                      key={r.profile.id}
                      className={`btn btn-sm ${checked ? 'btn-primary' : ''}`}
                      onClick={() => toggleAssignResponder(r.profile.id)}
                    >
                      {r.profile.callsign}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="field-label">Initial Situation Summary</label>
              <textarea
                className="textarea"
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              <Plus size={14} /> Create & Activate Incident
            </button>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Incidents Registry ({persisted.incidents.length})</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {persisted.incidents.map((inc) => {
              const isActive = activeIncident?.id === inc.id;
              return (
                <div
                  key={inc.id}
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    background: isActive ? 'rgba(56,189,248,0.08)' : 'var(--bg-panel)',
                    border: `1px solid ${isActive ? '#38bdf8' : 'var(--border-subtle)'}`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <div>
                      <span className="mono" style={{ fontWeight: 700, color: '#7dd3fc' }}>
                        {inc.code}
                      </span>{' '}
                      <strong>{inc.title}</strong>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {!isActive && (
                        <button
                          className="btn btn-sm"
                          onClick={() => setActiveIncidentId(inc.id)}
                        >
                          Set Active
                        </button>
                      )}
                      <select
                        className="select"
                        style={{ width: 120, padding: '3px 6px', fontSize: 11.5 }}
                        value={inc.status}
                        onChange={(e) =>
                          changeIncidentStatus(inc.id, e.target.value as IncidentStatus)
                        }
                      >
                        <option value="open">Open</option>
                        <option value="active">Active</option>
                        <option value="contained">Contained</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {inc.locationName} · Priority: <strong>{inc.priority.toUpperCase()}</strong> ·
                    Commander: {inc.commanderName}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <input
                      className="input"
                      value={inc.summary}
                      onChange={(e) => updateIncident(inc.id, { summary: e.target.value })}
                      placeholder="Edit incident summary..."
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Alert Generation, Acknowledgement & Resolution */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <AlertTriangle size={16} color="#f59e0b" /> Generate Commander Alert
            </h3>
          </div>
          <form
            onSubmit={handleManualAlert}
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <div className="form-grid">
              <div>
                <label className="field-label">Severity</label>
                <select
                  className="select"
                  value={alertSeverity}
                  onChange={(e) => setAlertSeverity(e.target.value as AlertSeverity)}
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="critical">Critical (EVAC / MAYDAY)</option>
                </select>
              </div>
              <div>
                <label className="field-label">Target Responder (Optional)</label>
                <select
                  className="select"
                  value={alertRespId}
                  onChange={(e) => setAlertRespId(e.target.value)}
                >
                  <option value="">All Teams / Incident-Wide</option>
                  {responders.map((r) => (
                    <option key={r.profile.id} value={r.profile.id}>
                      {r.profile.callsign} — {r.profile.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <input
              className="input"
              placeholder="Alert title (e.g., Immediate Floor 1 Evacuation)"
              value={alertTitle}
              onChange={(e) => setAlertTitle(e.target.value)}
              required
            />
            <input
              className="input"
              placeholder="Details / action required..."
              value={alertMsg}
              onChange={(e) => setAlertMsg(e.target.value)}
            />
            <button type="submit" className="btn btn-danger">
              Dispatch Alert
            </button>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <CheckCircle2 size={16} color="#10b981" /> Alert Queue ({persisted.alerts.length})
            </h3>
          </div>
          <div className="scroll-list" style={{ maxHeight: 480 }}>
            {persisted.alerts.length === 0 ? (
              <div style={{ color: 'var(--text-muted)' }}>No alerts generated yet.</div>
            ) : (
              persisted.alerts.map((alert) => (
                <div
                  key={alert.id}
                  style={{
                    padding: 11,
                    borderRadius: 8,
                    background: 'var(--bg-panel)',
                    border: '1px solid var(--border-subtle)',
                    opacity: alert.status === 'resolved' ? 0.6 : 1,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <AlertSeverityPill severity={alert.severity} status={alert.status} />
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {new Date(alert.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <div style={{ fontWeight: 600, marginTop: 5 }}>{alert.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {alert.message}
                  </div>
                  {alert.acknowledgedBy && (
                    <div style={{ fontSize: 11, color: '#7dd3fc', marginTop: 4 }}>
                      Acknowledged by {alert.acknowledgedBy} at{' '}
                      {new Date(alert.acknowledgedAt!).toLocaleTimeString()}
                    </div>
                  )}
                  {alert.resolutionNote && (
                    <div style={{ fontSize: 11, color: '#6ee7b7', marginTop: 2 }}>
                      Resolution: {alert.resolutionNote}
                    </div>
                  )}

                  {alert.status !== 'resolved' && (
                    <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
                      {alert.status === 'active' && (
                        <button
                          className="btn btn-sm"
                          onClick={() => ackAlert(alert.id)}
                        >
                          Acknowledge
                        </button>
                      )}
                      <input
                        className="input"
                        style={{ padding: '4px 8px', fontSize: 11.5 }}
                        placeholder="Resolution note..."
                        value={resolutionNotes[alert.id] ?? ''}
                        onChange={(e) =>
                          setResolutionNotes((prev) => ({
                            ...prev,
                            [alert.id]: e.target.value,
                          }))
                        }
                      />
                      <button
                        className="btn btn-sm btn-success"
                        onClick={() =>
                          resolveAlertById(alert.id, resolutionNotes[alert.id] ?? '')
                        }
                      >
                        Resolve
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
