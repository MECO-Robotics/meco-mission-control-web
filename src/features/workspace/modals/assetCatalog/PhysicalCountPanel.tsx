import { useState } from "react";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestItem } from "@/lib/auth/records/common";
import { requestApi } from "@/lib/auth/core/request";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import type { MaterialRecord } from "@/types/recordsInventory";

interface CountRecord {
  id: string;
  counterId: string;
  expectedQuantity: number | null;
  observedAt: string;
  observation: { location: string; unit: string; countedQuantity: number; previousMovementId: string | null; note: string };
  approval: { reviewerId: string; at: string } | null;
}

interface Sheet {
  material: MaterialRecord;
  previousCountId: string | null;
  previousMovementId: string | null;
  canCount: boolean;
  canApprove: boolean;
  history: CountRecord[];
}

export function PhysicalCountPanel({ materialId, members, refreshStock, handleUnauthorized }: {
  materialId: string;
  members: readonly { id: string; name: string }[];
  refreshStock: () => Promise<boolean>;
  handleUnauthorized: () => void;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [operationId, setOperationId] = useState(createClientOperationId);
  const path = "/materials/" + encodeURIComponent(materialId) + "/counts";
  const memberName = (id: string) => members.find(member => member.id === id)?.name ?? id;
  const local = Boolean(getLocalWorkspaceMode());
  const load = async () => {
    const current = await requestApi<Sheet>(path, {}, handleUnauthorized);
    setSheet(current);
    setQuantity("");
    setNote("");
    setOperationId(createClientOperationId());
  };
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load or save the count.");
    } finally {
      setBusy(false);
    }
  }
  const write = (url: string, body: unknown) => requestItem<CountRecord, unknown>(url, "POST", body, handleUnauthorized);
  return <details className="field modal-wide">
    <summary>Physical inventory count</summary>
    {local ? <p>Sign in to record or reconcile a physical count.</p> : <>
      <button type="button" disabled={busy} onClick={() => void run(load)}>{sheet ? "Refresh sheet and clear draft" : "Open count sheet"}</button>
      {sheet && <>
        <p>{sheet.material.location} · Recorded stock {sheet.material.onHandQuantity ?? "unknown"} {sheet.material.unit}</p>
        {!sheet.canCount && <p>A roster-linked team member can sign a count for this bin.</p>}
        {sheet.canCount && <form className="modal-form" onSubmit={event => {
          event.preventDefault();
          if (!quantity.trim() || busy) return;
          void run(async () => {
            await write(path, { operationId, previousCountId: sheet.previousCountId, previousMovementId: sheet.previousMovementId,
              unit: sheet.material.unit, location: sheet.material.location, countedQuantity: Number(quantity), note: note.trim() });
            await load();
            setMessage("Count recorded for review.");
          });
        }}>
          <label className="field">Physical quantity ({sheet.material.unit})<input type="number" required min="0" max="1000000000" step="any" disabled={busy} value={quantity} onChange={event => setQuantity(event.target.value)} /></label>
          <label className="field">Count note<input value={note} maxLength={500} disabled={busy} onChange={event => setNote(event.target.value)} /></label>
          <button type="submit" disabled={busy || !quantity.trim()}>Record physical count</button>
        </form>}
        {sheet.history.length === 0 ? <p>No counts recorded.</p> : <ul>{sheet.history.slice().reverse().map(row => {
          const obs = row.observation;
          const variance = row.expectedQuantity === null ? null : Number((obs.countedQuantity - row.expectedQuantity).toFixed(12));
          const stale = row.id !== sheet.previousCountId || obs.previousMovementId !== sheet.previousMovementId || obs.unit !== sheet.material.unit || obs.location !== sheet.material.location;
          return <li key={row.id}>
            <strong>{obs.countedQuantity} {obs.unit} counted at {obs.location}</strong> · {memberName(row.counterId)} · {new Date(row.observedAt).toLocaleString()}
            <p>{variance === null ? "Previous stock unknown" : "Variance " + (variance > 0 ? "+" : "") + variance + " " + obs.unit} {obs.note && "· " + obs.note}</p>
            {row.approval ? <p>Reconciled by {memberName(row.approval.reviewerId)} · {new Date(row.approval.at).toLocaleString()}</p>
              : stale ? <p>Superseded · fresh count required</p>
              : sheet.canApprove ? <button type="button" disabled={busy} onClick={() => void run(async () => {
                await write(path + "/" + encodeURIComponent(row.id) + "/approve", {});
                await load();
                const refreshed = await refreshStock();
                setMessage(refreshed ? "Stock reconciled." : "Stock reconciled. Refresh the workspace to update its stock balance.");
              })}>Reconcile stock to {obs.countedQuantity} {obs.unit}</button>
              : <p>Awaiting mentor or admin review</p>}
          </li>;
        })}</ul>}
      </>}
    </>}
    {message && <p role="status">{message}</p>}
  </details>;
}
