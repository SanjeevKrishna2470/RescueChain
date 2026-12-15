import type { BuildingModel, IndoorPosition } from '@/contracts/positioning';
import type { BuildingGraph, HazardReport, RouteResult } from '@/contracts/routing';
import type { ResponderWithState } from '@/contracts/incidents';

interface FloorPlan2DProps {
  building: BuildingModel;
  graph: BuildingGraph;
  floorId: string;
  responders: ResponderWithState[];
  positions: Record<string, IndoorPosition>;
  hazards: HazardReport[];
  primaryRoute: RouteResult | null;
  alternativeRoute: RouteResult | null;
  selectedResponderId: string | null;
  onSelectResponder?: (id: string) => void;
}

export function FloorPlan2D({
  building,
  graph,
  floorId,
  responders,
  positions,
  hazards,
  primaryRoute,
  alternativeRoute,
  selectedResponderId,
  onSelectResponder,
}: FloorPlan2DProps) {
  const floor = building.floors.find((f) => f.id === floorId) ?? building.floors[0];
  if (!floor) return null;

  const pad = 2;
  const vbW = floor.widthMeters + pad * 2;
  const vbH = floor.depthMeters + pad * 2;
  const floorEdges = graph.edges.filter((e) => e.floorId === floor.id);
  const floorNodes = graph.nodes.filter((n) => n.floorId === floor.id);
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  const buildRoutePoints = (route: RouteResult | null) => {
    if (!route) return '';
    return route.waypoints
      .filter((w) => w.floorId === floor.id)
      .map((w) => `${w.x},${w.z}`)
      .join(' ');
  };

  const primaryPts = buildRoutePoints(primaryRoute);
  const altPts = buildRoutePoints(alternativeRoute);

  return (
    <svg
      viewBox={`${-pad} ${-pad} ${vbW} ${vbH}`}
      style={{
        width: '100%',
        height: '100%',
        minHeight: 240,
        background: '#090d14',
        borderRadius: 8,
        border: '1px solid #1e293b',
      }}
    >
      {/* Floor outline */}
      <rect
        x={0}
        y={0}
        width={floor.widthMeters}
        height={floor.depthMeters}
        fill="#0f172a"
        stroke="#334155"
        strokeWidth={0.22}
      />

      {/* Corridors */}
      {floor.corridors.map((c) => (
        <line
          key={c.id}
          x1={c.start.x}
          y1={c.start.z}
          x2={c.end.x}
          y2={c.end.z}
          stroke="#1e293b"
          strokeWidth={c.widthMeters}
          strokeLinecap="round"
        />
      ))}

      {/* Rooms */}
      {floor.rooms.map((room) => {
        const stroke =
          room.kind === 'exit'
            ? '#10b981'
            : room.kind === 'stairwell'
              ? '#60a5fa'
              : '#475569';
        const fill =
          room.kind === 'exit'
            ? 'rgba(16,185,129,0.12)'
            : room.kind === 'stairwell'
              ? 'rgba(59,130,246,0.14)'
              : 'rgba(30,41,59,0.55)';
        return (
          <g key={room.id}>
            <rect
              x={room.center.x - room.size.width / 2}
              y={room.center.z - room.size.depth / 2}
              width={room.size.width}
              height={room.size.depth}
              fill={fill}
              stroke={stroke}
              strokeWidth={0.18}
              rx={0.4}
            />
            <text
              x={room.center.x}
              y={room.center.z}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#cbd5e1"
              fontSize={0.95}
              fontFamily="Inter, sans-serif"
            >
              {room.name}
            </text>
          </g>
        );
      })}

      {/* Graph edges */}
      {floorEdges.map((edge) => {
        const a = nodeMap.get(edge.from);
        const b = nodeMap.get(edge.to);
        if (!a || !b) return null;
        return (
          <line
            key={edge.id}
            x1={a.x}
            y1={a.z}
            x2={b.x}
            y2={b.z}
            stroke="#334155"
            strokeWidth={0.14}
            strokeDasharray="0.4 0.3"
          />
        );
      })}

      {/* Alternative route */}
      {altPts && (
        <polyline
          fill="none"
          stroke="#94a3b8"
          strokeWidth={0.32}
          strokeDasharray="0.6 0.4"
          points={altPts}
        />
      )}

      {/* Primary route */}
      {primaryPts && (
        <polyline
          fill="none"
          stroke={primaryRoute?.classification === 'verified_safe' ? '#10b981' : '#f59e0b'}
          strokeWidth={0.48}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={primaryPts}
        />
      )}

      {/* Graph junctions */}
      {floorNodes.map((n) => (
        <circle key={n.id} cx={n.x} cy={n.z} r={0.28} fill="#475569" />
      ))}

      {/* Active Hazards */}
      {hazards
        .filter((h) => h.active && h.floorId === floor.id)
        .map((h) => {
          const node = nodeMap.get(h.nodeId);
          if (!node) return null;
          const color = h.severity === 'blocked' || h.severity === 'high' ? '#ef4444' : '#f97316';
          return (
            <g key={h.id}>
              <circle cx={node.x} cy={node.z} r={1.1} fill={color} opacity={0.25} />
              <polygon
                points={`${node.x},${node.z - 0.8} ${node.x - 0.7},${node.z + 0.55} ${node.x + 0.7},${node.z + 0.55}`}
                fill={color}
              />
              <text
                x={node.x}
                y={node.z + 1.45}
                textAnchor="middle"
                fill="#fca5a5"
                fontSize={0.8}
                fontWeight="bold"
              >
                {h.type.toUpperCase()}
              </text>
            </g>
          );
        })}

      {/* Responders */}
      {responders.map((r) => {
        const pos = positions[r.profile.id] ?? r.position;
        if (!pos || pos.floorId !== floor.id) return null;
        const isSel = r.profile.id === selectedResponderId;
        const color =
          r.status === 'critical'
            ? '#ef4444'
            : r.status === 'warning'
              ? '#f59e0b'
              : r.status === 'signal_lost'
                ? '#94a3b8'
                : '#22c55e';
        return (
          <g
            key={r.profile.id}
            style={{ cursor: 'pointer' }}
            onClick={() => onSelectResponder?.(r.profile.id)}
          >
            <circle
              cx={pos.x}
              cy={pos.z}
              r={Math.max(0.7, pos.uncertaintyMeters)}
              fill="none"
              stroke={isSel ? '#38bdf8' : color}
              strokeWidth={0.14}
              strokeDasharray={pos.status !== 'live' ? '0.35 0.25' : undefined}
              opacity={0.75}
            />
            <circle
              cx={pos.x}
              cy={pos.z}
              r={0.62}
              fill={color}
              stroke="#0f172a"
              strokeWidth={0.16}
            />
            <text
              x={pos.x}
              y={pos.z - 1.05}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize={0.9}
              fontWeight="bold"
            >
              {r.profile.callsign}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
