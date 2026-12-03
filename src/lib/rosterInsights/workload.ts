import type { RosterAvailabilityStatus, RosterInsightsTaskPreview } from "@/types/rosterInsights";
import { utcTimestamp } from "./dates";

export function availabilityStatusFromMetrics(metrics: {
  activeTaskCount: number;
  plannedWeeklyAttendanceHours: number;
  overdueTaskCount: number;
  blockedTaskCount: number;
  remainingOpenHours: number;
}): RosterAvailabilityStatus {
  if (metrics.activeTaskCount > 0 && metrics.plannedWeeklyAttendanceHours <= 0.25) {
    return "unavailable";
  }
  if (
    metrics.overdueTaskCount >= 3 ||
    metrics.remainingOpenHours >= 28 ||
    (metrics.blockedTaskCount >= 3 && metrics.activeTaskCount >= 4)
  ) {
    return "overloaded";
  }
  if (
    metrics.overdueTaskCount >= 1 ||
    metrics.blockedTaskCount >= 1 ||
    (metrics.activeTaskCount >= 3 && metrics.plannedWeeklyAttendanceHours < 4)
  ) {
    return "at-risk";
  }

  return "available";
}

export function sortTaskPreviews(left: RosterInsightsTaskPreview, right: RosterInsightsTaskPreview) {
  const leftDue = left.dueDate ? utcTimestamp(left.dueDate) ?? Number.POSITIVE_INFINITY : Number.POSITIVE_INFINITY;
  const rightDue = right.dueDate ? utcTimestamp(right.dueDate) ?? Number.POSITIVE_INFINITY : Number.POSITIVE_INFINITY;
  if (leftDue !== rightDue) {
    return leftDue - rightDue;
  }

  const priorityOrder = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  } as const;
  const priorityDelta = priorityOrder[left.priority] - priorityOrder[right.priority];
  if (priorityDelta !== 0) {
    return priorityDelta;
  }

  return left.title.localeCompare(right.title);
}
