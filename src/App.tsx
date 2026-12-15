import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  FileText,
  Flame,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import { IncidentsPage } from '@/pages/IncidentsPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { RespondersPage } from '@/pages/RespondersPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { Tactical3DRoutingPage } from '@/pages/Tactical3DRoutingPage';
import { RescueStoreProvider, useRescueStore } from '@/state/useRescueStore';

type NavTab = 'overview' | 'responders' | 'tactical' | 'incidents' | 'reports' | 'settings';

function AppShell() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const { loaded, persisted, activeIncident, connection, setDataSourceMode } = useRescueStore();

  if (!loaded) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#070b11',
          color: '#cbd5e1',
        }}
      >
        Loading Rescue-Chain Local Command Workspace...
      </div>
    );
  }

  const openAlertCount = persisted.alerts.filter((a) => a.status !== 'resolved').length;
  const criticalAlertCount = persisted.alerts.filter(
    (a) => a.status !== 'resolved' && a.severity === 'critical',
  ).length;

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Command Overview', icon: <LayoutDashboard size={16} /> },
    { id: 'responders', label: 'Responders & Health', icon: <Users size={16} /> },
    { id: 'tactical', label: '3D Tactical & Routing', icon: <Box size={16} /> },
    {
      id: 'incidents',
      label: 'Incidents & Alerts',
      icon: <AlertTriangle size={16} />,
      badge: openAlertCount,
    },
    { id: 'reports', label: 'Notes & Reports', icon: <FileText size={16} /> },
    { id: 'settings', label: 'Pi LAN & Settings', icon: <Settings size={16} /> },
  ];

  const linkPillClass =
    connection.status === 'connected'
      ? 'pill-green'
      : connection.status === 'simulator'
        ? 'pill-blue'
        : connection.status === 'degraded'
          ? 'pill-amber'
          : 'pill-red';

  const linkLabel =
    connection.status === 'simulator'
      ? 'SIMULATOR MODE (LOCAL)'
      : connection.status === 'connected'
        ? `PI LAN CONNECTED (${connection.latencyMs ?? 0}ms)`
        : connection.status === 'degraded'
          ? 'PI LAN DEGRADED'
          : 'PI BACKEND OFFLINE (CACHED)';

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Flame size={18} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14, letterSpacing: '0.02em' }}>
              RESCUE-CHAIN COMMAND
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {activeIncident
                ? `${activeIncident.code}: ${activeIncident.title}`
                : 'No Active Incident Selected'}
            </div>
          </div>
        </div>

        <div className="topbar-meta">
          <span className="pill pill-green">
            <ShieldCheck size={12} /> 100% OFFLINE CAPABLE
          </span>
          <span className={`pill ${linkPillClass}`}>
            <Activity size={12} /> {linkLabel}
          </span>
          {criticalAlertCount > 0 && (
            <button
              className="btn btn-sm btn-danger"
              onClick={() => setActiveTab('incidents')}
            >
              <AlertTriangle size={13} /> {criticalAlertCount} CRITICAL ALERT
              {criticalAlertCount > 1 ? 'S' : ''}
            </button>
          )}
        </div>
      </header>

      {/* Left Sidebar */}
      <aside className="sidebar">
        <nav className="nav-list">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                {item.icon}
                {item.label}
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="pill pill-red" style={{ padding: '1px 7px' }}>
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: 12,
            fontSize: 11,
            color: 'var(--text-muted)',
          }}
        >
          <div style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
            {persisted.commanderName}
          </div>
          <div style={{ marginTop: 4 }}>Desktop Command Console</div>
          <div style={{ marginTop: 2 }}>Building: BLD-SECTOR-7</div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        {connection.mode === 'raspberry_pi' && connection.status === 'offline' && (
          <div className="banner-error">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <WifiOff size={18} />
              <div>
                <strong>Raspberry Pi Local Backend Unavailable</strong>
                <div style={{ fontSize: 12 }}>
                  {connection.errorMessage ??
                    'Unable to reach local Pi server. Cached responder data, incident tracking, notes, and offline routing remain available.'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-sm" onClick={() => setActiveTab('settings')}>
                Pi Settings
              </button>
              <button
                className="btn btn-sm btn-primary"
                onClick={() => setDataSourceMode('simulator')}
              >
                Switch to Local Simulator
              </button>
            </div>
          </div>
        )}

        {connection.mode === 'raspberry_pi' && connection.status === 'degraded' && (
          <div className="banner-warn">
            <div>
              <strong>Partial Local Backend Connectivity:</strong> {connection.errorMessage}
            </div>
          </div>
        )}

        {activeTab === 'overview' && <OverviewPage onNavigate={(t) => setActiveTab(t as NavTab)} />}
        {activeTab === 'responders' && <RespondersPage />}
        {activeTab === 'tactical' && <Tactical3DRoutingPage />}
        {activeTab === 'incidents' && <IncidentsPage />}
        {activeTab === 'reports' && <ReportsPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
}

export function App() {
  return (
    <RescueStoreProvider>
      <AppShell />
    </RescueStoreProvider>
  );
}
export default App;
