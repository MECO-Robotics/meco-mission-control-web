import { useMemo } from "react";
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

export function useFilteredWorkspaceTasks(bootstrap: BootstrapPayload, {
  activePersonFilter, isAllProjectsView, searchFilter, projectFilter, workTypeFilter,
  priorityFilter, statusFilter, subsystemFilter, responsibleGroupFilter,
}: TaskFilters & { activePersonFilter: FilterSelection; isAllProjectsView: boolean; searchFilter: string }) {
  const query = searchFilter.trim().toLowerCase();
  const searching = query !== "";
  const { tasks, projects, subsystems, workstreams } = bootstrap;
  const searchText = useMemo(() => {
    if (!searching) return null;
    const projectById = indexRecordsById(projects);
    const subsystemById = indexRecordsById(subsystems);
    const workstreamById = indexRecordsById(workstreams);
    return tasks.map(task => [
      task.title, task.summary, ...(task.checklistItems ?? []), task.status, task.priority, projectById[task.projectId]?.name,
      ...task.subsystemIds.map(id => subsystemById[id]?.name),
      ...task.workstreamIds.map(id => workstreamById[id]?.name),
    ].join(" ").toLowerCase());
  }, [searching, tasks, projects, subsystems, workstreams]);

  return useMemo(() => {
    if (!query && !activePersonFilter.length && (!isAllProjectsView || !projectFilter.length) &&
        !workTypeFilter.length && !priorityFilter.length && !statusFilter.length &&
        !subsystemFilter.length && !responsibleGroupFilter?.length) return tasks;
    const targets = new Set(subsystemFilter);
    const signals = query
      ? TASK_STATUS_ORDER.filter(signal => formatTaskDetailStatus(signal).toLowerCase().includes(query))
      : [];
    return tasks.filter((task, index) => {
      if (isAllProjectsView && !filterSelectionIncludes(projectFilter, task.projectId)) return false;
      if (!filterSelectionIncludes(workTypeFilter, task.workTypeId) ||
          !filterSelectionIncludes(priorityFilter, task.priority) ||
          (responsibleGroupFilter && !filterSelectionIncludes(responsibleGroupFilter, task.responsibleGroupId))) return false;
      if (targets.size && !task.subsystemIds.some(id => targets.has(`subsystem:${id}`)) &&
          !task.workstreamIds.some(id => targets.has(`workstream:${id}`))) return false;
      if (activePersonFilter.length && !filterSelectionMatchesTaskPeople(activePersonFilter, task)) return false;

      const textMatches = !searchText || searchText[index].includes(query);
      if (!textMatches && !signals.length) return false;
      if (textMatches && !statusFilter.length) return true;
      const signal = getTaskStatusSignal(task, bootstrap);
      return filterSelectionIncludes(statusFilter, signal) && (textMatches || signals.includes(signal));
    });
  }, [activePersonFilter, bootstrap, isAllProjectsView, priorityFilter, projectFilter, query,
    responsibleGroupFilter, searchText, statusFilter, subsystemFilter, tasks, workTypeFilter]);
}
