import type {
  TaskEditCommand,
  TaskDependencyDraft,
  TaskDependencyPayload,
  TaskPayload,
} from "@/types/payloads/task";

export function taskCreationProblem(draft: { title?: unknown; summary?: unknown; status?: unknown }) {
  if (typeof draft.title !== "string" || draft.title.trim().length < 3) return "Enter a title with at least 3 characters.";
  if (typeof draft.summary !== "string") return "Summary must be text.";
  if (draft.status === "complete") return "Create the task before completing it.";
  return null;
}

export function normalizeTaskPayload(taskDraft: TaskPayload): TaskPayload {
  return {
    ...taskDraft,
    title: taskDraft.title.trim(),
    summary: taskDraft.summary.trim(),
    checklistItems: taskDraft.checklistItems.map(line => line.trim()).filter(Boolean),
    manufacturingDetails: taskDraft.manufacturingDetails && {
      ...taskDraft.manufacturingDetails,
      tolerances: taskDraft.manufacturingDetails.tolerances.map((line) => line.trim()).filter(Boolean),
      qaRequirements: taskDraft.manufacturingDetails.qaRequirements.map((line) => line.trim()).filter(Boolean),
    },
    assigneeIds: Array.from(new Set(taskDraft.assigneeIds)),
    taskDependencies: (taskDraft.taskDependencies ?? []).map((dependency) => ({
      ...dependency,
      refId: dependency.refId.trim(),
      ...(dependency.requiredState === undefined ? {} : { requiredState: dependency.requiredState.trim() }),
    })),
  };
}

export function buildTaskDependencyPayload(
  taskId: string,
  dependency: TaskDependencyDraft,
): TaskDependencyPayload {
  return {
    taskId,
    kind: dependency.kind,
    refId: dependency.refId.trim(),
    ...(dependency.requiredState === undefined ? {} : { requiredState: dependency.requiredState.trim() }),
    ...(dependency.requiredCondition ? { requiredCondition: dependency.requiredCondition } : {}),
    dependencyType: dependency.dependencyType,
  };
}

export interface TaskOpening {
  taskId: string;
  original: Partial<TaskPayload>;
  draft: TaskPayload;
}

function dependencies(taskId: string, rows: TaskPayload["taskDependencies"]) {
  return (rows ?? []).map(edge => buildTaskDependencyPayload(taskId, edge));
}

// Creation starts with no edges. The same conditional edit handles initial links and later retries.
export function taskChanges({ taskId, original, draft }: TaskOpening, payload: TaskPayload): { command: TaskEditCommand; nextOpening: TaskOpening } | null {
  const { status, taskDependencies, ...fields } = payload;
  const editable = status === "unrecorded" ? fields : { ...fields, status };
  const changed = Object.entries(editable).filter(([name, value]) =>
    JSON.stringify(value) !== JSON.stringify(draft[name as keyof TaskPayload]),
  );
  const before = dependencies(taskId, draft.taskDependencies);
  const after = dependencies(taskId, taskDependencies);
  const sameLinks = JSON.stringify(before) === JSON.stringify(after);
  if (!changed.length && sameLinks) return null;
  const expected = Object.fromEntries(changed.map(([name]) => [
    name, original[name as keyof TaskPayload] ?? (name === "photoUrl" ? "" : null),
  ]));
  const updates = Object.fromEntries(changed);
  return {
    command: { ...updates, expected, ...(sameLinks ? {} : { dependencyEdit: { before, after } }) },
    // Only advance expectations for fields this command writes.
    nextOpening: { taskId, original: { ...original, ...updates }, draft: payload },
  };
}
