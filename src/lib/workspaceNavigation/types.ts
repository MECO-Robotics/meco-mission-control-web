import type { LucideIcon } from "lucide-react";

export type ViewTab =
  | "home"
  | "tasks"
  | "worklogs"
  | "risks"
  | "documents"
  | "inventory"
  | "cad"
  | "subsystems"
  | "roster"
  | "teams"
  | "help";

export type NavigationSection = "home" | "work" | "robot" | "shop" | "team" | "events";

export type ViewAvailabilityContext =
  | "all-project"
  | "robot-project"
  | "non-robot-project"
  | "no-project"
  | "no-season";

export type TaskViewTab = "timeline" | "robot-map" | "kanban";
export type WorklogsViewTab = "logs" | "activity" | "reports";
export type InventoryViewTab = "materials" | "tools" | "documents" | "parts" | "part-mappings" | "purchases";
export type NavigationSubItemId = (typeof import("./constants").NAVIGATION_SUB_ITEMS)[number]["id"];

export interface NavigationTarget {
  cadOccurrenceId?: string;
  milestoneId?: string;
  riskId?: string;
  tab: ViewTab;
  taskView?: TaskViewTab;
  worklogsView?: WorklogsViewTab;
  inventoryView?: InventoryViewTab;
}

export interface NavigationState {
  activeTab: ViewTab;
  taskView: TaskViewTab;
  worklogsView: WorklogsViewTab;
  inventoryView: InventoryViewTab;
}

export interface NavigationSubItem<Id extends string = NavigationSubItemId> {
  id: Id;
  label: string;
  section: NavigationSection;
  target: NavigationTarget;
  icon: LucideIcon;
}

export interface ViewAvailabilityScope {
  context: ViewAvailabilityContext;
  visibleTabs?: ReadonlySet<ViewTab>;
}
