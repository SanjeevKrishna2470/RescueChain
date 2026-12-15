import { useEffect, useState } from 'react';
import { Cpu, HardDrive, RefreshCw, Server, Wifi } from 'lucide-react';
import { getRoutingEngine } from '@/modules/routing/registry';
import { getVisualization3DModule } from '@/modules/visualization3d/registry';
import { useRescueStore } from '@/state/useRescueStore';

export function SettingsPage() {
  const {
    persisted,
    connection,
    setDataSourceMode,
    updatePiConfig,
    testPiConnection,
    setCommanderName,
    resetWorkspaceData,
  } = useRescueStore();

  const [baseUrl, setBaseUrl] = useState(persisted.piConfig.baseUrl);
  const [apiToken, setApiToken] = useState(persisted.piConfig.apiToken);
  const [pollIntervalMs, setPollIntervalMs] = useState(persisted.piConfig.pollIntervalMs);
  const [requestTimeoutMs, setRequestTimeoutMs] = useState(persisted.piConfig.requestTimeoutMs);
  const [useWebSocket, setUseWebSocket] = useState(persisted.piConfig.useWebSocket);
  const [probeMsg, setProbeMsg] = useState<string | null>(null);
  const [appInfo, setAppInfo] = useState<{
    version: string;
    stateFilePath: string;
    offlineEnforced: boolean;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.rescueBridge) {
      void window.rescueBridge.getAppInfo().then((info) => setAppInfo(info));
    }
  }, []);

  const handleSavePiConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updatePiConfig({
      baseUrl,
      apiToken,
      pollIntervalMs: Number(pollIntervalMs) || 1500,
      requestTimeoutMs: Number(requestTimeoutMs) || 2500,
      useWebSocket,
    });
    setProbeMsg('Saved Raspberry Pi LAN configuration locally.');
  };

  const handleProbe = async () => {
    updatePiConfig({
      baseUrl,
      apiToken,
      pollIntervalMs: Number(pollIntervalMs) || 1500,
      requestTimeoutMs: Number(requestTimeoutMs) || 2500,
      useWebSocket,
    });
    setProbeMsg('Probing Raspberry Pi local API...');
    const res = await testPiConnection();
    if (res.status === 'connected') {
      setProbeMsg(`Connected! Latency: ${res.latencyMs ?? 0}ms`);
    } else {
      setProbeMsg(`Unreachable: ${res.errorMessage ?? 'Connection failed'}`);
    }
  };

  const vizMod = getVisualization3DModule();
  const routeMod = getRoutingEngine();

  return (
    <div className="grid-2">
      {/* Left: Raspberry Pi Local Backend & Data Source */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Server size={16} color="#38bdf8" /> Telemetry Data Source & Raspberry Pi LAN
          </h3>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label className="field-label">Active Telemetry Source</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={`btn ${persisted.dataSourceMode === 'simulator' ? 'btn-primary' : ''}`}
              onClick={() => setDataSourceMode('simulator')}
            >
              <Cpu size={14} /> Local Telemetry Simulator (No Hardware)
            </button>
            <button
              className={`btn ${persisted.dataSourceMode === 'raspberry_pi' ? 'btn-primary' : ''}`}
              onClick={() => setDataSourceMode('raspberry_pi')}
            >
              <Wifi size={14} /> Raspberry Pi Local Backend (LAN)
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 6 }}>
            Current status: <strong>{connection.status.toUpperCase()}</strong>
            {connection.errorMessage ? ` — ${connection.errorMessage}` : ''}
          </div>
        </div>

        <form onSubmit={handleSavePiConfig} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <label className="field-label">Raspberry Pi Local Backend URL</label>
            <input
              className="input mono"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="http://rescue-pi.local:8000"
            />
          </div>
          <div>
            <label className="field-label">API Auth Token (Bearer, Optional)</label>
            <input
              className="input mono"
              type="password"
              value={apiToken}
              onChange={(e) => setApiToken(e.target.value)}
              placeholder="Shared Pi LAN token"
            />
          </div>
          <div className="form-grid">
            <div>
              <label className="field-label">Poll Interval (ms)</label>
              <input
                className="input mono"
                type="number"
                min={500}
                value={pollIntervalMs}
                onChange={(e) => setPollIntervalMs(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="field-label">Request Timeout (ms)</label>
              <input
                className="input mono"
                type="number"
                min={500}
                value={requestTimeoutMs}
                onChange={(e) => setRequestTimeoutMs(Number(e.target.value))}
              />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={useWebSocket}
              onChange={(e) => setUseWebSocket(e.target.checked)}
            />
            Enable WebSocket live stream (`WS /ws/v1/stream`) with HTTP polling fallback
          </label>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn btn-primary">
              Save Pi Settings
            </button>
            <button type="button" className="btn" onClick={handleProbe}>
              Test Pi Connection
            </button>
          </div>
          {probeMsg && (
            <div style={{ fontSize: 12, color: '#7dd3fc', marginTop: 4 }}>{probeMsg}</div>
          )}
        </form>
      </div>

      {/* Right: Offline Runtime, Teammate Modules & Reset */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <HardDrive size={16} color="#10b981" /> Offline Architecture & Module Registry
            </h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12.5 }}>
            <div>
              <label className="field-label">Incident Commander Display Name</label>
              <input
                className="input"
                value={persisted.commanderName}
                onChange={(e) => setCommanderName(e.target.value)}
              />
            </div>
            <div className="card" style={{ background: 'var(--bg-panel)' }}>
              <div>
                <strong>Offline Guard:</strong>{' '}
                <span className="pill pill-green">
                  {appInfo?.offlineEnforced ? 'ENFORCED (ZERO INTERNET)' : 'LOCAL ASSETS ONLY'}
                </span>
              </div>
              <div style={{ marginTop: 6, color: 'var(--text-secondary)', fontSize: 11.5 }}>
                Local State File:{' '}
                <span className="mono">{appInfo?.stateFilePath ?? 'Local Browser/Electron Store'}</span>
              </div>
            </div>
            <div className="card" style={{ background: 'var(--bg-panel)' }}>
              <div>
                <strong>3D Indoor Visualization:</strong> {vizMod.displayName}
              </div>
              <div style={{ marginTop: 4 }}>
                <strong>Hazard-Aware Routing:</strong> {routeMod.displayName}
              </div>
              <div style={{ marginTop: 4, color: 'var(--text-muted)', fontSize: 11.5 }}>
                Pluggable subsystem registry — modules can be swapped cleanly via{' '}
                <code>src/modules/*/registry.ts</code>.
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Workspace Maintenance</h3>
          </div>
          <p style={{ color: 'var(--text-secondary)', marginTop: 0 }}>
            Reset locally stored responders, incidents, alerts, notes, and hazards back to initial
            baseline defaults.
          </p>
          <button
            className="btn btn-danger"
            onClick={() => void resetWorkspaceData()}
          >
            <RefreshCw size={14} /> Reset Local Application Data
          </button>
        </div>
      </div>
    </div>
  );
}
