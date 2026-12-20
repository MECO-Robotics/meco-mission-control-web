import {
  getActiveNavigationSubItemId, inventoryLabelUrl, readNavigationLocation, writeNavigationLocation,
  type NavigationState,
} from "@/lib/workspaceNavigation";
const state: NavigationState = { activeTab: "home", taskView: "kanban", worklogsView: "logs", inventoryView: "materials" };
describe("canonical workspace navigation", () => {
  it("preserves scope across navigation and consumes scanned inventory only once", () => {
    const label = new URL(inventoryLabelUrl("https://shop.example/?task=old", { category: "tool", id: "A & B" }));
    expect(label.searchParams.get("material")).toBe("A & B");
    expect(label.searchParams.has("task")).toBe(false);
    expect(readNavigationLocation(label.search, "all-project")).toEqual({ tab: "inventory", inventoryView: "tools" });
    expect(writeNavigationLocation({ ...state, activeTab: "inventory", inventoryView: "tools" }, label.search)).toBe("?view=resources-tools");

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
});
