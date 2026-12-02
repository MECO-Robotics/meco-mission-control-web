import type { PartDefinitionRecord } from "@/types/recordsInventory";
import type { MechanismRecord, SubsystemRecord } from "@/types/recordsOrganization";
import type { CadStepMappingRecord } from "../model/cadStepTypes";

const bundledPartMappings = [
  {
    sourceName: "84t Pocketed Steel Spur Gear with MotionX (20 DP, 1/2\" Hex Bore)",
    partNumber: "WCP-1439",
  },
];

export function normalizeCadPartName(name: string) {
  return name.trim().toLocaleLowerCase().replace(/\s+/g, " ").replace(/\s*,\s*/g, ",");
}

export function buildCadPartLabelMappings(
  partDefinitions: PartDefinitionRecord[],
  mappings: CadStepMappingRecord[],
  includeBundledMappings = false,
  subsystems: SubsystemRecord[] = [],
  mechanisms: MechanismRecord[] = [],
) {
  const namesByTarget = new Map<string, { name: string; isArchived?: boolean }>();
  for (const part of partDefinitions) namesByTarget.set(`PART_DEFINITION:${part.id}`, part);
  for (const subsystem of subsystems) namesByTarget.set(`SUBSYSTEM:${subsystem.id}`, subsystem);
  for (const mechanism of mechanisms) namesByTarget.set(`MECHANISM:${mechanism.id}`, mechanism);
  const targetIdsBySourceName = new Map<string, Set<string>>();
  const add = (sourceName: string, targetKey: string) => {
    const key = normalizeCadPartName(sourceName);
    const targetIds = targetIdsBySourceName.get(key) ?? new Set<string>();
    targetIds.add(targetKey);
    targetIdsBySourceName.set(key, targetIds);
  };

  for (const mapping of mappings) {
    if (mapping.status === "CONFIRMED" && ["PART_DEFINITION", "SUBSYSTEM", "MECHANISM"].includes(mapping.targetKind) && mapping.targetId) {
      add(mapping.sourceName, `${mapping.targetKind}:${mapping.targetId}`);
    }
  }

  if (includeBundledMappings) {
    for (const mapping of bundledPartMappings) {
      const matches = partDefinitions.filter((part) => !part.isArchived && part.partNumber === mapping.partNumber);
      if (matches.length === 1 && !targetIdsBySourceName.has(normalizeCadPartName(mapping.sourceName))) {
        add(mapping.sourceName, `PART_DEFINITION:${matches[0].id}`);
      }
    }
  }

  const labels = new Map<string, string>();
  for (const [sourceName, targetIds] of targetIdsBySourceName) {
    if (targetIds.size !== 1) continue;
    const [targetKey] = targetIds;
    const target = targetKey ? namesByTarget.get(targetKey) : undefined;
    if (target && !target.isArchived) labels.set(sourceName, target.name);
  }
  return labels;
}
