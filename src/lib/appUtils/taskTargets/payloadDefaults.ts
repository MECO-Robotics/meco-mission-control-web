import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import { getWorkTypesForProject } from "@/lib/taskDisciplines";
import { localTodayDate } from "@/lib/dateUtils";
import { getDefaultSubsystemId } from "@/lib/appUtils/common";

type Project = BootstrapPayload["projects"][number];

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
  return project ? { ...current, ...projectFields(bootstrap, project, current) } : current;
}

export function buildEmptyTaskPayload(bootstrap: BootstrapPayload, preferredProjectId?: string | null): TaskPayload {
  const project = bootstrap.projects.find(({ id }) => id === preferredProjectId) ?? bootstrap.projects[0];
  const firstStudent =
    bootstrap.members.find((m) => m.role === "lead")?.id ??
    bootstrap.members.find((m) => m.role === "student")?.id ??
    null;
  const firstMentor = bootstrap.members.find((m) => m.role === "mentor")?.id ?? null;
  const today = localTodayDate();

  return {
    ...projectFields(bootstrap, project),
    title: "",
    summary: "",
    photoUrl: "",
    scheduleRefs: [],
    requestedById: null,
    ownerId: firstStudent,
    assigneeIds: firstStudent ? [firstStudent] : [],
    mentorId: firstMentor,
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
