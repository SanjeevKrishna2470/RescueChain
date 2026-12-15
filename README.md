# Rescue-Chain Command — Desktop Application (Person A)

Offline-first desktop command & incident management application for **Rescue-Chain**, built with **Electron + React + TypeScript + Three.js** and packaged with `electron-builder`.

## Key Features Implemented (Person A Scope)
- **100% Offline & LAN-Only Operation:** All UI fonts (`@fontsource/inter`, `@fontsource/jetbrains-mono`), icons (`lucide-react`), Three.js 3D assets, and shared building floor plans are bundled locally. Electron's network guard blocks non-LAN outbound internet requests.
- **Modular Architecture (`src/modules/`):**
  - `communication/` — Raspberry Pi local LAN client (REST + WebSocket + error states), offline JSON storage adapter, and built-in multi-responder Simulator.
  - `responders/` — Firefighter profiles, squad/role metadata, LoRa wearable & UWB tag device assignments.
  - `health/` — Live vitals monitoring (Heart Rate, SpO₂, Skin & Ambient Temp, Movement/Fall state, Battery, LoRa RSSI/SNR/Packet Loss) and automated threshold alert generation.
  - `location/` — Shared building coordinate tracking, freshness/stale detection, and last-known position fallback.
  - `incidents/` — Incident lifecycle (`open`, `active`, `contained`, `resolved`, `closed`), alert acknowledgement & resolution, timestamped commander notes, and offline Markdown/JSON report export.
  - `visualization3d/` — Local Three.js 3D indoor building viewer + integration registry (`registry.ts`) ready for **Person B**.
  - `routing/` — Local A* hazard-aware routing engine + integration registry (`registry.ts`) ready for **Person C**, distinguishing `Verified Safe` vs `Suggested` routes.

## Scripts
```powershell
npm.cmd test        # Run Vitest unit tests
npm.cmd run typecheck
npm.cmd run build   # Build Vite frontend + Electron main/preload
npm.cmd run dev     # Launch Vite + Electron dev mode
npm.cmd run dist    # Build Windows NSIS installer (.exe) into release/
```

## Teammate Integration
See `docs/INTEGRATION_CONTRACTS.md` and `src/contracts/` for exact API and drop-in module contracts for **Persons B, C, and D**.
