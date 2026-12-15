import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import buildingData from '@/assets/building-default.json';
import type {
  AlertSeverity,
  CommanderNote,
  Incident,
  IncidentAlert,
  IncidentStatus,
  NoteCategory,
  PersistedAppState,
  ResponderProfile,
  ResponderWithState,
} from '@/contracts/incidents';
import type { BuildingModel, IndoorPosition } from '@/contracts/positioning';
import type {
  BuildingGraph,
  HazardReport,
  HazardSeverity,
  HazardType,
  RouteCalculationOutput,
} from '@/contracts/routing';
import type {
  BackendConnectionState,
  DataSourceMode,
  PiConnectionConfig,
  TelemetryPacket,
} from '@/contracts/telemetry';
import { RaspberryPiClient } from '@/modules/communication/piClient';
import { LocalTelemetrySimulator } from '@/modules/communication/simulator';
import {
  loadPersistedState,
  resetPersistedState,
  savePersistedState,
} from '@/modules/communication/storageAdapter';
import { evaluateResponderHealth } from '@/modules/health/thresholds';
import {
  acknowledgeAlert,
  createCommanderNote,
  createIncident,
  createManualAlert,
  mergeAlertCandidates,
  resolveAlert,
  transitionIncidentStatus,
  type CreateIncidentInput,
} from '@/modules/incidents/incidentService';
import { findNearestGraphNode } from '@/modules/location/positionTracker';
import {
  buildResponderStates,
  createResponderProfile,
  type CreateResponderInput,
} from '@/modules/responders/responderService';
import { createDefaultState } from '@/contracts/defaultState';
import { getRoutingEngine } from '@/modules/routing/registry';

const BUILDING = buildingData.building as BuildingModel;
const BUILDING_GRAPH = buildingData.graph as BuildingGraph;

interface RescueStoreValue {
  loaded: boolean;
  building: BuildingModel;
  graph: BuildingGraph;
  persisted: PersistedAppState;
  responders: ResponderWithState[];
  activeIncident: Incident | null;
  connection: BackendConnectionState;
  selectedResponderId: string | null;
  selectedFloorId: string | 'all';
  routeTargetNodeId: string;
  routeOutput: RouteCalculationOutput;
  setSelectedResponderId: (id: string | null) => void;
  setSelectedFloorId: (floorId: string | 'all') => void;
  setRouteTargetNodeId: (nodeId: string) => void;
  setDataSourceMode: (mode: DataSourceMode) => void;
  updatePiConfig: (config: PiConnectionConfig) => void;
  testPiConnection: () => Promise<BackendConnectionState>;
  setCommanderName: (name: string) => void;
  addResponder: (input: CreateResponderInput) => void;
  updateResponder: (id: string, patch: Partial<ResponderProfile>) => void;
  toggleResponderActive: (id: string) => void;
  addIncident: (input: CreateIncidentInput) => void;
  updateIncident: (id: string, patch: Partial<Incident>) => void;
  changeIncidentStatus: (id: string, status: IncidentStatus) => void;
  setActiveIncidentId: (id: string | null) => void;
  ackAlert: (alertId: string) => void;
  resolveAlertById: (alertId: string, note: string) => void;
  addManualAlert: (params: {
    responderId: string | null;
    severity: AlertSeverity;
    title: string;
    message: string;
  }) => void;
  addNote: (incidentId: string, category: NoteCategory, body: string) => void;
  addHazard: (params: {
    floorId: string;
    nodeId: string;
    edgeId?: string | null;
    type: HazardType;
    severity: HazardSeverity;
    description: string;
  }) => void;
  toggleHazardActive: (hazardId: string) => void;
  deleteHazard: (hazardId: string) => void;
  simInjectDistress: (responderId: string, active: boolean) => void;
  simInjectSignalLoss: (responderId: string, active: boolean) => void;
  simInjectUwbUnavailable: (responderId: string, active: boolean) => void;
  getSimFaults: (responderId: string) => {
    distress: boolean;
    signalLost: boolean;
    uwbUnavailable: boolean;
  };
  resetWorkspaceData: () => Promise<void>;
}

const RescueStoreContext = createContext<RescueStoreValue | null>(null);

export function RescueStoreProvider({ children }: { children: React.ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [persisted, setPersisted] = useState<PersistedAppState>(() => createDefaultState());
  const [historyByDevice, setHistoryByDevice] = useState<Record<string, TelemetryPacket[]>>({});
  const [selectedResponderId, setSelectedResponderId] = useState<string | null>('RESP-01');
  const [selectedFloorId, setSelectedFloorId] = useState<string | 'all'>('all');
  const [routeTargetNodeId, setRouteTargetNodeId] = useState<string>('R-F1-LOBBY');
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [connection, setConnection] = useState<BackendConnectionState>({
    mode: 'simulator',
    status: 'simulator',
    lastSuccessfulSyncAt: null,
    latencyMs: null,
    errorMessage: null,
  });

  const simulatorRef = useRef(new LocalTelemetrySimulator());
  const piClientRef = useRef(new RaspberryPiClient());
  const persistedRef = useRef(persisted);
  persistedRef.current = persisted;

  // Load persisted offline state on startup
  useEffect(() => {
    let mounted = true;
    void loadPersistedState().then((data) => {
      if (!mounted) return;
      setPersisted(data);
      setSelectedResponderId(data.responders[0]?.id ?? null);
      setConnection({
        mode: data.dataSourceMode,
        status: data.dataSourceMode === 'simulator' ? 'simulator' : 'offline',
        lastSuccessfulSyncAt: null,
        latencyMs: null,
        errorMessage:
          data.dataSourceMode === 'raspberry_pi'
            ? 'Connecting to Raspberry Pi local backend...'
            : null,
      });
      setLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Persist changes locally
  useEffect(() => {
    if (!loaded) return;
    const timer = setTimeout(() => {
      void savePersistedState(persisted);
    }, 300);
    return () => clearTimeout(timer);
  }, [loaded, persisted]);

  const ingestIncomingData = useCallback(
    (packets: TelemetryPacket[], positions: IndoorPosition[]) => {
      const nowMs = Date.now();
      setNowTickMs(nowMs);

      if (packets.length === 0 && positions.length === 0) return;

      setHistoryByDevice((prevHist) => {
        if (packets.length === 0) return prevHist;
        const nextHist = { ...prevHist };
        for (const pkt of packets) {
          const arr = nextHist[pkt.deviceId] ?? [];
          nextHist[pkt.deviceId] = [...arr.slice(-39), pkt];
        }
        return nextHist;
      });

      setPersisted((prev) => {
        const nextTelemetry = { ...prev.lastTelemetryByDevice };
        for (const pkt of packets) {
          nextTelemetry[pkt.deviceId] = pkt;
        }

        const nextPositions = { ...prev.lastPositionsByResponder };
        for (const pos of positions) {
          nextPositions[pos.responderId] = pos;
        }

        // Evaluate threshold/fall/signal alerts
        const allCandidates = prev.responders.flatMap((resp) => {
          const pkt = nextTelemetry[resp.deviceId] ?? null;
          const ageSec = pkt
            ? Math.max(0, (nowMs - new Date(pkt.receivedAt).getTime()) / 1000)
            : null;
          return evaluateResponderHealth(resp, pkt, ageSec).candidates;
        });

        const nextAlerts = mergeAlertCandidates(
          prev.alerts,
          allCandidates,
          prev.activeIncidentId,
        );

        return {
          ...prev,
          lastTelemetryByDevice: nextTelemetry,
          lastPositionsByResponder: nextPositions,
          alerts: nextAlerts,
        };
      });
    },
    [],
  );

  // Telemetry loop (Simulator OR Raspberry Pi LAN)
  useEffect(() => {
    if (!loaded) return;
    const mode = persisted.dataSourceMode;
    const piClient = piClientRef.current;

    if (mode === 'simulator') {
      piClient.disconnectWebSocket();
      setConnection({
        mode: 'simulator',
        status: 'simulator',
        lastSuccessfulSyncAt: new Date().toISOString(),
        latencyMs: 0,
        errorMessage: null,
      });

      const runSimTick = () => {
        const out = simulatorRef.current.step(persistedRef.current.responders);
        ingestIncomingData(out.telemetryPackets, out.positions);
      };

      runSimTick();
      const timer = setInterval(runSimTick, 1500);
      return () => clearInterval(timer);
    }

    // Raspberry Pi Local LAN mode
    piClient.connectWebSocket(
      persisted.piConfig,
      (pkt) => ingestIncomingData([pkt], []),
      (pos) => ingestIncomingData([], [pos]),
      (wsUp, err) => {
        if (wsUp) {
          setConnection((c) => ({
            ...c,
            mode: 'raspberry_pi',
            status: 'connected',
            lastSuccessfulSyncAt: new Date().toISOString(),
            errorMessage: null,
          }));
        } else if (err) {
          setConnection((c) => ({
            ...c,
            errorMessage: err,
          }));
        }
      },
    );

    let cancelled = false;
    const pollPi = async () => {
      const cfg = persistedRef.current.piConfig;
      const result = await piClient.pollLatest(cfg, null);
      if (cancelled) return;

      setConnection((prev) => ({
        ...result.connection,
        lastSuccessfulSyncAt:
          result.connection.lastSuccessfulSyncAt ?? prev.lastSuccessfulSyncAt,
      }));
      ingestIncomingData(result.telemetryPackets, result.positions);
    };

    void pollPi();
    const timer = setInterval(
      () => void pollPi(),
      Math.max(500, persisted.piConfig.pollIntervalMs || 1500),
    );

    return () => {
      cancelled = true;
      clearInterval(timer);
      piClient.disconnectWebSocket();
    };
  }, [loaded, persisted.dataSourceMode, persisted.piConfig, ingestIncomingData]);

  // Age evaluation ticker for signal-loss detection
  useEffect(() => {
    const timer = setInterval(() => {
      const nowMs = Date.now();
      setNowTickMs(nowMs);
      setPersisted((prev) => {
        const candidates = prev.responders.flatMap((resp) => {
          const pkt = prev.lastTelemetryByDevice[resp.deviceId] ?? null;
          const ageSec = pkt
            ? Math.max(0, (nowMs - new Date(pkt.receivedAt).getTime()) / 1000)
            : null;
          return evaluateResponderHealth(resp, pkt, ageSec).candidates;
        });
        const nextAlerts = mergeAlertCandidates(
          prev.alerts,
          candidates,
          prev.activeIncidentId,
        );
        if (nextAlerts === prev.alerts) return prev;
        return { ...prev, alerts: nextAlerts };
      });
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  const responders = useMemo(
    () =>
      buildResponderStates(
        persisted.responders,
        persisted.lastTelemetryByDevice,
        historyByDevice,
        persisted.lastPositionsByResponder,
        nowTickMs,
      ),
    [
      persisted.responders,
      persisted.lastTelemetryByDevice,
      historyByDevice,
      persisted.lastPositionsByResponder,
      nowTickMs,
    ],
  );

  const activeIncident = useMemo(
    () =>
      persisted.incidents.find((i) => i.id === persisted.activeIncidentId) ??
      persisted.incidents[0] ??
      null,
    [persisted.incidents, persisted.activeIncidentId],
  );

  const routeOutput = useMemo<RouteCalculationOutput>(() => {
    const selected = responders.find((r) => r.profile.id === selectedResponderId) ?? responders[0];
    const startNode = selected?.position
      ? findNearestGraphNode(selected.position, BUILDING_GRAPH)
      : BUILDING_GRAPH.nodes[0];
    if (!startNode) {
      return { primary: null, alternative: null, unreachableReason: 'No start node available.' };
    }
    return getRoutingEngine().calculateRoutes({
      graph: BUILDING_GRAPH,
      startNodeId: startNode.id,
      targetNodeId: routeTargetNodeId,
      hazards: persisted.hazards,
      responderId: selected?.profile.id ?? null,
    });
  }, [responders, selectedResponderId, routeTargetNodeId, persisted.hazards]);

  const setDataSourceMode = useCallback((mode: DataSourceMode) => {
    setPersisted((p) => ({ ...p, dataSourceMode: mode }));
  }, []);

  const updatePiConfig = useCallback((piConfig: PiConnectionConfig) => {
    setPersisted((p) => ({ ...p, piConfig }));
  }, []);

  const testPiConnection = useCallback(async () => {
    const res = await piClientRef.current.probeHealth(persistedRef.current.piConfig);
    setConnection(res);
    return res;
  }, []);

  const setCommanderName = useCallback((commanderName: string) => {
    setPersisted((p) => ({ ...p, commanderName }));
  }, []);

  const addResponder = useCallback((input: CreateResponderInput) => {
    const created = createResponderProfile(input);
    setPersisted((p) => ({
      ...p,
      responders: [...p.responders, created],
    }));
    setSelectedResponderId(created.id);
  }, []);

  const updateResponder = useCallback((id: string, patch: Partial<ResponderProfile>) => {
    setPersisted((p) => ({
      ...p,
      responders: p.responders.map((r) =>
        r.id === id ? { ...r, ...patch, updatedAt: new Date().toISOString() } : r,
      ),
    }));
  }, []);

  const toggleResponderActive = useCallback((id: string) => {
    setPersisted((p) => ({
      ...p,
      responders: p.responders.map((r) =>
        r.id === id ? { ...r, active: !r.active, updatedAt: new Date().toISOString() } : r,
      ),
    }));
  }, []);

  const addIncident = useCallback((input: CreateIncidentInput) => {
    setPersisted((p) => {
      const created = createIncident(input, p.incidents.length);
      return {
        ...p,
        incidents: [created, ...p.incidents],
        activeIncidentId: created.id,
      };
    });
  }, []);

  const updateIncident = useCallback((id: string, patch: Partial<Incident>) => {
    setPersisted((p) => ({
      ...p,
      incidents: p.incidents.map((inc) =>
        inc.id === id ? { ...inc, ...patch, updatedAt: new Date().toISOString() } : inc,
      ),
    }));
  }, []);

  const changeIncidentStatus = useCallback((id: string, status: IncidentStatus) => {
    setPersisted((p) => ({
      ...p,
      incidents: p.incidents.map((inc) =>
        inc.id === id ? transitionIncidentStatus(inc, status) : inc,
      ),
    }));
  }, []);

  const setActiveIncidentId = useCallback((id: string | null) => {
    setPersisted((p) => ({ ...p, activeIncidentId: id }));
  }, []);

  const ackAlert = useCallback((alertId: string) => {
    setPersisted((p) => ({
      ...p,
      alerts: p.alerts.map((a) =>
        a.id === alertId ? acknowledgeAlert(a, p.commanderName) : a,
      ),
    }));
  }, []);

  const resolveAlertById = useCallback((alertId: string, note: string) => {
    setPersisted((p) => ({
      ...p,
      alerts: p.alerts.map((a) =>
        a.id === alertId ? resolveAlert(a, p.commanderName, note) : a,
      ),
    }));
  }, []);

  const addManualAlert = useCallback(
    (params: {
      responderId: string | null;
      severity: AlertSeverity;
      title: string;
      message: string;
    }) => {
      setPersisted((p) => {
        const alert: IncidentAlert = createManualAlert({
          incidentId: p.activeIncidentId,
          ...params,
        });
        return { ...p, alerts: [alert, ...p.alerts] };
      });
    },
    [],
  );

  const addNote = useCallback(
    (incidentId: string, category: NoteCategory, body: string) => {
      if (!body.trim()) return;
      setPersisted((p) => {
        const note: CommanderNote = createCommanderNote({
          incidentId,
          author: p.commanderName,
          category,
          body,
        });
        return { ...p, notes: [note, ...p.notes] };
      });
    },
    [],
  );

  const addHazard = useCallback(
    (params: {
      floorId: string;
      nodeId: string;
      edgeId?: string | null;
      type: HazardType;
      severity: HazardSeverity;
      description: string;
    }) => {
      const hazard: HazardReport = {
        id: `HAZ-${Date.now().toString(36).toUpperCase()}`,
        buildingId: BUILDING.id,
        floorId: params.floorId,
        nodeId: params.nodeId,
        edgeId: params.edgeId ?? null,
        type: params.type,
        severity: params.severity,
        description: params.description.trim() || `${params.type} reported at ${params.nodeId}`,
        active: true,
        reportedAt: new Date().toISOString(),
        reportedBy: persistedRef.current.commanderName,
      };
      setPersisted((p) => ({ ...p, hazards: [hazard, ...p.hazards] }));
    },
    [],
  );

  const toggleHazardActive = useCallback((hazardId: string) => {
    setPersisted((p) => ({
      ...p,
      hazards: p.hazards.map((h) => (h.id === hazardId ? { ...h, active: !h.active } : h)),
    }));
  }, []);

  const deleteHazard = useCallback((hazardId: string) => {
    setPersisted((p) => ({
      ...p,
      hazards: p.hazards.filter((h) => h.id !== hazardId),
    }));
  }, []);

  const simInjectDistress = useCallback((responderId: string, active: boolean) => {
    simulatorRef.current.injectDistress(responderId, active);
  }, []);

  const simInjectSignalLoss = useCallback((responderId: string, active: boolean) => {
    simulatorRef.current.injectSignalLoss(responderId, active);
  }, []);

  const simInjectUwbUnavailable = useCallback((responderId: string, active: boolean) => {
    simulatorRef.current.injectUwbUnavailable(responderId, active);
  }, []);

  const getSimFaults = useCallback((responderId: string) => {
    return simulatorRef.current.getFaultFlags(responderId);
  }, []);

  const resetWorkspaceData = useCallback(async () => {
    const fresh = await resetPersistedState();
    setHistoryByDevice({});
    setPersisted(fresh);
    setSelectedResponderId(fresh.responders[0]?.id ?? null);
  }, []);

  const value: RescueStoreValue = {
    loaded,
    building: BUILDING,
    graph: BUILDING_GRAPH,
    persisted,
    responders,
    activeIncident,
    connection,
    selectedResponderId,
    selectedFloorId,
    routeTargetNodeId,
    routeOutput,
    setSelectedResponderId,
    setSelectedFloorId,
    setRouteTargetNodeId,
    setDataSourceMode,
    updatePiConfig,
    testPiConnection,
    setCommanderName,
    addResponder,
    updateResponder,
    toggleResponderActive,
    addIncident,
    updateIncident,
    changeIncidentStatus,
    setActiveIncidentId,
    ackAlert,
    resolveAlertById,
    addManualAlert,
    addNote,
    addHazard,
    toggleHazardActive,
    deleteHazard,
    simInjectDistress,
    simInjectSignalLoss,
    simInjectUwbUnavailable,
    getSimFaults,
    resetWorkspaceData,
  };

  return <RescueStoreContext.Provider value={value}>{children}</RescueStoreContext.Provider>;
}

export function useRescueStore(): RescueStoreValue {
  const ctx = useContext(RescueStoreContext);
  if (!ctx) throw new Error('useRescueStore must be used inside RescueStoreProvider');
  return ctx;
}
