import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import { getWorkTypesForProject } from "@/lib/taskDisciplines";
import { localTodayDate } from "@/lib/dateUtils";
import { getDefaultSubsystemId, isMemberActiveInSeason, isStudentRole } from "@/lib/appUtils/common";

type Project = BootstrapPayload["projects"][number];

export function taskPeople(bootstrap: BootstrapPayload, project?: Project) {
  const active = project ? bootstrap.members.filter(member => isMemberActiveInSeason(member, project.seasonId)) : [];
  return {
    owners: active.filter(member => isStudentRole(member.role)),
    mentors: active.filter(member => member.role === "mentor"),
    assignees: active.filter(member => isStudentRole(member.role) || member.role === "mentor"),
  };
}

export function getTaskProjectOptions(bootstrap: BootstrapPayload, project?: Project) {
  return {
    workTypes: getWorkTypesForProject(bootstrap, project),
    groups: project ? bootstrap.responsibleGroups.filter(group =>
      !group.isArchived && group.seasonId === project.seasonId &&
      (!group.projectIds.length || group.projectIds.includes(project.id)),
    ) : [],
  };
}

function projectFields(bootstrap: BootstrapPayload, project?: Project, current?: TaskPayload) {
  const { workTypes, groups } = getTaskProjectOptions(bootstrap, project);
  const subsystems = project?.projectType === "robot"
    ? bootstrap.subsystems.filter(item => item.projectId === project.id)
    : [];
  const subsystemId = getDefaultSubsystemId({ subsystems });
  return {
    projectId: project?.id ?? "",
    workTypeId: workTypes.find(item => item.id === current?.workTypeId)?.id ?? workTypes[0]?.id ?? "",
    responsibleGroupId: groups.find(group => group.id === current?.responsibleGroupId)?.id ?? null,
    subsystemIds: subsystemId ? [subsystemId] : [],
    workstreamIds: [],
    mechanismIds: [],
    partInstanceIds: [],
  };
}

export function changeTaskProject(current: TaskPayload, bootstrap: BootstrapPayload, projectId: string): TaskPayload {
  if (current.projectId === projectId) return current;
  const project = bootstrap.projects.find(item => item.id === projectId);
  if (!project) return current;
  const { owners, mentors, assignees } = taskPeople(bootstrap, project);
  const eligible = new Set(assignees.map(member => member.id));
  return {
    ...current,
    ...projectFields(bootstrap, project, current),
    ownerId: owners.find(member => member.id === current.ownerId)?.id ?? null,
    mentorId: mentors.find(member => member.id === current.mentorId)?.id ?? null,
    assigneeIds: current.assigneeIds.filter(id => eligible.has(id)),
  };
}

export function buildEmptyTaskPayload(
  bootstrap: BootstrapPayload,
  preferredProjectId?: string | null,
  memberId?: string,
): TaskPayload {
  const member = memberId ? bootstrap.members.find(item => item.id === memberId) : undefined;
  const project = bootstrap.projects.find(item => item.id === preferredProjectId) ??
    (member && bootstrap.projects.find(item => isMemberActiveInSeason(member, item.seasonId))) ??
    bootstrap.projects[0];
  const { owners, mentors } = taskPeople(bootstrap, project);
  const selectedOwner = owners.find(item => item.id === memberId);
  const selectedMentor = mentors.find(item => item.id === memberId);
  const owner = member ? selectedOwner : owners.find(item => item.role === "lead") ?? owners[0];
  const mentor = selectedMentor ?? mentors[0];
  const assignee = selectedMentor ?? owner;
  const today = localTodayDate();

  return {
    ...projectFields(bootstrap, project),
    title: "",
    summary: "",
    photoUrl: "",
    scheduleRefs: [],
    requestedById: null,
    ownerId: owner?.id ?? null,
    assigneeIds: assignee ? [assignee.id] : [],
    mentorId: mentor?.id ?? null,
    startDate: today,
    dueDate: today,
    priority: "medium",
    status: "not-started",
    checklistItems: [],
    estimatedHours: 4,
    taskDependencies: [],
    manufacturingDetails: null,
    requiresDocumentation: false,
  };
}
