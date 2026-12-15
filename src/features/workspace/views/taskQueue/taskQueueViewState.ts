import { useRememberedViewState } from "@/features/workspace/shared/navigation/WorkspaceViewMemory";
import type { Dispatch, SetStateAction } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { DropdownOption } from "@/features/workspace/shared/model/workspaceTypes";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import {
  getWorkspaceFilterToneClassName,
  getWorkspaceStatusToneClassName,
} from "@/features/workspace/shared/filters/workspaceFilterTone";

import {
  useTaskQueueViewStateLogic,
  type TaskQueueViewStateLogicArgs,
} from "./state/taskQueueViewStateLogic";
import type { TaskQueueBoardState } from "./taskQueueKanbanBoardState";

import { DEFAULT_TASK_GROUP_BY, type TaskGroupBy } from "@/features/workspace/shared/task/taskGroups";

export type TaskSortField =
  | "disciplineId"
  | "dueDate"
  | "ownerId"
  | "priority"
  | "projectId"
  | "status"
  | "subsystemId"
  | "title";

export const TASK_SORT_OPTIONS: DropdownOption[] = [
  { id: "projectId", name: "Project" },
  { id: "title", name: "Task" },
  { id: "disciplineId", name: "Discipline" },
  { id: "subsystemId", name: "Subsystem or workstream" },
  { id: "ownerId", name: "Assigned" },
  { id: "status", name: "Status" },
  { id: "dueDate", name: "Due" },
  { id: "priority", name: "Priority" },
];

export const TASK_QUEUE_ZOOM_MIN = 0.6;
export const TASK_QUEUE_ZOOM_MAX = 1.6;
export const TASK_QUEUE_ZOOM_STEP = 0.1;

export function clampTaskQueueZoom(value: number) {
  const normalizedValue = Math.round(value * 10) / 10;
  return Math.min(TASK_QUEUE_ZOOM_MAX, Math.max(TASK_QUEUE_ZOOM_MIN, normalizedValue));
}

export function formatTaskQueueZoomLabel(zoom: number) {
  return `${Math.round(zoom * 100)}%`;
}

export const getTaskQueueStatusToneClassName = getWorkspaceStatusToneClassName;
export const getTaskQueueFilterToneClassName = getWorkspaceFilterToneClassName;

export interface TaskQueueViewStateArgs {
  activePersonFilter: FilterSelection;
  bootstrap: BootstrapPayload;
  workTypesById: Record<string, BootstrapPayload["workTypes"][number]>;
  isAllProjectsView: boolean;
  membersById: Record<string, BootstrapPayload["members"][number]>;
  subsystemsById: Record<string, BootstrapPayload["subsystems"][number]>;
}

export interface TaskQueueViewState {
  groupBy: TaskGroupBy;
  setGroupBy: Dispatch<SetStateAction<TaskGroupBy>>;
  activeFilterCount: number;
  disciplineFilter: FilterSelection;
  disciplineOptions: DropdownOption[];
  focusedBoardState: TaskQueueBoardState | null;
  ownerFilter: FilterSelection;
  priorityFilter: FilterSelection;
  processedTasks: BootstrapPayload["tasks"];
  projectFilter: FilterSelection;
  projectsById: Record<string, BootstrapPayload["projects"][number]>;
  searchFilter: string;
  setDisciplineFilter: Dispatch<SetStateAction<FilterSelection>>;
  setFocusedBoardState: Dispatch<SetStateAction<TaskQueueBoardState | null>>;
  setOwnerFilter: Dispatch<SetStateAction<FilterSelection>>;
  setPriorityFilter: Dispatch<SetStateAction<FilterSelection>>;
  setProjectFilter: Dispatch<SetStateAction<FilterSelection>>;
  setSearchFilter: Dispatch<SetStateAction<string>>;
  setSortField: Dispatch<SetStateAction<TaskSortField>>;
  setSortOrder: Dispatch<SetStateAction<"asc" | "desc">>;
  setStatusFilter: Dispatch<SetStateAction<FilterSelection>>;
  setSubsystemFilter: Dispatch<SetStateAction<FilterSelection>>;
  setSubsystemIterationFilter: Dispatch<SetStateAction<FilterSelection>>;
  setTaskQueueZoom: Dispatch<SetStateAction<number>>;
  sortField: TaskSortField;
  sortOrder: "asc" | "desc";
  statusFilter: FilterSelection;
  subsystemFilter: FilterSelection;
  subsystemFilterOptions: DropdownOption[];
  subsystemIterationFilter: FilterSelection;
  subsystemIterationOptions: DropdownOption[];
  taskFilterMotionClass: string;
  taskSortIsDefault: boolean;
  taskQueueZoom: number;
  workstreamsById: Record<string, BootstrapPayload["workstreams"][number]>;
  showSubsystemIterationFilter: boolean;
}

export function useTaskQueueViewState({
  activePersonFilter,
  bootstrap,
  workTypesById,
  isAllProjectsView,
  membersById,
  subsystemsById,
}: TaskQueueViewStateArgs): TaskQueueViewState {
  const [groupBy, setGroupBy] = useRememberedViewState<TaskGroupBy>("tasks.groupBy", DEFAULT_TASK_GROUP_BY);
  const [sortField, setSortField] = useRememberedViewState<TaskSortField>("tasks.sortField", "dueDate");
  const [sortOrder, setSortOrder] = useRememberedViewState<"asc" | "desc">("tasks.sortOrder", "asc");
  const [projectFilter, setProjectFilter] = useRememberedViewState<FilterSelection>("tasks.projectFilter", []);
  const [statusFilter, setStatusFilter] = useRememberedViewState<FilterSelection>("tasks.statusFilter", []);
  const [disciplineFilter, setDisciplineFilter] = useRememberedViewState<FilterSelection>("tasks.disciplineFilter", []);
  const [subsystemFilter, setSubsystemFilter] = useRememberedViewState<FilterSelection>("tasks.subsystemFilter", []);
  const [subsystemIterationFilter, setSubsystemIterationFilter] = useRememberedViewState<FilterSelection>("tasks.subsystemIterationFilter", []);
  const [ownerFilter, setOwnerFilter] = useRememberedViewState<FilterSelection>("tasks.ownerFilter", []);
  const [priorityFilter, setPriorityFilter] = useRememberedViewState<FilterSelection>("tasks.priorityFilter", []);
  const [searchFilter, setSearchFilter] = useRememberedViewState("tasks.searchFilter", "");
  const [focusedBoardState, setFocusedBoardState] = useRememberedViewState<TaskQueueBoardState | null>("tasks.focusedBoardState", null);
  const [taskQueueZoom, setTaskQueueZoom] = useRememberedViewState("tasks.taskQueueZoom", 1);

  const derived = useTaskQueueViewStateLogic({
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
    setSubsystemIterationFilter,
    sortField,
    sortOrder,
    statusFilter,
    subsystemFilter,
    subsystemIterationFilter,
    subsystemsById,
  } satisfies TaskQueueViewStateLogicArgs);

  return {
    ...derived,
    groupBy,
    setGroupBy,
    disciplineFilter,
    focusedBoardState,
    ownerFilter,
    priorityFilter,
    projectFilter,
    searchFilter,
    setDisciplineFilter,
    setFocusedBoardState,
    setOwnerFilter,
    setPriorityFilter,
    setProjectFilter,
    setSearchFilter,
    setSortField,
    setSortOrder,
    setStatusFilter,
    setSubsystemFilter,
    setSubsystemIterationFilter,
    setTaskQueueZoom,
    sortField,
    sortOrder,
    statusFilter,
    subsystemFilter,
    subsystemIterationFilter,
    taskQueueZoom,
  };
}
