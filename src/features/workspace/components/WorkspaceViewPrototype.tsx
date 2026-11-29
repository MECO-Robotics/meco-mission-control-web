import type { InventoryViewTab, ViewTab } from "@/lib/workspaceNavigation";
import { WorkspaceHelpPrototype } from "./prototypes/WorkspaceHelpPrototype";
import { WorkspaceCadPrototype, WorkspaceHomePrototype, WorkspaceSubsystemsPrototype } from "./prototypes/WorkspaceOperationsPrototype";
import { WorkspaceRosterPrototype, WorkspaceTeamsPrototype } from "./prototypes/WorkspacePeoplePrototype";
import { WorkspaceResourcesPrototype } from "./prototypes/WorkspaceResourcesPrototype";
import { WorkspaceTasksPrototype } from "./prototypes/WorkspaceTasksPrototype";
import { WorkspaceWorklogsPrototype } from "./prototypes/WorkspaceWorklogsPrototype";

export function WorkspaceViewPrototype({
  activeTab,
  taskView,
  worklogsView,
  inventoryView,
  className = "",
}: {
  activeTab: ViewTab;
  taskView: "timeline" | "robot-map" | "kanban";
  worklogsView: "logs" | "activity" | "reports";
  inventoryView: InventoryViewTab;
  className?: string;
}) {
  const prototype = {
    home: <WorkspaceHomePrototype />,
    tasks: <WorkspaceTasksPrototype view={taskView} />,
    worklogs: <WorkspaceWorklogsPrototype view={worklogsView} />,
    risks: <WorkspaceResourcesPrototype view="risks" inventoryView={inventoryView} />,
    documents: <WorkspaceResourcesPrototype view="documents" inventoryView={inventoryView} />,
    inventory: <WorkspaceResourcesPrototype view="inventory" inventoryView={inventoryView} />,
    cad: <WorkspaceCadPrototype />,
    subsystems: <WorkspaceSubsystemsPrototype />,
    roster: <WorkspaceRosterPrototype />,
    teams: <WorkspaceTeamsPrototype />,
    help: <WorkspaceHelpPrototype />,
  }[activeTab];

  return (
    <div className={`workspace-view-prototype ${className}`.trim()}>
      <span className="workspace-shell-loading-copy" role="status">Loading workspace view</span>
      {prototype}
    </div>
  );
}
