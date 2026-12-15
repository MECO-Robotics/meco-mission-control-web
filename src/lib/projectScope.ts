import type { ProjectRecord } from "@/types/recordsOrganization";
import { uniqueIds } from "@/lib/recordIds";

export function isInProjectScope(item: { projectIds: readonly string[] }, projectIds: ReadonlySet<string>) {
  return item.projectIds.length === 0 || item.projectIds.some(id => projectIds.has(id));
}

export function projectContextLabel(
  projectIds: string[],
  projectsById: Record<string, ProjectRecord>,
  allProjectIds?: ReadonlySet<string>,
) {
  const ids = uniqueIds(projectIds);
  if (!ids.length || (allProjectIds && ids.length === allProjectIds.size && ids.every(id => allProjectIds.has(id)))) {
    return "All projects";
  }
  const first = projectsById[ids[0]]?.name;
  return ids.length === 1 ? first ?? "Unknown project" : `${first ?? "Multiple projects"} +${ids.length - 1}`;
}
