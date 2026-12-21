import { useCallback, useState, useRef } from "react";
import { useTaskEditor } from "../useTaskEditor";
import { createBootstrap } from "@/lib/appUtilsTestFixtures";
import { createTask, updateTaskRecord } from "@/lib/auth/records/task";

jest.mock("react", () => ({ ...jest.requireActual("react"), useState: jest.fn(), useRef: jest.fn(), useEffect: jest.fn(), useLayoutEffect: (effect: () => void) => effect(), useCallback: jest.fn() }));
jest.mock("@/lib/auth/records/task");
jest.mock("@/lib/auth/records/reporting");

// Command tests retain state between calls; real React lifecycle behavior is
// exercised separately in the browser, including scope effects and cleanup.
function setup(selectedProjectId: string | null = null) {
  const slots: unknown[] = [];
  let cursor = 0;
  jest.mocked(useState).mockImplementation((initial?: unknown) => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
    return [slots[index], (next: unknown) => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }];
  });
  jest.mocked(useRef).mockImplementation((initial) => (slots[cursor++] ??= { current: initial }) as ReturnType<typeof useRef>);
  jest.mocked(useCallback).mockImplementation((callback) => callback);
  const bootstrap = createBootstrap();
  const dependencies: Parameters<typeof useTaskEditor>[0] = {
    canApplyTaskDelta: true, bootstrap, scopedBootstrap: bootstrap, selectedProjectId, selectedSeasonId: null,
    setBootstrap: (next) => {
      dependencies.bootstrap = typeof next === "function" ? next(dependencies.bootstrap) : next;
      dependencies.scopedBootstrap = dependencies.bootstrap;
    },
    setDataMessage: jest.fn(), handleUnauthorized: jest.fn(), loadWorkspace: jest.fn(async () => true), enqueueTaskEditNotice: jest.fn(),
  };
  const Render = () => { cursor = 0; return useTaskEditor(dependencies); };
  const saved = { ...bootstrap.tasks[0], id: "new-task" };
  jest.mocked(createTask).mockResolvedValue(saved);
  jest.mocked(updateTaskRecord).mockResolvedValue({ item: saved });
  Render().openCreateTaskModal();
  Render().setTaskDraft((draft) => ({
  ...draft, title: "Retry task", summary: "Retain writes", checklistItems: [" Cut, drill ", "", "Fit", "Fit"], taskDependencies: [{ id: "draft-edge", kind: "task", refId: bootstrap.tasks[0].id, requiredState: "complete", dependencyType: "hard" }] }));
  return { render: Render, dependencies, saved };
}
const event = { preventDefault: jest.fn() } as never;
beforeEach(() => jest.resetAllMocks());

it("retries partial task saves and reconciles subsequent edits against audit history", async () => {
  const { render, dependencies } = setup();
  jest.mocked(createTask).mockRejectedValueOnce(new Error("Lost create response"));
  await render().handleTaskSubmit(event);
  expect(render().taskSaveError).toBe("Lost create response");
  expect(render().taskModalMode).toBe("create");
  jest.mocked(updateTaskRecord).mockRejectedValueOnce(new Error("dependency unavailable"));
  let finishCreate!: () => void;
  const saved = { ...createBootstrap().tasks[0], id: "new-task" };
  jest.mocked(createTask).mockImplementationOnce(() => new Promise((resolve) => { finishCreate = () => resolve(saved); }));
  const pending = render().handleTaskSubmit(event);
  await render().handleTaskSubmit(event);
  expect(createTask).toHaveBeenCalledTimes(2);
  finishCreate();
  await pending;
  expect(render().activeTaskId).toBe("new-task");
  expect(render().taskModalMode).toBe("edit");
  expect(render().taskSaveError).toBe("dependency unavailable");
  expect(render().taskDraft.title).toBe("Retry task");
  render().setTaskDraft(draft => ({ ...draft, taskDependencies: [] }));
  await render().handleTaskSubmit(event);
  expect(createTask).toHaveBeenCalledTimes(2);
  const [first, retry] = jest.mocked(createTask).mock.calls;
  expect(first[0].checklistItems).toEqual(["Cut, drill", "Fit", "Fit"]);
  expect(first[1]).toEqual(expect.stringMatching(/^operation-/));
  expect(retry.slice(0, 2)).toEqual(first.slice(0, 2));
  const command = { expected: {}, dependencyEdit: {
    before: [], after: [{ taskId: saved.id, refId: createBootstrap().tasks[0].id, kind: "task", requiredState: "complete", dependencyType: "hard" }],
  } };
  expect(jest.mocked(updateTaskRecord).mock.calls.map(call => call[1])).toEqual([
    command, command, { expected: {}, dependencyEdit: { before: command.dependencyEdit.after, after: [] } },
  ]);
  expect(render().taskModalMode).toBeNull();

  // A subsequent text-only edit can update the existing row and its history together.
  const firstTask = dependencies.bootstrap.tasks[0];
  const item = { ...firstTask, title: "Revised" };
  const action = {
    id: "revision", timestamp: "2026-01-01", operation: "update" as const, entityType: "task",
    entityId: item.id, entityLabel: item.title, message: "update task", changedFields: ["title"],
    taskId: item.id, projectId: item.projectId, subsystemId: null, actorMemberId: null, memberIds: [],
  };
  render().openEditTaskModal(firstTask);
  render().setTaskDraft(draft => ({ ...draft, title: item.title }));
  const previousActionId = dependencies.bootstrap.actions[0]?.id ?? null;
  jest.mocked(updateTaskRecord).mockResolvedValueOnce({ item, delta: { action, previousActionId } });
  await render().handleTaskSubmit(event);
  expect(dependencies.bootstrap.tasks[0]).toBe(item);
  expect(dependencies.bootstrap.actions[0]).toBe(action);
  expect(dependencies.loadWorkspace).toHaveBeenCalledTimes(1);

  render().openEditTaskModal(item);
  render().setTaskDraft(draft => ({ ...draft, title: "Again" }));
  jest.mocked(updateTaskRecord).mockResolvedValueOnce({
    item: { ...item, title: "Again" }, delta: { action, previousActionId: "intervening-write" },
  });
  await render().handleTaskSubmit(event);
  expect(dependencies.loadWorkspace).toHaveBeenCalledTimes(2);
});

it("keeps the opening values across workspace refresh, a lost reply and a conflicting retry", async () => {
  const { render, dependencies } = setup();
  expect(render().taskDraft.ownerId).toBeNull();
  const task = { ...dependencies.bootstrap.tasks[0], assigneeIds: ["lead-1"] };
  // The project view omits a completed prerequisite in another project.
  const prerequisite = { ...task, id: "other", projectId: "other-project", status: "complete" as const };
  dependencies.bootstrap = { ...dependencies.bootstrap, tasks: [task, prerequisite],
    taskDependencies: [{ id: "hidden-edge", taskId: task.id, refId: prerequisite.id, kind: "task", dependencyType: "hard", requiredState: "complete", createdAt: "today" }] };
  render().openTaskForMember("student-1", task);
  expect(render().taskDraft).toMatchObject({ ownerId: "student-1", assigneeIds: ["lead-1", "student-1"], mentorId: task.mentorId });
  expect(render().taskDraft.taskDependencies).toMatchObject([{ id: "hidden-edge" }]);
  const original = render().taskDraft;
  render().setTaskDraft(current => ({ ...current, taskDependencies: current.taskDependencies?.map(edge => ({
    ...edge, kind: "milestone", refId: "",
  })) }));
  await render().handleTaskSubmit(event);
  expect(updateTaskRecord).not.toHaveBeenCalled();
  expect(render().taskSaveError).toMatch(/Choose a target/);
  render().setTaskDraft({ ...original, title: "Edited from web" });
  dependencies.bootstrap = { ...dependencies.bootstrap, tasks: [{ ...task, title: "Another editor's title" }],
    taskDependencies: [{ id: "new-edge", taskId: task.id, refId: "other", kind: "task", dependencyType: "soft", requiredState: "complete", createdAt: "today" }] };
  dependencies.scopedBootstrap = dependencies.bootstrap;
  jest.mocked(updateTaskRecord).mockRejectedValueOnce(new Error("Lost response"))
    .mockRejectedValueOnce(Object.assign(new Error("Refresh and reopen"), { statusCode: 409 }));
  await render().handleTaskSubmit(event);
  await render().handleTaskSubmit(event);
  const command = {
    title: "Edited from web", ownerId: "student-1", assigneeIds: ["lead-1", "student-1"],
    expected: { title: task.title, ownerId: null, assigneeIds: ["lead-1"] },
  };
  expect(jest.mocked(updateTaskRecord).mock.calls.map(call => call[1])).toEqual([command, command]);
  expect(render().taskSaveError).toBe("Refresh and reopen");
  expect(render().taskDraft.title).toBe("Edited from web");
  expect(dependencies.loadWorkspace).toHaveBeenCalledTimes(1);
});
