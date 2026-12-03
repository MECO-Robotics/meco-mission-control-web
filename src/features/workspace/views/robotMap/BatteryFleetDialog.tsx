import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestApi } from "@/lib/auth/core/request";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";

const names = { register: "Register pack", checkout: "Check out", return: "Return pack", charging: "Start charging", charged: "Mark charged", hold: "Place hold", clear: "Clear hold", observe: "Record observation" };
type Kind = keyof typeof names;
type Entry = { eventTitle?: string; actorName: string; recordedAt: string; command: { kind: Kind; operationId: string; robot?: string; note?: string; voltage?: number } };
type Pack = { id: string; label: string; charge: string; robot: string | null; hold: string | null; history: Entry[] };
type Fleet = { events: { id: string; title: string; active: boolean }[]; packs: Pack[]; canWrite: boolean; canClear: boolean };

function status(pack: Pack) {
  const charge = pack.charge === "charged" ? "Charged" : pack.charge === "charging" ? "Charging" : "Charge unconfirmed";
  return [pack.hold && "On hold", pack.robot && "With " + pack.robot, charge].filter(Boolean).join(" · ");
}
function available(pack: Pack, canClear: boolean): Kind[] {
  const actions: Kind[] = [];
  if (pack.robot) actions.push("return");
  else {
    if (!pack.hold && pack.charge === "charged") actions.push("checkout");
    if (pack.charge !== "charging") actions.push("charging");
    if (pack.charge !== "charged") actions.push("charged");
  }
  if (!pack.hold) actions.push("hold");
  else if (canClear) actions.push("clear");
  actions.push("observe");
  return actions;
}

export function BatteryFleetDialog({ projectId, onClose, onUnauthorized }: { projectId: string; onClose: () => void; onUnauthorized: () => void }) {
  const path = "/battery-fleet/" + encodeURIComponent(projectId);
  const [fleet, setFleet] = useState<Fleet>();
  const [selected, setSelected] = useState("");
  const [editor, setEditor] = useState<Kind>();
  const [value, setValue] = useState("");
  const [eventId, setEventId] = useState("");
  const [voltage, setVoltage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const retry = useRef({ payload: "", operationId: "" });
  const saving = useRef(false);
  const unauthorized = useRef(onUnauthorized);
  useEffect(() => { unauthorized.current = onUnauthorized; }, [onUnauthorized]);
  const local = Boolean(getLocalWorkspaceMode());
  useEffect(() => {
    if (local) return;
    let live = true;
    setBusy(true);
    setFleet(undefined);
    requestApi<Fleet>(path, {}, () => unauthorized.current()).then(result => {
      if (live) { setFleet(result); setError(""); }
    }).catch((err: Error) => { if (live) setError(err.message); }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [path, revision, local]);
  const pack = fleet?.packs.find(item => item.id === selected);
  function edit(kind?: Kind) {
    const active = fleet?.events.filter(event => event.active) ?? [];
    setEventId(kind === "checkout" && active.length === 1 ? active[0].id : "");
    setEditor(kind); setValue(""); setVoltage("");
  }
  function close() {
    if (!busy && (!(value || voltage) || window.confirm("Discard the unsaved battery entry?"))) onClose();
  }
  async function save(kind: Kind) {
    if (saving.current || !fleet?.canWrite) return;
    const body: Record<string, unknown> = { kind };
    if (kind === "register") body.label = value.trim();
    else {
      if (!pack) return;
      body.packId = pack.id;
      body.previousId = pack.history.at(-1)?.command.operationId;
      if (kind === "checkout") { body.robot = value.trim(); if (eventId) body.eventId = eventId; }
      if (["hold", "clear", "observe"].includes(kind)) body.note = value.trim();
      if (kind === "observe" && voltage) body.voltage = Number(voltage);
    }
    const payload = JSON.stringify(body);
    if (retry.current.payload !== payload) retry.current = { payload, operationId: createClientOperationId() };
    const operationId = retry.current.operationId;
    saving.current = true;
    setBusy(true); setError("");
    try {
      await requestApi(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, operationId }) }, () => unauthorized.current());
      if (kind === "register") setSelected(operationId);
      edit(); retry.current = { payload: "", operationId: "" };
      setRevision(current => current + 1);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save the battery entry."); setBusy(false); }
    finally { saving.current = false; }
  }
  return <ModalDialog label="Battery fleet" onClose={close}>
    <section className="modal-card modal-panel-surface">
    <div className="panel-header compact-header"><h2>Battery fleet</h2><button type="button" className="ghost-button" onClick={close}>Close</button></div>
    {local && <p>Sign in to your team workspace to track its physical battery packs.</p>}
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Updating fleet…</p>}
    {!local && <button type="button" className="ghost-button" disabled={busy} onClick={() => { edit(); setRevision(current => current + 1); }}>Refresh fleet</button>}
    {fleet && <fieldset disabled={busy} className="task-details-section-grid">
      <label className="field">Pack<select aria-label="Pack" value={selected} onChange={event => { setSelected(event.target.value); edit(); }}>
        <option value="">Select a pack</option>
        {fleet.packs.map(item => <option value={item.id} key={item.id}>{item.label} · {status(item)}</option>)}
      </select></label>
      {fleet.canWrite && <button type="button" className="secondary-action" onClick={() => edit("register")}>Register pack</button>}
      {pack && editor !== "register" && <>
        <p>{status(pack)}{pack.hold && " · " + pack.hold}</p>
        {fleet.canWrite && !editor && <div className="form-actions">{available(pack, fleet.canClear).map(kind =>
          <button key={kind} type="button" className="secondary-action" onClick={() => ["return", "charged", "charging"].includes(kind) ? void save(kind) : edit(kind)}>{names[kind]}</button>)}</div>}
        <details><summary>Pack history ({pack.history.length})</summary><ol>{pack.history.slice().reverse().map(({ actorName, recordedAt, command, eventTitle }) =>
          <li key={command.operationId}>{names[command.kind]} · {actorName} · {new Date(recordedAt).toLocaleString()}{command.robot && " · " + command.robot}{eventTitle && " · " + eventTitle}{command.note && " · " + command.note}{command.voltage != null && " · " + command.voltage + " V"}</li>)}</ol></details>
      </>}
      {editor && <form onSubmit={event => { event.preventDefault(); void save(editor); }}>
        <label className="field">{editor === "register" ? "Physical pack label" : editor === "checkout" ? "Robot receiving pack" : editor === "observe" ? "Observation" : "Reason"}<input required maxLength={editor === "register" || editor === "checkout" ? 80 : 500} value={value} onChange={event => setValue(event.target.value)} /></label>
        {editor === "checkout" && fleet.events.length > 0 && <label className="field">Event (optional)<select value={eventId} onChange={event => setEventId(event.target.value)}><option value="">No event</option>{fleet.events.map(event => <option key={event.id} value={event.id}>{event.title}</option>)}</select></label>}
        {editor === "observe" && <label className="field">Measured volts (optional)<input type="number" min="0" step="any" value={voltage} onChange={event => setVoltage(event.target.value)} /></label>}
        <button type="submit" className="secondary-action" disabled={!value.trim()}>Save {editor === "register" ? "pack" : "entry"}</button>
        <button type="button" className="ghost-button" onClick={() => edit()}>Cancel</button>
      </form>}
    </fieldset>}
    </section>
  </ModalDialog>;
}
