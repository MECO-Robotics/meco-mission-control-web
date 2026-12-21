import { getLocalWorkspaceMode, subscribeLocalWorkspace } from "@/lib/localWorkspace/session";
import type { BootstrapPayload } from "@/types/bootstrap";
import { CadSelection } from "./CadSelection";
import { isDemoRobot, resolveDemoLinks, type DemoAssembly } from "./demoAssembly";
import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";
import type { TopbarAddMenuAction } from "@/features/workspace/shared/ui/WorkspaceTopbarAddMenu";
import { buildTopbarAddMenuActions, makeAddMenuAction } from "@/features/workspace/shared/topbar";
import { TopbarResponsiveSearch } from "@/features/workspace/shared/filters/TopbarResponsiveSearch";
import { CadPartImageAssignment, type CadPartImageTargets } from "./CadPartImageAssignment";
import type { CadAssemblyNode, CadMesh } from "./cadGeometry";
import { CadAssemblyTree } from "./CadAssemblyTree";
import { CadViewCube } from "./CadViewCube";
import type { CadViewOrientation, CadViewPreset } from "./CadPartScene";
import { buildCadPartLabelMappings } from "./cadPartLabelMapping";
import { useCadWebGLSupport } from "./cadWebGLSupport";
import { downloadBundledStep, loadBundledAssemblyHierarchy, loadBundledMainAssembly, loadOptimizedRobotPreview } from "./loadBundledCadFile";
import type { CadStepMappingRecord } from "../model/cadStepTypes";
import type { MechanismRecord, SubsystemRecord } from "@/types/recordsOrganization";
import "./cadPartViewer.css";

const CadPartScene = lazy(() => import("./CadPartScene"));
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p role="alert">3D display is unavailable. Enable WebGL and reload to try again.</p> : this.props.children; }
}

interface ViewerProps extends CadPartImageTargets {
  search?: string;
  demo?: DemoAssembly;
  mappings?: CadStepMappingRecord[];
  mappingPartDefinitions?: CadPartImageTargets["partDefinitions"];
  mappingSubsystems?: SubsystemRecord[];
  mappingMechanisms?: MechanismRecord[];
  onOrbitingChange?: (isOrbiting: boolean) => void;
}

function FileViewer({ file, search = "", demo, mappings = [], mappingPartDefinitions, mappingSubsystems = [], mappingMechanisms = [], onOrbitingChange, ...imageTargets }: ViewerProps & { file: File }) {
  const bundled = Boolean(demo);
  const webglAvailable = useCadWebGLSupport();
  const [geometry, setGeometry] = useState<{ meshes: CadMesh[]; root: CadAssemblyNode } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requested] = useState(() => bundled ? new URLSearchParams(window.location.search).get("occurrence") : null);
  const [selection, setSelectedMeshes] = useState<number[] | null>(null);
  const [isolated, setIsolated] = useState(Boolean(requested));
  const [wireframe, setWireframe] = useState(false);
  const [reset, setReset] = useState(0);
  const [viewRequest, setViewRequest] = useState<{ preset: CadViewPreset; key: number }>({ preset: "iso", key: 0 });
  const [viewOrientation, setViewOrientation] = useState<CadViewOrientation>({ yaw: -Math.PI / 4, pitch: 0.615 });
  const changeView = (preset: CadViewPreset) => {
    if (preset === "iso") setReset((value) => value + 1);
    setViewRequest((current) => ({ preset, key: current.key + 1 }));
  };
  useEffect(() => {
    const controller = new AbortController();
    const optimized = file.name.toLowerCase().endsWith(".glb");
    const loadGeometry = optimized
      ? import("./loadCadGltfGeometry").then(({ loadCadGltfGeometry }) => loadCadGltfGeometry(file, controller.signal))
      : import("./loadCadGeometry").then(({ loadCadGeometry }) => loadCadGeometry(file, controller.signal));
    void loadGeometry.then(async (result) => {
      if (!result.meshes || !result.root) throw new Error("The CAD geometry reader returned no preview meshes.");
      const bundledRoot = optimized && bundled
        ? await loadBundledAssemblyHierarchy(result.meshes)
        : null;
      if (!controller.signal.aborted) setGeometry({ meshes: result.meshes, root: bundledRoot ?? result.root });
    }).catch((cause: Error) => {
      if (!controller.signal.aborted) setError(cause.message);
    });
    return () => controller.abort();
  }, [bundled, file]);
  const meshes = geometry?.meshes ?? null;
  const root = geometry?.root;
  const mappedPartNames = useMemo(
    () => buildCadPartLabelMappings(mappingPartDefinitions ?? imageTargets.partDefinitions ?? [], mappings, mappingSubsystems, mappingMechanisms),
    [imageTargets.partDefinitions, mappingMechanisms, mappingPartDefinitions, mappingSubsystems, mappings],
  );
  const records = demo?.records;
  const links = useMemo(() => records && geometry ? resolveDemoLinks(geometry.root, geometry.meshes.length, records) : undefined, [records, geometry]);
  const initialIndex = !selection && requested && links
    ? Array.from(links).find(([, row]) => row.instance.id === requested)?.[0] : undefined;
  const selectedMeshes = selection ?? (initialIndex === undefined ? [] : [initialIndex]);
  const selected = selectedMeshes.length === 1 ? selectedMeshes[0] : null;
  const link = selected === null ? undefined : links?.get(selected);
  const select = (indices: number[] | number | null) => {
    const next = indices === null ? [] : [...new Set(Array.isArray(indices) ? indices : [indices])];
    setSelectedMeshes(next);
    if (next.length === 0) setIsolated(false);
  };
  return <>
    <p className="cad-viewer-filename">{file.name} · {file.name.toLowerCase().endsWith(".glb") ? "Optimized glTF preview" : "STEP file preview · Dimensions in millimeters"}</p>
    {error && <p role="alert">{error}</p>}
    {!meshes || !root ? error ? null : <p role="status">{file.name.toLowerCase().endsWith(".glb") ? "Loading optimized model…" : "Preparing part geometry…"}</p> : <>
      <div className="cad-viewer-toolbar">
        {bundled && <button type="button" className="secondary-action" onClick={() => {
          setError(null);
          void downloadBundledStep().catch(() => setError("Could not download the original STEP file."));
        }}>Download STEP</button>}
        <button type="button" className="secondary-action" onClick={() => setReset((value) => value + 1)}>Fit view</button>
        <button type="button" className="secondary-action" aria-pressed={wireframe} onClick={() => setWireframe(!wireframe)}>Wireframe</button>
        <button type="button" className="secondary-action" disabled={selectedMeshes.length === 0} aria-pressed={isolated} onClick={() => setIsolated(!isolated)}>Isolate selection</button>
        <button type="button" className="secondary-action" disabled={selectedMeshes.length === 0} onClick={() => select(null)}>Show all</button>
      </div>
      {requested && !selection && !link && <p role="status">This occurrence is no longer linked to the assembly.</p>}
      {link && demo && <CadSelection assembly={demo} link={link} />}
      <div className="cad-viewport-layout">
        <CadAssemblyTree links={links} meshes={meshes} root={root} search={search} selected={selectedMeshes} onSelect={(indices) => select(indices)} mappedPartNames={mappedPartNames} />
        <div className="cad-viewer-canvas" role="group" aria-label={`3D preview of ${file.name}, ${meshes.length} parts`}>
          <SceneBoundary><Suspense fallback={<p role="status">Loading 3D viewer…</p>}>
            <CadPartScene meshes={meshes} selected={selected} selectedMeshes={selectedMeshes} isolated={isolated && selectedMeshes.length > 0} wireframe={wireframe} reset={reset} viewRequest={viewRequest} webglAvailable={webglAvailable} onSelect={(index) => select(index)} onOrbitingChange={onOrbitingChange} onOrientationChange={webglAvailable ? undefined : setViewOrientation} />
          </Suspense></SceneBoundary>
          <CadViewCube orientation={viewOrientation} onView={changeView} showFaces={!webglAvailable} />
        </div>
      </div>
      <CadPartImageAssignment key={String(selected) + ":" + (link?.part.id ?? "")} linkedId={link?.part.id} mesh={selected === null ? null : meshes[selected]} {...imageTargets} />
      <p>Drag to rotate · Scroll to zoom · Right-drag to pan. Select components from the assembly tree or model.</p>
    </>}
  </>;
}

export function EmptyCadViewer({ onOrbitingChange }: { onOrbitingChange?: (isOrbiting: boolean) => void }) {
  const webglAvailable = useCadWebGLSupport();
  return <div className="cad-viewer-canvas" role="img" aria-label="Empty 3D viewer">
    <SceneBoundary><Suspense fallback={null}>
      <CadPartScene meshes={[]} selected={null} isolated={false} wireframe={false} reset={0} webglAvailable={webglAvailable} onSelect={() => {}} onOrbitingChange={onOrbitingChange} />
    </Suspense></SceneBoundary>
  </div>;
}

export function CadPartViewer({ file, ...props }: ViewerProps & { file: File | null }) {
  const [current, setCurrent] = useState({ file, key: 0 });
  if (current.file !== file) setCurrent({ file, key: current.key + 1 });
  return <section className="cad-card cad-part-viewer" aria-label="CAD part viewer">
    {file ? <FileViewer key={current.key} file={file} {...props} /> : <EmptyCadViewer onOrbitingChange={props.onOrbitingChange} />}
  </section>;
}

export function CadFileViewer({
  embeddedInMap = false,
  robotProjects, records, openPart, openTask,
  projectId,
  seasonId,
  onOpenCadWorkspace,
  additionalTopbarActions = [],
  onOrbitingChange,
  ...imageTargets
}: {
  embeddedInMap?: boolean;
  robotProjects: BootstrapPayload["projects"];
  projectId?: string | null;
  seasonId?: string | null;
  onOpenCadWorkspace?: () => void;
  additionalTopbarActions?: TopbarAddMenuAction[];
  onOrbitingChange?: (isOrbiting: boolean) => void;
} & CadPartImageTargets & DemoAssembly) {
  const mode = useSyncExternalStore(subscribeLocalWorkspace, getLocalWorkspaceMode, () => null);
  const bundled = !!mode && (!seasonId || seasonId === "default-season") && isDemoRobot(robotProjects, projectId);
  const remote = embeddedInMap && !mode;
  const [upload, setUpload] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ file: File | null; bundled: boolean }>();
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!bundled && !remote) return;
    let active = true;
    setMessage("Loading optimized robot CAD…");
    const load = bundled ? loadBundledMainAssembly() : loadOptimizedRobotPreview({ projectId, seasonId });
    void load.then(file => {
      if (!active) return;
      setPreview({ file, bundled });
      setMessage("");
    }).catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : String(error));
    });
    return () => { active = false; };
  }, [bundled, remote, projectId, seasonId]);
  const file = upload ?? ((bundled || remote) && preview?.bundled === bundled ? preview.file : null);
  const demo = !upload && bundled && file ? { records, openPart, openTask } : undefined;
  return <div className={`cad-local-viewer${embeddedInMap ? " cad-local-viewer-embedded" : ""}`}>
    {!embeddedInMap ? <TopbarResponsiveSearch ariaLabel="Search CAD parts" onChange={setSearch} placeholder="Search CAD parts…" value={search} /> : null}
    <input
      accept=".step,.stp"
      hidden
      onChange={(event) => setUpload(event.target.files?.[0] ?? null)}
      ref={fileInputRef}
      type="file"
    />
    <WorkspaceTopbarAddMenu
      actions={buildTopbarAddMenuActions(
        makeAddMenuAction("Import STEP file", () => fileInputRef.current?.click()),
        ...additionalTopbarActions,
        ...(onOpenCadWorkspace
          ? [makeAddMenuAction("Open CAD integration", onOpenCadWorkspace)]
          : []),
      )}
      ariaLabel={additionalTopbarActions.length ? "Add or import" : "Import CAD"}
      title={additionalTopbarActions.length ? "Add or import" : "Import CAD"}
      tutorialTarget="import-cad-button"
    />
    {!upload && message && <p role="status">{message}</p>}
    {bundled && upload && <button type="button" className="secondary-action" onClick={() => {
      setUpload(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }}>Return to robot assembly</button>}
    <CadPartViewer file={file} search={search} demo={demo} onOrbitingChange={onOrbitingChange} {...imageTargets} />
  </div>;
}
