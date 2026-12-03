/// <reference types="jest" />

import {
  areRosterInsightsRowsInScope,
} from "@/features/workspace/views/roster/rosterInsightsScope";
import type { RosterInsightsResponse } from "@/types/rosterInsights";

type InsightMember = RosterInsightsResponse["members"][number];
type AttendanceRow = RosterInsightsResponse["recentAttendance"][number];

const emptySummary: RosterInsightsResponse["summary"] = {
  memberCount: 0,
  activeMemberCount: 0,
  openTaskCount: 0,
  overdueTaskCount: 0,
  blockedTaskCount: 0,
  waitingForQaTaskCount: 0,
  unassignedTaskCount: 0,
  overloadedMemberCount: 0,
  unavailableMemberCount: 0,
  plannedWeeklyAttendanceHours: 0,
  attendanceHoursLast14Days: 0,
  attendanceHoursLast30Days: 0,
  noPlannedAttendanceWithTasksCount: 0,
  noRecentAttendanceWithTasksCount: 0,
};

function makeInsightMember(memberId: string, memberName: string): InsightMember {
  return {
    memberId,
    memberName,
    role: "student",
    activeTaskCount: 0,
    blockedTaskCount: 0,
    waitingForQaTaskCount: 0,
    overdueTaskCount: 0,
    dueSoonTaskCount: 0,
    estimatedOpenHours: 0,
    remainingOpenHours: 0,
    attendanceHoursLast7Days: 0,
    attendanceHoursLast14Days: 0,
    attendanceHoursLast30Days: 0,
    attendanceSessionsLast30Days: 0,
    plannedWeeklyAttendanceHours: 0,
    plannedAttendanceDays: [],
    plannedAttendanceNotes: "",
    availabilityStatus: "available",
    topTasks: [],
  };
}

function makeAttendance(memberId: string, memberName: string): AttendanceRow {
  return {
    id: `attendance-${memberId}`,
    memberId,
    memberName,
    date: "2026-04-20",
    totalHours: 4,
    activeTaskCount: 0,
    availabilityStatus: "available",
  };
}

function makeResponse(members: InsightMember[], recentAttendance: AttendanceRow[]): RosterInsightsResponse {
  return {
    summary: { ...emptySummary, memberCount: members.length, activeMemberCount: members.length },
    members,
    attendanceTimeline: [],
    recentAttendance,
    generatedAt: "2026-04-21T00:00:00.000Z",
  };
}

describe("roster insights scope helpers", () => {
  const seasonOne = makeInsightMember("member-season-1", "Season One Member");
  const seasonTwo = makeInsightMember("member-season-2", "Season Two Member");

  it("rejects attendance outside the roster response or requested season", () => {
    expect(areRosterInsightsRowsInScope(
      makeResponse([seasonOne], [makeAttendance(seasonTwo.memberId, seasonTwo.memberName)]),
      new Set([seasonOne.memberId]),
    )).toBe(false);
    expect(areRosterInsightsRowsInScope(
      makeResponse([seasonTwo], [makeAttendance(seasonTwo.memberId, seasonTwo.memberName)]),
      new Set([seasonOne.memberId]),
    )).toBe(false);
  });

  it("accepts attendance for a known member inside scope", () => {
    expect(areRosterInsightsRowsInScope(
      makeResponse([seasonTwo], [makeAttendance(seasonTwo.memberId, seasonTwo.memberName)]),
      new Set([seasonTwo.memberId]),
    )).toBe(true);
  });

  it("rejects fallback attendance rows labelled as unknown members", () => {
    expect(areRosterInsightsRowsInScope(
      makeResponse([seasonOne], [makeAttendance(seasonOne.memberId, "Unknown Member")]),
      new Set([seasonOne.memberId]),
    )).toBe(false);
  });
});
