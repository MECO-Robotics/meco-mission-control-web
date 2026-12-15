import { filterWorkspaceTasks, taskTargetOptions } from "@/features/workspace/shared/task/taskFilters";
import { getTaskQueueCardContextLabel } from "../taskQueueKanbanCardMeta";
import { getTaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";
import { useMemo } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { indexRecordsById } from "@/lib/recordIds";

import { taskAssigneeIds } from "@/lib/appUtils/taskTargets/conversions";
import { TASK_PRIORITY_OPTIONS } from "@/features/workspace/shared/model/workspaceOptions";
import { getTaskQueueDisciplineIcon } from "../taskQueueDisciplineBadge";
import { TASK_STATUS_ORDER } from "@/features/workspace/shared/task/taskStatusOrder";
import type { TaskSortField } from "../taskQueueViewState";

const PRIORITY_VALUES = new Map(TASK_PRIORITY_OPTIONS.map(({ id }, index) => [id, TASK_PRIORITY_OPTIONS.length - index]));

export function useTaskQueueProcessedTasks({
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
}: {
  activePersonFilter: FilterSelection;
  bootstrap: BootstrapPayload;
  disciplineFilter: FilterSelection;
  workTypesById: Record<string, BootstrapPayload["workTypes"][number]>;
  isAllProjectsView: boolean;
  membersById: Record<string, BootstrapPayload["members"][number]>;
  ownerFilter: FilterSelection;
  priorityFilter: FilterSelection;
  projectFilter: FilterSelection;
  searchFilter: string;
  sortField: TaskSortField;
  sortOrder: "asc" | "desc";
  statusFilter: FilterSelection;
  subsystemFilter: FilterSelection;
  subsystemsById: Record<string, BootstrapPayload["subsystems"][number]>;
}) {
  const projectsById = useMemo(() => indexRecordsById(bootstrap.projects), [bootstrap.projects]);
  const workstreamsById = useMemo(() => indexRecordsById(bootstrap.workstreams), [bootstrap.workstreams]);
  const subsystemFilterOptions = useMemo(() => taskTargetOptions(bootstrap), [bootstrap]);
  const disciplineOptions = useMemo(
    () => bootstrap.workTypes.map((discipline) => ({
      id: discipline.id,
      name: discipline.name,
      icon: getTaskQueueDisciplineIcon(discipline.code),
    })),
    [bootstrap.workTypes],
  );
  const processedTasks = useMemo(() => {
    const search = searchFilter.trim().toLowerCase();
    const filtered = filterWorkspaceTasks(bootstrap, {
      activePersonFilter, isAllProjectsView, projectFilter, workTypeFilter: disciplineFilter,
      priorityFilter, statusFilter, subsystemFilter,
    }).filter(task => {
      if (ownerFilter.length && !taskAssigneeIds(task).some(id => ownerFilter.includes(id))) return false;
      return !search || task.title.toLowerCase().includes(search) || task.summary.toLowerCase().includes(search);
    });
    const sortValue = (task: TaskRecord): number | string => {
      if (sortField === "priority") return PRIORITY_VALUES.get(task.priority) ?? 0;
      if (sortField === "status") return TASK_STATUS_ORDER.indexOf(getTaskStatusSignal(task, bootstrap));
      if (sortField === "subsystemId") return getTaskQueueCardContextLabel(task, projectsById[task.projectId]?.projectType, subsystemsById, workstreamsById);
      if (sortField === "disciplineId") return task.workTypeId ? workTypesById[task.workTypeId]?.name ?? "" : "";
      if (sortField === "projectId") return projectsById[task.projectId]?.name ?? "";
      if (sortField === "ownerId") return taskAssigneeIds(task).map(id => membersById[id]?.name ?? "Unknown").join(", ") || "Unassigned";
      if (sortField === "title") return task.title.toLowerCase();
      return task.dueDate ?? "9999-99-99";
    };

    return filtered.sort((left, right) => {
      const leftValue = sortValue(left);
      const rightValue = sortValue(right);
      if (leftValue === rightValue) return 0;
      const order = leftValue < rightValue ? -1 : 1;
      return sortOrder === "asc" ? order : -order;
    });
  }, [
    activePersonFilter, bootstrap, disciplineFilter, workTypesById, isAllProjectsView,
    membersById, ownerFilter, priorityFilter, projectFilter, projectsById, searchFilter,
    sortField, sortOrder, statusFilter, subsystemFilter, subsystemsById, workstreamsById,
  ]);

  return { disciplineOptions, processedTasks, projectsById, subsystemFilterOptions, workstreamsById };
}
