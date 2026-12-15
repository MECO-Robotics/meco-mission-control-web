import type { BootstrapPayload } from "@/types/bootstrap";
import type { DomainReference } from "@/types/common";
import type { SelectOption } from "./riskViewDataPayload";
import { riskReferenceLabel } from "./riskRecordLinks";

export interface RiskViewLookups {
  targetOptions: SelectOption[];
  responsibleGroupOptions: SelectOption[];
  mitigationTaskOptions: SelectOption[];
}

interface BuildRiskViewLookupsArgs {
  bootstrap: BootstrapPayload;
  scopedTasks: BootstrapPayload["tasks"];
}

export function buildRiskViewLookups({ bootstrap, scopedTasks }: BuildRiskViewLookupsArgs): RiskViewLookups {
  const partNames = new Map(bootstrap.partDefinitions.map(part => [part.id, part.name]));
  const targetOptions: SelectOption[] = [];
  function addTargets<T extends { id: string }>(kind: DomainReference["kind"], records: T[], label: (record: T) => string) {
    for (const record of records) {
      const id = record.id;
      targetOptions.push({ id: `${kind}:${id}`, name: riskReferenceLabel({ kind, id }, label(record)) });
    }
  }
  const byName = (record: { name: string }) => record.name;
  const byTitle = (record: { title: string }) => record.title;
  addTargets("project", bootstrap.projects, byName);
  addTargets("task", bootstrap.tasks, byTitle);
  addTargets("subsystem", bootstrap.subsystems, byName);
  addTargets("mechanism", bootstrap.mechanisms, byName);
  addTargets("part-definition", bootstrap.partDefinitions, byName);
  addTargets("part-instance", bootstrap.partInstances, part => `${partNames.get(part.partDefinitionId) ?? "Part"} · ${part.id}`);
  addTargets("material", bootstrap.materials, byName);
  addTargets("milestone", bootstrap.milestones, byTitle);
  addTargets("meeting", bootstrap.meetings, byTitle);
  addTargets("event", bootstrap.events, byTitle);
  addTargets("report", bootstrap.reports, report => report.summary);
  addTargets("qa-finding", bootstrap.qaFindings, byTitle);
  addTargets("test-finding", bootstrap.testFindings, byTitle);
  addTargets("qa-request", bootstrap.qaRequests, request => request.subject);
  addTargets("test-result", bootstrap.testResults, byTitle);
  addTargets("purchase-item", bootstrap.purchaseItems, byTitle);
  addTargets("manufacturing-details", bootstrap.tasks.filter(task => task.manufacturingDetails), byTitle);
  return {
    targetOptions,
    responsibleGroupOptions: bootstrap.responsibleGroups.map((group) => ({ id: group.id, name: group.name })),
    mitigationTaskOptions: scopedTasks.map((task) => ({ id: task.id, name: task.title })),
  };
}
