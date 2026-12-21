import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import { WORKSPACE_PANEL_CLASS } from "@/features/workspace/shared/model/workspaceTypes";
import type { SubsystemLayoutFields } from "@/lib/appUtils/subsystemLayout";
import type { NavigationTarget } from "@/lib/workspaceNavigation";
import { buildSingleAddMenuAction, makeAddMenuAction } from "@/features/workspace/shared/topbar";

import { CadFileViewer } from "../cad/viewer/CadPartViewer";
import { BatteryFleetDialog } from "./BatteryFleetDialog";
import { RobotConfigurationToolbar } from "./RobotConfigurationToolbar";
import { RobotMapCanvas } from "./RobotMapCanvas";
import { buildAutoArrangedLayouts, buildUnplacedLayout } from "./robotMapLayout";
import { buildRobotSubsystems, filterRobotSubsystems } from "./robotMapViewModel";
import { SubsystemDetailPanel } from "./SubsystemDetailPanel";
import { WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";

interface RobotMapViewProps {
  onUnauthorized: () => void;
  openTask: (task: BootstrapPayload["tasks"][number]) => void;
  seasonId: string | null;
  bootstrap: BootstrapPayload;
  availableRobotProjects?: BootstrapPayload["projects"];
  onCreateRobot?: () => void;
  onEditSelectedRobot?: () => void;
  onSelectProject?: (projectId: string | null) => void;
  selectedProjectId?: string | null;
  handleDeleteMechanism: (mechanismId: string) => Promise<void>;
  openCreateMechanismModal: (subsystemId?: string) => void;
  openCreatePartInstanceModal: (mechanism: BootstrapPayload["mechanisms"][number]) => void;
  openCreateSubsystemModal: () => void;
  onOpenCadWorkspace?: () => void;
  openEditMechanismModal: (mechanism: BootstrapPayload["mechanisms"][number]) => void;
  openEditPartInstanceModal: (partInstance: BootstrapPayload["partInstances"][number]) => void;
  openEditSubsystemModal: (subsystem: BootstrapPayload["subsystems"][number]) => void;
  onOpenDrilldownTarget?: (target: NavigationTarget) => void;
  removePartInstanceFromMechanism: (partInstanceId: string) => Promise<boolean>;
  onSavePartImage?: (partId: string, revision: string, imageUrl: string) => Promise<void>;
  saveSubsystemLayout: (
    subsystemId: string,
    layout: SubsystemLayoutFields,
  ) => Promise<boolean>;
  updateSubsystemConfiguration: (
    subsystemId: string,
    patch: Partial<
      Pick<
        BootstrapPayload["subsystems"][number],
        "name" | "description" | "layoutX" | "layoutY" | "layoutZone" | "layoutView" | "sortOrder"
      >
    >,
  ) => Promise<boolean>;
}

export function RobotMapView({
  onUnauthorized,
  openTask,
  seasonId,
  bootstrap,
  availableRobotProjects,
  onCreateRobot,
  onEditSelectedRobot,
  onSelectProject,
  selectedProjectId = null,
  handleDeleteMechanism,
  openCreateMechanismModal,
  openCreatePartInstanceModal,
  openCreateSubsystemModal,
  onOpenCadWorkspace,
  openEditMechanismModal,
  openEditPartInstanceModal,
  openEditSubsystemModal,
  onOpenDrilldownTarget,
  removePartInstanceFromMechanism,
  onSavePartImage,
  saveSubsystemLayout,
  updateSubsystemConfiguration,
}: RobotMapViewProps) {
  const [batteryProject, setBatteryProject] = useState<string>();
  const fleetProject = availableRobotProjects?.find(project => project.id === selectedProjectId)?.id ?? (availableRobotProjects?.length === 1 ? availableRobotProjects[0].id : undefined);
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState("layout");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [selectedSubsystemId, setSelectedSubsystemId] = useState<string | null>(null);
  const [layoutDraftBySubsystemId, setLayoutDraftBySubsystemId] = useState<
    Record<string, SubsystemLayoutFields>
  >({});
  const [isLayoutEditEnabled, setIsLayoutEditEnabled] = useState(false);
  const layoutPersistVersionBySubsystemIdRef = useRef<Record<string, number>>({});

  const robotProjectIds = useMemo(
    () => availableRobotProjects === undefined
      ? undefined
      : new Set(availableRobotProjects
        .filter(({ id }) => selectedProjectId === null || selectedProjectId === id)
        .map(({ id }) => id)),
    [availableRobotProjects, selectedProjectId],
  );
  const robotSubsystems = useMemo(
    () => robotProjectIds ? bootstrap.subsystems.filter(({ projectId }) => robotProjectIds.has(projectId)) : bootstrap.subsystems,
    [bootstrap.subsystems, robotProjectIds],
  );
  const cadWorkspaceKey = selectedProjectId ?? `all:${(availableRobotProjects ?? bootstrap.projects).map(({ id }) => id).join(":")}`;
  const subsystemModels = useMemo(
    () => buildRobotSubsystems(bootstrap, robotProjectIds),
    [bootstrap, robotProjectIds],
  );

  const subsystems = useMemo(
    () =>
      filterRobotSubsystems(subsystemModels, search).sort((a, b) => {
        const direction = sortDirection === "asc" ? 1 : -1;
        const value = sortField === "name" ? a.name.localeCompare(b.name) : sortField === "mechanisms" ? a.mechanismCount - b.mechanismCount : sortField === "parts" ? a.partCount - b.partCount : (a.layout.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.layout.sortOrder ?? Number.MAX_SAFE_INTEGER);
        return value * direction;
      }).map((subsystem) => ({
        ...subsystem,
        layout: layoutDraftBySubsystemId[subsystem.id] ?? subsystem.layout,
      })),
    [layoutDraftBySubsystemId, search, sortDirection, sortField, subsystemModels],
  );
  useEffect(() => {
    if (subsystems.length === 0) {
      setSelectedSubsystemId(null);
      return;
    }

    if (!selectedSubsystemId || !subsystems.some((subsystem) => subsystem.id === selectedSubsystemId)) {
      setSelectedSubsystemId(subsystems[0].id);
    }
  }, [selectedSubsystemId, subsystems]);

  const selectedSubsystem = useMemo(
    () =>
      selectedSubsystemId
        ? subsystems.find((subsystem) => subsystem.id === selectedSubsystemId) ?? subsystems[0] ?? null
        : subsystems[0] ?? null,
    [selectedSubsystemId, subsystems],
  );

  const applyLayoutDraft = useCallback((subsystemId: string, layout: SubsystemLayoutFields) => {
    setLayoutDraftBySubsystemId((current) => ({
      ...current,
      [subsystemId]: layout,
    }));
  }, []);
  const toggleLayoutEdit = useCallback(() => {
    setIsLayoutEditEnabled((current) => !current);
  }, []);

  const persistLayouts = async (
    nextLayouts: Record<string, SubsystemLayoutFields>,
  ) => {
    const requestVersionBySubsystemId = Object.fromEntries(
      Object.keys(nextLayouts).map((subsystemId) => {
        const nextVersion = (layoutPersistVersionBySubsystemIdRef.current[subsystemId] ?? 0) + 1;
        layoutPersistVersionBySubsystemIdRef.current[subsystemId] = nextVersion;
        return [subsystemId, nextVersion] as const;
      }),
    );

    const saveResults = await Promise.all(
      Object.entries(nextLayouts).map(async ([subsystemId, layout]) => ({
        subsystemId,
        didPersist: await saveSubsystemLayout(subsystemId, layout).catch(() => false),
        requestVersion: requestVersionBySubsystemId[subsystemId] ?? 0,
      })),
    );

    setLayoutDraftBySubsystemId((current) => {
      const next = { ...current };
      saveResults.forEach(({ subsystemId, requestVersion }) => {
        if (layoutPersistVersionBySubsystemIdRef.current[subsystemId] === requestVersion && current[subsystemId] === nextLayouts[subsystemId]) {
          // The save owner updates bootstrap; completed drafts no longer shadow it.
          delete next[subsystemId];
        }
      });
      return next;
    });
  };

  const handleLayoutDrop = async (subsystemId: string, layout: SubsystemLayoutFields) => {
    applyLayoutDraft(subsystemId, layout);
    await persistLayouts(
      { [subsystemId]: layout },
    );
  };

  const handleAutoArrange = async () => {
    const visibleSubsystemIds = new Set(subsystems.map((subsystem) => subsystem.id));
    const autoLayouts = buildAutoArrangedLayouts(
      robotSubsystems.map((subsystem) => {
        const draftLayout = layoutDraftBySubsystemId[subsystem.id];
        return {
          id: subsystem.id,
          layoutX: draftLayout?.layoutX ?? subsystem.layoutX,
          layoutY: draftLayout?.layoutY ?? subsystem.layoutY,
          layoutView: draftLayout?.layoutView ?? subsystem.layoutView,
          layoutZone: draftLayout?.layoutZone ?? subsystem.layoutZone,
          sortOrder: draftLayout?.sortOrder ?? subsystem.sortOrder,
        };
      }),
      visibleSubsystemIds,
    );
    setLayoutDraftBySubsystemId((current) => ({ ...current, ...autoLayouts }));

    await persistLayouts(autoLayouts);
  };

  const handleResetLayout = async () => {
    const resetLayouts = Object.fromEntries(
      robotSubsystems.map((subsystem, index) => [subsystem.id, buildUnplacedLayout(index)] as const),
    );
    setLayoutDraftBySubsystemId((current) => ({ ...current, ...resetLayouts }));

    await persistLayouts(resetLayouts);
  };

  return (
    <section className={`panel dense-panel robot-config-shell ${WORKSPACE_PANEL_CLASS}`}>
      {batteryProject && batteryProject === fleetProject && <BatteryFleetDialog key={batteryProject} projectId={batteryProject} onClose={() => setBatteryProject(undefined)} onUnauthorized={onUnauthorized} />}
      <RobotConfigurationToolbar
        onBatteryFleet={fleetProject ? () => setBatteryProject(fleetProject) : undefined}
        availableRobotProjects={availableRobotProjects ?? []}
        onEditSelectedRobot={onEditSelectedRobot}
        onSelectProject={onSelectProject}
        onSearchChange={setSearch}
        onSortDirectionChange={setSortDirection}
        onSortFieldChange={setSortField}
        search={search}
        selectedProjectId={selectedProjectId}
        sortDirection={sortDirection}
        sortField={sortField}
      />

      <div className={`robot-config-main robot-config-main-map${selectedSubsystem ? "" : " is-empty"}`}>
        {availableRobotProjects?.length === 0 ? (
          <>
            <p className="empty-state">No robot projects are available in this season.</p>
            {onCreateRobot ? (
              <WorkspaceTopbarAddMenu
                actions={buildSingleAddMenuAction({ label: "Add robot", onSelect: onCreateRobot })}
                ariaLabel="Add robot"
                title="Add robot"
              />
            ) : null}
          </>
        ) : (
          <RobotMapCanvas
            cadViewer={(onOrbitingChange) => (
              <CadFileViewer
                embeddedInMap
                seasonId={seasonId}
                robotProjects={availableRobotProjects ?? []}
                records={bootstrap}
                openPart={openEditPartInstanceModal}
                openTask={openTask}
                key={cadWorkspaceKey}
                additionalTopbarActions={[
                  makeAddMenuAction("Add subsystem", openCreateSubsystemModal),
                  ...(onCreateRobot ? [makeAddMenuAction("Add robot", onCreateRobot)] : []),
                ]}
                projectId={selectedProjectId ?? (availableRobotProjects?.length === 1 ? availableRobotProjects[0].id : null)}
                onOrbitingChange={onOrbitingChange}
                onOpenCadWorkspace={onOpenCadWorkspace}
                partDefinitions={bootstrap.partDefinitions}
                onSavePartImage={onSavePartImage}
              />
            )}
            isLayoutEditEnabled={isLayoutEditEnabled}
            onAutoArrange={handleAutoArrange}
            onDraftLayoutChange={applyLayoutDraft}
            onLayoutDrop={handleLayoutDrop}
            onResetLayout={handleResetLayout}
            onSelectSubsystem={setSelectedSubsystemId}
            onToggleLayoutEdit={toggleLayoutEdit}
            selectedSubsystemId={selectedSubsystemId}
            subsystems={subsystems}
          />
        )}

        {selectedSubsystem ? <SubsystemDetailPanel
            onCreateMechanism={openCreateMechanismModal}
            onCreatePartInstance={openCreatePartInstanceModal}
            onDeleteMechanism={handleDeleteMechanism}
            onEditMechanism={openEditMechanismModal}
            onEditPartInstance={openEditPartInstanceModal}
            onEditSubsystem={openEditSubsystemModal}
            onOpenDrilldownTarget={onOpenDrilldownTarget}
            onRemovePartFromMechanism={removePartInstanceFromMechanism}
            onSaveSubsystemConfiguration={updateSubsystemConfiguration}
            selectedSubsystem={selectedSubsystem}
        /> : null}
      </div>
    </section>
  );
}
