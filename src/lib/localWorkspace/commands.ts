import { getMemberActiveSeasonIds, isMemberActiveInSeason } from "@/lib/appUtils/common";
import { localTodayDate } from "@/lib/dateUtils";
import { applyLocalTaskEdit } from "./taskEdit";
import type { BootstrapPayload } from "@/types/bootstrap";
import { isTaskDependencySatisfied } from "@/features/workspace/shared/task/taskPlanningInternals";

type CollectionKey = Exclude<keyof BootstrapPayload, "x_contract">;
type Row = Record<string, unknown> & { id: string };

const collections: Record<string, CollectionKey> = {
  seasons: "seasons", projects: "projects", "work-types": "workTypes", "responsible-groups": "responsibleGroups",
  subsystems: "subsystems", mechanisms: "mechanisms", workstreams: "workstreams", vendors: "vendors", members: "members", tasks: "tasks",
  "task-dependencies": "taskDependencies", "manufacturing/processes": "manufacturingProcesses",
  purchases: "purchaseItems", materials: "materials", "part-definitions": "partDefinitions",
  "part-instances": "partInstances", meetings: "meetings", events: "events", milestones: "milestones",
  risks: "risks", reports: "reports", "qa-requests": "qaRequests", "qa-findings": "qaFindings",
  "test-results": "testResults", "test-findings": "testFindings", artifacts: "artifacts",
  "work-logs": "workLogs", "attendance-records": "attendanceRecords", "milestone-requirements": "milestoneRequirements",
};

const memberFields = new Set([
  "ownerId", "mentorId", "responsibleEngineerId", "createdByMemberId", "createdById", "requestedById",
  "reviewedById", "approvedById", "actorMemberId", "memberId",
]);
const memberListFields = new Set(["assigneeIds", "mentorIds", "participantIds", "memberIds"]);

function validateRosterReferences(snapshot: BootstrapPayload, item: Row) {
  const memberIds = new Set(snapshot.members.map(({ id }) => id));
  for (const [field, value] of Object.entries(item)) {
    if (memberFields.has(field) && value != null && value !== "" && !memberIds.has(String(value))) {
      throw new Error("The selected person is no longer in the local roster. Choose a current roster member.");
    }
    if (memberListFields.has(field) && (!Array.isArray(value) || value.some((id) => typeof id !== "string" || !memberIds.has(id)))) {
      throw new Error("An assigned person is no longer in the local roster. Choose current roster members.");
    }
  }
}

function newLocalId() {
  return `local-${Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16).padStart(8, "0")).join("")}`;
}

function localCommandError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function hasLocalBlockingRisk(snapshot: BootstrapPayload, task: BootstrapPayload["tasks"][number]) {
  return snapshot.risks.some((risk) => risk.projectId === task.projectId && risk.blocksWork && risk.status !== "resolved" &&
    risk.relatedTargets.some((target) => target.kind === "task" && target.id === task.id));
}

function submitLocalQaReport(snapshot: BootstrapPayload, body: Record<string, unknown>, actorMemberId?: string | null) {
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
    if (request.status !== "requested" && request.status !== "in-review") return false;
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
    const waitingOnHardDependency = snapshot.taskDependencies.some((dependency) =>
      dependency.taskId === reportTask.id && dependency.dependencyType === "hard" && !isTaskDependencySatisfied(dependency, snapshot),
    );
    if (reportTask.status !== "waiting-for-qa" || reportTask.isBlocked || reportTask.isWaitingOnDependency || hasLocalBlockingRisk(snapshot, reportTask) || waitingOnHardDependency) {
      throw localCommandError("A pass requires a task waiting for QA with no blocking risks or unfinished dependencies.", 409);
    }
  }
  const now = new Date().toISOString();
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
  validateRosterReferences(snapshot, report as unknown as Row);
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
        startDate: now.slice(0, 10), dueDate: now.slice(0, 10), createdAt: now, checklistItems: [],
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

function submitLocalQaRequest(snapshot: BootstrapPayload, body: Record<string, unknown>, actorMemberId?: string | null) {
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const targetRefs = Array.isArray(body.targetRefs) ? body.targetRefs as BootstrapPayload["qaRequests"][number]["targetRefs"] : [];
  if (subject.length < 2 || !Array.isArray(body.targetRefs)) {
    throw localCommandError("QA request details are incomplete or invalid.", 400);
  }
  if (targetRefs.length !== 1 || targetRefs[0]?.kind !== "task") {
    throw localCommandError("Local QA requests must target exactly one task.", 400);
  }
  const taskIds = [...new Set(targetRefs.filter((ref) => ref.kind === "task").map((ref) => ref.id))];
  if (taskIds.length > 1) throw localCommandError("Request QA for one task at a time.", 400);
  const task = taskIds.length ? snapshot.tasks.find((candidate) => candidate.id === taskIds[0]) : undefined;
  if (taskIds.length && !task) throw localCommandError("The selected task does not exist.", 404);
  const projectId = task?.projectId ?? (typeof body.projectId === "string" ? body.projectId : "");
  const project = snapshot.projects.find((candidate) => candidate.id === projectId);
  if (task && !project) throw localCommandError("The selected task project does not exist.", 400);
  if (task && typeof body.projectId === "string" && body.projectId !== task.projectId) {
    throw localCommandError("The QA request project must match its task.", 400);
  }

  const requestedBy = snapshot.members.find((member) => member.id === actorMemberId);
  if (!requestedBy) throw localCommandError("A roster member is required to request task QA.", 403);
  const isActiveForTask = (member: typeof snapshot.members[number]) =>
    Boolean(project && isMemberActiveInSeason(member, project.seasonId));
  const assignedRequester = task && (task.ownerId === requestedBy.id || task.assigneeIds.includes(requestedBy.id));
  if (!task || !isActiveForTask(requestedBy) || !assignedRequester || !(requestedBy.role === "student" || requestedBy.role === "lead")) {
    throw localCommandError("Only assigned students and leads in the task season can request QA.", 403);
  }

  const mentorId = typeof body.mentorId === "string" ? body.mentorId : task?.mentorId ?? null;
  const mentor = mentorId ? snapshot.members.find((member) => member.id === mentorId) : undefined;
  if (task && (!mentor || mentor.role !== "mentor" || !isActiveForTask(mentor))) {
    throw localCommandError("Select an active mentor in the task's season.", 400);
  }
  if (task) {
    const pending = snapshot.qaRequests.find((request) =>
      (request.status === "requested" || request.status === "in-review") &&
      request.targetRefs.some((ref) => ref.kind === "task" && ref.id === task.id),
    );
    if (pending) {
      if (task.status === "waiting-for-qa" && pending.mentorId === mentorId) return { item: pending };
      throw localCommandError("This task already has a pending QA request.", 409);
    }
    const waitingOnHardDependency = snapshot.taskDependencies.some((dependency) =>
      dependency.taskId === task.id && dependency.dependencyType === "hard" && !isTaskDependencySatisfied(dependency, snapshot),
    );
    if (task.status !== "in-progress" || task.isBlocked || task.isWaitingOnDependency || hasLocalBlockingRisk(snapshot, task) || waitingOnHardDependency) {
      throw localCommandError("QA requires an in-progress task with no blocking risks or unfinished dependencies.", 409);
    }
  }

  const request: BootstrapPayload["qaRequests"][number] = {
    id: newLocalId(),
    projectId,
    targetRefs: targetRefs.map((ref) => ({ ...ref })),
    subject,
    mentorId,
    requestedById: requestedBy.id,
    createdAt: new Date().toISOString(),
    status: "requested",
  };
  validateRosterReferences(snapshot, request as unknown as Row);
  snapshot.qaRequests = [request, ...snapshot.qaRequests];
  if (task) {
    snapshot.tasks = snapshot.tasks.map((candidate) => candidate.id === task.id
      ? { ...candidate, mentorId, status: "waiting-for-qa" }
      : candidate);
  }
  return { item: request };
}

function updateLocalQaRequest(snapshot: BootstrapPayload, requestId: string, body: Record<string, unknown>) {
  const request = snapshot.qaRequests.find((candidate) => candidate.id === requestId);
  if (!request) throw localCommandError("The QA request no longer exists in this local workspace.", 404);
  if (Object.keys(body).length !== 1 || body.status !== "cancelled") {
    throw localCommandError("Local QA requests only support cancellation; request details are read-only.", 400);
  }
  if (request.status !== "requested" && request.status !== "in-review") {
    throw localCommandError("Only an active QA request can be cancelled.", 409);
  }
  const taskId = request.targetRefs.find((ref) => ref.kind === "task")?.id;
  const task = taskId ? snapshot.tasks.find((candidate) => candidate.id === taskId) : undefined;
  request.status = "cancelled";
  if (task?.status === "waiting-for-qa" && !snapshot.qaRequests.some((candidate) =>
    (candidate.status === "requested" || candidate.status === "in-review") &&
    candidate.targetRefs.some((ref) => ref.kind === "task" && ref.id === task.id))) {
    task.status = "in-progress";
    refreshLocalTaskState(snapshot);
  }
  return { item: request };
}

function retestLocalFinding(snapshot: BootstrapPayload, findingId: string, body: Record<string, unknown>, actorMemberId?: string | null) {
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
  const reviewedAt = new Date().toISOString();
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
  return { item: updated };
}

function recalculateLocalMaterialBalance(snapshot: BootstrapPayload, materialId: string) {
  const material = snapshot.materials.find((candidate) => candidate.id === materialId);
  if (!material) return null;
  const movements = (snapshot.materialTransactions ?? []).filter((entry) => entry.materialId === materialId);
  material.onHandQuantity = movements.some((entry) => entry.quantityDelta === null)
    ? null
    : Number(movements.reduce((total, entry) => total + (entry.quantityDelta ?? 0), 0).toFixed(12));
  return material;
}

function createLocalMaterialTransaction(snapshot: BootstrapPayload, materialId: string, body: Record<string, unknown>, actorMemberId?: string | null) {
  const material = snapshot.materials.find((candidate) => candidate.id === materialId);
  if (!material) throw localCommandError("Material not found.", 404);
  const operationId = typeof body.operationId === "string" ? body.operationId.trim() : "";
  const movementType = body.movementType;
  const quantity = typeof body.quantity === "number" ? body.quantity : Number.NaN;
  const adjustmentDirection = body.adjustmentDirection;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const taskId = typeof body.taskId === "string" ? body.taskId : undefined;
  const projectId = typeof body.projectId === "string" ? body.projectId : undefined;
  if (!operationId || operationId.length > 200 || !Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000 || !reason || reason.length > 1000 || !["receipt", "consumption", "adjustment"].includes(String(movementType))) {
    throw localCommandError("Material transaction details are invalid.", 400);
  }
  if (movementType === "adjustment" && adjustmentDirection !== "increase" && adjustmentDirection !== "decrease") throw localCommandError("Choose whether the adjustment increases or decreases stock.", 400);
  if (movementType !== "adjustment" && adjustmentDirection !== undefined) throw localCommandError("Adjustment direction only applies to adjustments.", 400);
  const signedQuantity = movementType === "consumption" || (movementType === "adjustment" && adjustmentDirection === "decrease") ? -quantity : quantity;
  const quantityDelta = Number(signedQuantity.toFixed(12));
  if (!quantityDelta) throw localCommandError("Material transaction quantity rounds to zero.", 400);
  const previous = (snapshot.materialTransactions ?? []).find((entry) => entry.materialId === materialId && entry.operationId === operationId);
  if (previous) {
    const samePayload = previous.movementType === movementType && previous.quantityDelta === quantityDelta && previous.reason === reason && previous.taskId === taskId && previous.projectId === projectId;
    if (!samePayload) throw localCommandError("This operationId was already used with a different material transaction.", 409);
    return { item: material, transaction: previous, replayed: true };
  }
  if (material.category === "tool" && movementType === "consumption") throw localCommandError("Tools cannot be consumed.", 409);
  const currentBalance = recalculateLocalMaterialBalance(snapshot, materialId)?.onHandQuantity ?? null;
  if (quantityDelta < 0) {
    if (currentBalance === null) throw localCommandError("A count reconciliation is required before decreasing stock.", 409);
    if (Number((currentBalance + quantityDelta).toFixed(12)) < 0) throw localCommandError("This transaction would make stock negative.", 409);
  }
  if (taskId && !snapshot.tasks.some((task) => task.id === taskId)) throw localCommandError("The linked task does not exist.", 400);
  if (projectId && !snapshot.projects.some((project) => project.id === projectId)) throw localCommandError("The linked project does not exist.", 400);
  const transaction = {
    id: newLocalId(), operationId, materialId,
    movementType: movementType as "receipt" | "consumption" | "adjustment",
    quantityDelta, reason, recordedAt: new Date().toISOString(),
    actorMemberId: snapshot.members.some((member) => member.id === actorMemberId) ? actorMemberId ?? null : null,
    ...(taskId ? { taskId } : {}), ...(projectId ? { projectId } : {}),
  };
  snapshot.materialTransactions.push(transaction);
  recalculateLocalMaterialBalance(snapshot, materialId);
  return { item: material, transaction, replayed: false };
}

function receiveLocalPurchase(snapshot: BootstrapPayload, itemId: string, body: Record<string, unknown>, actorMemberId?: string | null) {
  const item = snapshot.purchaseItems.find((candidate) => candidate.id === itemId);
  if (!item) throw localCommandError("Purchase item not found.", 404);
  const operationId = typeof body.operationId === "string" ? body.operationId.trim() : "";
  const quantity = typeof body.quantity === "number" ? Number(body.quantity.toFixed(12)) : Number.NaN;
  const location = typeof body.location === "string" ? body.location.trim() : "";
  if (!operationId || operationId.length > 200 || !Number.isFinite(quantity) || quantity <= 0 || quantity > 1000 || !location || location.length > 200) {
    throw localCommandError("Receipt quantity, location, or operationId is invalid.", 400);
  }
  const receipts = item.receipts ?? [];
  const prior = receipts.find((receipt) => receipt.operationId === operationId);
  if (prior) {
    if (prior.quantity !== quantity || prior.location !== location) throw localCommandError("This operationId was already used with a different receipt payload.", 409);
    return { item, receipt: prior };
  }
  const discretePart = item.kind !== "manufacturing-service" && item.partDefinitionId !== null;
  if (discretePart && !Number.isSafeInteger(quantity)) throw localCommandError("Part-instance receipts require a whole number.", 400);
  if (!["ordered", "shipped", "delivered"].includes(item.orderStatus)) throw localCommandError("Only ordered purchases can be received.", 409);
  const received = receipts.reduce((total, receipt) => total + receipt.quantity, 0);
  if (item.quantity === null) throw localCommandError("This purchase has no recorded quantity, so it cannot be received until its quantity is verified.", 409);
  if (received + quantity > item.quantity + Number.EPSILON * Math.max(1, item.quantity, received, quantity) * 8) throw localCommandError("Receipt quantity exceeds the remaining purchase quantity.", 409);
  const task = item.taskId ? snapshot.tasks.find((candidate) => candidate.id === item.taskId) : undefined;
  const projectId = task?.projectId ?? item.projectId ?? undefined;
  if ((!task && item.taskId) || !projectId) throw localCommandError("Purchase item or linked project not found.", 404);
  const isMaterialPurchase = item.kind !== "manufacturing-service" && item.partDefinitionId === null && item.materialId !== null;
  const material = isMaterialPurchase ? snapshot.materials.find((candidate) => candidate.id === item.materialId) : undefined;
  if (isMaterialPurchase && !material) throw localCommandError("Linked stock material not found.", 404);
  if (material && material.onHandQuantity !== null && material.onHandQuantity > 0 && material.location.trim() !== location) throw localCommandError("Receive this material at its existing stock location.", 409);
  if (discretePart && !snapshot.partDefinitions.some((definition) => definition.id === item.partDefinitionId)) throw localCommandError("The purchased part definition no longer exists.", 409);
  const partInstanceIds: string[] = [];
  if (discretePart) {
    for (let index = 0; index < quantity; index += 1) {
      const partInstanceId = newLocalId();
      partInstanceIds.push(partInstanceId);
      snapshot.partInstances.push({ id: partInstanceId, partDefinitionId: item.partDefinitionId!, intendedSubsystemId: task?.subsystemIds[0] ?? null, intendedMechanismId: null, location: { kind: "stock", location } });
    }
  }
  const receipt = { id: newLocalId(), operationId, quantity, location, receivedAt: new Date().toISOString(), partInstanceIds };
  item.receipts = [...receipts, receipt];
  if (material) {
    snapshot.materialTransactions.push({
      id: newLocalId(), operationId, materialId: material.id, movementType: "receipt", quantityDelta: quantity,
      reason: `Received through purchase ${item.title}`, recordedAt: receipt.receivedAt,
      actorMemberId: snapshot.members.some((member) => member.id === actorMemberId) ? actorMemberId ?? null : null,
      purchaseItemId: item.id, purchaseReceiptId: receipt.id, ...(item.taskId ? { taskId: item.taskId } : {}), projectId,
    });
    const wasEmpty = material.onHandQuantity === 0;
    recalculateLocalMaterialBalance(snapshot, material.id);
    if (wasEmpty) material.location = location;
  }
  refreshLocalTaskState(snapshot);
  return { item, receipt };
}

export function refreshLocalTaskState(snapshot: BootstrapPayload) {
  const loggedHours = new Map<string, number>();
  for (const log of snapshot.workLogs) {
    if (log.recordType === "reconstructed" || log.hours === null) continue;
    loggedHours.set(log.taskId, (loggedHours.get(log.taskId) ?? 0) + log.hours);
  }
  for (const task of snapshot.tasks) {
    task.actualHours = loggedHours.get(task.id) ?? 0;
    task.isBlocked = hasLocalBlockingRisk(snapshot, task);
    task.isWaitingOnDependency = task.status !== "complete" && snapshot.taskDependencies.some((dependency) =>
      dependency.taskId === task.id && dependency.dependencyType === "hard" && !isTaskDependencySatisfied(dependency, snapshot),
    );
  }
}

function defaults(resource: string, snapshot: BootstrapPayload): Record<string, unknown> {
  const today = localTodayDate();
  switch (resource) {
    case "seasons": return { type: "season", startDate: today, endDate: today };
    case "materials": return { onHandQuantity: 0 };
    case "projects": return { description: "", status: "planned" };
    case "members": return { email: "", elevated: false, role: "student", activeSeasonIds: [], plannedAttendanceDays: [] };
    case "responsible-groups": return { seasonId: snapshot.seasons[0]?.id ?? "", name: "", icon: "users", color: "#4F86C6", projectIds: [], workTypeIds: [], memberIds: [], primaryMemberIds: [], isArchived: false };
    case "subsystems": return { isCore: false, iteration: 1, mentorIds: [], parentSubsystemId: null, responsibleEngineerId: null };
    case "mechanisms": return { name: "", description: "", iteration: 1 };
    case "tasks": return {
      projectId: snapshot.projects[0]?.id ?? "", workTypeId: "", responsibleGroupId: null, workstreamIds: [], title: "", summary: "",
      subsystemIds: [], mechanismIds: [], partInstanceIds: [], scheduleRefs: [], requestedById: null, ownerId: null, assigneeIds: [], mentorId: null,
      startDate: today, dueDate: today, priority: "medium", status: "not-started", checklistItems: [], manufacturingDetails: null,
      estimatedHours: 0, actualHours: 0, requiresDocumentation: false,
    };
    case "task-dependencies": return { createdAt: new Date().toISOString() };
    case "meetings": case "events": return { projectIds: [], endAt: null, location: "", description: "" };
    case "milestones": return { projectIds: [], endAt: null, status: "planned", description: "" };
    default: return {};
  }
}

function reconcileTeamPrimaries(snapshot: BootstrapPayload, preferredGroupId?: string) {
  const eligible = snapshot.responsibleGroups.filter(group => !group.isArchived);
  const assigned = new Map(snapshot.responsibleGroups.map(group => [group.id, [] as string[]]));
  for (const member of snapshot.members) {
    if (member.role !== "student" && member.role !== "lead") continue;
    for (const seasonId of getMemberActiveSeasonIds(member)) {
      const groups = eligible.filter(group => group.seasonId === seasonId && group.memberIds.includes(member.id));
      const existing = groups.filter(group => group.primaryMemberIds.includes(member.id));
      const primary = existing.find(group => group.id === preferredGroupId) ?? existing[0] ?? groups[0];
      if (primary) assigned.get(primary.id)!.push(member.id);
    }
  }
  for (const group of snapshot.responsibleGroups) group.primaryMemberIds = assigned.get(group.id)!;
}

function assertLocalTaskCanBeDeleted(snapshot: BootstrapPayload, id: string) {
  if (snapshot.materialTransactions.some(entry => entry.taskId === id)) throw localCommandError("Tasks referenced in material history cannot be deleted.", 409);
  if (snapshot.purchaseItems.some(item => item.taskId === id)) throw localCommandError("A linked purchase must be retargeted before deleting its task.", 409);
}

function removeReferences(snapshot: BootstrapPayload, resource: string, id: string) {
  if (resource === "subsystems") {
    for (const child of snapshot.subsystems.filter((subsystem) => subsystem.parentSubsystemId === id)) {
      snapshot.subsystems = snapshot.subsystems.filter((subsystem) => subsystem.id !== child.id);
      removeReferences(snapshot, "subsystems", child.id);
    }
    for (const mechanism of snapshot.mechanisms.filter((record) => record.subsystemId === id)) {
      snapshot.mechanisms = snapshot.mechanisms.filter((record) => record.id !== mechanism.id);
      removeReferences(snapshot, "mechanisms", mechanism.id);
    }
  }
  if (resource === "part-definitions" || resource === "subsystems" || resource === "mechanisms") {
    const removedParts = snapshot.partInstances.filter((part) => resource === "part-definitions"
      ? part.partDefinitionId === id
      : resource === "subsystems"
        ? part.intendedSubsystemId === id || (part.location.kind === "installed" && part.location.subsystemId === id)
        : part.intendedMechanismId === id || (part.location.kind === "installed" && part.location.mechanismId === id));
    const removedIds = new Set(removedParts.map((part) => part.id));
    if (resource !== "part-definitions") {
      const removedTasks = snapshot.tasks.filter((task) => task.partInstanceIds.some((partId) => removedIds.has(partId)));
      for (const task of removedTasks) assertLocalTaskCanBeDeleted(snapshot, task.id);
      const removedTaskIds = new Set(removedTasks.map((task) => task.id));
      snapshot.tasks = snapshot.tasks.filter((task) => !removedTaskIds.has(task.id));
      for (const task of removedTasks) removeReferences(snapshot, "tasks", task.id);
    }
    snapshot.partInstances = snapshot.partInstances.filter((part) => !removedIds.has(part.id));
    for (const part of removedParts) removeReferences(snapshot, "part-instances", part.id);
  }
  if (resource === "subsystems" || resource === "mechanisms") {
    const removedTasks = snapshot.tasks.filter((task) => resource === "subsystems" ? task.subsystemIds.includes(id) : task.mechanismIds.includes(id));
    for (const task of removedTasks) assertLocalTaskCanBeDeleted(snapshot, task.id);
    const removedIds = new Set(removedTasks.map((task) => task.id));
    snapshot.tasks = snapshot.tasks.filter((task) => !removedIds.has(task.id));
    for (const task of removedTasks) removeReferences(snapshot, "tasks", task.id);
  }
  if (resource === "responsible-groups") {
    for (const task of snapshot.tasks) if (task.responsibleGroupId === id) task.responsibleGroupId = null;
    for (const risk of snapshot.risks) if (risk.ownerGroupId === id) risk.ownerGroupId = null;
  }
  if (resource === "tasks") {
    snapshot.taskDependencies = snapshot.taskDependencies.filter((dependency) => dependency.taskId !== id);
    snapshot.workLogs = snapshot.workLogs.filter((log) => log.taskId !== id);
    for (const risk of snapshot.risks) if (risk.mitigationTaskId === id) risk.mitigationTaskId = null;
  }
  if (resource === "members") {
    snapshot.attendanceRecords = snapshot.attendanceRecords.filter((record) => record.memberId !== id);
    for (const collection of Object.values(snapshot)) {
      if (!Array.isArray(collection)) continue;
      for (const record of collection as unknown as Record<string, unknown>[]) {
        for (const field of memberFields) if (record[field] === id) record[field] = null;
        for (const field of memberListFields) if (Array.isArray(record[field])) record[field] = (record[field] as unknown[]).filter((memberId) => memberId !== id);
      }
    }
  }
  const kind = ({ subsystems: "subsystem", mechanisms: "mechanism", tasks: "task", "part-instances": "part-instance", "part-definitions": "part-definition", materials: "material", artifacts: "artifact", milestones: "milestone", meetings: "meeting", events: "event", risks: "risk", "workstreams": "workstream", vendors: "vendor" } as Record<string, string>)[resource];
  if (kind) {
    for (const record of [...snapshot.qaRequests, ...snapshot.reports, ...snapshot.qaFindings, ...snapshot.testFindings, ...snapshot.testResults, ...snapshot.artifacts, ...snapshot.milestoneRequirements, ...snapshot.risks]) {
      if ("targetRefs" in record && Array.isArray(record.targetRefs)) record.targetRefs = record.targetRefs.filter((target) => target.kind !== kind || target.id !== id);
      if ("relatedTargets" in record && Array.isArray(record.relatedTargets)) record.relatedTargets = record.relatedTargets.filter((target) => target.kind !== kind || target.id !== id);
    }
    for (const task of snapshot.tasks) {
      task.scheduleRefs = task.scheduleRefs.filter((reference) => reference.kind !== kind || reference.id !== id);
      task.partInstanceIds = task.partInstanceIds.filter((targetId) => kind !== "part-instance" || targetId !== id);
      task.subsystemIds = task.subsystemIds.filter((targetId) => kind !== "subsystem" || targetId !== id);
      task.mechanismIds = task.mechanismIds.filter((targetId) => kind !== "mechanism" || targetId !== id);
    }
  }
}

/** Applies browser workspace commands only. Caller clones and persists the draft atomically. */
export function applyLocalCommand(snapshot: BootstrapPayload, path: string, options: RequestInit = {}, actorMemberId?: string | null): unknown {
  const pathname = path.split("?")[0].replace(/^\/api\//, "").replace(/^\//, "");
  const method = (options.method ?? "GET").toUpperCase();
  let body: Record<string, unknown> = typeof options.body === "string" ? JSON.parse(options.body) : {};
  if (!body || Array.isArray(body) || typeof body !== "object") throw new Error("Expected a JSON command object.");

  const parts = pathname.split("/");
  const resource = parts[0] === "manufacturing" && parts[1] === "processes" ? "manufacturing/processes" : parts[0];
  const encodedId = resource === "manufacturing/processes" ? parts[2] : parts[1];
  const extra = resource === "manufacturing/processes" ? parts[3] : parts[2];
  if (resource === "qa-requests" && !encodedId && parts.length === 1 && method === "POST") return submitLocalQaRequest(snapshot, body, actorMemberId);
  if (resource === "qa-requests" && encodedId && parts.length === 2 && method === "PATCH") return updateLocalQaRequest(snapshot, decodeURIComponent(encodedId), body);
  if (resource === "qa-requests" && encodedId && parts.length === 2 && method === "DELETE") {
    throw localCommandError("QA requests are retained as workflow history; cancel an active request instead of deleting it.", 405);
  }
  if (resource === "qa-reports" && encodedId === "submit" && parts.length === 2 && method === "POST") return submitLocalQaReport(snapshot, body, actorMemberId);
  if (resource === "report-findings" && encodedId && extra === "retest" && parts.length === 3 && method === "POST") return retestLocalFinding(snapshot, decodeURIComponent(encodedId), body, actorMemberId);
  if (resource === "materials" && encodedId && extra === "transactions" && parts.length === 3) {
    const materialId = decodeURIComponent(encodedId);
    if (method === "GET") return { items: snapshot.materialTransactions.filter((entry) => entry.materialId === materialId) };
    if (method === "POST") return createLocalMaterialTransaction(snapshot, materialId, body, actorMemberId);
  }
  if (resource === "purchases" && encodedId && extra === "receipts" && parts.length === 3 && method === "POST") return receiveLocalPurchase(snapshot, decodeURIComponent(encodedId), body, actorMemberId);
  if (resource === "purchases" && extra === "transition" && parts.length === 3 && method === "POST") {
    if (Object.keys(body).some((field) => field !== "orderStatus" && field !== "finalCost" && field !== "purchaseOrderNumber")) throw new Error("Unsupported purchase transition fields.");
    return applyLocalCommand(snapshot, `/purchases/${encodedId}`, { ...options, method: "PATCH" });
  }
  if (resource === "purchases" && extra === "approval" && parts.length === 3 && method === "PUT") {
    if (Object.keys(body).some((field) => field !== "approvalStatus")) throw new Error("Unsupported purchase approval fields.");
    return applyLocalCommand(snapshot, `/purchases/${encodedId}`, { ...options, method: "PATCH" });
  }
  if (extra || !(resource in collections)) throw new Error(`This local workspace does not support ${method} /${pathname}; nothing was synced.`);
  const key = collections[resource];
  const rows = snapshot[key] as unknown as Row[];
  const id = encodedId ? decodeURIComponent(encodedId) : undefined;
  const index = rows.findIndex((row) => row.id === id);
  if (id && index < 0) throw new Error(`The ${resource} record no longer exists in this local workspace.`);
  if (method === "GET") return id ? { item: rows[index] } : { items: rows };
  if (!((method === "POST" && !id) || ((method === "PATCH" || method === "DELETE") && id))) throw new Error(`This local workspace does not support ${method} /${pathname}; nothing was synced.`);

  if (resource === "tasks" && id && method === "PATCH" && (body.expected || body.dependencyEdit)) {
    body = applyLocalTaskEdit(snapshot, id, rows[index], body, newLocalId);
  }

  if (resource === "materials" && Object.hasOwn(body, "onHandQuantity")) throw localCommandError("Stock quantities are managed by material transactions.", 400);

  if (method === "DELETE") {
    if (resource === "tasks" && id) assertLocalTaskCanBeDeleted(snapshot, id);
    if (resource === "members" && snapshot.materialTransactions.some(entry => entry.actorMemberId === id)) throw localCommandError("Members referenced in material history cannot be deleted.", 409);
    if (resource === "purchases" && snapshot.purchaseItems.some(item => item.id === id && item.receipts?.length)) throw localCommandError("Purchases with receipts cannot be deleted.", 409);
    if (resource === "materials" && (
      snapshot.materialTransactions.some(entry => entry.materialId === id) ||
      snapshot.purchaseItems.some(item => item.materialId === id) ||
      snapshot.partDefinitions.some(part => part.materialId === id) ||
      snapshot.tasks.some(task => task.manufacturingDetails?.material.kind === "inventory-material" && task.manufacturingDetails.material.materialId === id)
    )) throw localCommandError("This material is still referenced.", 409);
    if (resource === "part-definitions" && snapshot.tasks.some((task) => task.manufacturingDetails?.part.kind === "part-definition" && task.manufacturingDetails.part.partDefinitionId === id)) throw new Error("Retarget or remove manufacturing work before deleting its part definition.");
    const [removed] = rows.splice(index, 1);
    removeReferences(snapshot, resource, removed.id);
    if (resource === "members" || resource === "responsible-groups") reconcileTeamPrimaries(snapshot);
    refreshLocalTaskState(snapshot);
    return { item: removed };
  }

  const item = { ...(method === "POST" ? defaults(resource, snapshot) : rows[index]), ...body, id: id ?? newLocalId() } as Row;
  validateRosterReferences(snapshot, item);
  if (resource === "milestones") {
    const projectIds = Array.isArray(item.projectIds) ? item.projectIds : [];
    const projectSeason = projectIds.map(id => snapshot.projects.find(project => project.id === id)?.seasonId).find(Boolean);
    item.seasonId = projectSeason ?? rows[index]?.seasonId ?? snapshot.seasons[0]?.id ?? "default-season";
  }
  if (resource === "responsible-groups") {
    if (!snapshot.seasons.some(season => season.id === item.seasonId) || (item.projectIds as string[]).some(projectId => !snapshot.projects.some(project => project.id === projectId && project.seasonId === item.seasonId)) || (item.memberIds as string[]).some(memberId => !snapshot.members.some(member => member.id === memberId && isMemberActiveInSeason(member, String(item.seasonId))))) throw new Error("Teams must reference projects and members in the selected season.");
    const memberIds = item.memberIds as string[];
    const primaryMemberIds = item.primaryMemberIds as string[];
    if (primaryMemberIds.some(memberId => !memberIds.includes(memberId) || !snapshot.members.some(member => member.id === memberId && (member.role === "student" || member.role === "lead")))) throw new Error("Primary team members must be selected students or leads.");
  }
  if (resource === "subsystems") {
    if (method === "PATCH" && rows[index].projectId !== item.projectId) throw new Error("Subsystems cannot move between projects.");
    if (item.isCore) item.parentSubsystemId = null;
    if (!snapshot.projects.some((project) => project.id === item.projectId)) throw new Error("Subsystem Project does not exist.");
    const visited = new Set([item.id]);
    let parentId = item.parentSubsystemId;
    while (parentId) {
      const parent = snapshot.subsystems.find((record) => record.id === parentId);
      if (!parent || parent.projectId !== item.projectId || visited.has(parent.id)) throw new Error("Choose a parent in this project without creating a hierarchy cycle.");
      visited.add(parent.id);
      parentId = parent.parentSubsystemId;
    }
  }
  if (resource === "mechanisms") {
    const subsystem = snapshot.subsystems.find((record) => record.id === item.subsystemId);
    if (!subsystem) throw new Error("Mechanism Subsystem does not exist.");
    const previous = snapshot.subsystems.find((record) => record.id === rows[index]?.subsystemId);
    if (previous && previous.projectId !== subsystem.projectId) throw new Error("Mechanisms cannot move between projects.");
    if (previous && previous.id !== subsystem.id) {
      for (const task of snapshot.tasks.filter((task) => task.mechanismIds.includes(item.id))) {
        const stillTargetsPrevious = task.mechanismIds.some((mechanismId) => mechanismId !== item.id && snapshot.mechanisms.some((record) => record.id === mechanismId && record.subsystemId === previous.id)) ||
          task.partInstanceIds.some((partId) => snapshot.partInstances.some((part) => part.id === partId && (part.intendedSubsystemId === previous.id || (part.location.kind === "installed" && part.location.subsystemId === previous.id))));
        task.subsystemIds = [...new Set([...task.subsystemIds.filter((targetId) => targetId !== previous.id || stillTargetsPrevious), subsystem.id])];
      }
    }
  }
  if (resource === "tasks" && item.responsibleGroupId) {
    const group = snapshot.responsibleGroups.find(candidate => candidate.id === item.responsibleGroupId);
    const project = snapshot.projects.find(candidate => candidate.id === item.projectId);
    if (!group || !project || group.seasonId !== project.seasonId || (group.projectIds.length > 0 && !group.projectIds.includes(project.id)) || (group.isArchived && group.id !== rows[index]?.responsibleGroupId)) throw new Error("The selected team does not belong to this task's season and project.");
  }
  if (resource === "tasks") {
    const removedFields = ["disciplineId", "blockers", "linkedManufacturingIds", "linkedPurchaseIds", "artifactIds"];
    if (removedFields.some((field) => Object.hasOwn(body, field))) throw new Error("Task commands use workTypeId, scheduleRefs, and typed domain references; removed Task fields are not accepted.");
    delete item.taskDependencies;
    delete item.actualHours;
    if (item.status === "complete") {
      refreshLocalTaskState(snapshot);
      const existing = snapshot.tasks.find((task) => task.id === id);
      if (existing?.isBlocked || existing?.isWaitingOnDependency) throw new Error("Resolve Risks and required dependencies before completing this task.");
    }
  }
  if (resource === "work-logs") {
    if (!snapshot.tasks.some((task) => task.id === item.taskId)) throw new Error("The work log Task no longer exists.");
    if (typeof item.hours !== "number" || !Number.isFinite(item.hours) || item.hours <= 0) throw new Error("Work log hours must be a positive number.");
  }
  if (resource === "task-dependencies" && !snapshot.tasks.some((task) => task.id === item.taskId)) throw new Error("Dependency Task does not exist.");
  if (resource === "purchases" && item.taskId !== null && !snapshot.tasks.some((task) => task.id === item.taskId)) throw new Error("Purchasing records must link to a procurement or manufacturing Task.");
  if (resource === "purchases" && item.taskId === null && !item.sourceReference) throw new Error("Purchasing records must link to a procurement Task or a source record.");
  if (method === "POST") rows.push(item); else rows[index] = item;
  if (resource === "members" || resource === "responsible-groups") reconcileTeamPrimaries(snapshot, resource === "responsible-groups" ? item.id : undefined);
  refreshLocalTaskState(snapshot);
  return { item };
}
