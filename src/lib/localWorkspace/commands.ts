import { purchaseLocked } from "@/lib/purchaseTask";
import { wholeUnits } from "@/lib/stockUnits";
import { taskCreationProblem } from "@/lib/appUtils/taskTargets/commands";
import { applyLocalOutreach } from "./outreach";
import { localPitLoans } from "./pitLoans";
import type { PracticeComparison } from "@/types/recordsReporting";
import { comparisonProblem } from "@/lib/practiceComparison";
import { isPackingMilestone, preservesPackedItems, packingProblem, type PackingLine, type PackingManifest } from "../packingManifest";
import { checkMemberAssignments, checkTaskAssignment, reconcileTeamPrimaries, teamSelection } from "./teamMembership";
import { localTodayDate, toEventDateKey, workspaceNow } from "@/lib/dateUtils";
import { applyLocalTaskEdit, checkedTaskSelections } from "./taskEdit";
import type { BootstrapPayload } from "@/types/bootstrap";
import { localCommandError, newLocalId } from "./commandValues";
import { refreshLocalTaskState } from "./taskState";
import { taskPartPlacement } from "@/lib/appUtils/taskTargets/normalization";
import { removeReferences, updateMechanismPlacements, validatePartReferences, validateRosterReferences } from "./recordReferences";
import { submitLocalQaReport, submitLocalQaRequest, updateLocalQaRequest, retestLocalFinding } from "./qualityAssurance";
import { createLocalMaterialTransaction, receiveLocalPurchase } from "./inventory";

type CollectionKey = Exclude<keyof BootstrapPayload, "x_contract">;
type Row = Record<string, unknown> & { id: string };

const collections: Record<string, CollectionKey> = {
  seasons: "seasons", projects: "projects", "work-types": "workTypes", "responsible-groups": "responsibleGroups",
  subsystems: "subsystems", mechanisms: "mechanisms", workstreams: "workstreams", vendors: "vendors", members: "members", tasks: "tasks",
  "manufacturing/processes": "manufacturingProcesses",
  purchases: "purchaseItems", materials: "materials", "part-definitions": "partDefinitions",
  "part-instances": "partInstances", meetings: "meetings", events: "events", milestones: "milestones",
  risks: "risks", reports: "reports", "qa-requests": "qaRequests", "qa-findings": "qaFindings",
  "test-results": "testResults", "test-findings": "testFindings", artifacts: "artifacts",
  "work-logs": "workLogs", "attendance-records": "attendanceRecords", "milestone-requirements": "milestoneRequirements",
};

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
    case "meetings": case "events": return { projectIds: [], endAt: null, location: "", description: "" };
    case "milestones": return { projectIds: [], endAt: null, status: "planned", description: "" };
    default: return {};
  }
}

/** Applies browser workspace commands only. Caller clones and persists the draft atomically. */
export function applyLocalCommand(snapshot: BootstrapPayload, path: string, options: RequestInit = {}, actorMemberId?: string | null): unknown {
  const pathname = path.split("?")[0].replace(/^\/api\//, "").replace(/^\//, "");
  const method = (options.method ?? "GET").toUpperCase();
  let body: Record<string, unknown> = typeof options.body === "string" ? JSON.parse(options.body) : {};
  if (!body || Array.isArray(body) || typeof body !== "object") throw new Error("Expected a JSON command object.");

  const parts = pathname.split("/");
  if (parts[0] === "outreach") return applyLocalOutreach(snapshot, parts, method, body);
  if (parts[0] === "pit-loans") return localPitLoans(snapshot, parts, method, body, actorMemberId);
  const resource = parts[0] === "manufacturing" && parts[1] === "processes" ? "manufacturing/processes" : parts[0];
  const encodedId = resource === "manufacturing/processes" ? parts[2] : parts[1];
  const extra = resource === "manufacturing/processes" ? parts[3] : parts[2];
  if (resource === "meetings" && encodedId && extra === "attendance" && parts.length === 3 && method === "POST") {
    const meeting = snapshot.meetings.find((row) => row.id === decodeURIComponent(encodedId));
    const season = snapshot.seasons.find((row) => row.id === meeting?.seasonId);
    const { date, entries } = body;
    if (!meeting || !season || typeof date !== "string" || (meeting.date && meeting.date !== date) || toEventDateKey(meeting?.startAt || meeting?.date || "") !== date ||
        date < season.startDate || date > season.endDate || date > localTodayDate() ||
        !Array.isArray(entries) || !entries.length || entries.length > 500) throw new Error("Check the meeting date and attendees.");
    const seen = new Set<string>();
    let updated = 0;
    for (const { memberId, previousHours, totalHours } of entries) {
      const member = snapshot.members.find((row) => row.id === memberId);
      if (!member || seen.has(memberId) || (member.seasonId !== season.id && !member.activeSeasonIds?.includes(season.id)) ||
          !Number.isFinite(totalHours) || totalHours < 0 || totalHours > 24) throw new Error("Check attendance hours and season membership.");
      seen.add(memberId);
      const records = snapshot.attendanceRecords.filter((row) => row.date === date && row.memberId === memberId);
      const current = records[0];
      if (records.length > 1) throw new Error("Multiple attendance totals exist for that day.");
      if (current?.totalHours === totalHours) continue;
      if ((current?.totalHours ?? null) !== previousHours) throw new Error("Attendance changed. Reload before saving.");
      if (current) current.totalHours = totalHours;
      else if (totalHours > 0) snapshot.attendanceRecords.push({ id: newLocalId(), date, memberId, totalHours });
      else throw new Error("Enter hours for each new attendee.");
      updated++;
    }
    if (updated) meeting.date = date;
    return { updated };
  }
  if (resource === "milestones" && encodedId && extra === "turnaround" && parts.length === 3) {
    const id = decodeURIComponent(encodedId);
    if (!snapshot.milestones.some(row => row.id === id && row.type === "competition")) throw localCommandError("Competition milestone not found.", 404);
    if (method !== "GET") throw localCommandError("A roster-linked account must sign match inspections.", 403);
    return { item: { id, rounds: [] }, crew: [], actorId: null };
  }
  if (resource === "milestones" && encodedId && extra === "packing" && parts.length === 3) {
    const id = decodeURIComponent(encodedId);
    const milestone = snapshot.milestones.find(row => row.id === id) as (BootstrapPayload["milestones"][number] & { localPacking?: PackingManifest }) | undefined;
    if (!milestone) throw localCommandError("Milestone not found.", 404);
    if (!isPackingMilestone(milestone.type)) throw localCommandError("Packing manifests require a competition, practice or demo.", 400);
    const current = milestone.localPacking ?? { id, revision: 0, lines: [] };
    if (method === "GET") return { item: current };
    if (method !== "PUT") throw localCommandError("Unsupported packing command.", 405);
    if (typeof body.revision !== "number" || !Number.isSafeInteger(body.revision) || body.revision < 0) throw localCommandError("Invalid packing revision.", 400);
    const lines = body.lines as PackingLine[];
    const problem = packingProblem(lines);
    if (problem) throw localCommandError(problem, 400);
    const normalized = lines.map(row => ({ ...row, container: row.container.trim(), item: row.item.trim() }));
    if (body.revision !== current.revision) {
      if (body.revision === current.revision - 1 && JSON.stringify(normalized) === JSON.stringify(current.lines)) return { item: current };
      throw localCommandError("Another team member updated this manifest. Reload the saved counts before editing.", 409);
    }
    if (!preservesPackedItems(current.lines, normalized)) throw localCommandError("Correct and save the packed counts before renaming, moving or removing a packed line.", 409);
    milestone.localPacking = { id, revision: current.revision + 1, lines: normalized };
    return { item: milestone.localPacking };
  }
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
  if (resource === "purchases" && encodedId && parts.length === 3 &&
      ((extra === "transition" && method === "POST") || (extra === "approval" && method === "PUT"))) {
    const item = snapshot.purchaseItems.find(row => row.id === decodeURIComponent(encodedId));
    if (!item) throw localCommandError("Purchase not found.", 404);
    if (extra === "approval") {
      const decision = body.approvalStatus;
      if (decision !== "approved" && decision !== "rejected") throw new Error("Invalid purchase decision.");
      if (item.approvalStatus === decision) return { item };
      if (purchaseLocked(item) || !item.quotes.some(q => q.id === item.selectedQuoteId)) throw localCommandError("Select a quote on a pending purchase before recording a decision.", 409);
      item.approvalStatus = decision;
      item.approvedAt = workspaceNow().toISOString();
      item.approvedById = actorMemberId ?? null;
    } else {
      const shipping = ["expectedDeliveryDate", "trackingUrl", "trackingNumber"];
      if (Object.keys(body).some(field => !["orderStatus", "finalCost", "purchaseOrderNumber", ...shipping].includes(field))) throw new Error("Unsupported purchase transition fields.");
      if (shipping.some(field => Object.hasOwn(body, field)) && (item.approvalStatus !== "approved" || item.orderStatus === "cancelled")) {
        throw localCommandError("Shipping updates require an approved, active purchase.", 409);
      }
      const next = Object.hasOwn(body, "orderStatus") ? body.orderStatus : item.orderStatus;
      if (next === "ordered" && item.approvalStatus !== "approved") throw localCommandError("Approval is required before ordering.", 409);
      if (item.orderStatus !== next) {
        if (item.orderStatus === "not-ordered" && next === "ordered") item.orderedAt = workspaceNow().toISOString();
        else if (item.orderStatus === "shipped" && next === "delivered") item.deliveredAt = workspaceNow().toISOString();
        else if (!(item.orderStatus === "ordered" && next === "shipped") && !(next === "cancelled" && item.orderStatus !== "delivered")) throw localCommandError("Invalid purchase transition.", 409);
      }
      Object.assign(item, body);
    }
    return { item };
  }
  if (extra || !(resource in collections)) throw new Error(`This local workspace does not support ${method} /${pathname}; nothing was synced.`);
  const key = collections[resource];
  const rows = snapshot[key] as unknown as Row[];
  const id = encodedId ? decodeURIComponent(encodedId) : undefined;
  const index = rows.findIndex((row) => row.id === id);
  if (id && index < 0) throw new Error(`The ${resource} record no longer exists in this local workspace.`);
  if (method === "GET") return id ? { item: rows[index] } : { items: rows };
  if (!((method === "POST" && !id) || ((method === "PATCH" || method === "DELETE") && id))) throw new Error(`This local workspace does not support ${method} /${pathname}; nothing was synced.`);

  // Local creation commits in the same browser transaction and has no network response to replay.
  if (resource === "tasks" && method === "POST") delete body.operationId;
  if (resource === "tasks" && id && method === "PATCH") {
    if (Object.hasOwn(body, "operationId")) throw localCommandError("Operation IDs are only valid when creating tasks.", 400);
    body = applyLocalTaskEdit(snapshot, id, rows[index], body);
  }

  if (resource === "materials" && method === "PATCH" && Object.hasOwn(body, "unit") && body.unit !== rows[index].unit &&
      (rows[index].onHandQuantity !== 0 || snapshot.purchaseItems.some(order => order.materialId === id))) {
    throw localCommandError("Cannot change units on stocked or ordered materials.", 409);
  }
  if (resource === "materials" && Object.hasOwn(body, "onHandQuantity")) throw localCommandError("Stock quantities are managed by material transactions.", 400);

  if (method === "DELETE") {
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
  if (resource === "responsible-groups") {
    if (method === "POST") item.isArchived = false;
    Object.assign(item, teamSelection(snapshot, item, Object.hasOwn(body, "primaryMemberIds")));
  } else {
    validateRosterReferences(snapshot, item);
  }
  if (resource === "milestones") {
    if ((item.localPacking as PackingManifest | undefined)?.lines.length && !isPackingMilestone(String(item.type))) {
      throw localCommandError("An event with a packing manifest must remain a competition, practice or demo.", 409);
    }
    const projectIds = Array.isArray(item.projectIds) ? item.projectIds : [];
    const projectSeason = projectIds.map(id => snapshot.projects.find(project => project.id === id)?.seasonId).find(Boolean);
    item.seasonId = projectSeason ?? rows[index]?.seasonId ?? snapshot.seasons[0]?.id ?? "default-season";
  }
  if (resource === "members" && method === "PATCH" &&
      (item.role !== rows[index].role || "seasonId" in body || "activeSeasonIds" in body)) {
    checkMemberAssignments(snapshot, { ...snapshot.members[index], ...body });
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
  if (resource === "part-instances") validatePartReferences(snapshot, item, snapshot.partInstances[index]);
  if (resource === "mechanisms") {
    const subsystem = snapshot.subsystems.find((record) => record.id === item.subsystemId);
    if (!subsystem) throw new Error("Mechanism Subsystem does not exist.");
    const previous = snapshot.subsystems.find((record) => record.id === rows[index]?.subsystemId);
    if (previous && previous.projectId !== subsystem.projectId) throw localCommandError("Mechanisms cannot move between projects.", 409);
    if (previous && previous.id !== subsystem.id) {
      updateMechanismPlacements(snapshot, item.id, subsystem.id);
      const previousMechanisms = new Set(snapshot.mechanisms
        .filter(record => record.id !== item.id && record.subsystemId === previous.id).map(record => record.id));
      const previousParts = new Set(snapshot.partInstances
        .filter(part => taskPartPlacement(part).subsystemId === previous.id).map(part => part.id));
      for (const task of snapshot.tasks) {
        if (!task.mechanismIds.includes(item.id)) continue;
        const keepPrevious = task.mechanismIds.some(id => previousMechanisms.has(id)) ||
          task.partInstanceIds.some(id => previousParts.has(id));
        task.subsystemIds = [...new Set([subsystem.id, ...task.subsystemIds.filter(id => id !== previous.id || keepPrevious)])];
      }
    }
  }
  if (resource === "tasks") {
    if (method === "POST") {
      const problem = taskCreationProblem(body);
      if (problem) throw localCommandError(problem, body.status === "complete" ? 409 : 400);
    }
    const project = checkTaskAssignment(snapshot, item, rows[index]?.responsibleGroupId);
    Object.assign(item, checkedTaskSelections(snapshot, item, project));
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
  if (resource === "meetings" && method !== "POST" && !("date" in body) && item.startAt !== rows[index].startAt) item.date = null;
  if (resource === "risks" || resource === "qa-findings") {
    const timestamp = workspaceNow().toISOString();
    if (method === "POST") item.createdAt = timestamp;
    item.updatedAt = timestamp;
    if (resource === "risks") item.resolvedAt = item.status === "resolved" ? rows[index]?.resolvedAt ?? timestamp : null;
  }
  if (resource === "reports" && item.practiceComparison !== undefined) {
    const problem = comparisonProblem(item.practiceComparison as PracticeComparison);
    if (problem) throw localCommandError(problem, 400);
    const project = snapshot.projects.find(row => row.id === item.projectId);
    const refs = Array.isArray(item.targetRefs) ? item.targetRefs : [];
    if (!project || item.reportType !== "practice" || !snapshot.milestones.some(event =>
      event.type === "practice" && refs.some(ref => ref?.kind === "milestone" && ref.id === event.id) &&
      (event.projectIds.length ? event.projectIds.includes(project.id) : event.seasonId === project.seasonId))) {
      throw localCommandError("Configuration comparisons require a practice milestone in the report project.", 400);
    }
  }
  if (resource === "work-logs") {
    if (method !== "POST" && rows[index].taskId !== item.taskId && rows[index].photoUrl && body.photoUrl !== "") {
      throw localCommandError("Unlink the work photo before moving this log to another task.", 409);
    }
    if (method === "POST" && item.submissionId && snapshot.workLogs.some(log => log.submissionId === item.submissionId)) {
      throw localCommandError("This timer was already logged. Check Work logs before starting again.", 409);
    }
    if (!snapshot.tasks.some((task) => task.id === item.taskId)) throw new Error("The work log Task no longer exists.");
    if (typeof item.hours !== "number" || !Number.isFinite(item.hours) || item.hours < 1 / 60) throw new Error("Work logs require at least one minute.");
  }
  if (resource === "purchases") {
    if (method === "PATCH" && purchaseLocked(snapshot.purchaseItems[index])) throw localCommandError("Only pending requests can be edited.", 409);
    const material = snapshot.materials.find(row => row.id === item.materialId);
    if (item.kind !== "manufacturing-service" && (item.partDefinitionId || wholeUnits(material?.unit)) &&
        (!Number.isSafeInteger(item.quantity) || Number(item.quantity) < 1)) throw localCommandError("Enter whole stock units.", 400);
  }
  if (resource === "purchases" && item.partDefinitionId && item.materialId) throw localCommandError("Choose either a part or a material for receiving.", 400);
  if (resource === "purchases" && item.taskId !== null && !snapshot.tasks.some((task) => task.id === item.taskId)) throw new Error("Purchasing records must link to a procurement or manufacturing Task.");
  if (resource === "purchases" && item.taskId === null && !item.sourceReference) throw new Error("Purchasing records must link to a procurement Task or a source record.");
  if (method === "POST") rows.push(item); else rows[index] = item;
  if (resource === "tasks") {
    const operation = method === "POST" ? "create" : "update";
    snapshot.actions.unshift({
      id: newLocalId(), timestamp: workspaceNow().toISOString(), operation, entityType: "task",
      entityId: item.id, entityLabel: String(item.title), taskId: item.id, message: operation + " task",
      changedFields: [], projectId: String(item.projectId), subsystemId: null,
      actorMemberId: actorMemberId ?? null, memberIds: [],
    });
  }
  if (resource === "members" || resource === "responsible-groups") {
    reconcileTeamPrimaries(snapshot, resource === "responsible-groups" && body.primaryMemberIds ? item.id : undefined);
  }
  refreshLocalTaskState(snapshot);
  return { item };
}
