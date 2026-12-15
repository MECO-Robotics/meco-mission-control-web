import { getTaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";
import { useEffect } from "react";
import type { Dispatch, SetStateAction } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { useFilterChangeMotionClass } from "@/features/workspace/shared/filters/workspaceFilterUtils";

import type { TaskQueueBoardState } from "../taskQueueKanbanBoardState";
import type { TaskSortField } from "../taskQueueViewState";
import { useTaskQueueProcessedTasks } from "./useTaskQueueProcessedTasks";

export interface TaskQueueViewStateLogicArgs {
  activePersonFilter: FilterSelection;
  bootstrap: BootstrapPayload;
  disciplineFilter: FilterSelection;
  workTypesById: Record<string, BootstrapPayload["workTypes"][number]>;
  focusedBoardState: TaskQueueBoardState | null;
  isAllProjectsView: boolean;
  membersById: Record<string, BootstrapPayload["members"][number]>;
  ownerFilter: FilterSelection;
  priorityFilter: FilterSelection;
  projectFilter: FilterSelection;
  searchFilter: string;
  setFocusedBoardState: Dispatch<SetStateAction<TaskQueueBoardState | null>>;
  setProjectFilter: Dispatch<SetStateAction<FilterSelection>>;
  sortField: TaskSortField;
  sortOrder: "asc" | "desc";
  statusFilter: FilterSelection;
  subsystemFilter: FilterSelection;
  subsystemsById: Record<string, BootstrapPayload["subsystems"][number]>;
}

export function useTaskQueueViewStateLogic({
  activePersonFilter,
  bootstrap,
  disciplineFilter,
  workTypesById,
  focusedBoardState,
  isAllProjectsView,
  membersById,
  ownerFilter,
  priorityFilter,
  projectFilter,
  searchFilter,
  setFocusedBoardState,
  setProjectFilter,
  sortField,
  sortOrder,
  statusFilter,
  subsystemFilter,
  subsystemsById,
}: TaskQueueViewStateLogicArgs) {
  const {
    disciplineOptions,
    processedTasks,
    projectsById,
    subsystemFilterOptions,
    workstreamsById,
  } = useTaskQueueProcessedTasks({
    activePersonFilter,
    bootstrap,
    disciplineFilter,
    workTypesById,
    isAllProjectsView,
    membersById,
    ownerFilter,
    priorityFilter,
    projectFilter,
    searchFilter,
    sortField,
    sortOrder,
    statusFilter,
    subsystemFilter,
    subsystemsById,
  });

  useEffect(() => {
    if (!isAllProjectsView) {
      if (projectFilter.length > 0) {
        setProjectFilter([]);
      }
      return;
    }

    const projectIds = new Set(bootstrap.projects.map((project) => project.id));
    if (projectFilter.some((projectId) => !projectIds.has(projectId))) {
      setProjectFilter((current) => current.filter((projectId) => projectIds.has(projectId)));
    }
  }, [bootstrap.projects, isAllProjectsView, projectFilter, setProjectFilter]);

  useEffect(() => {
    if (focusedBoardState === null) {
      return;
    }

    const hasMatchingTasks = processedTasks.some(
      (task) => getTaskStatusSignal(task, bootstrap) === focusedBoardState,
    );

    if (!hasMatchingTasks) {
      setFocusedBoardState(null);
    }
  }, [bootstrap, focusedBoardState, processedTasks, setFocusedBoardState]);

  useEffect(() => {
    if (focusedBoardState === null || typeof document === "undefined") {
      return;
    }

    const handleEscape = (milestone: KeyboardEvent) => {
      if (milestone.key === "Escape") {
        setFocusedBoardState(null);
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [focusedBoardState, setFocusedBoardState]);

  const taskFilterMotionClass = useFilterChangeMotionClass([
    activePersonFilter,
    disciplineFilter,
    isAllProjectsView,
    ownerFilter,
    priorityFilter,
    projectFilter,
    searchFilter,
    sortField,
    sortOrder,
    statusFilter,
    subsystemFilter,
  ]);

  const activeFilterCount = [
    isAllProjectsView ? projectFilter : [],
    disciplineFilter,
    subsystemFilter,
    ownerFilter,
    statusFilter,
    priorityFilter,
  ].filter((selection) => selection.length > 0).length;

  return {
    activeFilterCount,
    disciplineOptions,
    processedTasks,
    projectsById,
    subsystemFilterOptions,
    taskFilterMotionClass,
    taskSortIsDefault: sortField === "dueDate" && sortOrder === "asc",
    workstreamsById,
  };
}
