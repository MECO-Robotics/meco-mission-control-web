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
  activePersonFilter, isAllProjectsView, projectFilter, workTypeFilter,
  priorityFilter, statusFilter, subsystemFilter, responsibleGroupFilter = [],
}: TaskFilters & { activePersonFilter: FilterSelection; isAllProjectsView: boolean }) {
  const targets = new Set(subsystemFilter);
  return bootstrap.tasks.filter(task =>
    (!isAllProjectsView || filterSelectionIncludes(projectFilter, task.projectId)) &&
    filterSelectionIncludes(workTypeFilter, task.workTypeId) &&
    filterSelectionIncludes(priorityFilter, task.priority) &&
    filterSelectionIncludes(responsibleGroupFilter, task.responsibleGroupId) &&
    (!targets.size || task.subsystemIds.some(id => targets.has(`subsystem:${id}`)) ||
      task.workstreamIds.some(id => targets.has(`workstream:${id}`))) &&
    (!activePersonFilter.length || filterSelectionMatchesTaskPeople(activePersonFilter, task)) &&
    (!statusFilter.length || filterSelectionIncludes(statusFilter, getTaskStatusSignal(task, bootstrap)))
  );
}
