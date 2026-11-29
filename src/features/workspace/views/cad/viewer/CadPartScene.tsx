import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Bounds, GizmoHelper, GizmoViewcube, OrbitControls } from "@react-three/drei";
import { Box3, Color, Vector3 } from "three";
import type { CadMesh } from "./cadGeometry";

export type CadViewPreset = "iso" | "front" | "back" | "left" | "right" | "top" | "bottom";
export interface CadViewRequest { preset: CadViewPreset; key: number }
export interface CadViewOrientation { yaw: number; pitch: number }

const presetAngles: Record<CadViewPreset, { yaw: number; pitch: number }> = {
  iso: { yaw: -Math.PI / 4, pitch: 0.615 },
  front: { yaw: -Math.PI / 2, pitch: 0 },
  back: { yaw: Math.PI / 2, pitch: 0 },
  left: { yaw: Math.PI, pitch: 0 },
  right: { yaw: 0, pitch: 0 },
  top: { yaw: -Math.PI / 4, pitch: Math.PI / 2 - 0.001 },
  bottom: { yaw: -Math.PI / 4, pitch: -Math.PI / 2 + 0.001 },
};

function Part({ part, selected, wireframe, onSelect }: {
  part: CadMesh; selected: boolean; wireframe: boolean; onSelect: () => void;
}) {
  const positions = useMemo(() => new Float32Array(part.attributes.position.array), [part]);
  const normals = useMemo(() => part.attributes.normal ? new Float32Array(part.attributes.normal.array) : null, [part]);
  const indices = useMemo(() => new Uint32Array(part.index.array), [part]);
  const color = part.color ? new Color().setRGB(...part.color, "srgb") : "#b8c7d9";
  return (
    <mesh onClick={(event) => { event.stopPropagation(); onSelect(); }}>
      <bufferGeometry onUpdate={(geometry) => { if (!normals) geometry.computeVertexNormals(); }}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        {normals && <bufferAttribute attach="attributes-normal" args={[normals, 3]} />}
        <bufferAttribute attach="index" args={[indices, 1]} />
      </bufferGeometry>
      <meshStandardMaterial color={color} emissive={selected ? "#386fba" : "#000000"} emissiveIntensity={0.45} metalness={0.15} roughness={0.65} wireframe={wireframe} />
    </mesh>
  );
}

function SoftwareCadPreview({ meshes, selected, selectedMeshes, isolated, wireframe, reset, viewRequest, onOrientationChange }: {
  meshes: CadMesh[]; selected: number | null; selectedMeshes: number[]; isolated: boolean; wireframe: boolean; reset: number; viewRequest: CadViewRequest; onOrientationChange?: (orientation: CadViewOrientation) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ yaw: -Math.PI / 4, pitch: 0.55, zoom: 1, panX: 0, panY: 0 });
  const drag = useRef<{ x: number; y: number; mode: "rotate" | "pan" } | null>(null);
  const lastOrientation = useRef("");
  useEffect(() => setView({ yaw: -Math.PI / 4, pitch: 0.55, zoom: 1, panX: 0, panY: 0 }), [reset]);
  useEffect(() => {
    const angle = presetAngles[viewRequest.preset];
    setView((current) => ({ ...current, ...angle }));
  }, [viewRequest]);
  useEffect(() => {
    const key = `${view.yaw.toFixed(3)}:${view.pitch.toFixed(3)}`;
    if (key === lastOrientation.current) return;
    lastOrientation.current = key;
    onOrientationChange?.({ yaw: view.yaw, pitch: view.pitch });
  }, [onOrientationChange, view.pitch, view.yaw]);
  const startDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
    event.preventDefault();
    drag.current = { x: event.clientX, y: event.clientY, mode: event.button === 0 ? "rotate" : "pan" };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x, dy = event.clientY - drag.current.y;
    const { mode } = drag.current;
    drag.current = { ...drag.current, x: event.clientX, y: event.clientY };
    setView((current) => mode === "pan"
      ? { ...current, panX: current.panX + dx, panY: current.panY + dy }
      : { ...current, yaw: current.yaw + dx * 0.01, pitch: Math.max(-1.5, Math.min(1.5, current.pitch + dy * 0.01)) });
  };
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      const visible = meshes.map((mesh, index) => ({ mesh, index })).filter(({ index }) => !isolated || (selectedMeshes.length ? selectedMeshes.includes(index) : selected === index));
      const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const { mesh } of visible) {
        const p = mesh.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          bounds[0] = Math.min(bounds[0], p[i]); bounds[1] = Math.min(bounds[1], p[i + 1]); bounds[2] = Math.min(bounds[2], p[i + 2]);
          bounds[3] = Math.max(bounds[3], p[i]); bounds[4] = Math.max(bounds[4], p[i + 1]); bounds[5] = Math.max(bounds[5], p[i + 2]);
        }
      }
      if (!Number.isFinite(bounds[0])) return;
      const center = [(bounds[0] + bounds[3]) / 2, (bounds[1] + bounds[4]) / 2, (bounds[2] + bounds[5]) / 2];
      const radius = Math.max(Math.hypot(bounds[3] - bounds[0], bounds[4] - bounds[1], bounds[5] - bounds[2]) / 2, 1);
      const scale = Math.min(width, height) * 0.42 * view.zoom / radius;
      const direction = [Math.cos(view.pitch) * Math.cos(view.yaw), Math.cos(view.pitch) * Math.sin(view.yaw), Math.sin(view.pitch)];
      const worldUp = Math.abs(direction[2]) > 0.999 ? [0, 1, 0] : [0, 0, 1];
      const right = [worldUp[1] * direction[2] - worldUp[2] * direction[1], worldUp[2] * direction[0] - worldUp[0] * direction[2], worldUp[0] * direction[1] - worldUp[1] * direction[0]];
      const rightLength = Math.hypot(...right) || 1;
      right.forEach((value, index) => { right[index] = value / rightLength; });
      const up = [direction[1] * right[2] - direction[2] * right[1], direction[2] * right[0] - direction[0] * right[2], direction[0] * right[1] - direction[1] * right[0]];
      const project = (x: number, y: number, z: number) => {
        x -= center[0]; y -= center[1]; z -= center[2];
        return [width / 2 + view.panX + (x * right[0] + y * right[1] + z * right[2]) * scale, height / 2 + view.panY - (x * up[0] + y * up[1] + z * up[2]) * scale, x * direction[0] + y * direction[1] + z * direction[2]];
      };
      const triangles: { points: number[][]; depth: number; color: string }[] = [];
      const count = visible.reduce((sum, { mesh }) => sum + mesh.index.array.length / 3, 0);
      const stride = Math.max(1, Math.ceil(count / 18000));
      let ordinal = 0;
      for (const { mesh, index } of visible) {
        const positions = mesh.attributes.position.array, indices = mesh.index.array;
        const base = mesh.color?.map((channel) => Math.round(channel * 255)) ?? [184, 199, 217];
        for (let i = 0; i + 2 < indices.length; i += 3, ordinal++) {
          if (ordinal % stride) continue;
          const a = project(positions[indices[i] * 3], positions[indices[i] * 3 + 1], positions[indices[i] * 3 + 2]);
          const b = project(positions[indices[i + 1] * 3], positions[indices[i + 1] * 3 + 1], positions[indices[i + 1] * 3 + 2]);
          const c = project(positions[indices[i + 2] * 3], positions[indices[i + 2] * 3 + 1], positions[indices[i + 2] * 3 + 2]);
          const light = Math.max(0.35, Math.min(1, 0.55 + Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (scale * scale * 2)));
          const tint = selectedMeshes.includes(index) || index === selected ? [70, 140, 230] : base;
          triangles.push({ points: [a, b, c], depth: (a[2] + b[2] + c[2]) / 3, color: `rgb(${tint.map((v) => Math.round(v * light)).join(",")})` });
        }
      }
      triangles.sort((a, b) => b.depth - a.depth);
      for (const triangle of triangles) {
        context.beginPath();
        context.moveTo(triangle.points[0][0], triangle.points[0][1]);
        context.lineTo(triangle.points[1][0], triangle.points[1][1]);
        context.lineTo(triangle.points[2][0], triangle.points[2][1]);
        context.closePath();
        context.fillStyle = triangle.color;
        context.fill();
        if (wireframe) { context.strokeStyle = "#687d96"; context.lineWidth = 0.5; context.stroke(); }
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [meshes, selected, selectedMeshes, isolated, wireframe, view]);
  return <canvas ref={canvasRef} aria-label="Software-rendered 3D CAD preview" style={{ display: "block", width: "100%", height: "100%", touchAction: "none" }} onContextMenu={(event) => event.preventDefault()} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }} onWheel={(event) => setView((current) => ({ ...current, zoom: Math.max(0.2, Math.min(8, current.zoom * (event.deltaY < 0 ? 1.1 : 0.9))) }))} />;
}

function StandardView({ request }: { request: CadViewRequest }) {
  const { camera, controls, invalidate } = useThree();
  useEffect(() => {
    const orbit = controls as unknown as { target?: Vector3; update?: () => void } | null;
    if (!orbit?.target || !orbit.update) return;
    const { preset } = request;
    const direction: Record<CadViewPreset, Vector3> = {
      iso: new Vector3(1, -1, 1).normalize(),
      front: new Vector3(0, -1, 0),
      back: new Vector3(0, 1, 0),
      left: new Vector3(-1, 0, 0),
      right: new Vector3(1, 0, 0),
      top: new Vector3(0, 0, 1),
      bottom: new Vector3(0, 0, -1),
    };
    const distance = Math.max(camera.position.distanceTo(orbit.target), 1);
    camera.up.set(0, 0, 1);
    if (preset === "top" || preset === "bottom") camera.up.set(0, 1, 0);
    camera.position.copy(orbit.target).add(direction[preset].multiplyScalar(distance));
    camera.lookAt(orbit.target);
    orbit.update();
    invalidate();
  }, [camera, controls, invalidate, request]);
  return null;
}

function OrbitOrientationReporter({ onOrientationChange }: { onOrientationChange?: (orientation: CadViewOrientation) => void }) {
  const { camera, controls } = useThree();
  useEffect(() => {
    const orbit = controls as unknown as {
      target?: Vector3;
      addEventListener?: (type: string, listener: () => void) => void;
      removeEventListener?: (type: string, listener: () => void) => void;
    } | null;
    if (!orbit?.target || !orbit.addEventListener || !orbit.removeEventListener) return;
    let lastOrientation = "";
    const report = () => {
      const direction = camera.position.clone().sub(orbit.target!).normalize();
      const orientation = { yaw: Math.atan2(direction.y, direction.x), pitch: Math.asin(direction.z) };
      const key = `${orientation.yaw.toFixed(3)}:${orientation.pitch.toFixed(3)}`;
      if (key === lastOrientation) return;
      lastOrientation = key;
      onOrientationChange?.(orientation);
    };
    orbit.addEventListener("change", report);
    report();
    return () => orbit.removeEventListener?.("change", report);
  }, [camera, controls, onOrientationChange]);
  return null;
}

function CadGizmoViewCube() {
  const gl = useThree((state) => state.gl);
  const [colors, setColors] = useState({ face: "#34445a", hover: "#607a9b", text: "#e8eff9", stroke: "#71829a" });
  useEffect(() => {
    const canvasHost = gl.domElement.parentElement;
    if (!canvasHost) return;
    const readTheme = () => {
      const styles = getComputedStyle(canvasHost);
      setColors({
        face: styles.getPropertyValue("--cad-view-cube-front").trim() || "#34445a",
        hover: styles.getPropertyValue("--cad-view-cube-hover").trim() || "#607a9b",
        text: styles.getPropertyValue("--cad-view-cube-text").trim() || "#e8eff9",
        stroke: styles.getPropertyValue("--cad-view-cube-border").trim() || "#71829a",
      });
    };
    readTheme();
    let themeOwner: HTMLElement | null = canvasHost;
    while (themeOwner && !themeOwner.style.getPropertyValue("--cad-view-cube-front")) themeOwner = themeOwner.parentElement;
    if (!themeOwner) return;
    const observer = new MutationObserver(readTheme);
    observer.observe(themeOwner, { attributes: true, attributeFilter: ["style"] });
    return () => observer.disconnect();
  }, [gl]);
  return <GizmoHelper alignment="top-right" margin={[48, 75]}>
    <GizmoViewcube faces={["Right", "Left", "Back", "Front", "Top", "Bottom"]} color={colors.face} hoverColor={colors.hover} textColor={colors.text} strokeColor={colors.stroke} />
  </GizmoHelper>;
}

export default function CadPartScene({ meshes, selected, selectedMeshes = [], isolated, wireframe, reset, viewRequest = { preset: "iso", key: 0 }, onSelect, onOrbitingChange, onOrientationChange, webglAvailable = true }: {
  meshes: CadMesh[]; selected: number | null; selectedMeshes?: number[]; isolated: boolean; wireframe: boolean; reset: number; viewRequest?: CadViewRequest;
  onSelect: (index: number | null) => void;
  onOrbitingChange?: (isOrbiting: boolean) => void;
  onOrientationChange?: (orientation: CadViewOrientation) => void;
  webglAvailable?: boolean;
}) {
  const camera = useMemo(() => {
    const box = new Box3();
    const vertex = new Vector3();
    for (const part of meshes) {
      const values = part.attributes.position.array;
      for (let i = 0; i < values.length; i += 3) box.expandByPoint(vertex.fromArray(values, i));
    }
    const center = box.getCenter(new Vector3());
    const distance = Math.max(box.getSize(new Vector3()).length(), 1) * 2;
    return { position: center.add(new Vector3(1, -1, 1).normalize().multiplyScalar(distance)), up: new Vector3(0, 0, 1) };
  }, [meshes]);
  if (!webglAvailable) return <SoftwareCadPreview meshes={meshes} selected={selected} selectedMeshes={selectedMeshes} isolated={isolated} wireframe={wireframe} reset={reset} viewRequest={viewRequest} onOrientationChange={onOrientationChange} />;
  return (
    <Canvas frameloop="demand" dpr={[1, 2]} camera={camera}
      gl={{ alpha: true, powerPreference: "default", failIfMajorPerformanceCaveat: false }}
      onPointerMissed={() => onSelect(null)}>
      <ambientLight intensity={1.4} />
      <directionalLight position={[1, -2, 3]} intensity={2.5} />
      <directionalLight position={[-2, 1, -1]} intensity={1} />
      <Bounds key={`${reset}-${isolated}-${isolated ? selectedMeshes.join(",") || selected : "all"}`} fit clip observe margin={1.6} maxDuration={0}>
        <group>
          {meshes.map((part, index) => (!isolated || (selectedMeshes.length ? selectedMeshes.includes(index) : selected === index)) && (
            <Part key={index} part={part} selected={selectedMeshes.includes(index) || selected === index} wireframe={wireframe} onSelect={() => onSelect(index)} />
          ))}
        </group>
      </Bounds>
      <StandardView request={viewRequest} />
      <OrbitControls
        makeDefault
        enableDamping={false}
        onStart={() => onOrbitingChange?.(true)}
        onEnd={() => onOrbitingChange?.(false)}
      />
      {onOrientationChange ? <OrbitOrientationReporter onOrientationChange={onOrientationChange} /> : null}
      <CadGizmoViewCube />
    </Canvas>
  );
}
