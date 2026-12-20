import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import type { RiskRecord } from "@/types/recordsReporting";
import type { RiskPayload } from "@/types/payloads";

export function isOpenHelp(risk: RiskRecord, taskId: string) {
  return risk.category === "help" && risk.status !== "resolved" &&
    ((risk.source.kind === "task" && risk.source.id === taskId) ||
      risk.relatedTargets.some(ref => ref.kind === "task" && ref.id === taskId));
}

export function taskHelp(task: TaskRecord, mentor: string, reason: string): RiskPayload {
  const source = { kind: "task" as const, id: task.id };
  return {
    projectId: task.projectId, source, relatedTargets: [source],
    title: "Help requested: " + task.title, detail: reason.trim(), category: "help",
    status: "open", blocksWork: false, severity: "medium", ownerMemberId: mentor,
    ownerGroupId: null, mitigationTaskId: null, mitigationDueDate: null,
  };
}

export function pendingTaskRequests(data: BootstrapPayload, memberId: string | null) {
  if (!memberId) return [];
  const tasks = new Map(data.tasks.map(task => [task.id, task]));
  const pending: { id: string; title: string; task: TaskRecord }[] = [];
  for (const request of data.qaRequests) {
    if (request.mentorId !== memberId || !["requested", "in-review"].includes(request.status)) continue;
    const task = tasks.get(request.targetRefs.find(ref => ref.kind === "task")?.id ?? "");
    if (task) pending.push({ id: "qa-" + request.id, title: "QA requested", task });
  }
  for (const risk of data.risks) {
    if (risk.category !== "help" || risk.ownerMemberId !== memberId || risk.status === "resolved") continue;
    const task = tasks.get(risk.source.kind === "task" ? risk.source.id :
      risk.relatedTargets.find(ref => ref.kind === "task")?.id ?? "");
    if (task) pending.push({ id: "help-" + risk.id, title: "Help requested", task });
  }
  return pending;
}
