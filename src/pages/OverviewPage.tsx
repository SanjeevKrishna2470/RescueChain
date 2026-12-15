import { Activity, AlertTriangle, Flame, MapPin, Radio, ShieldAlert } from 'lucide-react';
import { AlertSeverityPill, ResponderStatusPill } from '@/components/StatusPill';
import { formatLocationSummary } from '@/modules/location/positionTracker';
import { getVisualization3DModule } from '@/modules/visualization3d/registry';
import { useRescueStore } from '@/state/useRescueStore';

export function OverviewPage({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const {
    building,
    persisted,
    responders,
    activeIncident,
    selectedResponderId,
    setSelectedResponderId,
    routeOutput,
    ackAlert,
    resolveAlertById,
  } = useRescueStore();

  const activeAlerts = persisted.alerts.filter((a) => a.status !== 'resolved');
  const criticalCount = activeAlerts.filter((a) => a.severity === 'critical').length;
  const activeResponders = responders.filter((r) => r.profile.active);
  const activeHazards = persisted.hazards.filter((h) => h.active);

  const Viz3D = getVisualization3DModule().Component;

  return (
    <div>
      {/* Top KPI Cards */}
      <div className="grid-cards">
        <div className="card">
          <div className="card-header">
            <span className="card-title">
              <Activity size={16} color="#38bdf8" /> Active Responders
            </span>
          </div>
          <div className="kpi-value">{activeResponders.length}</div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
            {responders.filter((r) => r.status === 'nominal').length} nominal ·{' '}
            {responders.filter((r) => r.status === 'critical' || r.status === 'signal_lost').length}{' '}
            requiring attention
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">
              <AlertTriangle size={16} color={criticalCount > 0 ? '#ef4444' : '#f59e0b'} /> Open
              Alerts
            </span>
          </div>
          <div className="kpi-value" style={{ color: criticalCount > 0 ? '#fca5a5' : undefined }}>
            {activeAlerts.length}
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
            {criticalCount} critical · {activeAlerts.filter((a) => a.status === 'active').length}{' '}
            unacknowledged
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">
              <Flame size={16} color="#f97316" /> Building Hazards
            </span>
          </div>
          <div className="kpi-value">{activeHazards.length}</div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
            {activeHazards.filter((h) => h.severity === 'blocked').length} blocked corridors
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">
              <ShieldAlert size={16} color="#10b981" /> Active Incident
            </span>
          </div>
          <div style={{ fontWeight: 700, fontSize: 15, margin: '4px 0' }}>
            {activeIncident ? `${activeIncident.code} · ${activeIncident.status.toUpperCase()}` : 'None'}
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
            {activeIncident?.title ?? 'Create an incident to track operations.'}
          </div>
        </div>
      </div>

      {/* Responders Strip + 3D Preview */}
      <div className="grid-tactical">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Radio size={16} color="#38bdf8" /> Live Responder Telemetry
            </h3>
            <button className="btn btn-sm" onClick={() => onNavigate('responders')}>
              Manage Responders
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {responders.map((r) => {
              const t = r.latestTelemetry;
              const isSelected = r.profile.id === selectedResponderId;
              return (
                <div
                  key={r.profile.id}
                  onClick={() => setSelectedResponderId(r.profile.id)}
                  style={{
                    border: `1px solid ${isSelected ? '#38bdf8' : 'var(--border-subtle)'}`,
                    borderRadius: 8,
                    padding: 12,
                    background: isSelected ? 'rgba(56,189,248,0.06)' : 'var(--bg-panel)',
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: 14 }}>{r.profile.callsign}</strong>{' '}
                      <span style={{ color: 'var(--text-secondary)' }}>
                        — {r.profile.name} ({r.profile.role})
                      </span>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        <MapPin size={11} style={{ verticalAlign: 'middle' }} />{' '}
                        {formatLocationSummary(r.position, building)} · Device{' '}
                        <span className="mono">{r.profile.deviceId}</span>
                      </div>
                    </div>
                    <ResponderStatusPill status={r.status} />
                  </div>

                  <div className="vitals-row">
                    <div className="vital-box">
                      <div className="vital-label">Heart Rate</div>
                      <div className="vital-val">
                        {t?.vitals.heartRateBpm ?? '--'} <span style={{ fontSize: 10 }}>BPM</span>
                      </div>
                    </div>
                    <div className="vital-box">
                      <div className="vital-label">SpO₂</div>
                      <div className="vital-val">{t?.vitals.spo2Pct ?? '--'}%</div>
                    </div>
                    <div className="vital-box">
                      <div className="vital-label">Skin / Amb</div>
                      <div className="vital-val">
                        {t?.vitals.skinTempC?.toFixed(1) ?? '--'}° /{' '}
                        {t?.vitals.ambientTempC?.toFixed(0) ?? '--'}°
                      </div>
                    </div>
                    <div className="vital-box">
                      <div className="vital-label">Movement</div>
                      <div className="vital-val" style={{ fontSize: 11.5 }}>
                        {t?.kinematics.movement.replace('_', ' ').toUpperCase() ?? 'UNKNOWN'}
                      </div>
                    </div>
                    <div className="vital-box">
                      <div className="vital-label">Battery / RSSI</div>
                      <div className="vital-val" style={{ fontSize: 12 }}>
                        {t?.power.batteryPct ?? '--'}% · {t?.radio.rssiDbm ?? '--'}dBm
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right column: 3D Preview + Active Alerts */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">3D Indoor Snapshot ({building.name})</h3>
              <button className="btn btn-sm btn-primary" onClick={() => onNavigate('tactical')}>
                Open Full 3D & Routing
              </button>
            </div>
            <div style={{ height: 250 }}>
              <Viz3D
                building={building}
                responders={responders}
                positions={persisted.lastPositionsByResponder}
                hazards={persisted.hazards}
                primaryRoute={routeOutput.primary}
                alternativeRoute={routeOutput.alternative}
                selectedResponderId={selectedResponderId}
                selectedFloorId="all"
                showAnchors={true}
                showLabels={true}
                onSelectResponder={setSelectedResponderId}
              />
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Active Alerts Feed</h3>
              <button className="btn btn-sm" onClick={() => onNavigate('incidents')}>
                All Alerts
              </button>
            </div>
            <div className="scroll-list" style={{ maxHeight: 240 }}>
              {activeAlerts.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', padding: '12px 0' }}>
                  No active alerts. All monitored thresholds nominal.
                </div>
              ) : (
                activeAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    style={{
                      padding: 10,
                      borderRadius: 7,
                      background: 'var(--bg-panel)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginBottom: 4,
                      }}
                    >
                      <AlertSeverityPill severity={alert.severity} status={alert.status} />
                      <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {new Date(alert.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 12.5 }}>{alert.title}</div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 11.5, marginTop: 2 }}>
                      {alert.message}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                      {alert.status === 'active' && (
                        <button
                          className="btn btn-sm"
                          onClick={() => ackAlert(alert.id)}
                        >
                          Acknowledge
                        </button>
                      )}
                      <button
                        className="btn btn-sm btn-success"
                        onClick={() => resolveAlertById(alert.id, 'Cleared from command overview')}
                      >
                        Resolve
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
