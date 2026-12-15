import type { AlertSeverity, AlertStatus, ResponderOperationalStatus } from '@/contracts/incidents';
import type { RouteClassification } from '@/contracts/routing';

export function ResponderStatusPill({ status }: { status: ResponderOperationalStatus }) {
  const map: Record<ResponderOperationalStatus, { cls: string; label: string }> = {
    nominal: { cls: 'pill-green', label: 'NOMINAL' },
    warning: { cls: 'pill-amber', label: 'WARNING' },
    critical: { cls: 'pill-red', label: 'CRITICAL' },
    signal_lost: { cls: 'pill-slate', label: 'SIGNAL LOST' },
    standby: { cls: 'pill-slate', label: 'STANDBY' },
  };
  const item = map[status];
  return <span className={`pill ${item.cls}`}>{item.label}</span>;
}

export function AlertSeverityPill({
  severity,
  status,
}: {
  severity: AlertSeverity;
  status?: AlertStatus;
}) {
  const cls =
    severity === 'critical'
      ? 'pill-red'
      : severity === 'warning'
        ? 'pill-amber'
        : 'pill-blue';
  return (
    <span className={`pill ${cls}`}>
      {severity.toUpperCase()}
      {status ? ` · ${status.toUpperCase()}` : ''}
    </span>
  );
}

export function RouteClassificationBadge({
  classification,
}: {
  classification: RouteClassification;
}) {
  if (classification === 'verified_safe') {
    return <span className="pill pill-green">VERIFIED SAFE ROUTE</span>;
  }
  return <span className="pill pill-amber">SUGGESTED ROUTE (HAZARD COST)</span>;
}

export function VitalsSparkline({
  values,
  color = '#38bdf8',
  height = 36,
}: {
  values: number[];
  color?: string;
  height?: number;
}) {
  if (values.length < 2) {
    return (
      <div
        className="mono"
        style={{ height, display: 'flex', alignItems: 'center', color: '#64748b', fontSize: 11 }}
      >
        Collecting samples...
      </div>
    );
  }
  const width = 180;
  const min = Math.min(...values) - 2;
  const max = Math.max(...values) + 2;
  const span = Math.max(1, max - min);
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - ((v - min) / span) * (height - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}
