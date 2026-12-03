import type { RosterInsightsResponse } from "@/types/rosterInsights";

export function areRosterInsightsRowsInScope(
  insights: RosterInsightsResponse,
  scopedMemberIds: ReadonlySet<string>,
) {
  const responseMembersAreInScope = insights.members.every((member) =>
    scopedMemberIds.has(member.memberId),
  );
  const recentAttendanceMembersAreInScope = insights.recentAttendance.every((record) =>
    scopedMemberIds.has(record.memberId),
  );
  const memberIdsInResponse = new Set(insights.members.map((member) => member.memberId));
  const recentAttendanceHasKnownMembers = insights.recentAttendance.every((record) =>
    memberIdsInResponse.has(record.memberId),
  );
  const noUnknownMemberFallbackRows = insights.recentAttendance.every(
    (record) => record.memberName.trim().toLowerCase() !== "unknown member",
  );

  return (
    responseMembersAreInScope &&
    recentAttendanceMembersAreInScope &&
    recentAttendanceHasKnownMembers &&
    noUnknownMemberFallbackRows
  );
}
