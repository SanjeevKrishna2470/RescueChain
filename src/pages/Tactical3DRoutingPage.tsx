import { useState } from 'react';
import { Box, Compass, Flame, Navigation, Plus, Trash2 } from 'lucide-react';
import { FloorPlan2D } from '@/components/FloorPlan2D';
import { RouteClassificationBadge } from '@/components/StatusPill';
import type { HazardSeverity, HazardType } from '@/contracts/routing';
import { formatLocationSummary } from '@/modules/location/positionTracker';
import { getRoutingEngine } from '@/modules/routing/registry';
import { getVisualization3DModule } from '@/modules/visualization3d/registry';
import { useRescueStore } from '@/state/useRescueStore';

export function Tactical3DRoutingPage() {
  const {
    building,
    graph,
    persisted,
    responders,
    selectedResponderId,
    setSelectedResponderId,
    selectedFloorId,
    setSelectedFloorId,
    routeTargetNodeId,
    setRouteTargetNodeId,
    routeOutput,
    addHazard,
    toggleHazardActive,
    deleteHazard,
  } = useRescueStore();

  const [showAnchors, setShowAnchors] = useState(true);
  const [hazNodeId, setHazNodeId] = useState('J-F1-C');
  const [hazEdgeId, setHazEdgeId] = useState('');
  const [hazType, setHazType] = useState<HazardType>('fire');
  const [hazSeverity, setHazSeverity] = useState<HazardSeverity>('blocked');
  const [hazDesc, setHazDesc] = useState('');

  const vizModule = getVisualization3DModule();
  const Viz3D = vizModule.Component;
  const routingEngine = getRoutingEngine();
  const active2DFloor = selectedFloorId === 'all' ? building.floors[0].id : selectedFloorId;

  const selectedResp = responders.find((r) => r.profile.id === selectedResponderId);

  const handleAddHazard = (e: React.FormEvent) => {
    e.preventDefault();
    const node = graph.nodes.find((n) => n.id === hazNodeId);
    addHazard({
      floorId: node?.floorId ?? 'F1',
      nodeId: hazNodeId,
      edgeId: hazEdgeId || null,
      type: hazType,
      severity: hazSeverity,
      description: hazDesc,
    });
    setHazDesc('');
  };

  return (
    <div className="grid-tactical">
      {/* Left: 3D Visualization + 2D Floor Plan */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap' }}>
            <div>
              <h3 className="card-title">
                <Box size={16} color="#38bdf8" /> 3D Indoor Situational Awareness — {building.name}
              </h3>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                Module: {vizModule.displayName} (v{vizModule.version})
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="select"
                style={{ width: 170 }}
                value={selectedFloorId}
                onChange={(e) => setSelectedFloorId(e.target.value)}
              >
                <option value="all">All Floors (3D Stack)</option>
                {building.floors.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <button
                className={`btn btn-sm ${showAnchors ? 'btn-primary' : ''}`}
                onClick={() => setShowAnchors((v) => !v)}
              >
                UWB Anchors: {showAnchors ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          <div style={{ height: 390 }}>
            <Viz3D
              building={building}
              responders={responders}
              positions={persisted.lastPositionsByResponder}
              hazards={persisted.hazards}
              primaryRoute={routeOutput.primary}
              alternativeRoute={routeOutput.alternative}
              selectedResponderId={selectedResponderId}
              selectedFloorId={selectedFloorId}
              showAnchors={showAnchors}
              showLabels={true}
              onSelectResponder={setSelectedResponderId}
            />
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 10,
              fontSize: 11,
              color: 'var(--text-secondary)',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <span>Drag to orbit · Scroll to zoom · Right-drag to pan</span>
            <span>
              Green Route = Verified Safe · Amber Route = Suggested (Hazard Cost) · Gray =
              Alternative
            </span>
          </div>
        </div>

        {/* 2D Floor Plan Companion */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Compass size={16} color="#10b981" /> 2D Shared Floor Plan ({active2DFloor})
            </h3>
            {selectedResp && (
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                {selectedResp.profile.callsign}: {formatLocationSummary(selectedResp.position, building)}
                {selectedResp.position
                  ? ` [${selectedResp.position.source.toUpperCase()} · ${selectedResp.position.status.toUpperCase()} · ±${selectedResp.position.uncertaintyMeters}m]`
                  : ' [UNAVAILABLE]'}
              </span>
            )}
          </div>
          <div style={{ height: 280 }}>
            <FloorPlan2D
              building={building}
              graph={graph}
              floorId={active2DFloor}
              responders={responders}
              positions={persisted.lastPositionsByResponder}
              hazards={persisted.hazards}
              primaryRoute={routeOutput.primary}
              alternativeRoute={routeOutput.alternative}
              selectedResponderId={selectedResponderId}
              onSelectResponder={setSelectedResponderId}
            />
          </div>
        </div>
      </div>

      {/* Right: Hazard-Aware Routing Controls + Hazard Manager */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Navigation size={16} color="#10b981" /> Hazard-Aware Routing
            </h3>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10 }}>
            Engine: {routingEngine.displayName}
          </div>

          <div className="form-grid">
            <div>
              <label className="field-label">Origin Responder</label>
              <select
                className="select"
                value={selectedResponderId ?? ''}
                onChange={(e) => setSelectedResponderId(e.target.value)}
              >
                {responders.map((r) => (
                  <option key={r.profile.id} value={r.profile.id}>
                    {r.profile.callsign} — {r.profile.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Destination Node / Exit</label>
              <select
                className="select"
                value={routeTargetNodeId}
                onChange={(e) => setRouteTargetNodeId(e.target.value)}
              >
                {graph.nodes
                  .filter((n) => n.kind !== 'corridor_junction')
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.floorId} · {n.label}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div
            style={{
              marginTop: 12,
              padding: 12,
              borderRadius: 8,
              background: 'var(--bg-panel)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {routeOutput.primary ? (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <RouteClassificationBadge
                    classification={routeOutput.primary.classification}
                  />
                  <span className="mono" style={{ fontSize: 12 }}>
                    {routeOutput.primary.totalDistanceMeters}m (cost{' '}
                    {routeOutput.primary.totalCost})
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  {routeOutput.primary.classificationReason}
                </div>
                <div className="mono" style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.6 }}>
                  {routeOutput.primary.waypoints.map((w) => w.nodeId).join(' → ')}
                </div>
                {routeOutput.primary.blockedEdgesAvoided.length > 0 && (
                  <div style={{ fontSize: 11, color: '#fca5a5', marginTop: 6 }}>
                    Blocked corridors avoided:{' '}
                    {routeOutput.primary.blockedEdgesAvoided.join(', ')}
                  </div>
                )}
                {routeOutput.alternative && (
                  <div
                    style={{
                      marginTop: 10,
                      paddingTop: 8,
                      borderTop: '1px solid var(--border-subtle)',
                      fontSize: 11.5,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <strong>Alternative Route ({routeOutput.alternative.classification}):</strong>{' '}
                    {routeOutput.alternative.totalDistanceMeters}m ·{' '}
                    <span className="mono">
                      {routeOutput.alternative.waypoints.map((w) => w.nodeId).join(' → ')}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div style={{ color: '#fca5a5', fontSize: 12.5 }}>
                {routeOutput.unreachableReason ?? 'Unable to compute route.'}
              </div>
            )}
          </div>
        </div>

        {/* Hazard Injection & Management */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Flame size={16} color="#f97316" /> Building Hazards ({persisted.hazards.length})
            </h3>
          </div>

          <form
            onSubmit={handleAddHazard}
            style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}
          >
            <div className="form-grid">
              <div>
                <label className="field-label">Room / Junction Node</label>
                <select
                  className="select"
                  value={hazNodeId}
                  onChange={(e) => setHazNodeId(e.target.value)}
                >
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.floorId} · {n.id} ({n.label})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Specific Corridor Edge (Optional)</label>
                <select
                  className="select"
                  value={hazEdgeId}
                  onChange={(e) => setHazEdgeId(e.target.value)}
                >
                  <option value="">Entire Node / Junction</option>
                  {graph.edges.map((edge) => (
                    <option key={edge.id} value={edge.id}>
                      {edge.id} ({edge.from} ↔ {edge.to})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid">
              <div>
                <label className="field-label">Hazard Type</label>
                <select
                  className="select"
                  value={hazType}
                  onChange={(e) => setHazType(e.target.value as HazardType)}
                >
                  <option value="fire">Fire</option>
                  <option value="smoke">Dense Smoke</option>
                  <option value="high_heat">Extreme Heat</option>
                  <option value="structural_collapse">Structural Collapse</option>
                  <option value="gas_leak">Gas Leak</option>
                  <option value="blocked">Blocked Passage</option>
                </select>
              </div>
              <div>
                <label className="field-label">Severity</label>
                <select
                  className="select"
                  value={hazSeverity}
                  onChange={(e) => setHazSeverity(e.target.value as HazardSeverity)}
                >
                  <option value="low">Low (Penalty)</option>
                  <option value="medium">Medium (High Penalty)</option>
                  <option value="high">High (Avoid if Possible)</option>
                  <option value="blocked">Blocked (Impassable)</option>
                </select>
              </div>
            </div>

            <input
              className="input"
              placeholder="Hazard description (e.g., Flashover blocking F1 main corridor)"
              value={hazDesc}
              onChange={(e) => setHazDesc(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={13} /> Introduce Hazard & Recalculate Route
            </button>
          </form>

          <div className="scroll-list" style={{ maxHeight: 240 }}>
            {persisted.hazards.map((h) => (
              <div
                key={h.id}
                style={{
                  padding: 9,
                  borderRadius: 7,
                  background: 'var(--bg-panel)',
                  border: '1px solid var(--border-subtle)',
                  opacity: h.active ? 1 : 0.55,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                  <div>
                    <span
                      className={`pill ${h.severity === 'blocked' || h.severity === 'high' ? 'pill-red' : 'pill-amber'}`}
                    >
                      {h.type.toUpperCase()} · {h.severity.toUpperCase()}
                    </span>{' '}
                    <span className="mono" style={{ fontSize: 11 }}>
                      {h.edgeId ?? h.nodeId}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="btn btn-sm"
                      onClick={() => toggleHazardActive(h.id)}
                    >
                      {h.active ? 'Clear' : 'Reactivate'}
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() => deleteHazard(h.id)}
                      title="Delete hazard"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {h.description}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
