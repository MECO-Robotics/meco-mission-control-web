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

export function checkMemberRoleChange(snapshot: BootstrapPayload, memberId: string, role: unknown) {
  const invalid = snapshot.tasks.filter(task =>
    (task.ownerId === memberId && !isStudentRole(role)) ||
    (task.mentorId === memberId && role !== "mentor") ||
    (task.assigneeIds.includes(memberId) && !isStudentRole(role) && role !== "mentor" && role !== "unknown"),
  ).length;
  if (invalid) {
    throw localCommandError(`Reassign ${invalid} task${invalid === 1 ? "" : "s"} before changing this person's role.`, 409);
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
