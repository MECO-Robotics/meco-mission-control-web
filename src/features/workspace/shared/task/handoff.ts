import { isBlockingRisk } from "@/lib/taskWorkload";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";

export function assignmentLabel(bootstrap: BootstrapPayload, task: TaskRecord) {
  const name = (id: string) => bootstrap.members.find(member => member.id === id)?.name ?? "Unknown member";
  const assigned = task.assigneeIds.filter(id => id !== task.ownerId).map(name);
  const owner = task.ownerId ? "Owner " + name(task.ownerId) : "Owner needed";
  return assigned.length ? owner + " · Assigned to " + assigned.join(", ") : owner;
}

export function findingGroups(bootstrap: BootstrapPayload) {
  return [["QA", bootstrap.qaFindings, "qa-finding"], ["Test", bootstrap.testFindings, "test-finding"]] as const;
}

export function pendingQaHandoffs(bootstrap: BootstrapPayload, taskId?: string) {
  return bootstrap.qaRequests.flatMap(request => {
    if (request.status !== "requested" && request.status !== "in-review") return [];
    if (taskId && !request.targetRefs.some(ref => ref.kind === "task" && ref.id === taskId)) return [];
    const mentor = bootstrap.members.find(member => member.id === request.mentorId);
    const label = request.status === "requested" ? "QA requested" : "QA in review";
    return [{ request, line: label + " · " + (mentor?.name ?? "Reviewer needed") }];
  });
}

export function taskContext(bootstrap: BootstrapPayload, task: TaskRecord) {
  const targetsTask = (ref: { kind: string; id: string }) => ref.kind === "task" && ref.id === task.id;
  const linkedRisks = bootstrap.risks.filter(risk =>
    risk.mitigationTaskId === task.id || risk.relatedTargets.some(targetsTask));
  const blockers = linkedRisks.filter(risk => isBlockingRisk(risk) && risk.relatedTargets.some(targetsTask));
  const mitigations = linkedRisks.filter(risk =>
    risk.status !== "resolved" && risk.mitigationTaskId === task.id && !blockers.includes(risk));
  const findings = findingGroups(bootstrap).flatMap(([kind, records, source]) => records
    .filter(finding => finding.status !== "resolved" && (
      finding.correctiveTaskId === task.id || finding.targetRefs.some(targetsTask) ||
      linkedRisks.some(risk => finding.riskId === risk.id ||
        (risk.source.kind === "report" && risk.source.id === finding.reportId) ||
        (risk.source.kind === "test-result" && "testResultId" in finding && risk.source.id === finding.testResultId) ||
        (risk.source.kind === source && risk.source.id === finding.id))
    ))
    .map(({ id, title, status }) => ({ kind, id, title, status })));

  const ref = task.manufacturingDetails?.part;
  const part = ref?.kind === "part-definition"
    ? bootstrap.partDefinitions.find(item => item.id === ref.partDefinitionId) : ref;

  return { blockers, mitigations, findings, linkedRisks, part, reviews: pendingQaHandoffs(bootstrap, task.id) };
}

export function taskWorkHistory(bootstrap: BootstrapPayload, taskId: string) {
  // Both stores append new logs. Prefer the last entry when dates tie.
  const history = bootstrap.workLogs.filter(log => log.taskId === taskId)
    .reverse().sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const recorded = history.filter(log => log.date && (!log.recordType || log.recordType === "recorded"));
  const latest = recorded.find(log => log.notes.trim());
  const photo = recorded.find(log => log.photoUrl);
  return { history, recorded, latest, photo };
}

export function taskHandoff(bootstrap: BootstrapPayload, task: TaskRecord) {
  return { ...taskContext(bootstrap, task), ...taskWorkHistory(bootstrap, task.id) };
}
