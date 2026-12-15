import type { MemberRecord } from "@/types/recordsOrganization";
import { indexRecordsById } from "@/lib/recordIds";
import { isMemberActiveInSeason, isStudentRole } from "@/lib/appUtils/common";
import type { BootstrapPayload } from "@/types/bootstrap";
import { localCommandError } from "./commandValues";

function teamIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.some(id => typeof id !== "string" || !id.trim())) {
    throw localCommandError("Select valid team projects and members.", 400);
  }
  return [...new Set(value.map(id => id.trim()))];
}

export function teamSelection(snapshot: BootstrapPayload, team: Record<string, unknown>) {
  const { seasonId } = team;
  const projectIds = teamIds(team.projectIds);
  const memberIds = teamIds(team.memberIds);
  const primaryMemberIds = teamIds(team.primaryMemberIds);
  const projects = new Set(snapshot.projects.filter(project => project.seasonId === seasonId).map(project => project.id));
  const members = new Map(snapshot.members.map(member => [member.id, member]));
  if (typeof seasonId !== "string" || !snapshot.seasons.some(season => season.id === seasonId) ||
      projectIds.some(id => !projects.has(id)) || memberIds.some(id => {
        const member = members.get(id);
        return !member || !isMemberActiveInSeason(member, seasonId);
      })) {
    throw localCommandError("Teams must reference projects and members in the selected season.", 400);
  }
  if (primaryMemberIds.some(id => !memberIds.includes(id) || !isStudentRole(members.get(id)?.role))) {
    throw localCommandError("Primary team members must be selected students or leads.", 400);
  }
  const allowed = projectIds.length ? new Set(projectIds) : projects;
  if (snapshot.tasks.some(task => task.responsibleGroupId === team.id && !allowed.has(task.projectId))) {
    throw localCommandError("Team changes cannot invalidate existing task ownership.", 409);
  }
  return { projectIds, memberIds, primaryMemberIds };
}

type Assignment = { ownerId?: unknown; mentorId?: unknown; assigneeIds?: unknown };

function eligibleForTask(member: MemberRecord, task: Assignment, seasonId: string) {
  if (!isMemberActiveInSeason(member, seasonId)) return false;
  if (task.ownerId === member.id && !isStudentRole(member.role)) return false;
  if (task.mentorId === member.id && member.role !== "mentor") return false;
  return isStudentRole(member.role) || member.role === "mentor" || member.role === "unknown";
}

export function checkTaskAssignment(snapshot: BootstrapPayload, task: Record<string, unknown>, previousTeam: unknown) {
  const project = snapshot.projects.find(item => item.id === task.projectId);
  if (!project) throw localCommandError("The selected project does not exist.", 400);
  if (Array.isArray(task.workstreamIds) && task.workstreamIds.some(id =>
    !snapshot.workstreams.some(stream => stream.id === id && stream.projectId === project.id),
  )) {
    throw localCommandError("Choose workstreams from the task's project.", 400);
  }
  if (task.responsibleGroupId) {
    const group = snapshot.responsibleGroups.find(item => item.id === task.responsibleGroupId);
    if (!group || group.seasonId !== project.seasonId || (group.projectIds.length && !group.projectIds.includes(project.id)) ||
        (group.isArchived && group.id !== previousTeam)) {
      throw localCommandError("The selected team does not belong to this task's season and project.", 400);
    }
  }

  const members = indexRecordsById(snapshot.members);
  const ids = [task.ownerId, task.mentorId, ...teamIds(task.assigneeIds ?? [])];
  for (const id of ids) {
    if (id == null) continue;
    const member = typeof id === "string" && members[id];
    if (!member || !eligibleForTask(member, task, project.seasonId)) {
      throw localCommandError("Choose an active student or lead as owner and an active mentor for this season.", 400);
    }
  }
}

export function checkMemberAssignments(snapshot: BootstrapPayload, member: MemberRecord) {
  if (snapshot.responsibleGroups.some(group =>
    group.memberIds.includes(member.id) && !isMemberActiveInSeason(member, group.seasonId),
  )) {
    throw localCommandError("Remove the member from teams in other seasons before changing their seasons.", 409);
  }
  const projects = indexRecordsById(snapshot.projects);
  const invalid = snapshot.tasks.filter(task =>
    (task.ownerId === member.id || task.mentorId === member.id || task.assigneeIds.includes(member.id)) &&
    !eligibleForTask(member, task, projects[task.projectId]?.seasonId),
  ).length;
  if (invalid) {
    throw localCommandError(`Reassign ${invalid} task${invalid === 1 ? "" : "s"} before changing this person's role or seasons.`, 409);
  }
}

export function reconcileTeamPrimaries(snapshot: BootstrapPayload, preferredGroupId?: string) {
  const students = new Map(snapshot.members.filter(member => isStudentRole(member.role)).map(member => [member.id, member]));
  type Choice = { groupId: string; primary: boolean };
  const seasons = new Map<string, Map<string, Choice>>();
  for (const group of snapshot.responsibleGroups) {
    if (group.isArchived) continue;
    const choices = seasons.get(group.seasonId) ?? new Map<string, Choice>();
    const primaries = new Set(group.primaryMemberIds);
    seasons.set(group.seasonId, choices);
    for (const id of group.memberIds) {
      const student = students.get(id);
      if (!student || !isMemberActiveInSeason(student, group.seasonId)) continue;
      // A requested transfer outranks the current primary and the first active membership.
      const previous = choices.get(id);
      const primary = primaries.has(id);
      if (!previous || (primary && (!previous.primary || group.id === preferredGroupId))) {
        choices.set(id, { groupId: group.id, primary });
      }
    }
  }
  for (const group of snapshot.responsibleGroups) {
    const choices = seasons.get(group.seasonId);
    group.primaryMemberIds = group.memberIds.filter(id => choices?.get(id)?.groupId === group.id);
  }
}
