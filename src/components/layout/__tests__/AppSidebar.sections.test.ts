import { readFileSync } from "node:fs";
import { renderSidebar } from "./AppSidebar.testUtils";

describe("flat sidebar navigation", () => {
  it("shows every destination under noninteractive headings", () => {
    const markup = renderSidebar([], "tasks", { taskView: "timeline" });
    expect(markup).toContain("sidebar-quick-action-profile");
    expect(markup).toContain('aria-label="Dashboard"');
    expect(markup).toContain('aria-label="Work"');
    expect(markup).toContain("sidebar-section-heading");
    expect(markup).toContain("sidebar-nav-item-icon");
    expect(markup).not.toContain("sidebar-section-chevron");
    for (const label of ["Kanban", "Schedule", "Robot", "Parts", "People", "Teams", "Results"]) expect(markup).toContain(`>${label}</span>`);
    expect(markup.indexOf('aria-label="Team"')).toBeLessThan(markup.indexOf('aria-label="Resources"'));
    expect(markup).toContain(">Risks</span>");
    expect(markup).not.toContain("workspace-primary-navigation");
  });
  it("opens Schedule directly without retired view selectors", () => {
    const schedule = renderSidebar([], "tasks", { taskView: "timeline" });
    expect(schedule).toContain('aria-label="Schedule"');
    expect(schedule).not.toContain('aria-label="Schedule views"');
    expect(schedule).not.toContain('aria-label="Calendar"');
    expect(schedule).not.toContain('aria-label="Agenda"');
  });
  it("shows Results as one direct destination without QA or milestone subviews", () => {
    const markup = renderSidebar([], "worklogs", { worklogsView: "reports" });
    expect(markup).toContain('aria-label="Results"');
    expect(markup).not.toContain("QA results");
    expect(markup).not.toContain("Milestone results");
    expect(markup).not.toContain("QA and report views");
  });
  it("keeps destinations directly accessible when folded", () => {
    const markup = renderSidebar([], "tasks", { isCollapsed: true });
    expect(markup).not.toContain("sidebar-subtab-list");
    expect(markup).toContain('aria-label="Expand sidebar"');
    expect(markup).toContain('aria-label="Kanban"');
    expect(markup).toContain('aria-label="Parts"');
    expect(markup).not.toContain("sidebar-section-heading");
  });
  it("keeps Work logs directly accessible when folded", () => {
    const markup = renderSidebar([], "worklogs", { isCollapsed: true, worklogsView: "logs" });

    expect(markup).toMatch(/<button(?=[^>]*aria-label="Work logs")(?=[^>]*aria-current="page")[^>]*>/);
    expect(markup).not.toContain('aria-label="Activity views"');
  });
  it("keeps unavailable Resources subitems visible and openable", () => {
    const markup = renderSidebar([], "inventory");
    expect(markup).toContain('data-enabled="false"');
    expect(markup).toMatch(/<button(?=[^>]*data-tutorial-target="sidebar-view-resources-parts")(?![^>]*\sdisabled="")[^>]*>/);
    expect(markup).toContain(">Parts</span>");
  });

  it("places Robot in the Work section", () => {
    const markup = renderSidebar([], "tasks");
    const workStart = markup.indexOf('aria-label="Work"');
    const robotIndex = markup.indexOf(">Robot</span>");
    const resourcesStart = markup.indexOf('aria-label="Resources"');

    expect(robotIndex).toBeGreaterThan(workStart);
    expect(robotIndex).toBeLessThan(resourcesStart);
    expect(markup).not.toContain(">Structure</span>");
  });

  it("opens Robot from all-project scope", () => {
    const markup = renderSidebar([], "tasks", {
      projects: [{ id: "robot", name: "Robot", projectType: "robot", seasonId: "season-1", description: "", status: "active" }],
    });
    expect(markup).toMatch(/<button(?=[^>]*data-tutorial-target="sidebar-view-resources-structure")(?=[^>]*data-enabled="true")(?![^>]*aria-disabled)[^>]*>/);
  });

  it("keeps shell collapse immediate and disables remaining chrome transitions for reduced motion", () => {
    const motionCss = readFileSync("src/app/styles/shell/layout/motion-a.css", "utf8");
    const reducedMotionRules = motionCss.split("@media (prefers-reduced-motion: reduce)")[1];
    const frameCss = readFileSync("src/app/styles/shell/layout/frame.css", "utf8");
    const sidebarCss = readFileSync("src/app/styles/shell/sidebar/sidebar-core.css", "utf8");
    expect(frameCss).not.toMatch(/transition:\s*[^;]*padding/);
    expect(sidebarCss).not.toMatch(/transition:\s*[^;]*width/);
    expect(reducedMotionRules).toContain(".app-topbar-brand");
    expect(reducedMotionRules).toContain(".app-topbar-brand-icon");
    expect(reducedMotionRules).toContain("transition: none");
  });
});
