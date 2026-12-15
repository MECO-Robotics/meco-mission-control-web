import { filterWorkspaceTasks, type TaskFilters } from "@/features/workspace/shared/task/taskFilters";
import { useMemo } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import { indexRecordsById } from "@/lib/recordIds";
import { isInProjectScope } from "@/lib/projectScope";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";

import {
  filterTimelineMilestonesByTaskSelection,
  filterTimelineMilestonesByProjectSelection,
  resolveTimelineFilteredProjectIds,
} from "../model/timelineViewFilters";

interface UseTimelineViewScopeArgs {
  activePersonFilter: FilterSelection;
  bootstrap: BootstrapPayload;
  isAllProjectsView: boolean;
  searchFilter: string;
  timelineFilters: TaskFilters;
}

export function useTimelineViewScope({
  activePersonFilter,
  bootstrap,
  isAllProjectsView,
  searchFilter,
  timelineFilters,
}: UseTimelineViewScopeArgs) {
  const projectsById = useMemo(() => indexRecordsById(bootstrap.projects), [bootstrap.projects]);
  const scopedProjectIds = useMemo(() => bootstrap.projects.map((project) => project.id), [bootstrap.projects]);
  const filteredProjectIds = useMemo(
    () =>
      resolveTimelineFilteredProjectIds({
        isAllProjectsView,
        projectFilter: timelineFilters.projectFilter,
        scopedProjectIds,
      }),
    [isAllProjectsView, scopedProjectIds, timelineFilters.projectFilter],
  );
  const filteredProjectIdSet = useMemo(() => new Set(filteredProjectIds), [filteredProjectIds]);
  const normalizedSearch = searchFilter.trim().toLowerCase();
  const scopedTasks = useMemo(
    () => filterWorkspaceTasks(bootstrap, { activePersonFilter, isAllProjectsView, searchFilter, ...timelineFilters }),
    [activePersonFilter, bootstrap, isAllProjectsView, searchFilter, timelineFilters],
  );
  const scopedMilestones = useMemo(() => {
    const milestonesByPerson = filterTimelineMilestonesByTaskSelection({
      activePersonFilter,
      responsibleGroupFilter: timelineFilters.responsibleGroupFilter,
      milestones: bootstrap.milestones,
      tasks: bootstrap.tasks,
    });
    const milestonesByProject = filterTimelineMilestonesByProjectSelection({
      isAllProjectsView,
      milestones: milestonesByPerson,
      projectFilter: timelineFilters.projectFilter,
      scopedProjectIdSet: filteredProjectIdSet,
    });

    if (normalizedSearch.length === 0) {
      return milestonesByProject;
    }

    return milestonesByProject.filter((milestone) => {
      const projectLabels = milestone.projectIds.map((projectId) => projectsById[projectId]?.name ?? "");

      return [
        milestone.title,
        milestone.description,
        milestone.type,
        milestone.status,
        ...projectLabels,
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalizedSearch);
    });
  }, [
    activePersonFilter,
    bootstrap.milestones,
    bootstrap.tasks,
    isAllProjectsView,
    normalizedSearch,
    projectsById,
    filteredProjectIdSet,
    timelineFilters.projectFilter,
    timelineFilters.responsibleGroupFilter,
  ]);
  const scopedMeetings = useMemo(() => {
    const meetings = (bootstrap.meetings ?? []).filter((meeting) =>
      isInProjectScope(meeting, filteredProjectIdSet),
    );
    if (normalizedSearch.length === 0) {
      return meetings;
    }

    return meetings.filter((meeting) => {
      const projectLabels = (meeting.projectIds ?? []).map((projectId) => projectsById[projectId]?.name ?? "");

      return [
        meeting.title,
        meeting.meetingType,
        meeting.location,
        meeting.description,
        ...projectLabels,
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalizedSearch);
    });
  }, [bootstrap.meetings, filteredProjectIdSet, normalizedSearch, projectsById]);
  return { projectsById, scopedMeetings, scopedMilestones, scopedTasks };
}
