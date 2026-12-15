# Rescue-Chain Cross-Team Integration Contracts

This document defines the interfaces exposed and consumed by **Person A (Desktop Application & Incident Management)** so **Persons B, C, and D** can develop independently and drop in their modules or local backend services without breaking the desktop app.

---

## 1. Person D — Raspberry Pi Local Backend API (LAN)

Person A's `communication` module connects to the Raspberry Pi over the local network (default configurable base URL: `http://rescue-pi.local:8000` or `http://192.168.1.50:8000`) with an optional `Authorization: Bearer <apiToken>` header.

### Expected Endpoints
- `GET /api/v1/health`
  - Returns `200 OK`: `{ "status": "ok", "version": "1.0.0", "uptimeSec": 1204 }`
- `GET /api/v1/telemetry/latest`
  - Returns `200 OK`: `{ "packets": TelemetryPacket[] }`
- `GET /api/v1/positions/latest` *(optional if Pi also aggregates UWB from Person B)*
  - Returns `200 OK`: `{ "positions": IndoorPosition[] }`
- `WS /ws/v1/stream` *(optional real-time stream; Person A automatically falls back to HTTP polling if WS is unavailable)*
  - Emits JSON events: `{ "type": "telemetry", "payload": TelemetryPacket }` or `{ "type": "position", "payload": IndoorPosition }`

### `TelemetryPacket` Schema (`src/contracts/telemetry.ts`)
```json
{
  "deviceId": "WEARABLE-01",
  "sequence": 1042,
  "timestamp": "2026-12-12T10:30:00.000Z",
  "receivedAt": "2026-12-12T10:30:00.120Z",
  "vitals": {
    "heartRateBpm": 118,
    "spo2Pct": 96,
    "skinTempC": 37.8,
    "ambientTempC": 44.2
  },
  "kinematics": {
    "movement": "walking",
    "accelG": 1.12,
    "stepCount": 412,
    "distanceMeters": 310.5
  },
  "power": {
    "batteryPct": 78,
    "voltageV": 3.92
  },
  "radio": {
    "rssiDbm": -84,
    "snrDb": 7.5,
    "packetLossPct": 1.2
  },
  "security": {
    "authenticated": true,
    "replayValid": true
  }
}
```

---

## 2. Person B — UWB Positioning & 3D Indoor Visualization

### Shared Building Coordinate System (`src/assets/building-default.json`)
- **Building ID:** `BLD-SECTOR-7`
- **Units:** Meters (`m`)
- **Axes:** `X` = East (`0..36m`), `Y` = Elevation Up (`F1 = 0m`, `F2 = 3.6m`), `Z` = South (`0..24m`)
- **Floor IDs:** `F1`, `F2`
- **Room & Corridor IDs:** Identical across `BuildingModel` (Person B) and `BuildingGraph` (Person C).

### `IndoorPosition` Schema (`src/contracts/positioning.ts`)
```json
{
  "responderId": "RESP-01",
  "uwbTagId": "UWB-TAG-01",
  "buildingId": "BLD-SECTOR-7",
  "floorId": "F1",
  "roomId": "R-F1-CONTROL",
  "corridorId": null,
  "x": 14.2,
  "y": 0.0,
  "z": 17.5,
  "uncertaintyMeters": 0.65,
  "timestamp": "2026-12-12T10:30:00.000Z",
  "source": "uwb",
  "status": "live"
}
```

### Replacing the Embedded 3D Module (`src/modules/visualization3d/registry.ts`)
Person B's React/Three.js 3D component only needs to implement `Visualization3DProps` from `src/contracts/visualization3d.ts` and register itself in `visualization3d/registry.ts`.

---

## 3. Person C — Hazard-Aware Routing Module

### Replacing the Routing Engine (`src/modules/routing/registry.ts`)
Person C's routing module implements the `RoutingEngine` interface from `src/contracts/routing.ts`:
- Input: `{ graph: BuildingGraph, startNodeId, targetNodeId, hazards: HazardReport[], responderId }`
- Output: `{ primary: RouteResult | null, alternative: RouteResult | null, unreachableReason?: string }`
- `classification` MUST distinguish `'verified_safe'` (hazard-free path) from `'suggested'` (elevated hazard cost or unverified corridor).
