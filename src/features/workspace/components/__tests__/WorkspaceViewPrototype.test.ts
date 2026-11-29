import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WorkspaceShellLoading } from "@/app/shell/workspaceShell";
import { WorkspaceViewPrototype } from "../WorkspaceViewPrototype";
import type { WorkspaceViewSelection } from "../workspaceViewRoutes";

const defaults: WorkspaceViewSelection = {
  activeTab: "home",
  inventoryView: "materials",
  isNonRobotProject: false,
  taskView: "kanban",
  worklogsView: "logs",
};

it.each([
  [{ activeTab: "tasks", taskView: "timeline" }, "tasks-prototype-timeline"],
  [{ activeTab: "tasks", taskView: "robot-map" }, "tasks-prototype-robot-map"],
  [{ activeTab: "tasks", taskView: "kanban" }, "tasks-prototype-kanban"],
  [{ activeTab: "worklogs", worklogsView: "logs" }, "worklogs-prototype-logs"],
  [{ activeTab: "worklogs", worklogsView: "activity" }, "worklogs-prototype-activity"],
  [{ activeTab: "worklogs", worklogsView: "reports" }, "worklogs-prototype-reports"],
  [{ activeTab: "inventory", inventoryView: "purchases" }, "purchases-prototype"],
  [{ activeTab: "inventory", inventoryView: "part-mappings" }, "parts-prototype"],
  [{ activeTab: "inventory", inventoryView: "parts", isNonRobotProject: true }, "materials-prototype"],
  [{ activeTab: "documents" }, "documents-prototype"],
  [{ activeTab: "subsystems", isNonRobotProject: true }, "workflow-prototype"],
  [{ activeTab: "subsystems" }, "subsystem-prototype"],
] satisfies [Partial<WorkspaceViewSelection>, string][])(
  "renders the matching loading layout for %j",
  (selection, prototypeClass) => {
    const props = { ...defaults, ...selection };
    const prototype = renderToStaticMarkup(createElement(WorkspaceViewPrototype, props));
    const shell = renderToStaticMarkup(createElement(WorkspaceShellLoading, props));

    expect(prototype).toContain(prototypeClass + '"');
    expect(prototype.match(/role="status"/g)).toHaveLength(1);
    expect(prototype.match(/class="view-prototype-surface /g)).toHaveLength(1);
    expect(shell).toContain(prototype);
  },
);
