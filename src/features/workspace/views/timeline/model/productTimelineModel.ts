import { getProductTimelineTaskLinks } from "./productTimelineDependencies";
import { formatTaskDetailStatus } from "@/features/workspace/shared/model/workspaceOptions";
import { blockedTaskIds } from "@/lib/taskWorkload";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import { dateDiffInDays } from "@/lib/appUtils/common";
import { taskDependencyTargets } from "@/features/workspace/shared/task/taskTargeting";
import { getOpenTaskBlockers, getTaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";
import { isTaskDependencySatisfied } from "@/lib/taskDependencies";
import { uniqueIds } from "@/lib/recordIds";
import { groupTasksByProject, type TaskGroupBy } from "@/features/workspace/shared/task/taskGroups";

export function buildProductTimeline(
  bootstrap: BootstrapPayload, tasks: TaskRecord[], days: string[], groupBy: TaskGroupBy,
  today: string, handoffs: ReadonlySet<string>,
) {
  const visible = new Map<string, TaskRecord>();
  const contexts: Record<string, ReturnType<typeof getProductTimelineTaskContext>> = Object.create(null);
  for (const task of tasks) {
    const span = getProductTimelineTaskSpan(task, days);
    if (!span) continue;
    visible.set(task.id, task);
    contexts[task.id] = getProductTimelineTaskContext(task, bootstrap, today, handoffs, span);
  }
  const sortedTasks = Array.from(visible.values()).sort((left, right) => (left.startDate ?? "").localeCompare(right.startDate ?? "") || (left.dueDate ?? "").localeCompare(right.dueDate ?? "") || left.title.localeCompare(right.title) || left.id.localeCompare(right.id));
  return {
    projects: groupTasksByProject(sortedTasks, bootstrap, groupBy),
    contexts,
    dependencies: getProductTimelineTaskLinks(bootstrap, visible),
  };
}

function getProductTimelineTaskSpan(task: TaskRecord, days: string[]) {
  const startDate = task.startDate;
  const dueDate = task.dueDate;
  if (!days.length || !startDate || !dueDate) return null;
  const first = days[0];
  const last = days[days.length - 1];
  if (startDate > dueDate || startDate > last || dueDate < first) return null;
  const start = days.findIndex((day) => day >= startDate);
  const end = days.findLastIndex((day) => day <= dueDate);
  if (start < 0 || end < start) return null;
  return { start, span: end - start + 1, spillsLeft: startDate < first, spillsRight: dueDate > last };
}

export function timelineHandoffIds(bootstrap: BootstrapPayload) {
  const ids = blockedTaskIds(bootstrap.risks);
  for (const edge of bootstrap.taskDependencies) {
    ids.add(edge.taskId);
    if (edge.kind === "task") ids.add(edge.refId);
  }
  return ids;
}

function getProductTimelineTaskContext(
  task: TaskRecord, bootstrap: BootstrapPayload, today: string, handoffs: ReadonlySet<string>,
  span: NonNullable<ReturnType<typeof getProductTimelineTaskSpan>>,
) {
  const signal = getTaskStatusSignal(task, bootstrap);
  const state = formatTaskDetailStatus(signal);
  const overdueDays = task.status !== "complete" && task.dueDate && task.dueDate < today ? dateDiffInDays(task.dueDate, today) : 0;
  const overdueLabel = overdueDays ? `Overdue · ${overdueDays} ${overdueDays === 1 ? "day" : "days"}` : "";
  const isRobot = bootstrap.projects.find((project) => project.id === task.projectId)?.projectType === "robot";
  const targets = isRobot ? bootstrap.subsystems : bootstrap.workstreams;
  const unavailableTargets = uniqueIds(isRobot ? task.subsystemIds : task.workstreamIds).filter((id) => !targets.some((target) => target.id === id && target.projectId === task.projectId));
  return {
    team: task.responsibleGroupId ? bootstrap.responsibleGroups.find((group) => group.id === task.responsibleGroupId) : undefined,
    span, state, signal, overdueLabel,
    description: [task.title, state, `${task.startDate ?? "Start date unknown"} – ${task.dueDate ?? "Due date unknown"}`, overdueLabel].filter(Boolean).join(" · "),
    unavailableTargets,
    hasHandoffs: Boolean(task.isBlocked) || signal === "blocked" || handoffs.has(task.id),
    overdue: overdueDays > 0,
  };
}

export function getProductTimelineInspection(task: TaskRecord, bootstrap: BootstrapPayload, scopedTasks: TaskRecord[]) {
  const openableTasks = new Map(scopedTasks.map((record) => [record.id, record]));
  const targets = taskDependencyTargets(bootstrap);
  const incoming = bootstrap.taskDependencies.filter((dependency) => dependency.taskId === task.id).map((dependency) => ({
    id: dependency.id,
    label: targets.name(dependency.kind, dependency.refId),
    task: dependency.kind === "task" ? openableTasks.get(dependency.refId) : undefined,
    state: dependency.dependencyType === "soft" ? "Advisory" : isTaskDependencySatisfied(dependency, bootstrap) ? "Satisfied" : "Waiting",
  }));
  const downstream = bootstrap.taskDependencies.filter((dependency) => dependency.kind === "task" && dependency.refId === task.id).map((dependency) => ({
    id: dependency.id,
    label: targets.task(dependency.taskId)?.title ?? "Unavailable task",
    task: openableTasks.get(dependency.taskId),
    state: dependency.dependencyType === "soft" ? "Advisory" : "Hard prerequisite",
  }));
  return { incoming, downstream, blockers: getOpenTaskBlockers(task.id, bootstrap) };
}
