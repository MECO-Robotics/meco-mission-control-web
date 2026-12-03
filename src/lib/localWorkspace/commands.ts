import { applyLocalOutreach } from "./outreach";
import { localPitLoans } from "./pitLoans";
import type { PracticeComparison } from "@/types/recordsReporting";
import { comparisonProblem } from "@/lib/practiceComparison";
import { isPackingMilestone, preservesPackedItems, packingProblem, type PackingLine, type PackingManifest } from "../packingManifest";
import { getMemberActiveSeasonIds, isMemberActiveInSeason } from "@/lib/appUtils/common";
import { localTodayDate } from "@/lib/dateUtils";
import { applyLocalTaskEdit } from "./taskEdit";
import type { BootstrapPayload } from "@/types/bootstrap";
import { localCommandError, newLocalId } from "./commandValues";
import { refreshLocalTaskState } from "./taskState";
import { assertLocalTaskCanBeDeleted, removeReferences, validateRosterReferences } from "./recordReferences";
import { submitLocalQaReport, submitLocalQaRequest, updateLocalQaRequest, retestLocalFinding } from "./qualityAssurance";
import { createLocalMaterialTransaction, receiveLocalPurchase } from "./inventory";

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
    body = applyLocalTaskEdit(snapshot, id, rows[index], body);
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
    if ((item.localPacking as PackingManifest | undefined)?.lines.length && !isPackingMilestone(String(item.type))) {
      throw localCommandError("An event with a packing manifest must remain a competition, practice or demo.", 409);
    }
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
