import { blockedTaskIds } from "@/lib/taskWorkload";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import { getTimelineTaskStatusLabel } from "../TimelineTaskStatusLogo";
import { dateDiffInDays } from "@/lib/appUtils/common";
import { taskDependencyTargets } from "@/features/workspace/shared/task/taskTargeting";
import { getOpenTaskBlockers, getTaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";
import { isTaskDependencySatisfied } from "@/lib/taskDependencies";
import { normalizeTaskTargetIds } from "@/features/workspace/shared/task/normalizeTaskTargetIds";

export type GroupBy = "team" | "subsystem";

export interface ProductTimelineGroup {
  id: string;
  name: string;
  tasks: TaskRecord[];
}

export interface ProductTimelineProject {
  id: string;
  name: string;
  groups: ProductTimelineGroup[];
}

export function buildProductTimelineProjects(bootstrap: BootstrapPayload, tasks: TaskRecord[], days: string[], groupBy: GroupBy): ProductTimelineProject[] {
  const projects = new Map<string, ProductTimelineProject>();
  const uniqueTasks = new Map(tasks.filter((task) => getProductTimelineTaskSpan(task, days)).map((task) => [task.id, task]));
  const sortedTasks = Array.from(uniqueTasks.values()).sort((left, right) => (left.startDate ?? "").localeCompare(right.startDate ?? "") || (left.dueDate ?? "").localeCompare(right.dueDate ?? "") || left.title.localeCompare(right.title) || left.id.localeCompare(right.id));
  for (const task of sortedTasks) {
    const record = bootstrap.projects.find((project) => project.id === task.projectId);
    let project = projects.get(task.projectId);
    if (!project) {
      project = { id: task.projectId, name: record?.name ?? "Unavailable project", groups: [] };
      projects.set(task.projectId, project);
    }
    const isRobot = record?.projectType === "robot";
    const targets = isRobot ? bootstrap.subsystems : bootstrap.workstreams;
    const ids = normalizeTaskTargetIds(isRobot ? task.subsystemIds : task.workstreamIds).filter((id) => targets.some((candidate) => candidate.id === id && candidate.projectId === task.projectId));
    const team = task.responsibleGroupId ? bootstrap.responsibleGroups.find((candidate) => candidate.id === task.responsibleGroupId) : undefined;
    const groups = groupBy === "team"
      ? [{ id: task.responsibleGroupId ? `team:${task.responsibleGroupId}` : "unassigned-team", name: task.responsibleGroupId ? team?.name ?? `Unavailable team (${task.responsibleGroupId})` : "Unassigned team" }]
      : ids.length ? ids.map((id) => ({ id: `target:${id}`, name: targets.find((candidate) => candidate.id === id && candidate.projectId === task.projectId)!.name })) : [{ id: "general", name: "General" }];
    for (const { id, name } of groups) {
      let group = project.groups.find((candidate) => candidate.id === id);
      if (!group) {
        group = { id, name, tasks: [] };
        project.groups.push(group);
      }
      group.tasks.push(task);
    }
  }
  const projectOrder = new Map(bootstrap.projects.map((project, index) => [project.id, index]));
  return Array.from(projects.values()).sort((left, right) => (projectOrder.get(left.id) ?? Infinity) - (projectOrder.get(right.id) ?? Infinity)).map((project) => {
    const isRobot = bootstrap.projects.find((record) => record.id === project.id)?.projectType === "robot";
    const groupOrder = new Map<string, number>(groupBy === "team"
      ? bootstrap.responsibleGroups.map((team, index) => [`team:${team.id}`, index] as const)
      : (isRobot ? bootstrap.subsystems : bootstrap.workstreams).filter((target) => target.projectId === project.id).map((target, index) => [`target:${target.id}`, index] as const));
    const order = (id: string) => id === "unassigned-team" ? Infinity : groupOrder.get(id) ?? Number.MAX_SAFE_INTEGER;
    project.groups.sort((left, right) => order(left.id) - order(right.id));
    return project;
  });
}

export function getProductTimelineTaskSpan(task: TaskRecord, days: string[]) {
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

export function getProductTimelineTaskContext(task: TaskRecord, bootstrap: BootstrapPayload, today: string, handoffs: ReadonlySet<string>) {
  const signal = getTaskStatusSignal(task, bootstrap);
  const state = getTimelineTaskStatusLabel(signal);
  const overdueDays = task.status !== "complete" && task.dueDate && task.dueDate < today ? dateDiffInDays(task.dueDate, today) : 0;
  const overdueLabel = overdueDays ? `Overdue · ${overdueDays} ${overdueDays === 1 ? "day" : "days"}` : "";
  const isRobot = bootstrap.projects.find((project) => project.id === task.projectId)?.projectType === "robot";
  const targets = isRobot ? bootstrap.subsystems : bootstrap.workstreams;
  const unavailableTargets = normalizeTaskTargetIds(isRobot ? task.subsystemIds : task.workstreamIds).filter((id) => !targets.some((target) => target.id === id && target.projectId === task.projectId));
  return {
    team: task.responsibleGroupId ? bootstrap.responsibleGroups.find((group) => group.id === task.responsibleGroupId) : undefined,
    state, signal, overdueLabel,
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
