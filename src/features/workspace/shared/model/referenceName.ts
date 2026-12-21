import type { BootstrapPayload } from "@/types/bootstrap";
import type { DomainReference } from "@/types/common";

export function referenceName(
  target: DomainReference,
  bootstrap: BootstrapPayload,
) {
  switch (target.kind) {
    case "project": return bootstrap.projects.find((item) => item.id === target.id)?.name ?? target.id;
    case "workstream": return bootstrap.workstreams.find((item) => item.id === target.id)?.name ?? target.id;
    case "artifact": return bootstrap.artifacts.find((item) => item.id === target.id)?.title ?? target.id;
    case "subsystem": return bootstrap.subsystems.find((item) => item.id === target.id)?.name ?? target.id;
    case "mechanism": return bootstrap.mechanisms.find((item) => item.id === target.id)?.name ?? target.id;
    case "part-instance": {
      const instance = bootstrap.partInstances.find((item) => item.id === target.id);
      return bootstrap.partDefinitions.find((item) => item.id === instance?.partDefinitionId)?.name ?? target.id;
    }
    case "task": return bootstrap.tasks.find((item) => item.id === target.id)?.title ?? target.id;
    case "milestone": return bootstrap.milestones.find((item) => item.id === target.id)?.title ?? target.id;
    case "meeting": return bootstrap.meetings.find((item) => item.id === target.id)?.title ?? target.id;
    case "event": return bootstrap.events.find((item) => item.id === target.id)?.title ?? target.id;
    case "responsible-group": return bootstrap.responsibleGroups.find((item) => item.id === target.id)?.name ?? target.id;
    case "part-definition": return bootstrap.partDefinitions.find((item) => item.id === target.id)?.name ?? target.id;
    case "test-result": return bootstrap.testResults.find((item) => item.id === target.id)?.title ?? target.id;
    default: return target.id;
  }
}

export function referenceLabels(refs: DomainReference[], bootstrap: BootstrapPayload) {
  const labels = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const ref of refs) {
    const key = `${ref.kind}:${ref.id}`;
    if (labels.has(key)) continue;
    const kind = ref.kind.replaceAll("-", " ");
    const label = `${kind[0].toUpperCase()}${kind.slice(1)} · ${referenceName(ref, bootstrap)}`;
    labels.set(key, label);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  for (const [key, label] of labels) {
    if ((counts.get(label) ?? 0) > 1) labels.set(key, `${label} (${key.slice(key.indexOf(":") + 1)})`);
  }
  return labels;
}
