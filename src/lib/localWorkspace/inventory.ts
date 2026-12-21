import { orderOptions } from "@/lib/purchaseTask";
import { wholeUnits } from "@/lib/stockUnits";
import { workspaceNow } from "@/lib/dateUtils";
import type { BootstrapPayload } from "@/types/bootstrap";
import { localCommandError, newLocalId } from "./commandValues";
import { refreshLocalTaskState } from "./taskState";

function materialBalance(snapshot: BootstrapPayload, materialId: string): number | null {
  let balance: number | null = 0;
  for (const entry of snapshot.materialTransactions) {
    if (entry.materialId !== materialId) continue;
    if (entry.movementType === "physical-count") balance = entry.countedQuantity ?? null;
    else if (entry.quantityDelta === null || balance === null) balance = null;
    else balance = Number((balance + entry.quantityDelta).toFixed(12));
  }
  return balance;
}

function existingMovement(snapshot: BootstrapPayload, materialId: string, operationId: string) {
  return snapshot.materialTransactions.find(entry => entry.materialId === materialId && entry.operationId === operationId);
}

export function createLocalMaterialTransaction(snapshot: BootstrapPayload, materialId: string, body: Record<string, unknown>, actorMemberId?: string | null) {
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
  if (wholeUnits(material.unit) && !Number.isInteger(quantity)) throw localCommandError("Enter whole stock units.", 400);
  if (movementType === "adjustment" && adjustmentDirection !== "increase" && adjustmentDirection !== "decrease") throw localCommandError("Choose whether the adjustment increases or decreases stock.", 400);
  if (movementType !== "adjustment" && adjustmentDirection !== undefined) throw localCommandError("Adjustment direction only applies to adjustments.", 400);
  const signedQuantity = movementType === "consumption" || (movementType === "adjustment" && adjustmentDirection === "decrease") ? -quantity : quantity;
  const quantityDelta = Number(signedQuantity.toFixed(12));
  if (!quantityDelta) throw localCommandError("Material transaction quantity rounds to zero.", 400);
  const previous = existingMovement(snapshot, materialId, operationId);
  if (previous) {
    const samePayload = !previous.purchaseReceiptId && !previous.purchaseItemId && previous.movementType === movementType && previous.quantityDelta === quantityDelta && previous.reason === reason && previous.taskId === taskId && previous.projectId === projectId;
    if (!samePayload) throw localCommandError("This operationId was already used with a different material transaction.", 409);
    return { item: material, transaction: previous, replayed: true };
  }
  if (material.category === "tool" && movementType === "consumption") throw localCommandError("Tools cannot be consumed.", 409);
  const currentBalance = materialBalance(snapshot, materialId);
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
  material.onHandQuantity = materialBalance(snapshot, materialId);
  return { item: material, transaction, replayed: false };
}

export function receiveLocalPurchase(snapshot: BootstrapPayload, itemId: string, body: Record<string, unknown>, actorMemberId?: string | null) {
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
  if (item.approvalStatus !== "approved" || item.sourceReference) {
    throw localCommandError("Choose an approved, active purchase to receive.", 409);
  }
  if (item.partDefinitionId && item.materialId) throw localCommandError("Choose either a part or a material for receiving.", 400);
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
  if (wholeUnits(material?.unit) && !Number.isInteger(body.quantity)) throw localCommandError("Enter a whole number of stock units.", 400);
  if (material && existingMovement(snapshot, material.id, operationId)) {
    throw localCommandError("This operationId was already used with a different receipt payload.", 409);
  }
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
  const receipt = { id: newLocalId(), operationId, quantity, location, receivedAt: workspaceNow().toISOString(), partInstanceIds };
  item.receipts = [...receipts, receipt];
  if (material) {
    snapshot.materialTransactions.push({
      id: newLocalId(), operationId, materialId: material.id, movementType: "receipt", quantityDelta: quantity,
      reason: `Received through purchase ${item.title}`, recordedAt: receipt.receivedAt,
      actorMemberId: snapshot.members.some((member) => member.id === actorMemberId) ? actorMemberId ?? null : null,
      purchaseItemId: item.id, purchaseReceiptId: receipt.id, ...(item.taskId ? { taskId: item.taskId } : {}), projectId,
    });
    const wasEmpty = material.onHandQuantity === 0;
    material.onHandQuantity = materialBalance(snapshot, material.id);
    if (wasEmpty) material.location = location;
  }
  refreshLocalTaskState(snapshot);
  return { item, receipt };
}

export function transitionLocalPurchase(item: BootstrapPayload["purchaseItems"][number], body: Record<string, unknown>) {
  const shipping = ["expectedDeliveryDate", "trackingUrl", "trackingNumber"];
  if (Object.keys(body).some(field => !["orderStatus", "finalCost", "purchaseOrderNumber", ...shipping].includes(field))) throw new Error("Unsupported purchase transition fields.");
  if (shipping.some(field => Object.hasOwn(body, field)) && (item.approvalStatus !== "approved" || item.orderStatus === "cancelled")) {
    throw localCommandError("Shipping updates require an approved, active purchase.", 409);
  }
  const next = Object.hasOwn(body, "orderStatus") ? body.orderStatus : item.orderStatus;
  if (!orderOptions(item.orderStatus, item.approvalStatus === "approved").some(status => status === next)) {
    throw localCommandError("Invalid purchase transition.", 409);
  }
  if (item.orderStatus !== next && next === "ordered") item.orderedAt = workspaceNow().toISOString();
  if (item.orderStatus !== next && next === "delivered") item.deliveredAt = workspaceNow().toISOString();
  Object.assign(item, body);
}
