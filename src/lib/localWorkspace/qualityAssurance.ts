import { workspaceNow, workspaceUtcDay } from "../dateUtils";
import type { BootstrapPayload } from "@/types/bootstrap";
import { localCommandError, newLocalId } from "./commandValues";
import { isMemberActiveInSeason, isStudentRole } from "@/lib/appUtils/common";
import { validateRosterReferences } from "./recordReferences";
import { isLocalTaskBlockedForQa, refreshLocalTaskState } from "./taskState";

function isPendingQaRequest(request: BootstrapPayload["qaRequests"][number]) {
  return request.status === "requested" || request.status === "in-review";
}

export function submitLocalQaReport(snapshot: BootstrapPayload, body: Record<string, unknown>, actorMemberId?: string | null) {
  const projectId = typeof body.projectId === "string" ? body.projectId : "";
  const targetRefs = Array.isArray(body.targetRefs) ? body.targetRefs as BootstrapPayload["reports"][number]["targetRefs"] : [];
  const result = body.result;
  const status = body.status;
  if (body.reportType !== "qa" || !snapshot.projects.some((project) => project.id === projectId) || !targetRefs.length ||
    !["pass", "minor-fix", "iteration-worthy"].includes(String(result)) || !["draft", "submitted", "reviewed"].includes(String(status)) ||
    typeof body.summary !== "string" || !Array.isArray(body.participantIds) || body.participantIds.length === 0) {
    throw localCommandError("QA report details are incomplete or no longer valid in this local workspace.", 400);
  }
  const reportTaskIds = targetRefs.filter((ref) => ref.kind === "task").map((ref) => ref.id);
  if (reportTaskIds.length > 1 || reportTaskIds.some((taskId) => !snapshot.tasks.some((task) => task.id === taskId && task.projectId === projectId))) {
    throw localCommandError("Choose a task in the selected project for this QA report.", 400);
  }
  const reviewer = status === "reviewed" ? snapshot.members.find((member) => member.id === actorMemberId && (member.role === "mentor" || member.role === "admin")) : undefined;
  if (status === "reviewed" && !reviewer) throw localCommandError("A local mentor or admin reviewer is required to review QA.", 403);
  const reportTask = reportTaskIds.length ? snapshot.tasks.find((task) => task.id === reportTaskIds[0]) : undefined;
  const requestIds = new Set(targetRefs.filter((ref) => ref.kind === "qa-request").map((ref) => ref.id));
  const activeRequest = snapshot.qaRequests.find((request) => {
    if (!isPendingQaRequest(request)) return false;
    if (requestIds.size && !requestIds.has(request.id)) return false;
    if (request.projectId && request.projectId !== projectId) return false;
    const requestTask = request.targetRefs.find((ref) => ref.kind === "task");
    if (requestTask || reportTask?.id) return request.projectId === projectId && requestTask?.id === reportTask?.id;
    return requestIds.has(request.id) && request.targetRefs.every((ref) =>
      targetRefs.some((target) => target.kind === ref.kind && target.id === ref.id));
  });
  if (requestIds.size > 1 || (requestIds.size && !activeRequest)) {
    throw localCommandError("The selected QA request is no longer available for these targets.", 409);
  }
  if (status === "reviewed" && reportTask && result === "pass") {
    if (reportTask.status !== "waiting-for-qa" || isLocalTaskBlockedForQa(snapshot, reportTask)) {
      throw localCommandError("A pass requires a task waiting for QA with no blocking risks or unfinished dependencies.", 409);
    }
  }
  const now = workspaceNow().toISOString();
  const report: BootstrapPayload["reports"][number] = {
    id: newLocalId(), projectId, reportType: "qa", targetRefs,
    createdByMemberId: typeof body.createdByMemberId === "string" ? body.createdByMemberId : null,
    participantIds: body.participantIds as string[],
    mentorId: activeRequest?.mentorId ?? reportTask?.mentorId ?? null,
    requestedById: activeRequest?.requestedById ?? null,
    summary: body.summary.trim(), notes: typeof body.notes === "string" ? body.notes : "",
    ...(typeof body.evidenceNotes === "string" ? { evidenceNotes: body.evidenceNotes } : {}),
    ...(typeof body.photoUrl === "string" ? { photoUrl: body.photoUrl } : {}),
    createdAt: typeof body.createdAt === "string" ? body.createdAt : now,
    status: status as "draft" | "submitted" | "reviewed",
    result: result as "pass" | "minor-fix" | "iteration-worthy",
    reviewedById: reviewer?.id ?? null,
    reviewedAt: reviewer ? now : null,
  };
  validateRosterReferences(snapshot, report);
  snapshot.reports.push(report);
  if (status === "reviewed" && activeRequest) {
    snapshot.qaRequests = snapshot.qaRequests.filter((request) => request.id !== activeRequest.id);
  }
  if (status === "reviewed" && reportTask) {
    const canFinalize = result === "pass" && snapshot.workLogs.some((log) => log.taskId === reportTask.id && log.recordType !== "reconstructed") &&
      (!reportTask.requiresDocumentation || snapshot.artifacts.some((artifact) =>
        artifact.targetRefs.some((ref) => ref.kind === "task" && ref.id === reportTask.id))) &&
      !reportTask.isBlocked && !reportTask.isWaitingOnDependency;
    snapshot.tasks = snapshot.tasks.map((task) => task.id === reportTask.id
      ? { ...task, status: result === "pass" && canFinalize ? "complete" : "in-progress" }
      : task);
    if (result !== "pass") {
      const iteration = result === "iteration-worthy";
      const correctiveTaskId = newLocalId();
      const riskId = iteration ? newLocalId() : null;
      const title = iteration ? "Iterate after QA" : "Fix QA finding";
      const correctiveTask = { ...reportTask, id: correctiveTaskId,
        title: typeof body.followUpTaskTitle === "string" && body.followUpTaskTitle.trim() || `${title}: ${reportTask.title}`,
        summary: [report.summary, report.notes, report.evidenceNotes].filter(Boolean).join("\n"),
        priority: iteration ? "high" as const : "medium" as const, status: "not-started" as const,
        startDate: workspaceUtcDay(), dueDate: workspaceUtcDay(), createdAt: now, checklistItems: [],
        estimatedHours: 0, actualHours: 0, isBlocked: false, isWaitingOnDependency: false,
      };
      delete correctiveTask.serial;
      delete correctiveTask.serialNumber;
      delete correctiveTask.completionScopeReviewOrder;
      snapshot.tasks.push(correctiveTask);
      report.followUpTaskId = correctiveTaskId;
      report.followUpRiskId = riskId;
      if (riskId) snapshot.risks.push({
        id: riskId, projectId, title: `QA iteration: ${reportTask.title}`, detail: report.summary,
        category: "qa", severity: "medium", status: "open", blocksWork: true,
        source: { kind: "report", id: report.id }, relatedTargets: [{ kind: "task", id: reportTask.id }],
        mitigationTaskId: correctiveTaskId, ownerGroupId: reportTask.responsibleGroupId, ownerMemberId: null,
        mitigationDueDate: null, createdAt: now, updatedAt: now, resolvedAt: null,
      });
      snapshot.qaFindings.push({ id: newLocalId(), projectId, reportId: report.id, title,
        detail: report.notes || report.summary, targetRefs: report.targetRefs.filter(ref => ref.kind !== "qa-request"),
        severity: iteration ? "medium" : "low", status: "open", createdAt: now, updatedAt: now,
        correctiveTaskId, riskId,
      });
    }
    refreshLocalTaskState(snapshot);
  }
  return { item: report };
}

export function submitLocalQaRequest(snapshot: BootstrapPayload, body: Record<string, unknown>, actorMemberId?: string | null) {
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const targetRefs = Array.isArray(body.targetRefs) ? body.targetRefs as BootstrapPayload["qaRequests"][number]["targetRefs"] : [];
  if (subject.length < 2 || !Array.isArray(body.targetRefs)) {
    throw localCommandError("QA request details are incomplete or invalid.", 400);
  }
  if (targetRefs.length !== 1 || targetRefs[0]?.kind !== "task") {
    throw localCommandError("Local QA requests must target exactly one task.", 400);
  }
  const task = snapshot.tasks.find((candidate) => candidate.id === targetRefs[0].id);
  if (!task) throw localCommandError("The selected task does not exist.", 404);
  const projectId = task.projectId;
  const project = snapshot.projects.find((candidate) => candidate.id === projectId);
  if (!project) throw localCommandError("The selected task project does not exist.", 400);
  if (typeof body.projectId === "string" && body.projectId !== task.projectId) {
    throw localCommandError("The QA request project must match its task.", 400);
  }

  const requestedBy = snapshot.members.find((member) => member.id === actorMemberId);
  if (!requestedBy) throw localCommandError("A roster member is required to request task QA.", 403);
  const isActiveForTask = (member: typeof snapshot.members[number]) =>
    isMemberActiveInSeason(member, project.seasonId);
  const assignedRequester = task.ownerId === requestedBy.id || task.assigneeIds.includes(requestedBy.id);
  if (!isActiveForTask(requestedBy) || !assignedRequester || !isStudentRole(requestedBy.role)) {
    throw localCommandError("Only assigned students and leads in the task season can request QA.", 403);
  }

  const mentorId = typeof body.mentorId === "string" ? body.mentorId : task.mentorId ?? null;
  const mentor = mentorId ? snapshot.members.find((member) => member.id === mentorId) : undefined;
  if (!mentor || mentor.role !== "mentor" || !isActiveForTask(mentor)) {
    throw localCommandError("Select an active mentor in the task's season.", 400);
  }
  const pending = snapshot.qaRequests.find((request) =>
    isPendingQaRequest(request) &&
    request.targetRefs.some((ref) => ref.kind === "task" && ref.id === task.id),
  );
  if (pending) {
    if (task.status === "waiting-for-qa" && pending.mentorId === mentorId) return { item: pending };
    throw localCommandError("This task already has a pending QA request.", 409);
  }
  if (task.status !== "in-progress" || isLocalTaskBlockedForQa(snapshot, task)) {
    throw localCommandError("QA requires an in-progress task with no blocking risks or unfinished dependencies.", 409);
  }

  const request: BootstrapPayload["qaRequests"][number] = {
    id: newLocalId(),
    projectId,
    targetRefs: targetRefs.map((ref) => ({ ...ref })),
    subject,
    mentorId,
    requestedById: requestedBy.id,
    createdAt: workspaceNow().toISOString(),
    status: "requested",
  };
  validateRosterReferences(snapshot, request);
  snapshot.qaRequests = [request, ...snapshot.qaRequests];
  snapshot.tasks = snapshot.tasks.map((candidate) => candidate.id === task.id
    ? { ...candidate, mentorId, status: "waiting-for-qa" }
    : candidate);
  return { item: request };
}

export function updateLocalQaRequest(snapshot: BootstrapPayload, requestId: string, body: Record<string, unknown>) {
  const request = snapshot.qaRequests.find((candidate) => candidate.id === requestId);
  if (!request) throw localCommandError("The QA request no longer exists in this local workspace.", 404);
  if (Object.keys(body).length !== 1 || body.status !== "cancelled") {
    throw localCommandError("Local QA requests only support cancellation; request details are read-only.", 400);
  }
  if (!isPendingQaRequest(request)) {
    throw localCommandError("Only an active QA request can be cancelled.", 409);
  }
  const taskId = request.targetRefs.find((ref) => ref.kind === "task")?.id;
  const task = taskId ? snapshot.tasks.find((candidate) => candidate.id === taskId) : undefined;
  request.status = "cancelled";
  if (task?.status === "waiting-for-qa" && !snapshot.qaRequests.some((candidate) =>
    isPendingQaRequest(candidate) &&
    candidate.targetRefs.some((ref) => ref.kind === "task" && ref.id === task.id))) {
    task.status = "in-progress";
    refreshLocalTaskState(snapshot);
  }
  return { item: request };
}

export function retestLocalFinding(snapshot: BootstrapPayload, findingId: string, body: Record<string, unknown>, actorMemberId?: string | null) {
  if (body.sourceType !== undefined && body.sourceType !== "qa" && body.sourceType !== "test") throw localCommandError("Retest sourceType must be qa or test.", 400);
  const qaFinding = snapshot.qaFindings.some((finding) => finding.id === findingId);
  const testFinding = snapshot.testFindings.some((finding) => finding.id === findingId);
  if (body.sourceType === undefined && qaFinding && testFinding) throw localCommandError("sourceType is required when QA and test findings share an ID.", 409);
  const sourceType = (body.sourceType ?? (qaFinding ? "qa" : "test")) as "qa" | "test";
  const rows = sourceType === "qa" ? snapshot.qaFindings : snapshot.testFindings;
  const index = rows.findIndex((finding) => finding.id === findingId);
  if (index < 0) throw localCommandError("QA or test finding not found in this local workspace.", 404);
  const finding = rows[index];
  const operationId = typeof body.operationId === "string" ? body.operationId.trim() : "";
  const result = body.result as "pass" | "fail";
  const notes = typeof body.notes === "string" ? body.notes : "";
  const evidenceNotes = typeof body.evidenceNotes === "string" ? body.evidenceNotes : undefined;
  const observedAt = typeof body.observedAt === "string" ? body.observedAt : undefined;
  if (!operationId || operationId.length > 200 || (result !== "pass" && result !== "fail") || !notes.trim()) {
    throw localCommandError("Retest details are incomplete or invalid.", 400);
  }
  const prior = finding.retests?.find((retest) => retest.operationId === operationId);
  if (prior) {
    if (prior.sourceType !== sourceType || prior.result !== result || prior.notes !== notes || (prior.evidenceNotes ?? "") !== (evidenceNotes ?? "") || prior.observedAt !== observedAt) {
      throw localCommandError("operationId was already used with a different retest payload.", 409);
    }
    return { item: finding };
  }
  const reviewer = snapshot.members.find((member) => member.id === actorMemberId && (member.role === "mentor" || member.role === "admin"));
  if (!reviewer) throw localCommandError("A local mentor or admin reviewer is required to record a retest.", 403);
  const reviewedAt = workspaceNow().toISOString();
  const sourceId = sourceType === "qa" ? finding.reportId : (finding as BootstrapPayload["testFindings"][number]).testResultId;
  if (sourceType === "qa" && !sourceId) throw localCommandError("QA finding has no source report.", 409);
  const retest = {
    operationId, sourceType, result, notes, ...(evidenceNotes ? { evidenceNotes } : {}), ...(observedAt ? { observedAt } : {}),
    reviewedAt, reviewedById: reviewer.id, order: Math.max(0, ...(finding.retests ?? []).map((entry) => entry.order)) + 1,
    supersedesId: sourceId,
  };
  const updated = { ...finding, status: result === "pass" ? "resolved" as const : "open" as const, updatedAt: reviewedAt, retests: [...(finding.retests ?? []), retest] };
  if (sourceType === "qa") snapshot.qaFindings[index] = updated as BootstrapPayload["qaFindings"][number];
  else snapshot.testFindings[index] = updated as BootstrapPayload["testFindings"][number];
  const risk = snapshot.risks.find(row => row.id === finding.riskId);
  // Only change a risk owned exclusively by this finding and its original source.
  if (risk?.category === "qa" && risk.projectId === finding.projectId &&
      risk.mitigationTaskId === (finding.correctiveTaskId ?? null) &&
      risk.relatedTargets.some(target => finding.targetRefs.some(ref => ref.kind === target.kind && ref.id === target.id)) &&
      (sourceType === "test" ? risk.source.kind === "test-result" && risk.source.id === sourceId :
        risk.source.kind === "report" && risk.source.id === sourceId &&
        snapshot.reports.some(report => report.id === sourceId && report.followUpRiskId === risk.id)) &&
      !snapshot.qaFindings.some(row => row !== updated && row.riskId === risk.id) &&
      !snapshot.testFindings.some(row => row !== updated && row.riskId === risk.id) &&
      (result === "pass") !== (risk.status === "resolved")) {
    risk.status = updated.status;
    risk.resolvedAt = result === "pass" ? reviewedAt : null;
    risk.updatedAt = reviewedAt;
    refreshLocalTaskState(snapshot);
  }
  return { item: updated };
}
