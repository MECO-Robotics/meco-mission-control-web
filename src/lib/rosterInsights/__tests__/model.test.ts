import { EMPTY_BOOTSTRAP } from "@/features/workspace/shared/model/bootstrapDefaults";
import type { BootstrapPayload } from "@/types/bootstrap";
import { createBootstrap } from "@/lib/appUtilsTestFixtures";
import { buildRosterInsightsFromBootstrap } from "@/lib/rosterInsights/model";

it("uses current roster names and season membership for attendance and workload summaries", () => {
  const snapshot = createBootstrap();
  const first = snapshot.members[0];
  first.name = "Updated demo name";
  first.seasonId = "local-season";
  first.activeSeasonIds = ["local-season"];
  first.plannedWeeklyAttendanceHours = 6;
  snapshot.members.slice(1).forEach((member) => { member.seasonId = "other"; member.activeSeasonIds = ["other"]; });
  const today = new Date().toISOString().slice(0, 10);
  snapshot.attendanceRecords = [
    { id: "current", memberId: first.id, date: today, totalHours: 2 },
    { id: "other", memberId: snapshot.members[1].id, date: today, totalHours: 4 },
    { id: "removed", memberId: "removed-member", date: today, totalHours: 8 },
  ];
  const insights = buildRosterInsightsFromBootstrap(snapshot, { seasonId: "local-season" });
  expect(insights.members.map((member) => member.memberName)).toEqual(["Updated demo name"]);
  expect(insights.recentAttendance).toMatchObject([{ memberId: first.id, memberName: "Updated demo name" }]);
  expect(insights.summary.attendanceHoursLast30Days).toBe(2);
  expect(insights.attendanceTimeline[0]).toMatchObject({ totalHours: 2, memberCount: 1 });
  expect(insights.members[0].availabilityStatus).toBe("available");
});

function createBootstrapFixture(): BootstrapPayload {
  const recentDate = new Date();
  recentDate.setUTCDate(recentDate.getUTCDate() - 1);
  const recentDateKey = recentDate.toISOString().slice(0, 10);

  return {
    ...EMPTY_BOOTSTRAP,
    projects: [
      { id: "project-season-1", seasonId: "season-1", name: "Robot", projectType: "robot", description: "", status: "active" },
      { id: "project-season-2", seasonId: "season-2", name: "Outreach", projectType: "outreach", description: "", status: "active" },
    ],
    members: [
      { id: "member-season-1", name: "Season One Member", email: "one@example.com", role: "student", elevated: false, seasonId: "season-1", activeSeasonIds: ["season-1"] },
      { id: "member-season-2", name: "Season Two Member", email: "two@example.com", role: "student", elevated: false, seasonId: "season-2", activeSeasonIds: ["season-2"] },
    ],
    attendanceRecords: [
      { id: "attendance-season-1", memberId: "member-season-1", date: recentDateKey, totalHours: 3 },
      { id: "attendance-season-2", memberId: "member-season-2", date: recentDateKey, totalHours: 4 },
    ],
  };
}

describe("roster insights from a workspace snapshot", () => {
  it("keeps fallback insights scoped to the selected project season", () => {
    const scoped = buildRosterInsightsFromBootstrap(createBootstrapFixture(), {
      projectId: "project-season-1",
      seasonId: null,
    });

    expect(scoped.summary.memberCount).toBe(1);
    expect(scoped.members.map((member) => member.memberId)).toEqual(["member-season-1"]);
    expect(scoped.recentAttendance.every((row) => row.memberId === "member-season-1")).toBe(true);
  });

  it("resolves deleted or mismatched project selections within the selected season", () => {
    const base = createBootstrapFixture();
    const task = createBootstrap().tasks[0];
    base.tasks = base.projects.map(project => ({ ...task, id: project.id, projectId: project.id, status: "in-progress" }));
    const count = (seasonId: string, projectId: string) =>
      buildRosterInsightsFromBootstrap(base, { seasonId, projectId }).summary.openTaskCount;
    expect(count("season-1", "deleted-project")).toBe(1);
    expect(count("season-1", "project-season-2")).toBe(1);
    expect(count("deleted-season", "project-season-1")).toBe(0);
  });

  it("aggregates attendance windows and ignores invalid or out-of-window records", () => {
    const today = new Date();
    const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const dateKey = (daysAgo: number) => new Date(todayUtc.getTime() - daysAgo * 24 * 60 * 60 * 1000)
      .toISOString().slice(0, 10);
    const bootstrap = createBootstrapFixture();
    const member = bootstrap.members[0];
    const attendanceRecords = [
      [-1, 100], [0, 1], [6, 2], [7, 3], [13, 4], [14, 5], [29, 6], [30, 7],
    ].map(([daysAgo, totalHours], index) => ({
      id: `attendance-${index}`,
      memberId: member.id,
      date: dateKey(daysAgo),
      totalHours,
    }));
    attendanceRecords.push({
      id: "attendance-invalid",
      memberId: member.id,
      date: "not-a-date",
      totalHours: 100,
    });

    const insights = buildRosterInsightsFromBootstrap({ ...bootstrap, attendanceRecords }, {
      projectId: "project-season-1",
    });

    expect(insights.recentAttendance.map(record => record.date)).not.toContain(dateKey(-1));
    expect(insights.attendanceTimeline.map(record => record.date)).not.toContain(dateKey(-1));
    expect(insights.members[0]).toMatchObject({
      attendanceHoursLast7Days: 3,
      attendanceHoursLast14Days: 10,
      attendanceHoursLast30Days: 21,
      attendanceSessionsLast30Days: 6,
    });
  });

  it("bases fallback availability on planned weekly attendance", () => {
    const bootstrap = createBootstrapFixture();
    const task: BootstrapPayload["tasks"][number] = {
      id: "season-task",
      projectId: "project-season-1",
      workstreamIds: [],
      title: "Season task",
      summary: "",
      subsystemIds: ["subsystem-1"],
      workTypeId: "robot-design",
      responsibleGroupId: null,
      requestedById: null,
      mechanismIds: [],
      partInstanceIds: [],
      scheduleRefs: [],
      checklistItems: [],
      manufacturingDetails: null,
      ownerId: "member-season-1",
      assigneeIds: [],
      mentorId: null,
      startDate: "2026-05-01",
      dueDate: "2099-05-08",
      priority: "medium",
      status: "in-progress",
      estimatedHours: 3,
      actualHours: 0,
      requiresDocumentation: false,
    };
    const sharedTask = { ...task, ownerId: bootstrap.members[0].id, assigneeIds: [bootstrap.members[1].id],
      dueDate: "2000-01-01", status: "waiting-for-qa" as const, isBlocked: true };
    const shared = buildRosterInsightsFromBootstrap({ ...bootstrap, tasks: [sharedTask] });
    expect(shared.members.filter(member => member.activeTaskCount === 1)).toHaveLength(2);
    expect(shared.summary).toMatchObject({ openTaskCount: 1, overdueTaskCount: 1, blockedTaskCount: 1, waitingForQaTaskCount: 1 });
    const noSchedule = buildRosterInsightsFromBootstrap({
      ...bootstrap,
      members: bootstrap.members.map((member) => member.id === "member-season-1"
        ? { ...member, plannedWeeklyAttendanceHours: 0, plannedAttendanceDays: [], plannedAttendanceNotes: "" }
        : member),
      tasks: [task],
    }, { projectId: "project-season-1", seasonId: null });
    const scheduled = buildRosterInsightsFromBootstrap({
      ...bootstrap,
      members: bootstrap.members.map((member) => member.id === "member-season-1"
        ? { ...member, plannedWeeklyAttendanceHours: 6, plannedAttendanceDays: ["monday", "wednesday"], plannedAttendanceNotes: "Expected at build nights." }
        : member),
      tasks: [task],
    }, { projectId: "project-season-1", seasonId: null });

    expect(noSchedule.members[0].availabilityStatus).toBe("unavailable");
    expect(noSchedule.summary.noPlannedAttendanceWithTasksCount).toBe(1);
    expect(scheduled.members[0].availabilityStatus).toBe("available");
    expect(scheduled.members[0].plannedWeeklyAttendanceHours).toBe(6);
    expect(scheduled.members[0].plannedAttendanceDays).toEqual(["monday", "wednesday"]);
    expect(scheduled.summary.plannedWeeklyAttendanceHours).toBe(6);
  });
});
