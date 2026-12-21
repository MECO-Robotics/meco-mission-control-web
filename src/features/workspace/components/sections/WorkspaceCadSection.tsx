import { CadFileViewer } from "../../views/cad/viewer/CadPartViewer";
import { IconChevronLeft } from "@/components/shared/Icons";
import { AppTopbarSlotPortal } from "@/components/layout/AppTopbarSlotPortal";
import { WorkspaceTopbarControls } from "@/features/workspace/shared/topbar";
import { useSyncExternalStore } from "react";
import { getLocalWorkspaceMode, subscribeLocalWorkspace } from "@/lib/localWorkspace/session";
import { CadIntegrationView } from "@/features/workspace/views/cad";
import { WorkspaceSectionPanel, WorkspaceSubPanel } from "../../WorkspaceContentPanelShells";
import type { WorkspaceContentPanelsViewProps } from "../workspaceContentPanelsViewTypes";

export function WorkspaceCadSection(props: WorkspaceContentPanelsViewProps) {
  const localMode = useSyncExternalStore(subscribeLocalWorkspace, getLocalWorkspaceMode, () => null);
  const scopeKey = JSON.stringify([localMode, props.selectedSeasonId, props.selectedProject?.id]);
  return (
    <WorkspaceSectionPanel
      disableAnimations={props.disablePanelAnimations}
      isActive={props.activeTab === "cad"}
      tabSwitchDirection={props.tabSwitchDirection}
    >
      <WorkspaceSubPanel disableAnimations={props.disablePanelAnimations} isActive>
        <AppTopbarSlotPortal slot="controls">
          <WorkspaceTopbarControls>
            <button
              aria-label="Back to Structure"
              className="secondary-action icon-button"
              onClick={() => props.onOpenDrilldownTarget({ tab: "tasks", taskView: "robot-map" })}
              title="Back to Structure"
              type="button"
            >
              <IconChevronLeft />
            </button>
          </WorkspaceTopbarControls>
        </AppTopbarSlotPortal>
        {localMode ? (
          <CadFileViewer key={scopeKey}
            projectId={props.selectedProjectId} seasonId={props.selectedSeasonId} robotProjects={props.availableRobotProjects}
            records={props.bootstrap} openPart={props.openEditPartInstanceModal} openTask={props.openTimelineTaskDetailsModal}
            partDefinitions={props.bootstrap.partDefinitions} onSavePartImage={props.savePartImage} />
        ) : <CadIntegrationView
          key={scopeKey}
          onSavePartImage={props.savePartImage}
          mechanisms={Object.values(props.mechanismsById)}
          partDefinitions={Object.values(props.partDefinitionsById)}
          projectId={props.selectedProject?.id ?? null}
          seasonId={props.selectedSeasonId}
          subsystems={Object.values(props.subsystemsById)}
        />}
      </WorkspaceSubPanel>
    </WorkspaceSectionPanel>
  );
}
