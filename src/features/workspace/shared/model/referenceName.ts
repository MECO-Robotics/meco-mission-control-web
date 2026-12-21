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
