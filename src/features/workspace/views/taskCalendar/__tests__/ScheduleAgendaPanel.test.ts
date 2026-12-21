import { retestLocalFinding, submitLocalQaReport } from "@/lib/localWorkspace/qualityAssurance";
import React from "react";
import { dailyRecap } from "../../workLogs/WorkRecap";
import { taskHelp } from "../../../shared/task/taskRequests";
import { taskHandoff } from "../../../shared/task/handoff";
import { renderToStaticMarkup } from "react-dom/server";
import { attendanceBatch, MeetingAttendanceModal } from "../MeetingAttendanceModal";
import { nextWeek, ScheduleAgendaPanel } from "../ScheduleAgendaPanel";
import { createBootstrap } from "@/lib/appUtilsTestFixtures";
import type { TaskCalendarEvent } from "../taskCalendarEvents";

function renderAgenda(startDate: string, endDate: string | null, selectedDate?: string, isVisible = true, presentation: "inline" | "modal" = "inline") {
  const events: TaskCalendarEvent[] = ["2026-03-31", "2026-04-01", "2026-04-30", "2026-05-01"].map((date) => ({
    id: date,
    title: `Meeting ${date}`,
    start: `${date}T18:00:00`,
    extendedProps: { recordId: date, type: "meeting", contextLabel: null, meeting: {
      id: date, seasonId: "season", projectIds: [], title: "Build", meetingType: "build",
      startAt: date + "T18:00:00", endAt: "2026-05-01", location: "Tool room", description: "Bring guards",
    } },
  }));
  const bootstrap = createBootstrap();
  const log = { id: "log", taskId: "task", participantIds: [], notes: "First sample cut.", hours: 1, date: "2026-04-30" };
  bootstrap.workLogs = [log, { ...log, id: "coverage", date: "2026-04-01", recordType: "reconstructed" }];
  return renderToStaticMarkup(React.createElement(ScheduleAgendaPanel, {
    bootstrap,
    isAllProjectsView: false,
    startDate,
    selectedDate,
    isVisible,
    presentation,
    onClose: jest.fn(),
    onClearSelectedDate: jest.fn(),
    endDate,
    events,
    onSaveMeeting: jest.fn(),
    onUnauthorized: jest.fn(),
    onDeleteTimelineMilestone: jest.fn(),
    onSaveTimelineMilestone: jest.fn(),
    onTaskDetailOpen: jest.fn(),
  }));
}

it("presents a focused phone Agenda in one closable dialog and removes it when closed", () => {
  const markup = renderAgenda("2026-04-01", "2026-04-30", "2026-04-30", true, "modal");
  expect(markup).toContain('<dialog aria-label="Schedule agenda"');
  expect(markup).toContain('class="modal-card schedule-agenda-modal"');
  expect(markup).toContain("Repeat next week");
  expect(markup).toContain("Copy meeting plan");
  expect(markup).toContain("– 2026-05-01\nTool room\nBring guards");
  expect(markup).toContain("Daily recap");
  expect(renderAgenda("2026-04-01", "2026-04-30", "2026-04-01")).not.toContain("Daily recap");
  expect(markup).toContain('>Close</button>');
  expect(markup.match(/Meeting 2026-04-30/g)).toHaveLength(1);
  expect(markup).not.toContain("Meeting 2026-04-01");
  const closed = renderAgenda("2026-04-01", "2026-04-30", undefined, false, "modal");
  expect(closed).not.toContain("<dialog");
  expect(closed).not.toContain("Meeting 2026-04-01");

  const bootstrap = createBootstrap();
  const task = bootstrap.tasks[0];
  task.assigneeIds = ["lead-1"];
  bootstrap.actions.push({
    id: "task-edit", timestamp: "2026-04-08T18:00", operation: "update", entityType: "task",
    entityId: task.id, entityLabel: task.title, taskId: task.id, message: "update task",
    changedFields: [], projectId: task.projectId, subsystemId: null, actorMemberId: null, memberIds: [],
  });
  bootstrap.qaFindings.push({
    id: "fit", title: "Bearing fit", projectId: task.projectId, detail: "", targetRefs: [], reportId: null, severity: "high",
    status: "resolved", createdAt: "2026-04-05T18:00", updatedAt: "2026-04-09T18:00",
    retests: [
      { order: 1, reviewedAt: "2026-04-08T18:00", reviewedById: "mentor-1", notes: "", result: "fail" },
      { order: 2, reviewedAt: "2026-04-09T18:00", reviewedById: "mentor-1", notes: "", result: "pass" },
    ],
  });
  bootstrap.testFindings.push({ ...bootstrap.qaFindings[0], testResultId: "run", title: "Spin",
    targetRefs: [{ kind: "task", id: task.id }] });
  expect(dailyRecap("2026-04-09", undefined, bootstrap)).toContain("QA retest 2 · Bearing fit · pass");
  const changes = dailyRecap("2026-04-08", undefined, bootstrap);
  expect(changes).toContain("QA retest 1 · Bearing fit · fail");
  expect(changes).toContain("Test retest 1 · Spin · fail");
  expect(changes).not.toContain("Bearing fit · pass");
  expect(changes).toContain("No time logged.");
  expect(changes).toContain("Owner needed · Assigned to Lead Student");
  expect(dailyRecap("2026-04-08", [], bootstrap)).toBe("");
  const log = { taskId: task.id, participantIds: ["lead-1"], hours: 1 };
  bootstrap.workLogs = [
    { ...log, id: "photo", date: "2026-04-07", notes: "", photoUrl: "photo" },
    { ...log, id: "text", date: "2026-04-08", notes: "Next step" },
  ];
  bootstrap.workLogs.push(
    { ...log, id: "other", taskId: "another-task", date: "2026-04-09", notes: "", photoUrl: "unrelated" },
    { ...log, id: "inferred", date: "2026-04-10", notes: "", photoUrl: "unverified", recordType: "reconstructed" },
  );
  expect(taskHandoff(bootstrap, task)).toMatchObject({ latest: { id: "text" }, photo: { id: "photo" } });
  expect(dailyRecap("2026-04-08", undefined, bootstrap).match(/Initial task/g)).toHaveLength(1);
  submitLocalQaReport(bootstrap, {
    projectId: task.projectId, reportType: "qa", status: "reviewed", result: "iteration-worthy",
    participantIds: ["lead-1"], targetRefs: [{ kind: "task", id: task.id }], summary: "Repeat fit check",
  }, "mentor-1");
  const hold = bootstrap.risks[0];
  const retest = (result: string, operationId: string) => retestLocalFinding(bootstrap, bootstrap.qaFindings[1].id,
    { sourceType: "qa", result, notes: "Trial", operationId }, "mentor-1");
  retest("pass", "resolved");
  expect(hold.status).toBe("resolved");
  expect(bootstrap.tasks[0].isBlocked).toBe(false);
  retest("fail", "reopened");
  expect(bootstrap.tasks[0].isBlocked).toBe(true);
  bootstrap.testFindings[0].status = "open";
  bootstrap.testFindings[0].retests?.pop();
  const handoff = dailyRecap("2026-04-10", [{ ...log, id: "handoff", date: "2026-04-10", notes: "" }], bootstrap);
  expect(handoff).toContain("Open Test: Spin");
  expect(handoff).toContain("Open QA: " + bootstrap.qaFindings[1].title);
  expect(handoff).not.toContain("Open QA: Bearing fit");
  bootstrap.testFindings[0].riskId = hold.id;
  retest("pass", "shared");
  expect(hold.status).toBe("open");
  const review = { id: "request", subject: task.title, projectId: task.projectId, mentorId: "mentor-1",
    requestedById: "lead-1", targetRefs: [{ kind: "task" as const, id: task.id }], createdAt: "2026-04-06T18:00" };
  bootstrap.qaRequests = [{ ...review, status: "requested" }];
  expect(dailyRecap("2026-04-06", undefined, bootstrap)).toContain(task.title + " · QA requested · Mentor");
  expect(dailyRecap("2026-04-06", [], bootstrap)).toBe("");
  bootstrap.qaRequests[0].status = "in-review";
  bootstrap.qaRequests[0].createdAt = "2026-04-07T18:00";
  expect(dailyRecap("2026-04-07", undefined, bootstrap).match(/QA in review · Mentor/g)).toHaveLength(1);
  expect(taskHandoff(bootstrap, task).reviews[0].line).toBe("QA in review · Mentor");
  bootstrap.qaRequests[0].status = "cancelled";
  expect(taskHandoff(bootstrap, task).reviews).toHaveLength(0);
  const request = taskHelp(task, "mentor-1", "Need alignment help");
  bootstrap.risks.push({ ...request, id: "help", createdAt: "2026-04-06T18:00", updatedAt: "2026-04-07T18:00", resolvedAt: null });
  expect(dailyRecap("2026-04-06", undefined, bootstrap)).toContain(request.title + " · Assigned to Mentor · Need alignment help");
  const photoDay = dailyRecap("2026-04-07", undefined, bootstrap);
  expect(photoDay.match(/Help requested/g)).toHaveLength(1);
  expect(photoDay).toContain("Photo attached in Work logs");
  expect(dailyRecap("2026-04-08", bootstrap.workLogs, bootstrap)).toContain("Assigned to Mentor");
  bootstrap.seasons[0].startDate = "2024-01-01";
  bootstrap.seasons[0].endDate = "2024-04-30";
  const date = "2024-04-30";
  const meeting = {
    id: "build", title: "Build", seasonId: bootstrap.seasons[0].id, meetingType: "build" as const, projectIds: [],
    startAt: date + "T18:00", endAt: date + "T20:30", location: "Shop", description: "",
  };
  bootstrap.members.push({ ...bootstrap.members[0], name: "Past member", id: "old", seasonId: "old" });
  bootstrap.attendanceRecords = ["lead-1", "mentor-1", "mentor-1"].map((memberId, i) => ({
    id: String(i), memberId, date, totalHours: 1.5,
  }));
  const attendance = () => renderToStaticMarkup(React.createElement(MeetingAttendanceModal, {
    bootstrap, meeting, reload: jest.fn(), onUnauthorized: jest.fn(), onClose: jest.fn(),
  }));
  const rows = attendance();
  expect(rows).toContain("Recorded 1.5 h");
  expect(rows).toContain("Multiple records");
  expect(rows).toContain('value="2.5"');
  expect(rows).toContain("Save changes (0)");
  expect(rows).not.toContain("Past member");
  const edits = new Map([
    ["student-1", { previousHours: null, name: "Student" }],
    ["lead-1", { previousHours: 1.5, name: "Lead Student", hours: "1.75" }],
  ]);
  const batch = () => attendanceBatch(bootstrap, meeting.seasonId, date, "2", edits);
  expect(batch().entries).toEqual(expect.arrayContaining([
    { memberId: "student-1", previousHours: null, totalHours: 2 },
    { memberId: "lead-1", previousHours: 1.5, totalHours: 1.75 },
  ]));
  bootstrap.attendanceRecords[0].totalHours = 3;
  expect(batch().entries).toHaveLength(0);
  expect(batch().rows.find(row => row.memberId === "lead-1")?.changed).toBe(true);
  edits.delete("lead-1");
  expect(batch().entries).toEqual([{ memberId: "student-1", previousHours: null, totalHours: 2 }]);
  edits.set("old", { name: "Past member", previousHours: null });
  expect(batch().unavailable.has("old")).toBe(true);
  expect(batch().entries).toHaveLength(0);
  Object.assign(meeting, { date: "2024-04-29" });
  expect(attendance()).toContain("Attendance · 2024-04-29");
  expect(attendance()).not.toContain("Save changes");
  expect(nextWeek(new Date(2026, 3, 8, 20, 30).toISOString())).toBe("2026-04-15T20:30");
  expect(nextWeek("2026-04-08")).toBe("2026-04-15");
  meeting.startAt = "2024-05-01T18:00";
  expect(attendance()).toBe("");
});

it("retires meeting saves across close/reopen and blocks duplicate submissions", async () => {
  const slots: unknown[] = [];
  let cursor = 0;
  const pendingEffects: Array<() => void> = [];
  const listeners = new Map<string, () => void>();
  const previousWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", { configurable: true, value: {
    location: { search: "", pathname: "/", hash: "" },
    addEventListener: (name: string, callback: () => void) => listeners.set(name, callback),
    removeEventListener: (name: string) => listeners.delete(name),
  } });
  const spies = [
    jest.spyOn(React, "useState").mockImplementation((initial?: unknown) => {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
      return [slots[index], (next: unknown) => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }];
    }),
    jest.spyOn(React, "useRef").mockImplementation((initial) => (slots[cursor++] ??= { current: initial }) as ReturnType<typeof React.useRef>),
    jest.spyOn(React, "useMemo").mockImplementation((factory) => factory()),
    jest.spyOn(React, "useCallback").mockImplementation((callback) => callback),
    jest.spyOn(React, "useImperativeHandle").mockImplementation(() => {}),
    jest.spyOn(React, "useEffect").mockImplementation((effect, dependencies) => {
      const index = cursor++;
      const previous = slots[index] as { dependencies?: React.DependencyList; cleanup?: () => void } | undefined;
      if (!previous || dependencies?.some((dependency, i) => !Object.is(dependency, previous.dependencies?.[i]))) {
        pendingEffects.push(() => { previous?.cleanup?.(); slots[index] = { dependencies, cleanup: effect() }; });
      }
    }),
  ];
  try {
    let finish!: () => void;
    const onSaveMeeting = jest.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const props: React.ComponentProps<typeof ScheduleAgendaPanel> = {
      bootstrap: createBootstrap(), isAllProjectsView: true, selectedDate: "2026-04-29", startDate: "2026-04-01", endDate: "2026-04-30", events: [],
      onUnauthorized: jest.fn(), onSaveMeeting, onSaveTimelineMilestone: jest.fn(), onDeleteTimelineMilestone: jest.fn(), onTaskDetailOpen: jest.fn(),
    };
    const render = () => {
      cursor = 0;
      const panel = (ScheduleAgendaPanel as unknown as { render: (props: React.ComponentProps<typeof ScheduleAgendaPanel>, ref: null) => React.ReactElement<{ children: React.ReactElement[] }> }).render(props, null);
      pendingEffects.splice(0).forEach((effect) => effect());
      return panel.props.children[2].props as React.ComponentProps<typeof import("../MeetingScheduleModal").MeetingScheduleModal>;
    };
    render();
    listeners.get("mission-control:open-meeting")!();
    render().setDraft((draft) => ({ ...draft, title: "Original" }));
    const meeting = render();
    expect(meeting.draft).toMatchObject({ startAt: "2026-04-29T18:00", endAt: "2026-04-29T20:00", projectIds: [] });
    const event = { preventDefault: jest.fn() } as never;
    meeting.onSubmit(event);
    meeting.onSubmit(event);
    expect(onSaveMeeting).toHaveBeenCalledTimes(1);
    render().onClose();
    listeners.get("mission-control:open-meeting")!();
    render().setDraft((draft) => ({ ...draft, title: "New draft" }));
    props.presentation = "modal";
    props.isVisible = true;
    expect(render()).toMatchObject({ isOpen: true, draft: { title: "New draft" } });
    props.isVisible = false;
    expect(render()).toMatchObject({ isOpen: true, draft: { title: "New draft" } });
    props.presentation = "inline";
    expect(render()).toMatchObject({ isOpen: true, draft: { title: "New draft" } });
    finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(render()).toMatchObject({ isOpen: true, isSaving: false, error: null, draft: { title: "New draft" } });
  } finally {
    spies.forEach((spy) => spy.mockRestore());
    Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
  }
});
