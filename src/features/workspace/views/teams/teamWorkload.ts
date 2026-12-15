import { isInProjectScope } from "@/lib/projectScope";
import { indexRecordsById } from "@/lib/recordIds";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { MemberRecord, ResponsibleGroupRecord } from "@/types/recordsOrganization";
import type { TaskRecord } from "@/types/recordsExecution";
import { isMemberActiveInSeason, isStudentRole } from "@/lib/appUtils/common";
import { getRemainingHours, taskContributorIds } from "@/lib/taskWorkload";

function memberOrder(member: MemberRecord) {
  return member.role === "lead" ? 0 : member.role === "mentor" ? 2 : 1;
}

function compareMembers(a: MemberRecord, b: MemberRecord) {
  return memberOrder(a) - memberOrder(b) || a.name.localeCompare(b.name);
}

function emptyLoad() {
  return { open: 0, blocked: 0, overdue: 0, hours: 0 };
}

function teamWorkload(group: ResponsibleGroupRecord, tasks: TaskRecord[], today: string) {
  const unfinished = tasks.filter((task) => task.status !== "complete");
  const open = group.isArchived ? [] : unfinished;
  const blocked: TaskRecord[] = [];
  const overdue: TaskRecord[] = [];
  const byMember = new Map<string, ReturnType<typeof emptyLoad>>();
  let remaining = 0;
  let overdueOnly = 0;

  for (const task of open) {
    const hours = getRemainingHours(task);
    remaining += hours;
    const late = task.dueDate !== null && task.dueDate < today;
    if (task.isBlocked) blocked.push(task);
    if (late) {
      overdue.push(task);
      if (!task.isBlocked) overdueOnly++;
    }

    // A task counts once for each contributor, even when they hold multiple roles.
    for (const id of taskContributorIds(task)) {
      const load = byMember.get(id) ?? emptyLoad();
      load.open++;
      if (task.isBlocked) load.blocked++;
      if (late) load.overdue++;
      load.hours += hours;
      byMember.set(id, load);
    }
  }

  const completed = group.isArchived ? 0 : tasks.length - open.length;
  // Drilldowns overlap. Chart slices are exclusive and include undated work.
  const other = open.length - blocked.length - overdueOnly;
  const total = open.length + completed;
  const degrees = (count: number) => (total ? (count * 360) / total : 0);
  const pie = {
    other,
    overdueOnly,
    total,
    openEnd: degrees(other),
    blockedEnd: degrees(other + blocked.length),
    overdueEnd: degrees(open.length),
  };
  return { unfinished, open, blocked, overdue, completed, remaining, pie, byMember };
}

export function buildTeams(
  bootstrap: BootstrapPayload,
  seasonId: string | null,
  projectId: string | null,
  today: string,
) {
  const members = bootstrap.members.filter((member) => !seasonId || isMemberActiveInSeason(member, seasonId));
  const allMembers = indexRecordsById(bootstrap.members);
  const memberById = seasonId ? indexRecordsById(members) : allMembers;
  const projects = bootstrap.projects.filter((project) => !seasonId || project.seasonId === seasonId);
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));
  const tasksByTeam = new Map<string, TaskRecord[]>();
  for (const task of bootstrap.tasks) {
    if (!task.responsibleGroupId || (projectId && task.projectId !== projectId)) continue;
    const tasks = tasksByTeam.get(task.responsibleGroupId) ?? [];
    tasks.push(task);
    tasksByTeam.set(task.responsibleGroupId, tasks);
  }

  const primaryBySeason = new Map<string, Map<string, ResponsibleGroupRecord>>();
  for (const group of bootstrap.responsibleGroups) {
    if (group.isArchived) continue;
    const primary = primaryBySeason.get(group.seasonId) ?? new Map<string, ResponsibleGroupRecord>();
    for (const id of group.primaryMemberIds) {
      if (!primary.has(id)) primary.set(id, group);
    }
    primaryBySeason.set(group.seasonId, primary);
  }

  const projectIds = projectId ? new Set([projectId]) : null;
  const teams = bootstrap.responsibleGroups
    .filter(
      (group) =>
        (!seasonId || group.seasonId === seasonId) &&
        (!projectIds || isInProjectScope(group, projectIds)),
    )
    .map((group) => {
      const { byMember, ...workload } = teamWorkload(group, tasksByTeam.get(group.id) ?? [], today);
      const roster = group.memberIds
        .map((id) => memberById[id])
        .filter((member) => member !== undefined)
        .sort(compareMembers);
      const primary = roster.filter((member) => !isStudentRole(member.role) || group.primaryMemberIds.includes(member.id));
      const secondary = roster.filter((member) => isStudentRole(member.role) && !group.primaryMemberIds.includes(member.id));
      const memberIds = new Set(group.memberIds);
      const contributors = [...byMember.keys()]
        .filter((id) => !memberIds.has(id))
        .map((id) => allMembers[id])
        .filter((member) => member !== undefined)
        .sort(compareMembers);
      const capacity = group.isArchived
        ? 0
        : primary.reduce((sum, member) => sum + (member.plannedWeeklyAttendanceHours ?? 0), 0);
      const coverage = workload.remaining ? Math.min(100, (capacity / workload.remaining) * 100) : capacity ? 100 : 0;
      const memberLoad = (member: MemberRecord) => {
        const home = isStudentRole(member.role) ? primaryBySeason.get(group.seasonId)?.get(member.id) : undefined;
        const planned =
          group.isArchived || (home && home.id !== group.id) ? 0 : (member.plannedWeeklyAttendanceHours ?? 0);
        return { ...(byMember.get(member.id) ?? emptyLoad()), planned };
      };
      const names = group.projectIds.map((id) => projectNames.get(id));
      const searchText = [group.name, ...group.memberIds.map((id) => memberById[id]?.name), ...names]
        .join(" ")
        .toLocaleLowerCase();
      return {
        group,
        workload,
        capacity,
        coverage,
        primary,
        secondary,
        contributors,
        memberLoad,
        searchText,
        projectsLabel: names.map((name) => name ?? "Unknown project").join(", "),
      };
    });
  return teams;
}

export type Team = ReturnType<typeof buildTeams>[number];

export function visibleTeams(
  teams: Team[],
  search: string,
  archiveFilter: string,
  sortField: string,
  direction: "asc" | "desc",
) {
  const query = search.trim().toLocaleLowerCase();
  const order = direction === "asc" ? 1 : -1;
  return teams
    .filter(
      ({ group, searchText }) =>
        (archiveFilter === "all" || group.isArchived === (archiveFilter === "archived")) && searchText.includes(query),
    )
    .sort((a, b) => {
      const byName = a.group.name.localeCompare(b.group.name);
      if (sortField === "capacity") return (a.capacity - b.capacity) * order || byName;
      if (sortField === "remaining") return (a.workload.remaining - b.workload.remaining) * order || byName;
      return byName * order;
    });
}
