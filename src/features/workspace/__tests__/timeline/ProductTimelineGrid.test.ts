import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProductTimelineGrid } from "../../views/timeline/ProductTimelineGrid";
import { createBootstrap, createBootstrapWithDependency } from "./timelineTestFixtures";

function renderGrid(overrides: Partial<React.ComponentProps<typeof ProductTimelineGrid>> = {}) {
  const bootstrap = createBootstrap();
  return renderToStaticMarkup(React.createElement(ProductTimelineGrid, {
    bootstrap,
    tasks: bootstrap.tasks,
    days: ["2026-04-06", "2026-04-07", "2026-04-08"],
    groupBy: "subsystem",
    selectedDate: "2026-04-07",
    onSelectDate: jest.fn(),
    onOpenTask: jest.fn(),
    isAllProjectsView: true,
    ...overrides,
  }));
}

it("puts task title, status and team inside the timing bar while keeping assignees in the narrow column", () => {
  const bootstrap = createBootstrap();
  const task = { ...bootstrap.tasks[0], title: "Verify the complete sensor bundle before controls integration", startDate: "2026-04-07", dueDate: "2026-04-07" };
  bootstrap.responsibleGroups = [{ id: "electrical", seasonId: "season-1", name: "Electrical", icon: "zap", color: "#F4A261", projectIds: [task.projectId], workTypeIds: [], memberIds: [], primaryMemberIds: [], isArchived: false }];
  task.responsibleGroupId = "electrical";
  const markup = renderGrid({ bootstrap, tasks: [task] });
  const bar = markup.match(/<button[^>]*class="product-timeline-bar[^>]*>[\s\S]*?<\/button>/)?.[0];
  expect(bar).toContain(`>${task.title}</span>`);
  expect(bar).toContain('aria-label="In progress"');
  expect(bar).toContain('aria-label="Team: Electrical"');
  expect(bar).not.toContain('task-assignee-summary');
  expect(markup).not.toContain('product-timeline-task-title');
  expect(markup).toContain('aria-label="Ada"');
  expect(markup).toContain(">A</span>");
  expect(markup).toContain('role="img" aria-label="Team: Electrical" title="Team: Electrical"');
  expect(markup).not.toContain(">Electrical</span>");
  expect(markup).toContain("Drivebase");
  expect(markup).toContain('class="product-timeline-count-total">1 task</span>');
  expect(markup).toContain('aria-label="1 task in progress"');
  expect(markup).not.toContain(`aria-label="Inspect handoffs for ${task.title}"`);
  expect(markup).toContain("width:33.33333333333333%");
  const unavailable = renderGrid({ bootstrap, tasks: [{ ...task, responsibleGroupId: "missing" }] });
  expect(unavailable).toContain('role="img" aria-label="Team: Unavailable team" title="Team: Unavailable team"');
});

it("shows the first selected assignee's photo and counts unique additional assignees", () => {
  const bootstrap = createBootstrap();
  bootstrap.members[0].photoUrl = "https://example.com/ada.png";
  bootstrap.members.push({ ...bootstrap.members[0], id: "member-2", name: "Grace", photoUrl: "https://example.com/grace.png" });
  const task = { ...bootstrap.tasks[0], assigneeIds: ["member-2", "member-1", "member-2", "missing", "missing"] };
  const markup = renderGrid({ bootstrap, tasks: [task] });
  expect(markup).toContain('aria-label="Grace, Ada, Unavailable assignee"');
  expect(markup).toContain('title="Grace, Ada, Unavailable assignee"');
  expect(markup).toContain('src="https://example.com/grace.png"');
  expect(markup).not.toContain("ada.png");
  expect(markup.match(/<img /g)).toHaveLength(1);
  expect(markup).toContain(">+2</span>");
});

it.each([
  [[], "member-1", 'aria-label="Ada"', ">A</span>"],
  [["missing"], "member-1", 'aria-label="Unavailable assignee"', ">?</span>"],
  [[], null, 'aria-label="Unassigned"', 'title="Unassigned"'],
] as const)("handles assignees %j with owner %s", (assigneeIds, ownerId, label, content) => {
  const bootstrap = createBootstrap();
  const markup = renderGrid({ bootstrap, tasks: [{ ...bootstrap.tasks[0], assigneeIds: [...assigneeIds], ownerId }] });
  expect(markup).toContain(label);
  expect(markup).toContain(content);
  expect(markup).not.toContain("task-assignee-summary-count");
});

it("exposes date selection and puts the supplied milestone lane before dates and work", () => {
  const markup = renderGrid({ milestoneLane: React.createElement("span", null, "Integration ready") });
  expect(markup).toContain('aria-label="T 07 — Show agenda for Tuesday, April 7, 2026" aria-pressed="true"');
  expect(markup).toContain("Integration ready");
  expect(markup.indexOf("Integration ready")).toBeLessThan(markup.indexOf("product-timeline-header"));
  expect(markup.indexOf("Integration ready")).toBeLessThan(markup.indexOf("Drivebase"));
  expect(markup).toContain('aria-expanded="true"');
});

it("keeps project-level work available and hides redundant project headings", () => {
  const task = { ...createBootstrap().tasks[0], subsystemIds: [] };
  const markup = renderGrid({ tasks: [task], isAllProjectsView: false });
  expect(markup).toContain("General");
  expect(markup).toContain(task.title);
  expect(markup).not.toContain("is-project\"");
  expect(renderGrid({ tasks: [] })).toContain("No tasks match this schedule.");
});

it("uses one project header column to group that project's swimlanes and tasks", () => {
  const markup = renderGrid();
  const projectStart = markup.indexOf('class="product-timeline-project-section"');
  const project = markup.slice(projectStart);
  const headerEnd = project.indexOf('class="product-timeline-project-content"');

  expect(markup).toContain('class="product-timeline-project-column">Project</div>');
  expect(projectStart).toBeGreaterThan(-1);
  expect(headerEnd).toBeGreaterThan(project.indexOf('class="product-timeline-project-header"'));
  expect(project.slice(0, headerEnd)).toContain(">Robot</span>");
  expect(project.slice(0, headerEnd)).not.toContain('class="product-timeline-collapse"');
  expect(project.slice(0, headerEnd)).not.toContain('class="product-timeline-count"');
  expect(project.slice(headerEnd)).not.toContain('class="product-timeline-row product-timeline-summary is-project"');
  expect(project.slice(headerEnd)).toContain('class="product-timeline-row product-timeline-task"');
  expect(project).not.toContain('product-timeline-project-count-wide');
});

it("shows a multi-subsystem task once in Team and in each selected Subsystem group", () => {
  const bootstrap = createBootstrap();
  bootstrap.subsystems.push({ ...bootstrap.subsystems[0], id: "intake", name: "Intake" });
  const task = { ...bootstrap.tasks[0], subsystemIds: ["subsystem-1", "intake"] };
  const team = renderGrid({ bootstrap, tasks: [task], groupBy: "team" });
  const subsystem = renderGrid({ bootstrap, tasks: [task], groupBy: "subsystem" });
  expect(team).toContain("Unassigned team");
  expect(team).not.toContain('aria-label="Team:');
  expect(team.match(/data-task-id="task-1"/g)).toHaveLength(1);
  expect(subsystem.match(/data-task-id="task-1"/g)).toHaveLength(2);
  expect(subsystem).toContain("Drivebase");
  expect(subsystem).toContain("Intake");
  expect(team).toContain('class="product-timeline-count-total">1 task</span>');
  expect(subsystem).toContain('class="product-timeline-count-total">1 task</span>');
});

it("omits rows and completion counts outside the selected period", () => {
  const bootstrap = createBootstrap();
  const outside = { ...bootstrap.tasks[0], id: "outside", title: "Later work", startDate: "2026-05-01", dueDate: "2026-05-02", status: "complete" as const };
  const markup = renderGrid({ bootstrap, tasks: [...bootstrap.tasks, outside] });
  expect(markup).not.toContain("Later work");
  expect(markup).not.toContain("Outside period");
  expect(markup).toContain('class="product-timeline-count-total">1 task</span>');
});

it("emphasizes Saturday boundaries in week and partial-month views", () => {
  const bootstrap = createBootstrap();
  const weekDays = Array.from({ length: 7 }, (_, index) => `2026-05-${String(3 + index).padStart(2, "0")}`);
  const task = { ...bootstrap.tasks[0], startDate: weekDays[0], dueDate: weekDays.at(-1)! };
  const weekMarkup = renderGrid({ bootstrap, tasks: [task], days: weekDays });
  expect(weekMarkup.match(/product-timeline-day[^"]*is-week-end/g)).toHaveLength(1);
  expect(weekMarkup).toContain('<span class="is-week-end"></span>');

  const monthDays = Array.from({ length: 30 }, (_, index) => `2026-04-${String(index + 1).padStart(2, "0")}`);
  const monthMarkup = renderGrid({ bootstrap, tasks: [{ ...task, startDate: monthDays[0], dueDate: monthDays.at(-1)! }], days: monthDays });
  expect(monthMarkup.match(/product-timeline-day[^"]*is-week-end/g)).toHaveLength(4);
  expect(monthMarkup.match(/<span class="is-week-end"><\/span>/g)).toHaveLength(4);
});

it.each([
  ["not-started", "Not started"],
  ["in-progress", "In progress"],
  ["waiting-for-qa", "Waiting for QA"],
  ["complete", "Complete"],
] as const)("pairs the %s status glyph with an accessible state label", (status, label) => {
  const bootstrap = createBootstrap();
  const task = { ...bootstrap.tasks[0], status };
  const markup = renderGrid({ bootstrap, tasks: [task] });
  expect(markup).toContain(`timeline-task-status-logo-signal-${status}`);
  expect(markup).toContain(`role="img" aria-label="${label}" title="${label}"`);
});

it("signals an unresolved prerequisite, then prioritizes a recorded blocker", () => {
  const bootstrap = createBootstrapWithDependency();
  const task = { ...bootstrap.tasks[1], startDate: "2026-04-07", dueDate: "2026-04-08" };
  bootstrap.tasks[1] = task;
  const waiting = renderGrid({ bootstrap, tasks: [task] });
  expect(waiting).toContain(`aria-haspopup="dialog" aria-label="Inspect handoffs for ${task.title}"`);
  expect(waiting).not.toContain("<dialog");
  expect(waiting).toContain("timeline-task-status-logo-signal-waiting-on-dependency");
  expect(waiting).toContain("Waiting on prerequisite");
  const blocked = renderGrid({ bootstrap, tasks: [{ ...task, isBlocked: true }] });
  expect(blocked).toContain("timeline-task-status-logo-signal-blocked");
  expect(blocked).toContain('role="img" aria-label="Blocked" title="Blocked"');
  expect(blocked).not.toContain("Waiting on prerequisite");
});

it("shows completed work as complete despite stale blocker and prerequisite flags", () => {
  const bootstrap = createBootstrapWithDependency();
  const task = { ...bootstrap.tasks[1], startDate: "2026-04-07", dueDate: "2026-04-08", status: "complete" as const, isBlocked: true };
  bootstrap.tasks[1] = task;
  const markup = renderGrid({ bootstrap, tasks: [task] });
  expect(markup).toContain("timeline-task-status-logo-signal-complete");
  expect(markup).not.toContain("timeline-task-status-logo-signal-blocked");
  expect(markup).not.toContain("timeline-task-status-logo-signal-waiting-on-dependency");
  expect(markup).not.toContain(">Blocked</span>");
  expect(markup).not.toContain("Waiting on prerequisite");
  expect(markup).toContain('class="product-timeline-count-total">1 task</span>');
  expect(markup).toContain('aria-label="1 task complete"');
});

it("renders the effective status tone and full dates on short blocked bars", () => {
  const bootstrap = createBootstrap();
  const markup = renderGrid({ bootstrap, tasks: [{ ...bootstrap.tasks[0], isBlocked: true }] });
  expect(markup).toContain('data-status-signal="blocked"');
  expect(markup).toContain('--timeline-task-bar-background:var(--status-danger-bg)');
  expect(markup).toContain('--timeline-task-bar-text-color:var(--status-danger-text)');
  expect(markup).toContain('Blocked');
});

it("labels Sunday week starts while retaining daily agenda controls", () => {
  const days = ["2026-04-04", "2026-04-05", "2026-04-06", "2026-04-07"];
  const markup = renderGrid({ days });
  const headers = markup.match(/<button[^>]*class="product-timeline-day[^>]*>/g)!;
  expect(headers).toHaveLength(4);
  expect(headers.filter((header) => header.includes("is-week-start"))).toHaveLength(1);
  expect(headers[1]).toContain('aria-label="S 05 — Show agenda for Sunday, April 5, 2026"');
  expect(headers[1]).toContain("is-week-start");
  expect(headers[2]).not.toContain("is-week-start");
});
