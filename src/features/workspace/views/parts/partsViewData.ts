import type { BootstrapPayload } from "@/types/bootstrap";
import { formatIterationVersion } from "@/lib/appUtils/common";
import { filterSelectionIncludes } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";

export function partMaterialLabel(names: ReadonlyMap<string, string>, id: string | null) {
  return (id ? names.get(id) : undefined) ?? "Unassigned";
}

export function groupPartInstances(instances: BootstrapPayload["partInstances"]) {
  const groups = new Map<string, BootstrapPayload["partInstances"]>();
  for (const instance of instances) {
    const group = groups.get(instance.partDefinitionId);
    if (group) group.push(instance);
    else groups.set(instance.partDefinitionId, [instance]);
  }
  return groups;
}

export function filterPartDefinitions({
  definitions,
  instancesByDefinition,
  materialNames,
  mechanismsById,
  mapping,
  partSearch,
  partStatus,
  partSubsystem,
  showArchivedPartDefinitions = false,
}: {
  definitions: BootstrapPayload["partDefinitions"];
  instancesByDefinition: ReturnType<typeof groupPartInstances>;
  materialNames: ReadonlyMap<string, string>;
  mechanismsById: Record<string, BootstrapPayload["mechanisms"][number]>;
  mapping: string;
  partSearch: string;
  partStatus: FilterSelection;
  partSubsystem: FilterSelection;
  showArchivedPartDefinitions?: boolean;
}) {
  const search = partSearch.trim().toLowerCase();
  const hasInstanceFilters = partSubsystem.length > 0 || partStatus.length > 0;

  return definitions.filter((partDefinition) => {
    if (!showArchivedPartDefinitions && partDefinition.isArchived) {
      return false;
    }

    const instances = instancesByDefinition.get(partDefinition.id);
    if (mapping !== "all" && Boolean(instances) !== (mapping === "mapped")) return false;
    if (!search && !hasInstanceFilters) return true;

    const materialName = partDefinition.materialId ? materialNames.get(partDefinition.materialId) : undefined;
    const matchesSearch =
      !search ||
      partDefinition.name.toLowerCase().includes(search) ||
      partDefinition.partNumber.toLowerCase().includes(search) ||
      `iteration ${partDefinition.iteration}`.includes(search) ||
      formatIterationVersion(partDefinition.iteration).toLowerCase().includes(search) ||
      partDefinition.type.toLowerCase().includes(search) ||
      partDefinition.defaultAcquisitionMethod.toLowerCase().includes(search) ||
      materialName?.toLowerCase().includes(search);
    if (matchesSearch && !hasInstanceFilters) return true;

    return instances?.some(instance => {
      const installed = instance.location.kind === "installed" ? instance.location : null;
      const subsystemId = installed ? installed.subsystemId : instance.intendedSubsystemId;
      if (!filterSelectionIncludes(partSubsystem, subsystemId) ||
          !filterSelectionIncludes(partStatus, instance.readinessStatus)) return false;
      if (matchesSearch || instance.id.toLowerCase().includes(search)) return true;
      const mechanismId = installed ? installed.mechanismId : instance.intendedMechanismId;
      return Boolean(mechanismId && mechanismsById[mechanismId]?.name.toLowerCase().includes(search));
    });
  });
}
