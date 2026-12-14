import type { BootstrapPayload } from "@/types/bootstrap";
import type { MemberRecord, ResponsibleGroupRecord } from "@/types/recordsOrganization";
import type { RosterInsightsMember } from "@/types/rosterInsights";
import { formatLocalDate } from "@/lib/dateUtils";

export type RosterPeopleFilter = "all" | "present" | "available" | "overloaded";

export function rosterBadge(member: MemberRecord) {
  if (member.role === "lead" || (member.role === "student" && member.elevated)) {
    return { label: "L", title: "Lead student" };
  }
  if (member.role === "admin" || (member.role === "mentor" && member.elevated)) {
    return { label: "C", title: "Core mentor" };
  }
  return null;
}

// An assignment in another project still occupies a student's time.
function availableStudents(team: BootstrapPayload, present: Set<string>, today: string) {
  const ids = new Set(team.members
    .filter(member => (member.role === "student" || member.role === "lead") && present.has(member.id))
    .map(member => member.id));
  for (const task of team.tasks) {
    if (task.status === "complete") continue;
    if (task.ownerId) ids.delete(task.ownerId);
    for (const id of task.assigneeIds) ids.delete(id);
  }
  for (const log of team.workLogs) {
    if (log.date === today) {
      for (const id of log.participantIds) ids.delete(id);
    }
  }
  return ids;
}

interface DirectoryOptions {
  members: MemberRecord[];
  team: BootstrapPayload;
  groups: ResponsibleGroupRecord[];
  projectId?: string;
  insightById: ReadonlyMap<string, RosterInsightsMember>;
  peopleFilter: RosterPeopleFilter;
  peopleSort: string;
  peopleSortDirection: "asc" | "desc";
  searchText: string;
}

export function buildRosterDirectory(options: DirectoryOptions, today = formatLocalDate(new Date())) {
  const { team, projectId, peopleFilter, peopleSort, insightById } = options;
  const presentMemberIds = new Set((team.attendanceRecords ?? [])
    .filter(record => record.date === today && record.totalHours > 0)
    .map(record => record.memberId));
  const available = peopleFilter === "available" ? availableStudents(team, presentMemberIds, today) : null;
  const groupsByMember = new Map<string, ResponsibleGroupRecord[]>();
  for (const group of options.groups) {
    if (group.isArchived || (projectId && !group.projectIds.includes(projectId))) continue;
    for (const id of group.memberIds) {
      const groups = groupsByMember.get(id) ?? [];
      groups.push(group);
      groupsByMember.set(id, groups);
    }
  }

  const query = options.searchText.trim().toLowerCase();
  const groupNames = new Map<string, string[]>();
  for (const [id, groups] of groupsByMember) groupNames.set(id, groups.map(group => group.name));
  const members = options.members.filter(member => {
    if (peopleFilter === "present" && !presentMemberIds.has(member.id)) return false;
    if (available && !available.has(member.id)) return false;
    if (peopleFilter === "overloaded" && insightById.get(member.id)?.availabilityStatus !== "overloaded") return false;
    return !query || [
      member.name, member.email, member.role, member.elevated ? "elevated" : "", ...(groupNames.get(member.id) ?? []),
    ].join(" ").toLowerCase().includes(query);
  });

  const direction = options.peopleSortDirection === "asc" ? 1 : -1;
  const sortKey = (member: MemberRecord) => {
    if (peopleSort === "group") return groupNames.get(member.id)?.join(", ") ?? "";
    return peopleSort === "role" ? member.role : member.name;
  };
  members.sort((a, b) =>
    direction * sortKey(a).localeCompare(sortKey(b)) ||
    Number(Boolean(rosterBadge(b))) - Number(Boolean(rosterBadge(a))) ||
    a.name.localeCompare(b.name),
  );

  const sections = [
    { title: "Students", className: "roster-section-students", members: members.filter(m => m.role === "student" || m.role === "lead") },
    { title: "Mentors", members: members.filter(m => m.role === "mentor" || m.role === "admin") },
    { title: "External access", members: members.filter(m => m.role === "external") },
    { title: "Role unknown", members: members.filter(m => m.role === "unknown") },
  ].filter(section => section.members.length > 0);
  return { sections, groupsByMember, presentMemberIds };
}
