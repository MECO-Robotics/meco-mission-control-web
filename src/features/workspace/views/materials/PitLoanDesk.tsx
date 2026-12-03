import { useEffect, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { isApiErrorLike, requestApi } from "@/lib/auth/core/request";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { requestItem } from "@/lib/auth/records/common";
import { outstanding, type EquipmentOperation, type PitLoan } from "@/lib/pitLoans";
import type { MaterialRecord } from "@/types/recordsInventory";

interface Props {
  materials: MaterialRecord[];
  scope: string;
  onClose: () => void;
  onUnauthorized?: () => void;
  refresh?: () => Promise<unknown>;
}

export function PitLoanDesk({ materials, scope, onClose, onUnauthorized, refresh }: Props) {
  const storageKey = getLocalWorkspaceMode() ? null : "meco.pit-loan.pending." + scope;
  const [rows, setRows] = useState<PitLoan[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [pending, setPending] = useState<EquipmentOperation | null>(null);
  const [history, setHistory] = useState(false);
  const [action, setAction] = useState<"issue" | string | null>(null);
  const [materialId, setMaterialId] = useState("");
  const [team, setTeam] = useState("");
  const [count, setCount] = useState("1");
  const [donate, setDonate] = useState(false);
  const [due, setDue] = useState("");
  useEffect(() => {
    let current = true;
    setRows(null);
    setError("");
    try {
      const raw = storageKey && sessionStorage.getItem(storageKey);
      setPending(raw ? JSON.parse(raw) : null);
    } catch { setError("The browser could not restore the pending transaction."); }
    requestApi<{ items: PitLoan[] }>("/pit-loans", {}, onUnauthorized).then(data => {
      if (current) setRows(data.items);
    }).catch((cause: Error) => { if (current) setError(cause.message); });
    return () => { current = false; };
  }, [storageKey, onUnauthorized, version]);

  async function submit(operation: EquipmentOperation) {
    if (busy) return;
    setBusy(true);
    setError("");
    let saved: PitLoan;
    try {
      if (storageKey) {
        sessionStorage.setItem(storageKey, JSON.stringify(operation));
        setPending(operation);
      }
      const path = operation.kind === "return" ? "/pit-loans/" + encodeURIComponent(operation.loanId) + "/returns" : "/pit-loans";
      saved = await requestItem<PitLoan, typeof operation.body>(path, "POST", operation.body, onUnauthorized);
    } catch (cause) {
      if (storageKey && isApiErrorLike(cause) && [400, 404, 409].includes(cause.statusCode)) {
        sessionStorage.removeItem(storageKey);
        setPending(null);
      }
      setError(cause instanceof Error ? cause.message : "Transaction could not be confirmed.");
      setBusy(false);
      return;
    }
    setRows(current => [saved, ...(current ?? []).filter(row => row.id !== saved.id)]);
    setAction(null);
    try {
      if (storageKey) sessionStorage.removeItem(storageKey);
      setPending(null);
      await refresh?.();
    } catch { setError("Transaction recorded. Refresh the workspace for current stock counts."); }
    setBusy(false);
  }

  const materialName = (id: string) => materials.find(item => item.id === id)?.name ?? id;
  const selected = materials.find(item => item.id === materialId);
  const loan = rows?.find(row => row.id === action);
  const quantity = Number(count);
  const available = loan ? outstanding(loan) : selected?.onHandQuantity;
  const valid = Number.isInteger(quantity) && quantity >= 1 && quantity <= (available ?? 0) &&
    (loan || selected && Number.isInteger(Number(team)) && Number(team) >= 1 && Number(team) <= 999999);
  function begin(next: string) {
    setCount("1"); setTeam(""); setMaterialId(""); setDonate(false); setDue(""); setAction(next);
  }

  return <ModalDialog label="Pit loan desk" onClose={() => { if (!busy) onClose(); }}>
    <section className="modal-card modal-panel-surface">
      <div className="panel-header compact-header"><h2>Pit loan desk</h2><button type="button" className="icon-button" disabled={busy} onClick={onClose}>Close</button></div>
      {error && <p role="alert">{error}</p>}
      {rows === null ? <p>{error ? <button type="button" onClick={() => setVersion(n => n + 1)}>Retry loading loans</button> : "Loading loans…"}</p> : <>
        {pending && <div role="status">
          <p>Confirm the previous {pending.kind === "issue" ? "issue" : "return"} of {pending.body.quantity} before starting another transaction.</p>
          <button type="button" className="secondary-action" disabled={busy} onClick={() => void submit(pending)}>Confirm transaction</button>
        </div>}
        {!action && !pending && <button type="button" className="secondary-action" onClick={() => begin("issue")}>Issue inventory</button>}
        {action && !pending && <form className="modal-form" onSubmit={event => {
          event.preventDefault();
          if (!valid || busy) return;
          const operationId = createClientOperationId();
          if (loan) void submit({ kind: "return", loanId: loan.id, body: { operationId, quantity } });
          else void submit({ kind: "issue", body: { operationId, materialId, team: Number(team), quantity, disposition: donate ? "donation" : "loan", due: donate ? null : due || null } });
        }}>
          {loan ? <p className="modal-wide">Return {materialName(loan.materialId)} from team {loan.team}. Outstanding: {outstanding(loan)}.</p> : <>
            <label className="field">Inventory item<select aria-label="Inventory item" value={materialId} onChange={e => { setMaterialId(e.target.value); setDonate(false); }}>
              <option value="">Choose an item</option>{materials.map(item => <option key={item.id} value={item.id}>{item.name} ({item.onHandQuantity ?? "Unknown"} {item.unit})</option>)}
            </select></label>
            <label className="field">Receiving team number<input type="number" min="1" max="999999" value={team} onChange={e => setTeam(e.target.value)} required /></label>
            {selected && selected.category !== "tool" && <label className="checkbox-field"><input type="checkbox" checked={donate} onChange={e => setDonate(e.target.checked)} />Donate consumables</label>}
            {!donate && <label className="field">Return due (optional)<input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>}
          </>}
          <label className="field">Quantity<input type="number" required min="1" max={available ?? 0} step="1" value={count} onChange={e => setCount(e.target.value)} /></label>
          <div className="modal-actions modal-wide"><button className="secondary-action" type="button" onClick={() => setAction(null)}>Cancel</button>
            <button type="submit" className="primary-action" disabled={!valid || busy}>{loan ? "Record return" : donate ? "Record donation" : "Record loan"}</button></div>
        </form>}
        <label className="checkbox-field"><input type="checkbox" checked={history} onChange={e => setHistory(e.target.checked)} />Include closed loans and donations</label>
        {!rows.some(row => history || outstanding(row) > 0) && <p>{history ? "No inventory issued yet." : "No outstanding loans."}</p>}
        {rows.filter(row => history || outstanding(row) > 0).map(row => <details key={row.id}>
          <summary>{materialName(row.materialId)} · Team {row.team} · {row.disposition === "donation" ? "Donated" : outstanding(row) ? outstanding(row) + " outstanding" : "Returned"}{row.due ? " · Due " + row.due : ""}</summary>
          <p>Issued {row.quantity} · {new Date(row.issuedAt).toLocaleString()}</p>
          {row.returns.map(entry => <p key={entry.id}>Returned {entry.quantity} · {new Date(entry.at).toLocaleString()}</p>)}
          {!action && !pending && outstanding(row) > 0 && <button type="button" className="secondary-action" onClick={() => begin(row.id)}>Return items</button>}
        </details>)}
      </>}
    </section>
  </ModalDialog>;
}
