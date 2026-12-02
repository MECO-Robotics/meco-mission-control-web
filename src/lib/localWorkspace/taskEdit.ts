import { buildTaskDependencyPayload } from "@/features/workspace/tasks/domain/taskPayloadNormalization";
import { isTaskDependencySatisfied } from "@/features/workspace/shared/task/taskPlanningInternals";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskDependencyPayload, TaskEditCommand } from "@/types/payloads/task";

function key(value: unknown) {
  return JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
}

export function applyLocalTaskEdit(snapshot: BootstrapPayload, taskId: string, task: Record<string, unknown>, command: TaskEditCommand, newId: () => string) {
  const { expected, dependencyEdit, ...fields } = command;
  const patch: Record<string, unknown> = {};
  const conflict = (field: string) => Object.assign(new Error(`This task's ${field} changed since you opened it. Refresh and reopen the task to review the latest changes.`), { statusCode: 409 });
  for (const [field, value] of Object.entries(fields)) {
    const current = task[field] ?? (field === "photoUrl" ? "" : null);
    if (expected) {
      if (!Object.hasOwn(expected, field)) throw new Error(`Missing original value for ${field}.`);
      if (key(current) === key(value) || key(expected[field]) === key(value)) continue;
      if (key(current) !== key(expected[field])) throw conflict(field);
    }
    patch[field] = value;
  }
  if (dependencyEdit) {
    const existing = snapshot.taskDependencies.filter(edge => edge.taskId === taskId);
    const payload = (edge: typeof existing[number]) => buildTaskDependencyPayload(taskId, edge);
    const keys = (edges: TaskDependencyPayload[]) => key(edges.map(key).sort());
    const current = keys(existing.map(payload));
    if ([...dependencyEdit.before, ...dependencyEdit.after].some(edge => edge.taskId !== taskId)) throw new Error("Dependencies must belong to the edited task.");
    if (current !== keys(dependencyEdit.after)) {
      if (current !== keys(dependencyEdit.before)) throw conflict("dependencies");
      const desired = dependencyEdit.after.map(edge => {
        const index = existing.findIndex(record => key(payload(record)) === key(edge));
        return index < 0 ? { ...edge, id: newId(), createdAt: new Date().toISOString() } : existing.splice(index, 1)[0];
      });
      const otherEdges = snapshot.taskDependencies.filter(edge => edge.taskId !== taskId);
      const pending: string[] = [];
      for (const edge of desired) {
        const targets = edge.kind === "task" ? snapshot.tasks : edge.kind === "milestone" ? snapshot.milestones : snapshot.partInstances;
        if (!targets.some(target => target.id === edge.refId) || (edge.kind === "task" && edge.refId === taskId)) {
          throw new Error("Choose an existing dependency target other than this task.");
        }
        if ((patch.status ?? task.status) === "complete" && !isTaskDependencySatisfied(edge, snapshot)) {
          throw conflict("required dependencies");
        }
        if (edge.kind === "task" && edge.dependencyType === "hard") pending.push(edge.refId);
      }
      const visited = new Set<string>();
      while (pending.length) {
        const id = pending.pop()!;
        if (id === taskId) throw new Error("Hard task dependencies cannot create a cycle.");
        if (visited.has(id)) continue;
        visited.add(id);
        for (const edge of otherEdges) {
          if (edge.taskId === id && edge.kind === "task" && edge.dependencyType === "hard") pending.push(edge.refId);
        }
      }
      snapshot.taskDependencies = [...otherEdges, ...desired];
    }
  }
  return patch;
}
