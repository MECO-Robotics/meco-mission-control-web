import type { BootstrapPayload } from "@/types/bootstrap";
import type { MilestoneRecord } from "@/types/recordsExecution";
import { isInProjectScope } from "@/lib/projectScope";
import {
  type FilterSelection,
  filterSelectionMatchesTaskPeople,
} from "@/features/workspace/shared/filters/workspaceFilterUtils";
import type { TaskFilters } from "@/features/workspace/shared/task/taskFilters";

export function filterTimelineMilestonesByProjectSelection({
  isAllProjectsView,
  milestones,
  projectFilter,
  scopedProjectIdSet,
}: {
  isAllProjectsView: boolean;
  milestones: MilestoneRecord[];
  projectFilter: FilterSelection;
  scopedProjectIdSet: ReadonlySet<string>;
}) {
  if (!isAllProjectsView || projectFilter.length === 0) {
    return milestones;
  }

  return milestones.filter((milestone) =>
    isInProjectScope(milestone, scopedProjectIdSet),
  );
}

export function resolveTimelineFilteredProjectIds({
  isAllProjectsView,
  projectFilter,
  scopedProjectIds,
}: {
  isAllProjectsView: boolean;
  projectFilter: FilterSelection;
  scopedProjectIds: string[];
}) {
  if (!isAllProjectsView || projectFilter.length === 0) {
    return scopedProjectIds;
  }

  return scopedProjectIds.filter((projectId) => projectFilter.includes(projectId));
}

export function hasActiveTimelineTaskFilters({
  workTypeFilter,
  isAllProjectsView,
  priorityFilter,
  projectFilter,
  statusFilter,
  subsystemFilter,
  responsibleGroupFilter = [],
}: TaskFilters & { isAllProjectsView: boolean }) {
  return [
    isAllProjectsView ? projectFilter : [],
    workTypeFilter,
    subsystemFilter,
    responsibleGroupFilter,
    statusFilter,
    priorityFilter,
  ].some((selection) => selection.length > 0);
}

export function countActiveTimelineFilters({
  activePersonFilter,
  workTypeFilter,
  isAllProjectsView,
  priorityFilter,
  projectFilter,
  statusFilter,
  subsystemFilter,
  responsibleGroupFilter = [],
}: TaskFilters & {
  activePersonFilter: FilterSelection;
  isAllProjectsView: boolean;
}) {
  return [
    activePersonFilter,
    isAllProjectsView ? projectFilter : [],
    workTypeFilter,
    subsystemFilter,
    responsibleGroupFilter,
    statusFilter,
    priorityFilter,
  ].filter((selection) => selection.length > 0).length;
}

export function filterTimelineMilestonesByTaskSelection({
  activePersonFilter,
  responsibleGroupFilter = [],
  milestones,
  tasks,
}: {
  activePersonFilter: FilterSelection;
  responsibleGroupFilter?: FilterSelection;
  milestones: BootstrapPayload["milestones"];
  tasks: BootstrapPayload["tasks"];
}) {
  if (activePersonFilter.length === 0 && responsibleGroupFilter.length === 0) {
    return milestones;
  }

  const matchingMilestoneIds = new Set(
    tasks.flatMap((task) =>
      (activePersonFilter.length === 0 || filterSelectionMatchesTaskPeople(activePersonFilter, task)) &&
      (responsibleGroupFilter.length === 0 || (!!task.responsibleGroupId && responsibleGroupFilter.includes(task.responsibleGroupId)))
        ? task.scheduleRefs.filter((ref) => ref.kind === "milestone").map((ref) => ref.id)
        : [],
    ),
  );

  return milestones.filter((milestone) => matchingMilestoneIds.has(milestone.id));
}
