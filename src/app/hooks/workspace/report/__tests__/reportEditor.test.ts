import { useCallback, useEffect, useRef, useState } from "react";
import { createBootstrap } from "@/lib/appUtilsTestFixtures";
import type { AppWorkspaceModel } from "@/app/hooks/useAppWorkspaceModel";
import { createWorkLogRecord, createQaReportRecord, createQaRequestRecord } from "@/lib/auth/records/reporting";
import { useAppWorkspaceReportEditor } from "../useAppWorkspaceReportEditor";

jest.mock("react", () => ({ ...jest.requireActual("react"), useCallback: jest.fn((callback) => callback), useEffect: jest.fn(), useRef: jest.fn(), useState: jest.fn() }));

jest.mock("@/lib/auth/records/reporting", () => ({ createWorkLogRecord: jest.fn(), createQaReportRecord: jest.fn(), createQaRequestRecord: jest.fn(), createTestResultRecord: jest.fn() }));

function setup() {
  const slots: unknown[] = [];
  let cursor = 0;
  const effects: (() => void)[] = [];
  jest.mocked(useRef).mockImplementation((initial) => (slots[cursor++] ??= { current: initial }) as ReturnType<typeof useRef>);
  jest.mocked(useState).mockImplementation((initial?: unknown) => {
    const index = cursor++;
    const slot = (slots[index] ??= { value: initial, set: (next: unknown) => { slot.value = typeof next === "function" ? next(slot.value) : next; } }) as { value: unknown; set: (next: unknown) => void };
    return [slot.value, slot.set];
  });
  jest.mocked(useCallback).mockImplementation((callback, dependencies) => {
    const index = cursor++;
    const previous = slots[index] as { callback: typeof callback; dependencies: typeof dependencies } | undefined;
    if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) slots[index] = { callback, dependencies };
    return (slots[index] as { callback: typeof callback }).callback;
  });
  jest.mocked(useEffect).mockImplementation((effect, dependencies) => {
    const index = cursor++;
    const previous = slots[index] as { dependencies: typeof dependencies; cleanup?: () => void } | undefined;
    if (!previous || dependencies?.some((value, i) => !Object.is(value, previous.dependencies?.[i]))) {
      effects.push(() => {
        previous?.cleanup?.();
        slots[index] = { dependencies, cleanup: effect() };
      });
    }
  });
  const bootstrap = createBootstrap();
  const task = { ...bootstrap.tasks[0], id: "selected-task", projectId: "selected-project", workstreamIds: ["selected-workflow"], targetRiskId: "selected-risk" };
  const milestone = { ...bootstrap.milestones[0], id: "selected-milestone", projectIds: ["selected-project"] };
  bootstrap.tasks.push(task);
  bootstrap.milestones.push(milestone);
  const state = {
    bootstrap, scopedBootstrap: bootstrap, activePersonFilter: [] as string[], selectedProjectId: null as string | null, selectedSeasonId: null as string | null,
    sessionUser: { accountId: "account-lead", email: bootstrap.members[0].email, name: bootstrap.members[0].name } as AppWorkspaceModel["sessionUser"], signedInMember: bootstrap.members[0] as AppWorkspaceModel["signedInMember"], isPublicDemoSession: false,
    loadWorkspace: jest.fn(async () => true), handleUnauthorized: jest.fn(), setDataMessage: jest.fn(),
    workLogDraft: {} as AppWorkspaceModel["workLogDraft"], qaReportDraft: {} as AppWorkspaceModel["qaReportDraft"], milestoneReportDraft: {} as AppWorkspaceModel["milestoneReportDraft"], milestoneReportFindings: "", activeTimelineTaskDetailId: task.id,
    taskModalMode: "edit" as string | null,
    workLogModalMode: null as string | null, qaReportModalMode: null as string | null, milestoneReportModalMode: null as string | null,
    taskEditor: { leaveTaskDetails: jest.fn((taskId?: string) => {
      state.activeTimelineTaskDetailId = "";
      state.taskModalMode = null;
      return () => { state.activeTimelineTaskDetailId = taskId ?? ""; };
    }) },
    setWorkLogModalMode: jest.fn((mode: string | null) => { state.workLogModalMode = mode; }),
    setQaReportModalMode: jest.fn((mode: string | null) => { state.qaReportModalMode = mode; }),
    setMilestoneReportModalMode: jest.fn((mode: string | null) => { state.milestoneReportModalMode = mode; }),
    setWorkLogDraft: jest.fn((draft: AppWorkspaceModel["workLogDraft"]) => { state.workLogDraft = draft; }),
    setQaReportDraft: jest.fn((draft: AppWorkspaceModel["qaReportDraft"]) => { state.qaReportDraft = draft; }),
    setMilestoneReportDraft: jest.fn((draft: AppWorkspaceModel["milestoneReportDraft"]) => { state.milestoneReportDraft = draft; }),
    setMilestoneReportFindings: jest.fn((findings: string) => { state.milestoneReportFindings = findings; }),
  };
  const Render = () => {
    cursor = 0;
    const result = useAppWorkspaceReportEditor(state as unknown as AppWorkspaceModel);
    effects.splice(0).forEach((effect) => effect());
    return result;
  };
  const unmount = () => slots.forEach((slot) => (slot as { cleanup?: () => void } | undefined)?.cleanup?.());
  return { state, render: Render, task, milestone, unmount };
}

function acceptedQaRequest(task: { id: string; projectId: string }, id: string) {
  return {
    id, projectId: task.projectId, targetRefs: [{ kind: "task" as const, id: task.id }],
    subject: "QA request", mentorId: "mentor-1", requestedById: "student-1",
    createdAt: "2026-10-16T12:00:00Z", status: "requested" as const,
  };
}

it("hands an eligible assigned student to the assigned mentor through one QA request", async () => {
  const { state, render, task } = setup();
  state.signedInMember = state.bootstrap.members.find((member) => member.id === "student-1")!;
  task.status = "in-progress";
  task.assigneeIds = ["student-1"];
  task.mentorId = "mentor-1";
  jest.mocked(createQaRequestRecord).mockResolvedValueOnce(acceptedQaRequest(task, "accepted-request") as never);
  const request = render().requestTaskQa;
  await Promise.all([request(task.id), request(task.id)]);
  expect(createQaRequestRecord).toHaveBeenCalledTimes(1);
  expect(createQaRequestRecord).toHaveBeenCalledWith({ projectId: task.projectId, targetRefs: [{ kind: "task", id: task.id }], subject: `${task.title} — QA request`, mentorId: "mentor-1" }, state.handleUnauthorized, "lead-1");
  expect(state.loadWorkspace).toHaveBeenCalledTimes(1);
});

beforeEach(() => jest.clearAllMocks());

it("requires an explicit scoped work log task and closes an acknowledged save even if refresh fails", async () => {
  const { state, render, task } = setup();
  const form = { preventDefault: jest.fn() } as never;
  state.activePersonFilter = [state.bootstrap.members[1].id];
  render().openCreateWorkLogModal();
  expect(state.workLogDraft.participantIds).toEqual([state.signedInMember!.id]);
  expect(state.workLogDraft.taskId).toBe("");
  await render().handleWorkLogSubmit(form);
  render().openCreateWorkLogModal(task.id);
  expect(state.workLogDraft.taskId).toBe(task.id);
  state.scopedBootstrap = { ...state.bootstrap, tasks: [state.bootstrap.tasks[0]] };
  await render().handleWorkLogSubmit(form);
  expect(createWorkLogRecord).not.toHaveBeenCalled();
  expect(state.workLogModalMode).toBe("create");
  render().openCreateWorkLogModal(task.id);
  expect(state.workLogDraft.taskId).toBe("");

  state.scopedBootstrap = state.bootstrap;
  render().openCreateWorkLogModal(task.id);
  jest.mocked(createWorkLogRecord).mockResolvedValueOnce({} as never);
  state.loadWorkspace.mockResolvedValueOnce(false);
  await render().handleWorkLogSubmit(form);
  expect(createWorkLogRecord).toHaveBeenCalledWith(expect.objectContaining({ taskId: task.id }), state.handleUnauthorized);
  expect(createWorkLogRecord).toHaveBeenCalledTimes(1);
  expect(state.workLogModalMode).toBeNull();
  expect(render().isSavingWorkLog).toBe(false);
});

it("requires an explicit scoped QA task and prevents unauthorized review", async () => {
  const { state, render, task } = setup();
  const form = { preventDefault: jest.fn() } as never;
  render().openCreateQaReportModal();
  expect(state.qaReportDraft).toMatchObject({ projectId: "", targetRefs: [] });
  await render().handleQaReportSubmit(form);
  render().openCreateQaReportModal(task.id);
  expect(state.qaReportDraft).toMatchObject({ projectId: task.projectId, targetRefs: [{ kind: "task", id: task.id }] });
  state.scopedBootstrap = { ...state.bootstrap, tasks: [state.bootstrap.tasks[0]] };
  await render().handleQaReportSubmit(form);
  expect(createQaReportRecord).not.toHaveBeenCalled();
  render().openCreateQaReportModal(task.id);
  expect(state.qaReportDraft).toMatchObject({ projectId: "", targetRefs: [] });
  render().closeQaReportModal();

  state.scopedBootstrap = state.bootstrap;
  state.signedInMember = state.bootstrap.members.find((member) => member.role === "student")!;
  render().openCreateQaReportModal(task.id);
  expect(state.qaReportModalMode).toBeNull();
  state.qaReportModalMode = "create";
  await render().handleQaReportSubmit({ preventDefault: jest.fn() } as never, "reviewed");
  expect(createQaReportRecord).not.toHaveBeenCalled();
  expect(state.setDataMessage).toHaveBeenCalledWith("Only the signed-in mentor or admin can approve a QA report.");
});
