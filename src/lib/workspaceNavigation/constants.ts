import {
  Activity, Bot, Boxes, ChartGantt, ClipboardCheck, FileText, LayoutDashboard,
  ListTodo, Network, Package, ShieldAlert, ShoppingCart, Users, Wrench,
} from "lucide-react";

import type { NavigationSection, NavigationSubItem, ViewAvailabilityContext, ViewTab } from "./types";

export const NAVIGATION_SECTION_ORDER: readonly NavigationSection[] = ["home", "work", "robot", "shop", "team", "events"];
export const NAVIGATION_SECTION_LABELS: Record<NavigationSection, string> = {
  home: "Today", work: "Work", robot: "Robot", shop: "Shop", team: "Team", events: "Events",
};
export const VIEW_AVAILABILITY_CONTEXTS: readonly ViewAvailabilityContext[] = ["all-project", "robot-project", "non-robot-project", "no-project", "no-season"];
const everywhere = { "all-project": true, "robot-project": true, "non-robot-project": true, "no-project": true, "no-season": true };
const seasonal = { ...everywhere, "no-season": false };
const project = { ...seasonal, "no-project": false };
const robot = { ...project, "all-project": false, "non-robot-project": false };
const robotOrAll = { ...project, "non-robot-project": false };

export const NAVIGATION_SUB_ITEMS = [
  { id: "home", label: "Today", section: "home", icon: LayoutDashboard, target: { tab: "home" }, available: everywhere },
  { id: "work-tasks", label: "Kanban", section: "work", icon: ListTodo, target: { tab: "tasks", taskView: "kanban" }, available: seasonal },
  { id: "work-schedule", label: "Schedule", section: "events", icon: ChartGantt, target: { tab: "tasks", taskView: "timeline" }, available: seasonal },
  { id: "work-activity", label: "Work logs", section: "work", icon: Activity, target: { tab: "worklogs", worklogsView: "logs" }, available: seasonal },
  { id: "work-risks", label: "Risks", section: "work", icon: ShieldAlert, target: { tab: "risks" }, available: seasonal },
  { id: "resources-materials", label: "Materials", section: "shop", icon: Boxes, target: { tab: "inventory", inventoryView: "materials" }, available: robotOrAll },
  { id: "resources-tools", label: "Tools", section: "shop", icon: Wrench, target: { tab: "inventory", inventoryView: "tools" }, available: robotOrAll },
  { id: "resources-structure", label: "Structure", section: "robot", icon: Bot, target: { tab: "tasks", taskView: "robot-map" }, available: project },
  { id: "resources-documents", label: "Documents", section: "robot", icon: FileText, target: { tab: "documents" }, available: seasonal },
  { id: "resources-qa-reports", label: "Results", section: "work", icon: ClipboardCheck, target: { tab: "worklogs", worklogsView: "reports" }, available: seasonal },
  { id: "resources-parts", label: "Parts", section: "robot", icon: Package, target: { tab: "inventory", inventoryView: "parts" }, available: robot },
  { id: "resources-purchases", label: "Purchases", section: "shop", icon: ShoppingCart, target: { tab: "inventory", inventoryView: "purchases" }, available: project },
  { id: "team-people", label: "People", section: "team", icon: Users, target: { tab: "roster" }, available: seasonal },
  { id: "team-teams", label: "Teams", section: "team", icon: Network, target: { tab: "teams" }, available: seasonal },
] as const satisfies readonly (NavigationSubItem<string> & { available: Record<ViewAvailabilityContext, boolean> })[];

export const BASE_SECTION_LABELS: Record<ViewTab, string> = {
  home: "Home", tasks: "Kanban", worklogs: "Activity", risks: "Risks", documents: "Documents",
  inventory: "Resources", cad: "Import CAD", subsystems: "Structure", roster: "People", teams: "Teams", help: "Help",
};
