import type { BootstrapPayload } from "@/types/bootstrap";
import type { RosterInsightsMember, RosterInsightsResponse } from "@/types/rosterInsights";
import { isMemberActiveInSeason } from "@/lib/appUtils/common";
import { rosterAttendance } from "./attendance";
import { DAY_MS, utcTimestamp } from "./dates";
import { availabilityStatusFromMetrics, sortTaskPreviews } from "./workload";

interface RosterScope {
  projectId?: string | null;
  seasonId?: string | null;
}

const statusOrder = { unavailable: 0, overloaded: 1, "at-risk": 2, available: 3 };

export function buildRosterInsightsFromBootstrap(bootstrap: BootstrapPayload, scope: RosterScope = {}): RosterInsightsResponse {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const projectsById = new Map(bootstrap.projects.map(project => [project.id, project]));
  const scopedSeasonId = scope.seasonId ?? (scope.projectId ? projectsById.get(scope.projectId)?.seasonId : undefined);
  const scopedMembers = bootstrap.members.filter(member => !scopedSeasonId || isMemberActiveInSeason(member, scopedSeasonId));
  const season = bootstrap.seasons.find(item => item.id === scope.seasonId);
  const attendance = rosterAttendance(bootstrap.attendanceRecords ?? [], new Set(scopedMembers.map(member => member.id)), today, season);
  const openTaskBlockerIds = new Set(bootstrap.risks
    .filter((risk) => risk.blocksWork && risk.status !== "resolved")
    .flatMap((risk) => risk.relatedTargets.filter((target) => target.kind === "task").map((target) => target.id)));
  const openTasks = bootstrap.tasks.filter((task) => {
    if (task.status === "complete") {
      return false;
    }

    if (scope.projectId) {
      return task.projectId === scope.projectId;
    }

    if (scopedSeasonId) {
      return projectsById.get(task.projectId)?.seasonId === scopedSeasonId;
    }

    return true;
  });

  const isOverdue = (task: BootstrapPayload["tasks"][number]) => {
    const due = utcTimestamp(task.dueDate);
    return due !== null && due < today;
  };
  const isBlocked = (task: BootstrapPayload["tasks"][number]) => task.isBlocked || openTaskBlockerIds.has(task.id);
  const tasksByMember = new Map<string, typeof openTasks>();
  for (const task of openTasks) {
    for (const id of new Set([task.ownerId, ...task.assigneeIds])) {
      if (!id) continue;
      const tasks = tasksByMember.get(id);
      if (tasks) tasks.push(task);
      else tasksByMember.set(id, [task]);
    }
  }
  const members = scopedMembers
    .map<RosterInsightsMember>((member) => {
      const assignedTasks = tasksByMember.get(member.id) ?? [];
      const topTasks = assignedTasks
        .map((task) => ({
          id: task.id,
          title: task.title,
          dueDate: task.dueDate,
          priority: task.priority,
          projectId: task.projectId,
          projectName: projectsById.get(task.projectId)?.name ?? "Unknown project",
          status: task.status,
        }))
        .sort(sortTaskPreviews)
        .slice(0, 3);

      const overdueTaskCount = assignedTasks.filter(isOverdue).length;
      const dueSoonTaskCount = assignedTasks.filter(task => {
        const due = utcTimestamp(task.dueDate);
        return due !== null && due >= today && due <= today + 7 * DAY_MS;
      }).length;
      const blockedTaskCount = assignedTasks.filter(isBlocked).length;
      const waitingForQaTaskCount = assignedTasks.filter(
        (task) => task.status === "waiting-for-qa",
      ).length;
      const estimatedOpenHours = assignedTasks.reduce((sum, task) => sum + task.estimatedHours, 0);
      const remainingOpenHours = assignedTasks.reduce(
        (sum, task) => sum + Math.max(0, task.estimatedHours - task.actualHours),
        0,
      );

      const plannedWeeklyAttendanceHours = Number(Math.max(0, member.plannedWeeklyAttendanceHours ?? 0).toFixed(1));
      const hours = attendance.byMember.get(member.id);
      return {
        memberId: member.id,
        memberName: member.name,
        role: member.role,
        activeTaskCount: assignedTasks.length,
        blockedTaskCount,
        waitingForQaTaskCount,
        overdueTaskCount,
        dueSoonTaskCount,
        estimatedOpenHours: Number(estimatedOpenHours.toFixed(1)),
        remainingOpenHours: Number(remainingOpenHours.toFixed(1)),
        attendanceHoursLast7Days: Number((hours?.week ?? 0).toFixed(1)),
        attendanceHoursLast14Days: Number((hours?.fortnight ?? 0).toFixed(1)),
        attendanceHoursLast30Days: Number((hours?.month ?? 0).toFixed(1)),
        attendanceSessionsLast30Days: hours?.sessions ?? 0,
        plannedWeeklyAttendanceHours,
        plannedAttendanceDays: member.plannedAttendanceDays ?? [],
        plannedAttendanceNotes: member.plannedAttendanceNotes ?? "",
        availabilityStatus: availabilityStatusFromMetrics({
          activeTaskCount: assignedTasks.length,
          plannedWeeklyAttendanceHours,
          overdueTaskCount,
          blockedTaskCount,
          remainingOpenHours,
        }),
        topTasks,
      };
    })
    .sort((left, right) => statusOrder[left.availabilityStatus] - statusOrder[right.availabilityStatus]
      || right.overdueTaskCount - left.overdueTaskCount || right.activeTaskCount - left.activeTaskCount
      || left.memberName.localeCompare(right.memberName));

  const membersById = new Map(members.map((member) => [member.memberId, member] as const));
  const recentAttendance = attendance.recent
    .map((record) => {
      const member = membersById.get(record.memberId);
      return {
        id: record.id,
        memberId: record.memberId,
        memberName: member?.memberName ?? "Unknown member",
        date: record.date,
        totalHours: record.totalHours,
        activeTaskCount: member?.activeTaskCount ?? 0,
        availabilityStatus: member?.availabilityStatus ?? "available",
      };
    });

  return {
    summary: {
      memberCount: members.length,
      activeMemberCount: members.filter((member) => member.activeTaskCount > 0).length,
      openTaskCount: openTasks.length,
      overdueTaskCount: openTasks.filter(isOverdue).length,
      blockedTaskCount: openTasks.filter(isBlocked).length,
      waitingForQaTaskCount: openTasks.filter(task => task.status === "waiting-for-qa").length,
      unassignedTaskCount: openTasks.filter(
        (task) => task.ownerId === null && task.assigneeIds.length === 0,
      ).length,
      overloadedMemberCount: members.filter((member) => member.availabilityStatus === "overloaded").length,
      unavailableMemberCount: members.filter((member) => member.availabilityStatus === "unavailable").length,
      plannedWeeklyAttendanceHours: Number(
        members.reduce((sum, member) => sum + member.plannedWeeklyAttendanceHours, 0).toFixed(1),
      ),
      attendanceHoursLast14Days: Number(
        members.reduce((sum, member) => sum + member.attendanceHoursLast14Days, 0).toFixed(1),
      ),
      attendanceHoursLast30Days: Number(
        members.reduce((sum, member) => sum + member.attendanceHoursLast30Days, 0).toFixed(1),
      ),
      noPlannedAttendanceWithTasksCount: members.filter(
        (member) => member.activeTaskCount > 0 && member.plannedWeeklyAttendanceHours <= 0.25,
      ).length,
      noRecentAttendanceWithTasksCount: members.filter(
        (member) => member.activeTaskCount > 0 && member.attendanceHoursLast14Days <= 0.25,
      ).length,
    },
    members,
    attendanceTimeline: attendance.timeline,
    recentAttendance,
    generatedAt: now.toISOString(),
  };
}
