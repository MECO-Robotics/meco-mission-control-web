import { assertDependenciesRemovable, taskIncludesPlacement } from "./recordReferences";
import { localCommandError, newLocalId, selectedIds } from "./commandValues";
import { buildTaskDependencyPayload } from "@/lib/appUtils/taskTargets/commands";
import { resolveTaskTargetIds, taskPartPlacement } from "@/lib/appUtils/taskTargets/normalization";
import { taskAssigneeIds } from "@/lib/appUtils/taskTargets/conversions";
import { getWorkTypesForProject } from "@/lib/taskDisciplines";
import { isTaskDependencySatisfied } from "@/lib/taskDependencies";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskDependencyPayload, TaskEditCommand } from "@/types/payloads/task";

function key(value: unknown) {
  return JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
}

function taskSelections(snapshot: BootstrapPayload, task: Record<string, unknown>) {
  return {
    ...resolveTaskTargetIds(snapshot, {
      subsystemIds: selectedIds(task.subsystemIds),
      mechanismIds: selectedIds(task.mechanismIds),
      partInstanceIds: selectedIds(task.partInstanceIds),
    }),
    workstreamIds: selectedIds(task.workstreamIds),
    assigneeIds: taskAssigneeIds({
      ownerId: typeof task.ownerId === "string" ? task.ownerId : null,
      assigneeIds: selectedIds(task.assigneeIds),
    }),
  };
}

export function checkedTaskSelections(
  snapshot: BootstrapPayload,
  task: Record<string, unknown>,
  project: BootstrapPayload["projects"][number],
) {
  const selection = taskSelections(snapshot, task);
  const { subsystemIds, mechanismIds, partInstanceIds, workstreamIds } = selection;
  if (!getWorkTypesForProject(snapshot, project).some(type => type.id === task.workTypeId)) {
    throw localCommandError("Choose an active work type for this project.", 400);
  }
  if (workstreamIds.some(id => !snapshot.workstreams.some(stream => stream.id === id && stream.projectId === project.id))) {
    throw localCommandError("Choose workstreams from the task's project.", 400);
  }
  if (project.projectType === "robot" && !subsystemIds.length) {
    throw localCommandError("Select at least one subsystem, mechanism, or part instance target.", 400);
  }
  if (subsystemIds.some(id => !snapshot.subsystems.some(row => row.id === id && row.projectId === project.id)) ||
      mechanismIds.some(id => !snapshot.mechanisms.some(row => row.id === id && subsystemIds.includes(row.subsystemId))) ||
      partInstanceIds.some(id => {
        const part = snapshot.partInstances.find(row => row.id === id);
        return !part || !taskIncludesPlacement(selection, taskPartPlacement(part));
      })) {
    throw localCommandError("Choose targets from the task's project.", 400);
  }
  return selection;
}

export function applyLocalTaskEdit(snapshot: BootstrapPayload, taskId: string, task: Record<string, unknown>, command: TaskEditCommand) {
  const { expected, dependencyEdit, ...fields } = command;
  const patch: Record<string, unknown> = {};
  const canonical: Record<string, unknown> = expected
    ? { ...fields, ...taskSelections(snapshot, { ...task, ...fields }) }
    : fields;
  const conflict = (field: string) => localCommandError(`This task's ${field} changed since you opened it. Refresh and reopen the task to review the latest changes.`, 409);
  for (const [field, value] of Object.entries(fields)) {
    const current = task[field] ?? (field === "photoUrl" ? "" : null);
    if (expected) {
      if (!Object.hasOwn(expected, field)) throw new Error(`Missing original value for ${field}.`);
      if (key(current) === key(canonical[field]) || key(expected[field]) === key(value)) continue;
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
      // Reserve exact matches first so editing one of several links to a target
      // cannot steal the identity of an unchanged link later in the draft.
      const exact = dependencyEdit.after.map(edge => {
        const index = existing.findIndex(record => key(payload(record)) === key(edge));
        return index < 0 ? undefined : existing.splice(index, 1)[0];
      });
      const desired = dependencyEdit.after.map((edge, index) => {
        if (exact[index]) return exact[index];
        const match = existing.findIndex(record => record.kind === edge.kind && record.refId === edge.refId);
        const prior = match < 0 ? undefined : existing.splice(match, 1)[0];
        return { ...edge, id: prior?.id ?? newLocalId(), createdAt: prior?.createdAt ?? new Date().toISOString() };
      });
      assertDependenciesRemovable(snapshot, existing);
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
