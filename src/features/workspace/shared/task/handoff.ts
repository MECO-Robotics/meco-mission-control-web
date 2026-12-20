import { isBlockingRisk } from "@/lib/taskWorkload";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";

export function taskContext(bootstrap: BootstrapPayload, task: TaskRecord) {
  const targetsTask = (ref: { kind: string; id: string }) => ref.kind === "task" && ref.id === task.id;
  const linkedRisks = bootstrap.risks.filter(risk =>
    risk.mitigationTaskId === task.id || risk.relatedTargets.some(targetsTask));
  const blockers = linkedRisks.filter(risk => isBlockingRisk(risk) && risk.relatedTargets.some(targetsTask));
  const mitigations = linkedRisks.filter(risk =>
    risk.status !== "resolved" && risk.mitigationTaskId === task.id && !blockers.includes(risk));
  const findings = bootstrap.qaFindings.filter(finding => finding.status !== "resolved" && (
    finding.correctiveTaskId === task.id || finding.targetRefs.some(targetsTask) ||
    linkedRisks.some(risk => finding.riskId === risk.id ||
      (risk.source.kind === "report" && risk.source.id === finding.reportId) ||
      (risk.source.kind === "qa-finding" && risk.source.id === finding.id))
  ));

  const owner = task.ownerId
    ? bootstrap.members.find(member => member.id === task.ownerId)?.name ?? "Unknown owner"
    : "Unassigned";
  const ref = task.manufacturingDetails?.part;
  const part = ref?.kind === "part-definition"
    ? bootstrap.partDefinitions.find(item => item.id === ref.partDefinitionId) : ref;

  return { owner, blockers, mitigations, findings, linkedRisks, part };
}

export function taskHandoff(bootstrap: BootstrapPayload, task: TaskRecord) {
  // Both stores append new logs. Prefer the last entry when dates tie.
  const history = bootstrap.workLogs.filter(log => log.taskId === task.id)
    .reverse().sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const latest = history.find(log => log.date && log.notes.trim() && (!log.recordType || log.recordType === "recorded"));
  return { ...taskContext(bootstrap, task), history, latest };
}
