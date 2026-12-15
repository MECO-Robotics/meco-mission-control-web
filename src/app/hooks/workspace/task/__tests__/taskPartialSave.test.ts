import { useCallback, useState, useRef } from "react";
import { useTaskEditor } from "../useTaskEditor";
import { createBootstrap } from "@/lib/appUtilsTestFixtures";
import { createTask, updateTaskRecord } from "@/lib/auth/records/task";
import * as relations from "@/lib/auth/records/taskRelations";

jest.mock("react", () => ({ ...jest.requireActual("react"), useState: jest.fn(), useRef: jest.fn(), useEffect: jest.fn(), useCallback: jest.fn() }));
jest.mock("@/lib/auth/records/task");
jest.mock("@/lib/auth/records/taskRelations");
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
    bootstrap, scopedBootstrap: bootstrap, selectedProjectId, selectedSeasonId: null,
    setBootstrap: (next) => {
      dependencies.bootstrap = typeof next === "function" ? next(dependencies.bootstrap) : next;
      dependencies.scopedBootstrap = dependencies.bootstrap;
    },
    setDataMessage: jest.fn(), handleUnauthorized: jest.fn(), loadWorkspace: jest.fn(async () => true), enqueueTaskEditNotice: jest.fn(),
  };
  const Render = () => { cursor = 0; return useTaskEditor(dependencies); };
  const saved = { ...bootstrap.tasks[0], id: "new-task" };
  jest.mocked(createTask).mockResolvedValue(saved);
  jest.mocked(updateTaskRecord).mockResolvedValue(saved);
  jest.mocked(relations.createTaskDependencyRecord).mockImplementation(async (payload) => ({ ...payload, id: "saved-edge", createdAt: "2026-09-08" }));
  Render().openCreateTaskModal();
  Render().setTaskDraft((draft) => ({
  ...draft, title: "Retry task", summary: "Retain writes", taskDependencies: [{ id: "draft-edge", kind: "task", refId: bootstrap.tasks[0].id, requiredState: "complete", dependencyType: "hard" }] }));
  return { render: Render, dependencies, saved };
}
const event = { preventDefault: jest.fn() } as never;
beforeEach(() => jest.resetAllMocks());

it("retries dependency creation after the Task write has succeeded", async () => {
  const { render } = setup();
  jest.mocked(relations.createTaskDependencyRecord).mockRejectedValueOnce(new Error("dependency unavailable"));
  let finishCreate!: () => void;
  const saved = { ...createBootstrap().tasks[0], id: "new-task" };
  jest.mocked(createTask).mockImplementationOnce(() => new Promise((resolve) => { finishCreate = () => resolve(saved); }));
  const pending = render().handleTaskSubmit(event);
  await render().handleTaskSubmit(event);
  expect(createTask).toHaveBeenCalledTimes(1);
  finishCreate();
  await pending;
  expect(render().activeTaskId).toBe("new-task");
  expect(render().taskModalMode).toBe("edit");
  expect(render().taskSaveError).toBe("dependency unavailable");
  expect(render().taskDraft.title).toBe("Retry task");
  await render().handleTaskSubmit(event);
  expect(createTask).toHaveBeenCalledTimes(1);
  expect(updateTaskRecord).toHaveBeenCalledTimes(1);
  expect(relations.createTaskDependencyRecord).toHaveBeenCalledTimes(2);
  expect(render().taskModalMode).toBeNull();
});

it("keeps the opening values across workspace refresh, a lost reply and a conflicting retry", async () => {
  const { render, dependencies } = setup();
  const task = dependencies.bootstrap.tasks[0];
  // The project view omits a completed prerequisite in another project.
  const prerequisite = { ...task, id: "other", projectId: "other-project", status: "complete" as const };
  dependencies.bootstrap = { ...dependencies.bootstrap, tasks: [task, prerequisite],
    taskDependencies: [{ id: "hidden-edge", taskId: task.id, refId: prerequisite.id, kind: "task", dependencyType: "hard", requiredState: "complete", createdAt: "today" }] };
  render().openEditTaskModal(task);
  expect(render().taskDraft.taskDependencies).toMatchObject([{ id: "hidden-edge" }]);
  render().setTaskDraft(current => ({ ...current, title: "Edited from web" }));
  dependencies.bootstrap = { ...dependencies.bootstrap, tasks: [{ ...task, title: "Another editor's title" }],
    taskDependencies: [{ id: "new-edge", taskId: task.id, refId: "other", kind: "task", dependencyType: "soft", requiredState: "complete", createdAt: "today" }] };
  dependencies.scopedBootstrap = dependencies.bootstrap;
  jest.mocked(updateTaskRecord).mockRejectedValueOnce(new Error("Lost response"))
    .mockRejectedValueOnce(Object.assign(new Error("Refresh and reopen"), { statusCode: 409 }));
  await render().handleTaskSubmit(event);
  await render().handleTaskSubmit(event);
  const command = { title: "Edited from web", expected: { title: task.title } };
  expect(jest.mocked(updateTaskRecord).mock.calls.map(call => call[1])).toEqual([command, command]);
  expect(relations.deleteTaskDependencyRecord).not.toHaveBeenCalled();
  expect(render().taskSaveError).toBe("Refresh and reopen");
  expect(render().taskDraft.title).toBe("Edited from web");
  expect(dependencies.loadWorkspace).toHaveBeenCalledTimes(1);
});
