import { lazy, type ComponentType } from "react";
import {
  getEffectiveInventoryView,
  type InventoryViewTab,
  type TaskViewTab,
  type ViewTab,
  type WorklogsViewTab,
} from "@/lib/workspaceNavigation";
import type { WorkspaceContentPanelsViewProps } from "./workspaceContentPanelsViewTypes";
import { HomeViewPrototype } from "../views/overview/HomeViewPrototype";
import { RisksViewPrototype } from "../views/RisksViewPrototype";
import { ArtifactInventoryViewPrototype } from "../views/ArtifactInventoryViewPrototype";
import { TimelineViewPrototype } from "../views/timeline/TimelineViewPrototype";
import { RobotMapViewPrototype } from "../views/robotMap/RobotMapViewPrototype";
import { TaskQueueViewPrototype } from "../views/taskQueue/TaskQueueViewPrototype";
import { WorkLogsTableSectionPrototype } from "../views/workLogs/WorkLogsTableSectionPrototype";
import { WorkLogsActivitySectionPrototype } from "../views/workLogs/WorkLogsActivitySectionPrototype";
import { ResultsReportListPrototype } from "../views/workLogs/ResultsReportListPrototype";
import { MaterialsViewPrototype } from "../views/MaterialsViewPrototype";
import { PartsViewPrototype } from "../views/PartsViewPrototype";
import { PurchasesViewPrototype } from "../views/PurchasesViewPrototype";
import { CadIntegrationViewPrototype } from "../views/cad/CadIntegrationViewPrototype";
import { SubsystemsViewPrototype } from "../views/SubsystemsViewPrototype";
import { WorkflowViewPrototype } from "../views/WorkflowViewPrototype";
import { RosterViewPrototype } from "../views/RosterViewPrototype";
import { TeamsViewPrototype } from "../views/TeamsViewPrototype";
import { HelpViewPrototype } from "../views/HelpViewPrototype";

export interface WorkspaceViewSelection {
  activeTab: ViewTab;
  inventoryView: InventoryViewTab;
  isNonRobotProject: boolean;
  taskView: TaskViewTab;
  worklogsView: WorklogsViewTab;
}

const taskPrototypes = {
  timeline: TimelineViewPrototype,
  "robot-map": RobotMapViewPrototype,
  kanban: TaskQueueViewPrototype,
} satisfies Record<TaskViewTab, ComponentType>;

const worklogsPrototypes = {
  logs: WorkLogsTableSectionPrototype,
  activity: WorkLogsActivitySectionPrototype,
  reports: ResultsReportListPrototype,
} satisfies Record<WorklogsViewTab, ComponentType>;

const inventoryPrototypes = {
  materials: MaterialsViewPrototype,
  tools: MaterialsViewPrototype,
  parts: PartsViewPrototype,
  "part-mappings": PartsViewPrototype,
  purchases: PurchasesViewPrototype,
} satisfies Record<Exclude<InventoryViewTab, "documents">, ComponentType>;

function TaskPrototype({ taskView }: WorkspaceViewSelection) {
  const Prototype = taskPrototypes[taskView];
  return <Prototype />;
}

function WorklogsPrototype({ worklogsView }: WorkspaceViewSelection) {
  const Prototype = worklogsPrototypes[worklogsView];
  return <Prototype />;
}

function InventoryPrototype({
  inventoryView,
  isNonRobotProject,
}: WorkspaceViewSelection) {
  const Prototype =
    inventoryPrototypes[
      getEffectiveInventoryView(inventoryView, isNonRobotProject)
    ];
  return <Prototype />;
}

function SubsystemsPrototype({ isNonRobotProject }: WorkspaceViewSelection) {
  return isNonRobotProject ? (
    <WorkflowViewPrototype />
  ) : (
    <SubsystemsViewPrototype />
  );
}

function defineRoute(
  load: () => Promise<{
    default: ComponentType<WorkspaceContentPanelsViewProps>;
  }>,
  Prototype: ComponentType<WorkspaceViewSelection>,
) {
  return { load, Section: lazy(load), Prototype };
}

export const workspaceViewRoutes = {
  home: defineRoute(
    () =>
      import("./overview/WorkspaceOverviewSections").then((module) => ({
        default: module.WorkspaceHomeSection,
      })),
    HomeViewPrototype,
  ),
  risks: defineRoute(
    () =>
      import("./sections/WorkspaceRisksSection").then((module) => ({
        default: module.WorkspaceRisksSection,
      })),
    RisksViewPrototype,
  ),
  documents: defineRoute(
    () =>
      import("./sections/WorkspaceDocumentsSection").then((module) => ({
        default: module.WorkspaceDocumentsSection,
      })),
    ArtifactInventoryViewPrototype,
  ),
  tasks: defineRoute(
    () =>
      import("./sections/WorkspaceTaskSection").then((module) => ({
        default: module.WorkspaceTaskSection,
      })),
    TaskPrototype,
  ),
  worklogs: defineRoute(
    () =>
      import("./sections/WorkspaceWorklogsSection").then((module) => ({
        default: module.WorkspaceWorklogsSection,
      })),
    WorklogsPrototype,
  ),
  inventory: defineRoute(
    () =>
      import("./sections/WorkspaceInventorySection").then((module) => ({
        default: module.WorkspaceInventorySection,
      })),
    InventoryPrototype,
  ),
  cad: defineRoute(
    () =>
      import("./sections/WorkspaceCadSection").then((module) => ({
        default: module.WorkspaceCadSection,
      })),
    CadIntegrationViewPrototype,
  ),
  subsystems: defineRoute(
    () =>
      import("./sections/WorkspaceSubsystemsSection").then((module) => ({
        default: module.WorkspaceSubsystemsSection,
      })),
    SubsystemsPrototype,
  ),
  roster: defineRoute(
    () =>
      import("./sections/WorkspaceRosterSection").then((module) => ({
        default: module.WorkspaceRosterSection,
      })),
    RosterViewPrototype,
  ),
  teams: defineRoute(
    () =>
      import("./sections/WorkspaceTeamsSection").then((module) => ({
        default: module.WorkspaceTeamsSection,
      })),
    TeamsViewPrototype,
  ),
  help: defineRoute(
    () =>
      import("./sections/WorkspaceHelpSection").then((module) => ({
        default: module.WorkspaceHelpSection,
      })),
    HelpViewPrototype,
  ),
} satisfies Record<ViewTab, ReturnType<typeof defineRoute>>;
