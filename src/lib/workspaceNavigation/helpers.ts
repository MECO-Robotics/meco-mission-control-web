import { NAVIGATION_SUB_ITEMS } from "./constants";
import { NAVIGATION_SUB_ITEM_AVAILABILITY_MATRIX } from "./availability";
import type {
  InventoryViewTab,
  NavigationSection,
  NavigationState,
  NavigationSubItemId,
  NavigationTarget,
  ViewAvailabilityContext,
  ViewAvailabilityScope,
} from "./types";

export function targetMatchesNavigationState(
  target: NavigationTarget,
  state: NavigationState,
): boolean {
  if (target.tab !== state.activeTab) {
    return false;
  }

  if (target.taskView && target.taskView !== state.taskView) {
    return false;
  }

  if (target.worklogsView && target.worklogsView !== state.worklogsView) {
    return false;
  }

  if (target.inventoryView && target.inventoryView !== state.inventoryView) {
    return false;
  }

  return true;
}

export function getActiveNavigationSubItemId(state: NavigationState, context?: ViewAvailabilityContext): NavigationSubItemId | null {
  void context;
  switch (state.activeTab) {
    case "home": return "home";
    case "risks": return "work-risks";
    case "documents": return "resources-documents";
    case "tasks": return state.taskView === "robot-map" ? "resources-structure" : state.taskView === "kanban" ? "work-tasks" : "work-schedule";
    case "worklogs": return state.worklogsView === "reports" ? "resources-qa-reports" : "work-activity";
    case "cad": case "subsystems": return "resources-structure";
    case "roster": return "team-people";
    case "teams": return "team-teams";
    case "inventory": return state.inventoryView === "tools" ? "resources-tools" : state.inventoryView === "purchases" ? "resources-purchases" : state.inventoryView === "materials" ? "resources-materials" : "resources-parts";
    default: return null;
  }
}

export function getNavigationTarget(id: NavigationSubItemId, context: ViewAvailabilityContext): NavigationTarget {
  if (id === "resources-structure" && context === "non-robot-project") return { tab: "subsystems" };
  return NAVIGATION_SUB_ITEMS.find((item) => item.id === id)!.target;
}

export function getNavigationSectionFromSubItem(
  subItemId: NavigationSubItemId,
): NavigationSection {
  return NAVIGATION_SUB_ITEMS.find((item) => item.id === subItemId)?.section ?? "home";
}

const NAVIGATION_SUB_ITEM_ID_SET = new Set<string>(
  NAVIGATION_SUB_ITEMS.map((item) => item.id),
);

export function isNavigationSubItemId(value: string): value is NavigationSubItemId {
  return NAVIGATION_SUB_ITEM_ID_SET.has(value);
}

export function resolveViewAvailabilityContext({
  hasProjects,
  hasSeasons,
  selectedProjectType,
}: {
  hasProjects: boolean;
  hasSeasons: boolean;
  selectedProjectType: "robot" | string | null;
}): ViewAvailabilityContext {
  if (!hasSeasons) {
    return "no-season";
  }

  if (selectedProjectType === "robot") {
    return "robot-project";
  }

  if (selectedProjectType !== null) {
    return "non-robot-project";
  }

  return hasProjects ? "all-project" : "no-project";
}

export function isNavigationSubItemAvailable(
  subItemId: NavigationSubItemId,
  scope: ViewAvailabilityScope,
): boolean {
  const subItem = NAVIGATION_SUB_ITEMS.find((item) => item.id === subItemId);
  if (!subItem) {
    return false;
  }

  if (scope.visibleTabs && !scope.visibleTabs.has(getNavigationTarget(subItemId, scope.context).tab)) {
    return false;
  }

  return NAVIGATION_SUB_ITEM_AVAILABILITY_MATRIX[subItemId][scope.context];
}

export function getAvailableNavigationSubItems(
  subItems: readonly { id: NavigationSubItemId }[],
  scope: ViewAvailabilityScope,
) {
  return subItems.filter((subItem) => isNavigationSubItemAvailable(subItem.id, scope));
}

export function getEffectiveInventoryView(
  view: InventoryViewTab,
  isNonRobotProject: boolean,
): Exclude<InventoryViewTab, "documents"> {
  if (view === "documents" || (isNonRobotProject && (view === "parts" || view === "part-mappings"))) {
    return "materials";
  }
  return view;
}
