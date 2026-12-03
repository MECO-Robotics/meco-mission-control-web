import {
  NAVIGATION_SECTION_ORDER, NAVIGATION_SUB_ITEMS, VIEW_AVAILABILITY_CONTEXTS,
  getActiveNavigationSubItemId, getNavigationTarget, isNavigationSubItemAvailable,
  readNavigationLocation, writeNavigationLocation,
  type NavigationState,
} from "@/lib/workspaceNavigation";
const state: NavigationState = { activeTab: "home", taskView: "kanban", worklogsView: "logs", inventoryView: "materials" };
describe("canonical workspace navigation", () => {
  it("groups Dashboard under Work and keeps every destination unique", () => {
    expect(NAVIGATION_SECTION_ORDER).toEqual(["work", "team", "resources"]);
    expect(NAVIGATION_SUB_ITEMS.find((item) => item.id === "team-people")?.section).toBe("team");
    expect(NAVIGATION_SUB_ITEMS.find((item) => item.id === "team-teams")?.target.tab).toBe("teams");
    expect(NAVIGATION_SUB_ITEMS.find((item) => item.id === "home")?.section).toBe("work");
    expect(NAVIGATION_SUB_ITEMS.find((item) => item.id === "work-activity")?.section).toBe("work");
    expect(new Set(NAVIGATION_SUB_ITEMS.map((item) => item.id)).size).toBe(NAVIGATION_SUB_ITEMS.length);
  });
  it.each(VIEW_AVAILABILITY_CONTEXTS)("round trips every available destination in %s", (context) => {
    for (const item of NAVIGATION_SUB_ITEMS) {
      if (!isNavigationSubItemAvailable(item.id, { context })) continue;
      const target = getNavigationTarget(item.id, context);
      const next = { ...state, ...target, activeTab: target.tab };
      expect(getActiveNavigationSubItemId(next)).toBe(item.id);
      expect(readNavigationLocation(writeNavigationLocation(next, ""), context)).toEqual(target);
    }
  });
  it("uses distinct materials and documents destinations by project", () => {
    expect(isNavigationSubItemAvailable("resources-documents", { context: "robot-project" })).toBe(true);
    expect(isNavigationSubItemAvailable("resources-materials", { context: "non-robot-project" })).toBe(false);
    expect(getNavigationTarget("resources-structure", "non-robot-project")).toEqual({ tab: "subsystems" });
  });
  it("retains schedule presentation and unrelated URL parameters on refresh", () => {
    const next = { ...state, activeTab: "tasks" as const, taskView: "timeline" as const };
    const search = writeNavigationLocation(next, "?season=s&project=p");
    expect(new URLSearchParams(search).get("project")).toBe("p");
    expect(new URLSearchParams(search).has("presentation")).toBe(false);
    expect(new URLSearchParams(search).has("mode")).toBe(false);
    expect(readNavigationLocation(search, "robot-project")).toEqual({ tab: "tasks", taskView: "timeline" });
    expect(readNavigationLocation("?view=work-schedule&presentation=agenda&milestone=review-1", "robot-project")).toEqual({ tab: "tasks", taskView: "timeline", milestoneId: "review-1" });
    expect(readNavigationLocation("?view=work-risks&risk=risk-1", "robot-project")).toEqual({ tab: "risks", riskId: "risk-1" });
  });
  it("rejects unknown and unavailable destinations and presentation values", () => {
    expect(readNavigationLocation("?view=resources-parts", "non-robot-project")).toEqual({ tab: "home" });
    expect(readNavigationLocation("?view=unknown", "robot-project")).toEqual({ tab: "home" });
    expect(readNavigationLocation("?view=work-schedule&presentation=cad", "robot-project")).toEqual({ tab: "tasks", taskView: "timeline" });
    expect(getActiveNavigationSubItemId({ ...state, activeTab: "worklogs", worklogsView: "reports" })).toBe("resources-qa-reports");
  });
  it("routes old milestone-results URLs to the combined Results destination", () => {
    expect(readNavigationLocation("?view=resources-qa-reports&presentation=results", "robot-project")).toEqual({ tab: "worklogs", worklogsView: "reports" });
    const search = writeNavigationLocation({ ...state, activeTab: "worklogs", worklogsView: "reports" }, "?presentation=results");
    expect(search).toBe("?view=resources-qa-reports");
  });
  it("retains parent highlights for screens without their own sidebar destinations", () => {
    expect(getActiveNavigationSubItemId({ ...state, activeTab: "inventory", inventoryView: "part-mappings" })).toBe("resources-parts");
    expect(getActiveNavigationSubItemId({ ...state, activeTab: "inventory", inventoryView: "documents" })).toBe("resources-parts");
    expect(getActiveNavigationSubItemId({ ...state, activeTab: "subsystems" })).toBe("resources-structure");
    expect(writeNavigationLocation({ ...state, activeTab: "worklogs", worklogsView: "activity" }, "")).toBe("?view=work-activity&presentation=activity");
    expect(getActiveNavigationSubItemId({ ...state, activeTab: "help" })).toBeNull();
  });
  it("keeps CAD nested under Structure", () => {
    expect(writeNavigationLocation({ ...state, activeTab: "cad" }, "")).toBe("?view=resources-structure&mode=cad");
    expect(readNavigationLocation("?view=resources-structure&mode=cad", "robot-project")).toEqual({ tab: "cad" });
  });
});
