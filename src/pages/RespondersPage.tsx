import { useState } from 'react';
import { Plus, Radio, UserCheck, WifiOff, AlertOctagon } from 'lucide-react';
import { ResponderStatusPill, VitalsSparkline } from '@/components/StatusPill';
import { formatLocationSummary } from '@/modules/location/positionTracker';
import { useRescueStore } from '@/state/useRescueStore';

export function RespondersPage() {
  const {
    building,
    persisted,
    responders,
    selectedResponderId,
    setSelectedResponderId,
    addResponder,
    updateResponder,
    toggleResponderActive,
    simInjectDistress,
    simInjectSignalLoss,
    simInjectUwbUnavailable,
    getSimFaults,
  } = useRescueStore();

  const [name, setName] = useState('');
  const [callsign, setCallsign] = useState('');
  const [role, setRole] = useState('Search & Rescue');
  const [squad, setSquad] = useState('Squad Alpha');
  const [deviceId, setDeviceId] = useState('WEARABLE-04');
  const [uwbTagId, setUwbTagId] = useState('UWB-TAG-04');
  const [notes, setNotes] = useState('');

  const selected = responders.find((r) => r.profile.id === selectedResponderId) ?? responders[0];
  const faultFlags = selected ? getSimFaults(selected.profile.id) : null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !callsign.trim() || !deviceId.trim()) return;
    addResponder({ name, callsign, role, squad, deviceId, uwbTagId, notes });
    setName('');
    setCallsign('');
    setNotes('');
  };

  return (
    <div className="grid-tactical">
      {/* Left: Responders Roster & Telemetry */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <UserCheck size={16} color="#38bdf8" /> Firefighter Profiles & Device Assignments
            </h3>
            <span className="pill pill-blue">{responders.length} Registered</span>
          </div>

          <table className="table">
            <thead>
              <tr>
                <th>Callsign / Name</th>
                <th>LoRa Wearable</th>
                <th>UWB Tag</th>
                <th>Location</th>
                <th>Vitals</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {responders.map((r) => {
                const t = r.latestTelemetry;
                const isSel = selected?.profile.id === r.profile.id;
                return (
                  <tr
                    key={r.profile.id}
                    onClick={() => setSelectedResponderId(r.profile.id)}
                    style={{
                      cursor: 'pointer',
                      background: isSel ? 'rgba(56,189,248,0.08)' : undefined,
                    }}
                  >
                    <td>
                      <strong>{r.profile.callsign}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        {r.profile.name} · {r.profile.squad}
                      </div>
                    </td>
                    <td className="mono">{r.profile.deviceId}</td>
                    <td className="mono">{r.profile.uwbTagId}</td>
                    <td style={{ fontSize: 11.5 }}>{formatLocationSummary(r.position, building)}</td>
                    <td className="mono" style={{ fontSize: 11.5 }}>
                      {t ? `${t.vitals.heartRateBpm ?? '--'} BPM · ${t.vitals.spo2Pct ?? '--'}%` : '--'}
                    </td>
                    <td>
                      <ResponderStatusPill status={r.status} />
                    </td>
                    <td>
                      <button
                        className="btn btn-sm"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          toggleResponderActive(r.profile.id);
                        }}
                      >
                        {r.profile.active ? 'Set Standby' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Selected Responder Deep Telemetry */}
        {selected && (
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Radio size={16} color="#10b981" /> Telemetry Inspector — {selected.profile.callsign}
              </h3>
              <ResponderStatusPill status={selected.status} />
            </div>

            <div className="grid-2">
              <div className="card" style={{ background: 'var(--bg-panel)' }}>
                <div className="field-label">Heart Rate Trend (BPM)</div>
                <VitalsSparkline
                  values={selected.telemetryHistory
                    .map((p) => p.vitals.heartRateBpm)
                    .filter((v): v is number => v !== null)}
                  color="#ef4444"
                />
              </div>
              <div className="card" style={{ background: 'var(--bg-panel)' }}>
                <div className="field-label">SpO₂ Trend (%)</div>
                <VitalsSparkline
                  values={selected.telemetryHistory
                    .map((p) => p.vitals.spo2Pct)
                    .filter((v): v is number => v !== null)}
                  color="#38bdf8"
                />
              </div>
            </div>

            <div className="vitals-row" style={{ marginTop: 12 }}>
              <div className="vital-box">
                <div className="vital-label">Steps / Dist</div>
                <div className="vital-val" style={{ fontSize: 12 }}>
                  {selected.latestTelemetry?.kinematics.stepCount ?? '--'} /{' '}
                  {selected.latestTelemetry?.kinematics.distanceMeters ?? '--'}m
                </div>
              </div>
              <div className="vital-box">
                <div className="vital-label">Accel G</div>
                <div className="vital-val">
                  {selected.latestTelemetry?.kinematics.accelG.toFixed(2) ?? '--'}G
                </div>
              </div>
              <div className="vital-box">
                <div className="vital-label">LoRa Seq #</div>
                <div className="vital-val">{selected.latestTelemetry?.sequence ?? '--'}</div>
              </div>
              <div className="vital-box">
                <div className="vital-label">Packet Loss</div>
                <div className="vital-val">
                  {selected.latestTelemetry?.radio.packetLossPct.toFixed(1) ?? '--'}%
                </div>
              </div>
              <div className="vital-box">
                <div className="vital-label">Last Packet Age</div>
                <div className="vital-val">
                  {selected.lastPacketAgeSec !== null
                    ? `${selected.lastPacketAgeSec.toFixed(1)}s`
                    : 'Never'}
                </div>
              </div>
            </div>

            {/* Device Reassignment */}
            <div className="form-grid" style={{ marginTop: 14 }}>
              <div>
                <label className="field-label">Assigned LoRa Wearable ID</label>
                <input
                  className="input mono"
                  value={selected.profile.deviceId}
                  onChange={(e) =>
                    updateResponder(selected.profile.id, {
                      deviceId: e.target.value.toUpperCase(),
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Assigned UWB Tag ID</label>
                <input
                  className="input mono"
                  value={selected.profile.uwbTagId}
                  onChange={(e) =>
                    updateResponder(selected.profile.id, {
                      uwbTagId: e.target.value.toUpperCase(),
                    })
                  }
                />
              </div>
            </div>

            {/* Simulator Fault Injection Controls */}
            {persisted.dataSourceMode === 'simulator' && faultFlags && (
              <div
                style={{
                  marginTop: 14,
                  paddingTop: 12,
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginRight: 6 }}>
                  Simulator Fault Testing:
                </span>
                <button
                  className={`btn btn-sm ${faultFlags.distress ? 'btn-danger' : ''}`}
                  onClick={() => simInjectDistress(selected.profile.id, !faultFlags.distress)}
                >
                  <AlertOctagon size={13} />
                  {faultFlags.distress ? 'Clear Fall/Distress' : 'Simulate Fall & High Heat'}
                </button>
                <button
                  className={`btn btn-sm ${faultFlags.signalLost ? 'btn-danger' : ''}`}
                  onClick={() => simInjectSignalLoss(selected.profile.id, !faultFlags.signalLost)}
                >
                  <WifiOff size={13} />
                  {faultFlags.signalLost ? 'Restore LoRa Signal' : 'Simulate LoRa Signal Loss'}
                </button>
                <button
                  className={`btn btn-sm ${faultFlags.uwbUnavailable ? 'btn-danger' : ''}`}
                  onClick={() =>
                    simInjectUwbUnavailable(selected.profile.id, !faultFlags.uwbUnavailable)
                  }
                >
                  {faultFlags.uwbUnavailable
                    ? 'Restore UWB Position'
                    : 'Simulate UWB Unavailable'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Add Responder Form */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Plus size={16} color="#10b981" /> Register Responder
          </h3>
        </div>
        <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <label className="field-label">Full Name</label>
            <input
              className="input"
              placeholder="e.g. Sgt. Jordan Blake"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="form-grid">
            <div>
              <label className="field-label">Callsign</label>
              <input
                className="input mono"
                placeholder="BRAVO-2"
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label">Squad</label>
              <input
                className="input"
                value={squad}
                onChange={(e) => setSquad(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="field-label">Role</label>
            <input
              className="input"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            />
          </div>
          <div className="form-grid">
            <div>
              <label className="field-label">LoRa Device ID</label>
              <input
                className="input mono"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label">UWB Tag ID</label>
              <input
                className="input mono"
                value={uwbTagId}
                onChange={(e) => setUwbTagId(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <label className="field-label">Profile Notes</label>
            <textarea
              className="textarea"
              rows={3}
              placeholder="Equipment, air cylinder capacity, medical notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            <Plus size={14} /> Add Responder Profile
          </button>
        </form>
      </div>
    </div>
  );
}
