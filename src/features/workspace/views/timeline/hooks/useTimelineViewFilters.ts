import { usePrunedFilterSelection } from "@/features/workspace/shared/filters/workspaceFilterDropdownHooks";
import { TASK_PRIORITY_OPTIONS } from "@/features/workspace/shared/model/workspaceOptions";
import { TASK_SIGNAL_OPTIONS } from "@/features/workspace/shared/task/taskSignalOptions";
import { taskTargetOptions, type TaskFilters } from "@/features/workspace/shared/task/taskFilters";
import { useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { DropdownOption } from "@/features/workspace/shared/model/workspaceTypes";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { countActiveTimelineFilters } from "../model/timelineViewFilters";

interface UseTimelineViewFiltersArgs {
  activePersonFilter: FilterSelection;
  bootstrap: BootstrapPayload;
  isAllProjectsView: boolean;
}

export interface TimelineViewFilterControls {
  activeFilterCount: number;
  workTypeFilterOptions: DropdownOption[];
  filters: TaskFilters;
  setWorkTypeFilter: Dispatch<SetStateAction<FilterSelection>>;
  setPriorityFilter: Dispatch<SetStateAction<FilterSelection>>;
  setProjectFilter: Dispatch<SetStateAction<FilterSelection>>;
  setStatusFilter: Dispatch<SetStateAction<FilterSelection>>;
  setSubsystemFilter: Dispatch<SetStateAction<FilterSelection>>;
  setResponsibleGroupFilter: Dispatch<SetStateAction<FilterSelection>>;
  subsystemFilterOptions: DropdownOption[];
}

export function useTimelineViewFilters({
  activePersonFilter,
  bootstrap,
  isAllProjectsView,
}: UseTimelineViewFiltersArgs): TimelineViewFilterControls {
  const [projectFilter, setProjectFilter] = useState<FilterSelection>([]);
  const [workTypeFilter, setWorkTypeFilter] = useState<FilterSelection>([]);
  const [responsibleGroupFilter, setResponsibleGroupFilter] = useState<FilterSelection>([]);
  const [subsystemFilter, setSubsystemFilter] = useState<FilterSelection>([]);
  const [statusFilter, setStatusFilter] = useState<FilterSelection>([]);
  const [priorityFilter, setPriorityFilter] = useState<FilterSelection>([]);

  const workTypeFilterOptions = bootstrap.workTypes;
  const subsystemFilterOptions = useMemo(
    () => taskTargetOptions(bootstrap),
    [bootstrap],
  );
  usePrunedFilterSelection(projectFilter, isAllProjectsView ? bootstrap.projects : [], setProjectFilter);
  usePrunedFilterSelection(workTypeFilter, workTypeFilterOptions, setWorkTypeFilter);
  usePrunedFilterSelection(subsystemFilter, subsystemFilterOptions, setSubsystemFilter);
  usePrunedFilterSelection(responsibleGroupFilter, bootstrap.responsibleGroups, setResponsibleGroupFilter);
  usePrunedFilterSelection(priorityFilter, TASK_PRIORITY_OPTIONS, setPriorityFilter);
  usePrunedFilterSelection(statusFilter, TASK_SIGNAL_OPTIONS, setStatusFilter);

  const filters = useMemo(
    () => ({
      workTypeFilter,
      priorityFilter,
      projectFilter,
      statusFilter,
      subsystemFilter,
      responsibleGroupFilter,
    }),
    [workTypeFilter, priorityFilter, projectFilter, statusFilter, subsystemFilter, responsibleGroupFilter],
  );

  const activeFilterCount = countActiveTimelineFilters({
    activePersonFilter,
    ...filters,
    isAllProjectsView,
  });

  return {
    activeFilterCount,
    workTypeFilterOptions,
    filters,
    setWorkTypeFilter,
    setPriorityFilter,
    setProjectFilter,
    setStatusFilter,
    setSubsystemFilter,
    setResponsibleGroupFilter,
    subsystemFilterOptions,
  };
}
