import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import buildingData from '@/assets/building-default.json';
import type { Visualization3DProps } from '@/contracts/visualization3d';
import type { ResponderOperationalStatus } from '@/contracts/incidents';

const GRAPH_NODES = buildingData.graph.nodes;

const STATUS_COLOR: Record<ResponderOperationalStatus, number> = {
  nominal: 0x22c55e,
  warning: 0xf59e0b,
  critical: 0xef4444,
  signal_lost: 0x94a3b8,
  standby: 0x64748b,
};

const HAZARD_COLOR: Record<string, number> = {
  low: 0xfacc15,
  medium: 0xf97316,
  high: 0xef4444,
  blocked: 0xdc2626,
};

export function BuiltinBuilding3DView({
  building,
  responders,
  positions,
  hazards,
  primaryRoute,
  alternativeRoute,
  selectedResponderId,
  selectedFloorId,
  showAnchors,
}: Visualization3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const sceneDataRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    dynamicGroup: THREE.Group;
    buildingGroup: THREE.Group;
  } | null>(null);

  // Initialize Three.js scene once (100% local, zero external textures)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d14);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 250);
    camera.position.set(18, 28, 38);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(18, 1.8, 12);
    controls.update();

    const ambient = new THREE.AmbientLight(0xdbeafe, 0.85);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(28, 42, 22);
    scene.add(dirLight);

    const grid = new THREE.GridHelper(60, 30, 0x1e293b, 0x111827);
    grid.position.set(18, -0.05, 12);
    scene.add(grid);

    const buildingGroup = new THREE.Group();
    const dynamicGroup = new THREE.Group();
    scene.add(buildingGroup);
    scene.add(dynamicGroup);

    sceneDataRef.current = {
      scene,
      camera,
      renderer,
      controls,
      dynamicGroup,
      buildingGroup,
    };

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const observer = new ResizeObserver(() => {
      if (!container || !sceneDataRef.current) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      sceneDataRef.current.camera.aspect = w / h;
      sceneDataRef.current.camera.updateProjectionMatrix();
      sceneDataRef.current.renderer.setSize(w, h);
    });
    observer.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      sceneDataRef.current = null;
    };
  }, []);

  // Rebuild static building geometry when building or floor filter changes
  useEffect(() => {
    const ctx = sceneDataRef.current;
    if (!ctx) return;

    const { buildingGroup } = ctx;
    buildingGroup.clear();

    const floors =
      selectedFloorId === 'all'
        ? building.floors
        : building.floors.filter((f) => f.id === selectedFloorId);

    for (const floor of floors) {
      const yBase = floor.elevationMeters;

      // Floor slab
      const slabGeo = new THREE.BoxGeometry(floor.widthMeters, 0.12, floor.depthMeters);
      const slabMat = new THREE.MeshStandardMaterial({
        color: 0x111827,
        transparent: true,
        opacity: 0.78,
      });
      const slab = new THREE.Mesh(slabGeo, slabMat);
      slab.position.set(floor.widthMeters / 2, yBase - 0.06, floor.depthMeters / 2);
      buildingGroup.add(slab);

      // Floor border
      const edges = new THREE.EdgesGeometry(slabGeo);
      const border = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0x334155 }),
      );
      border.position.copy(slab.position);
      buildingGroup.add(border);

      // Rooms
      for (const room of floor.rooms) {
        const roomGeo = new THREE.BoxGeometry(room.size.width, 1.4, room.size.depth);
        const roomColor =
          room.kind === 'exit'
            ? 0x065f46
            : room.kind === 'stairwell'
              ? 0x1d4ed8
              : 0x1e293b;
        const roomMat = new THREE.MeshStandardMaterial({
          color: roomColor,
          transparent: true,
          opacity: 0.35,
        });
        const roomMesh = new THREE.Mesh(roomGeo, roomMat);
        roomMesh.position.set(room.center.x, yBase + 0.7, room.center.z);
        buildingGroup.add(roomMesh);

        const roomWire = new THREE.LineSegments(
          new THREE.EdgesGeometry(roomGeo),
          new THREE.LineBasicMaterial({
            color: room.kind === 'exit' ? 0x10b981 : room.kind === 'stairwell' ? 0x60a5fa : 0x475569,
          }),
        );
        roomWire.position.copy(roomMesh.position);
        buildingGroup.add(roomWire);
      }

      // Corridors
      for (const cor of floor.corridors) {
        const dx = cor.end.x - cor.start.x;
        const dz = cor.end.z - cor.start.z;
        const len = Math.sqrt(dx * dx + dz * dz);
        const corGeo = new THREE.BoxGeometry(len, 0.05, cor.widthMeters);
        const corMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          transparent: true,
          opacity: 0.65,
        });
        const corMesh = new THREE.Mesh(corGeo, corMat);
        corMesh.position.set(
          (cor.start.x + cor.end.x) / 2,
          yBase + 0.03,
          (cor.start.z + cor.end.z) / 2,
        );
        corMesh.rotation.y = -Math.atan2(dz, dx);
        buildingGroup.add(corMesh);
      }

      // Anchors
      if (showAnchors) {
        for (const anchor of floor.anchors) {
          const ancGeo = new THREE.OctahedronGeometry(0.32, 0);
          const ancMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.6,
          });
          const ancMesh = new THREE.Mesh(ancGeo, ancMat);
          ancMesh.position.set(anchor.x, anchor.y, anchor.z);
          buildingGroup.add(ancMesh);
        }
      }
    }
  }, [building, selectedFloorId, showAnchors]);

  // Update dynamic markers: responders, hazards, and routes
  useEffect(() => {
    const ctx = sceneDataRef.current;
    if (!ctx) return;

    const { dynamicGroup } = ctx;
    dynamicGroup.clear();

    const visibleFloor = (floorId: string) =>
      selectedFloorId === 'all' || selectedFloorId === floorId;

    // Responders
    for (const r of responders) {
      const pos = positions[r.profile.id] ?? r.position;
      if (!pos || !visibleFloor(pos.floorId)) continue;

      const isSelected = r.profile.id === selectedResponderId;
      const color = STATUS_COLOR[r.status] ?? 0x22c55e;
      const isStaleOrUnavail = pos.status !== 'live';

      // Body marker
      const markerGeo = new THREE.CylinderGeometry(0.45, 0.55, 1.65, 16);
      const markerMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: isSelected ? 0.65 : 0.25,
        transparent: isStaleOrUnavail,
        opacity: isStaleOrUnavail ? 0.5 : 0.95,
      });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.set(pos.x, pos.y + 0.85, pos.z);
      dynamicGroup.add(marker);

      // Uncertainty ring
      const ringGeo = new THREE.RingGeometry(
        Math.max(0.5, pos.uncertaintyMeters),
        Math.max(0.6, pos.uncertaintyMeters + 0.18),
        32,
      );
      const ringMat = new THREE.MeshBasicMaterial({
        color: isSelected ? 0x38bdf8 : color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isSelected ? 0.9 : 0.45,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, pos.y + 0.08, pos.z);
      dynamicGroup.add(ring);
    }

    // Hazards
    for (const h of hazards) {
      if (!h.active || !visibleFloor(h.floorId)) continue;
      const floor = building.floors.find((f) => f.id === h.floorId);
      const room = floor?.rooms.find((r) => r.id === h.nodeId || r.entryNodeId === h.nodeId);
      const graphNode = GRAPH_NODES.find((n) => n.id === h.nodeId);
      const hx = room ? room.center.x : graphNode ? graphNode.x : 14;
      const hz = room ? room.center.z : graphNode ? graphNode.z : 12;
      const hy = graphNode ? graphNode.y : floor ? floor.elevationMeters : 0;

      // Also inspect graph-like coordinates by matching room or fallback center
      const color = HAZARD_COLOR[h.severity] ?? 0xf97316;
      const coneGeo = new THREE.ConeGeometry(1.1, 1.8, 12);
      const coneMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.72,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(hx, hy + 0.95, hz);
      dynamicGroup.add(cone);
    }

    // Helper to draw route polyline
    const drawRoute = (route: typeof primaryRoute, color: number, yOffset: number) => {
      if (!route || route.waypoints.length < 2) return;
      const pts = route.waypoints
        .filter((w) => visibleFloor(w.floorId))
        .map((w) => new THREE.Vector3(w.x, w.y + yOffset, w.z));
      if (pts.length < 2) return;

      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05);
      const tubeGeo = new THREE.TubeGeometry(curve, pts.length * 8, 0.16, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.55,
      });
      dynamicGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
    };

    if (alternativeRoute) {
      drawRoute(alternativeRoute, 0x94a3b8, 0.22);
    }
    if (primaryRoute) {
      const routeColor =
        primaryRoute.classification === 'verified_safe' ? 0x10b981 : 0xf59e0b;
      drawRoute(primaryRoute, routeColor, 0.35);
    }
  }, [
    building,
    responders,
    positions,
    hazards,
    primaryRoute,
    alternativeRoute,
    selectedResponderId,
    selectedFloorId,
  ]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full min-h-[400px] rounded-lg overflow-hidden border border-slate-800 bg-[#090d14]"
    />
  );
}
