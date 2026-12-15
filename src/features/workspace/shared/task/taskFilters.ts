import { indexRecordsById } from "@/lib/recordIds";
import { formatTaskDetailStatus } from "../model/workspaceOptions";
import { TASK_STATUS_ORDER } from "./taskStatusOrder";
import type { BootstrapPayload } from "@/types/bootstrap";
import { projectOptions, scopedOptions } from "@/lib/projectScope";
import { formatIterationVersion } from "@/lib/appUtils/common";
import type { DropdownOption } from "../model/workspaceTypes";
import { type FilterSelection, filterSelectionIncludes, filterSelectionMatchesTaskPeople } from "../filters/workspaceFilterUtils";
import { getTaskStatusSignal } from "./taskPlanning";

export interface TaskFilters {
  workTypeFilter: FilterSelection;
  priorityFilter: FilterSelection;
  projectFilter: FilterSelection;
  statusFilter: FilterSelection;
  subsystemFilter: FilterSelection;
  responsibleGroupFilter?: FilterSelection;
}

export function taskSubsystemLabel(subsystem: BootstrapPayload["subsystems"][number]) {
  return `${subsystem.name} (${formatIterationVersion(subsystem.iteration)})`;
}

export function taskTargetOptions(bootstrap: BootstrapPayload): DropdownOption[] {
  const projects = new Map(projectOptions(bootstrap).map(({ id, name }) => [id, name]));
  const targets = [
    ...bootstrap.subsystems.map((subsystem) => ({
      id: `subsystem:${subsystem.id}`,
      name: taskSubsystemLabel(subsystem),
      projectId: subsystem.projectId,
    })),
    ...bootstrap.workstreams.map(({ id, name, projectId }) => ({ id: `workstream:${id}`, name, projectId })),
  ];
  return scopedOptions(targets, ({ projectId }) => projects.get(projectId) ?? projectId);
}

export function filterWorkspaceTasks(bootstrap: BootstrapPayload, {
  activePersonFilter, isAllProjectsView, searchFilter, projectFilter, workTypeFilter,
  priorityFilter, statusFilter, subsystemFilter, responsibleGroupFilter = [],
}: TaskFilters & { activePersonFilter: FilterSelection; isAllProjectsView: boolean; searchFilter: string }) {
  const targets = new Set(subsystemFilter);
  const filtered = bootstrap.tasks.filter(task =>
    (!isAllProjectsView || filterSelectionIncludes(projectFilter, task.projectId)) &&
    filterSelectionIncludes(workTypeFilter, task.workTypeId) &&
    filterSelectionIncludes(priorityFilter, task.priority) &&
    filterSelectionIncludes(responsibleGroupFilter, task.responsibleGroupId) &&
    (!targets.size || task.subsystemIds.some(id => targets.has(`subsystem:${id}`)) ||
      task.workstreamIds.some(id => targets.has(`workstream:${id}`))) &&
    (!activePersonFilter.length || filterSelectionMatchesTaskPeople(activePersonFilter, task)) &&
    (!statusFilter.length || filterSelectionIncludes(statusFilter, getTaskStatusSignal(task, bootstrap)))
  );

  const query = searchFilter.trim().toLowerCase();
  if (!query) return filtered;

  const projects = indexRecordsById(bootstrap.projects);
  const subsystems = indexRecordsById(bootstrap.subsystems);
  const workstreams = indexRecordsById(bootstrap.workstreams);
  // Avoid evaluating every task's blockers for ordinary text searches.
  const signals = TASK_STATUS_ORDER.filter(signal => formatTaskDetailStatus(signal).toLowerCase().includes(query));
  return filtered.filter(task => [
    task.title, task.summary, task.status, task.priority, projects[task.projectId]?.name,
    ...task.subsystemIds.map(id => subsystems[id]?.name),
    ...task.workstreamIds.map(id => workstreams[id]?.name),
  ].join(" ").toLowerCase().includes(query) ||
    (signals.length > 0 && signals.includes(getTaskStatusSignal(task, bootstrap))));
}
