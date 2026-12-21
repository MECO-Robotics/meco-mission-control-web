import type { BootstrapPayload } from "@/types/bootstrap";
import type { PartDefinitionRecord, PartInstanceRecord } from "@/types/recordsInventory";
import type { TaskRecord } from "@/types/recordsExecution";
import type { CadAssemblyNode } from "./cadGeometry";

export interface DemoAssembly {
  records: Pick<BootstrapPayload, "partDefinitions" | "partInstances" | "subsystems" | "mechanisms" | "tasks">;
  openPart: (instance: PartInstanceRecord) => void;
  openTask: (task: TaskRecord) => void;
}

export function isDemoRobot(projects: BootstrapPayload["projects"], projectId?: string | null) {
  const project = projectId ? projects.find(row => row.id === projectId) : projects.length === 1 ? projects[0] : null;
  return project?.id === "project-robot-2026" && project.seasonId === "default-season";
}

export interface CadLink {
  instance: PartInstanceRecord;
  part: PartDefinitionRecord;
}

// A name can recur across placements and revisions. Only the verified leaf owns its mesh.
export function resolveDemoLinks(root: CadAssemblyNode, count: number, records: DemoAssembly["records"]) {
  const instances = new Map(records.partInstances.map(row => [row.id, row]));
  const definitions = new Map(records.partDefinitions.map(row => [row.id, row]));
  const links = new Map<number, CadLink>();
  const ids = new Set<string>();
  const indices = new Set<number>();
  function visit(node: CadAssemblyNode): boolean {
    if (node.children.length) return !node.meshIndices.length && node.children.every(visit);
    const [index] = node.meshIndices;
    if (node.meshIndices.length !== 1 || !Number.isInteger(index) || index < 0 || index >= count ||
        indices.has(index) || ids.has(node.id) || !/^step-occurrence-\d+$/.test(node.id)) return false;
    indices.add(index);
    ids.add(node.id);
    const instance = instances.get(node.id);
    const part = instance && definitions.get(instance.partDefinitionId);
    if (instance && part && !part.isArchived) links.set(index, { instance, part });
    return true;
  }
  return visit(root) && indices.size === count ? links : new Map<number, CadLink>();
}
