import type { BootstrapPayload } from "@/types/bootstrap";
import type { ProjectRecord } from "@/types/recordsOrganization";

export function getWorkTypesForProject(bootstrap: BootstrapPayload, project: Pick<ProjectRecord, "id" | "projectType"> | null | undefined) {
  if (!project) return [];
  return bootstrap.workTypes.filter((workType) => workType.projectType === project.projectType && workType.isActive);
}

export function robotManufacturingProject(
  bootstrap: BootstrapPayload,
  task: { projectId: string; workTypeId: string },
) {
  const project = bootstrap.projects.find(item => item.id === task.projectId);
  if (project?.projectType !== "robot") return undefined;
  return bootstrap.workTypes.some(item =>
    item.id === task.workTypeId && item.projectType === "robot" && item.code === "manufacturing",
  ) ? project : undefined;
}
