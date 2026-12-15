import type { BootstrapPayload } from "@/types/bootstrap";
import type { ProjectRecord } from "@/types/recordsOrganization";
import { uniqueIds } from "@/lib/recordIds";

export function isInProjectScope(item: { projectIds: readonly string[] }, projectIds: ReadonlySet<string>) {
  return item.projectIds.length === 0 || item.projectIds.some(id => projectIds.has(id));
}

export function scopedOptions<T extends { id: string; name: string }>(
  records: T[],
  scopeName: (record: T) => string,
) {
  const names = new Set<string>();
  const repeated = new Set<string>();
  for (const { name } of records) {
    if (names.has(name)) repeated.add(name);
    names.add(name);
  }
  return records.map(record => ({
    id: record.id,
    name: repeated.has(record.name) ? `${record.name} · ${scopeName(record)}` : record.name,
  }));
}

export function projectOptions({ projects, seasons }: Pick<BootstrapPayload, "projects" | "seasons">) {
  return scopedOptions(projects, ({ seasonId }) => seasons.find(season => season.id === seasonId)?.name ?? seasonId);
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
