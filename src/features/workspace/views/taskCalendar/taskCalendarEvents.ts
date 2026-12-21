import type { BootstrapPayload } from "@/types/bootstrap";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import {
  filterSelectionMatchesTaskPeople,
} from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { isInProjectScope, projectContextLabel } from "@/lib/projectScope";
import { getMilestoneTasksForState } from "@/features/workspace/shared/milestones/milestoneTaskState";
import { parseLocalDate, workspaceNow } from "@/lib/dateUtils";

export type TaskCalendarEventType =
  | "milestone"
  | "task-due"
  | "qa-due"
  | "meeting"
  | "event";

export interface TaskCalendarEventProps {
  contextLabel: string | null;
  meeting?: BootstrapPayload["meetings"][number];
  priority?: string;
  recordId: string;
  status?: string;
  type: TaskCalendarEventType;
}

export interface TaskCalendarEvent {
  extendedProps: TaskCalendarEventProps;
  id: string;
  start: string;
  title: string;
}

export function canOpenTaskCalendarEvent(event: TaskCalendarEvent) {
  return event.extendedProps.type === "milestone" ||
    event.extendedProps.type === "task-due" ||
    event.extendedProps.type === "qa-due";
}

interface BuildTaskCalendarEventsArgs {
  activePersonFilter: FilterSelection;
  bootstrap: BootstrapPayload;
  isAllProjectsView: boolean;
  projectsById: Record<string, BootstrapPayload["projects"][number]>;
}

const CALENDAR_MS_PER_DAY = 24 * 60 * 60 * 1000;

function asDateOnly(value: string) {
  if (value.includes("T")) {
    return value.slice(0, 10);
  }

  return value.length > 10 ? value.slice(0, 10) : value;
}

function hasTime(value: string) {
  return value.includes("T");
}

function prependContextLabel(title: string, contextLabel: string | null) {
  return contextLabel ? `${contextLabel} | ${title}` : title;
}

export function buildTaskCalendarEvents({
  activePersonFilter,
  bootstrap,
  isAllProjectsView,
  projectsById,
}: BuildTaskCalendarEventsArgs) {
  const activeProjectIds = new Set(bootstrap.projects.map(project => project.id));
  const context = (ids: string[], allIds?: ReadonlySet<string>) =>
    isAllProjectsView ? projectContextLabel(ids, projectsById, allIds) : null;
  const taskEvents: TaskCalendarEvent[] = bootstrap.tasks
    .filter(
      (task) =>
        task.dueDate !== null && task.dueDate !== undefined &&
        filterSelectionMatchesTaskPeople(activePersonFilter, task) &&
        task.status !== "complete",
    )
    .map((task) => {
      const type = task.status === "waiting-for-qa" ? "qa-due" : "task-due";
      const contextLabel = context(task.projectId ? [task.projectId] : []);

      return {
        extendedProps: {
          contextLabel,
          priority: task.priority,
          recordId: task.id,
          status: task.status,
          type,
        },
        id: `task:${task.id}`,
        start: hasTime(task.dueDate!) ? task.dueDate! : asDateOnly(task.dueDate!),
        title: prependContextLabel(task.title, contextLabel),
      };
    });

  const milestoneEvents: TaskCalendarEvent[] = bootstrap.milestones
    .filter((milestone) => Boolean(milestone.startAt ?? milestone.date))
    .filter((milestone) => {
      if (activePersonFilter.length === 0) {
        return true;
      }

      const relatedTasks = getMilestoneTasksForState(milestone, bootstrap);
      return relatedTasks.some((task) => filterSelectionMatchesTaskPeople(activePersonFilter, task));
    })
    .map((milestone) => {
      const contextLabel = context(milestone.projectIds, activeProjectIds);

      return {
        extendedProps: {
          contextLabel,
          recordId: milestone.id,
          status: milestone.status,
          type: "milestone",
        },
        id: `milestone:${milestone.id}`,
        start: milestone.startAt ?? milestone.date!,
        title: prependContextLabel(milestone.title, contextLabel),
      };
    });

  const meetingEvents: TaskCalendarEvent[] = (bootstrap.meetings ?? [])
    .filter((meeting) => Boolean(meeting.startAt ?? meeting.date))
    .filter((meeting) => isInProjectScope(meeting, activeProjectIds))
    .map((meeting) => {
      const meetingStart = meeting.startAt ?? meeting.date!;
      const contextLabel = context(meeting.projectIds);

      return {
        extendedProps: {
          contextLabel,
          meeting,
          recordId: meeting.id,
          status: meeting.meetingType,
          type: "meeting",
        },
        id: `meeting:${meeting.id}`,
        start: hasTime(meetingStart) ? meetingStart : asDateOnly(meetingStart),
        title: prependContextLabel(`Meeting: ${meeting.title}`, contextLabel),
      };
    });

  const eventEvents: TaskCalendarEvent[] = bootstrap.events
    .filter((event) => Boolean(event.startAt ?? event.date))
    .filter((event) => isInProjectScope(event, activeProjectIds))
    .map((event) => {
      const contextLabel = context(event.projectIds);
      return {
        extendedProps: { contextLabel, recordId: event.id, status: event.eventType, type: "event" },
        id: `event:${event.id}`,
        start: event.startAt ? (hasTime(event.startAt) ? event.startAt : asDateOnly(event.startAt)) : event.date!,
        title: prependContextLabel(event.title, contextLabel),
      };
    });

  return [...milestoneEvents, ...taskEvents, ...meetingEvents, ...eventEvents];
}

export function isTaskDueSoon(dueDate: string | null, today = workspaceNow()) {
  if (!dueDate) return false;
  const parsedDue = parseLocalDate(asDateOnly(dueDate));
  if (!parsedDue) {
    return false;
  }

  const normalizedToday = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const normalizedDue = Date.UTC(
    parsedDue.getFullYear(),
    parsedDue.getMonth(),
    parsedDue.getDate(),
  );
  const diffDays = (normalizedDue - normalizedToday) / CALENDAR_MS_PER_DAY;
  return diffDays >= 0 && diffDays <= 7;
}
