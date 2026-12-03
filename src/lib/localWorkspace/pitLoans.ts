import type { BootstrapPayload } from "@/types/bootstrap";
import { outstanding, type PitLoan } from "../pitLoans";
import { createLocalMaterialTransaction } from "./inventory";
import { localCommandError } from "./commandValues";

export function localPitLoans(snapshot: BootstrapPayload & { pitLoans?: PitLoan[] }, parts: string[], method: string, body: Record<string, unknown>, actor?: string | null) {
  const rows = snapshot.pitLoans ?? [];
  if (method === "GET" && parts.length === 1) return { items: rows };
  const returning = parts.length === 3 && parts[2] === "returns";
  if (method !== "POST" || (!returning && parts.length !== 1)) throw localCommandError("Unknown loan command.", 405);
  const id = body.operationId;
  const quantity = body.quantity;
  if (typeof id !== "string" || !/^[\w-]{8,100}$/.test(id) || typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000000) throw localCommandError("Invalid issue or return quantity.", 400);
  const existing = rows.find(row => row.id === (returning ? parts[1] : id));
  const materialId = returning ? existing?.materialId : body.materialId;
  if (returning && !existing) throw localCommandError("Loan not found.", 404);
  const material = snapshot.materials.find(item => item.id === materialId);
  if (!material) throw localCommandError("Inventory item not found.", 404);
  const at = new Date().toISOString();
  const actorMemberId = actor ?? null;
  let row: PitLoan;
  if (returning && existing) {
    const previous = existing.returns.find(entry => entry.id === id);
    if (previous?.quantity === quantity) return { item: existing };
    if (quantity > outstanding(existing)) throw localCommandError("Return exceeds open quantity.", 409);
    row = { ...existing, returns: [...existing.returns, { id, quantity, at, actorMemberId }] };
  } else {
    const { team, disposition, due } = body;
    if (disposition !== "loan" && disposition !== "donation" || typeof team !== "number" || !Number.isInteger(team) || team < 1 || team > 999999 ||
        due !== null && (typeof due !== "string" || !/^\d{4}-\d\d-\d\d$/.test(due) || !Number.isFinite(Date.parse(due)) || new Date(due).toISOString().slice(0, 10) !== due)) throw localCommandError("Invalid issue details.", 400);
    if (disposition === "donation" && (due !== null || material.category === "tool")) throw localCommandError("Reusable tools cannot be donated and donations have no return date.", 400);
    if (existing && existing.team === team && existing.materialId === materialId && existing.disposition === disposition && existing.due === due && existing.quantity === quantity) return { item: existing };
    row = { id, quantity, team, disposition, due, materialId: material.id, issuedAt: at, actorMemberId, returns: [] };
  }
  if (rows.some(line => line.id === id || line.returns.some(entry => entry.id === id)) || snapshot.materialTransactions.some(entry => entry.materialId === material.id && entry.operationId === id)) throw localCommandError("Operation ID already used.", 409);
  createLocalMaterialTransaction(snapshot, material.id, {
    operationId: id, quantity, movementType: "adjustment", adjustmentDirection: returning ? "increase" : "decrease",
    reason: (returning ? "Return from" : row.disposition === "loan" ? "Loan to" : "Donation to") + " team " + row.team,
  }, actor);
  snapshot.pitLoans = existing ? rows.map(line => line.id === row.id ? row : line) : [...rows, row];
  return { item: row };
}
