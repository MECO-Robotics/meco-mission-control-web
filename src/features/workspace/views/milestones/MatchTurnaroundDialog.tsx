import { scheduledAlliances, type Schedule } from "./scouting/qualifications";
import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";

type Action = "pass" | "fail" | "reassign" | "repair" | "verify" | "reject";
type History = { kind: Action; operationId: string; check: number; actorId: string; actorName: string; recordedAt: string; note?: string; assigneeId?: string; assigneeName?: string };
type Match = { operationId: string; match: string; checks: string[]; history: History[] };
type Inspection = { schedule?: Schedule; id: string; rounds: Match[] };
type Access = { item: Inspection; actorId: string | null; crew: { id: string; name: string }[] };

const actions: Record<Action, string> = {
  pass: "Pass check", fail: "Report defect", reassign: "Hand off repair", repair: "Record repair", verify: "Verify repair", reject: "Return for repair",
};
const states: Record<Action, string> = {
  pass: "Passed", fail: "Repair needed", reassign: "Repair needed", repair: "Independent recheck needed", verify: "Repair verified", reject: "Repair needed",
};
function signatureLabel(sign: History) {
  if (sign.kind === "repair") return "Repaired by " + sign.actorName + " · Awaiting another crew member’s recheck";
  return states[sign.kind] + " · " + sign.actorName + (sign.assigneeName ? " · Assigned to " + sign.assigneeName : "");
}
function nextActions(last: History | undefined, actorId: string): Action[] {
  if (!last) return ["pass", "fail"];
  if (last.kind === "pass" || last.kind === "verify") return ["fail"];
  if (last.kind === "repair") return last.actorId === actorId ? [] : ["verify", "reject"];
  return last.assigneeId === actorId ? ["repair", "reassign"] : ["reassign"];
}
function lastCheck(round: Match, index: number) {
  return round.history.findLast(row => row.check === index);
}

export function MatchTurnaroundDialog({ id, title, onClose, onUnauthorized }: {
  id: string; title: string; onClose: () => void; onUnauthorized: () => void;
}) {
  const path = "/milestones/" + encodeURIComponent(id) + "/turnaround";
  const unauthorized = useRef(onUnauthorized);
  useEffect(() => { unauthorized.current = onUnauthorized; }, [onUnauthorized]);
  const [access, setAccess] = useState<Access>();
  const [selected, setSelected] = useState("");
  const [jump, setJump] = useState<{ index: number }>();
  const checkRefs = useRef<(HTMLFieldSetElement | null)[]>([]);
  useEffect(() => {
    if (!jump) return;
    checkRefs.current[jump.index]?.focus();
    checkRefs.current[jump.index]?.scrollIntoView({ block: "center" });
  }, [jump]);
  const [starting, setStarting] = useState(false);
  const [matchName, setMatchName] = useState("");
  const [checks, setChecks] = useState("");
  const [editor, setEditor] = useState<{ check: number; action: Action } | null>(null);
  const [note, setNote] = useState("");
  const [assignee, setAssignee] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const retry = useRef({ signature: "", id: "" });
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError("");
    requestApi<Access>(path, {}, () => unauthorized.current()).then(result => {
      if (!active) return;
      setAccess(result);
    }).catch((cause: Error) => { if (active) setError(cause.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [path, reload]);
  const matches = access?.item.rounds ?? [];
  const current = matches.find(round => round.operationId === selected) ?? matches.at(-1);
  const pendingDefects = matches.flatMap(round => round.checks.flatMap((label, index) => {
    const sign = lastCheck(round, index);
    return sign && !["pass", "verify"].includes(sign.kind) ? [{ round, label, sign }] : [];
  }));
  const checked = current?.checks.filter((_, index) => {
    const kind = lastCheck(current, index)?.kind;
    return kind === "pass" || kind === "verify";
  }).length ?? 0;
  function clearEditor() { setEditor(null); setNote(""); setAssignee(""); }
  function leaveDraft() { return !(starting && (matchName.trim() || checks.trim()) || note.trim() || assignee) || window.confirm("Discard the unsaved inspection entry?"); }
  function close() { if (!busy && leaveDraft()) onClose(); }

  async function submit(command: object) {
    if (!access?.actorId || busy) return;
    const signature = JSON.stringify(command);
    if (retry.current.signature !== signature) retry.current = { signature, id: createClientOperationId() };
    const operationId = retry.current.id;
    setBusy(true); setError("");
    try {
      const item = await requestItem<Inspection, object>(path, "POST", { ...command, operationId }, onUnauthorized);
      setAccess({ ...access, item });
      if (starting) setSelected(operationId);
      setStarting(false); setChecks(""); setMatchName(""); clearEditor();
      retry.current = { signature: "", id: "" };
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record the inspection.");
    } finally { setBusy(false); }
  }
  const checkNames = checks.split("\n").map(value => value.trim()).filter(Boolean);
  const validTemplate = checkNames.length > 0 && checkNames.length <= 40 && checkNames.every(value => value.length <= 120) &&
    new Set(checkNames.map(value => value.toLowerCase())).size === checkNames.length;
  return <ModalDialog label="Match turnaround" onClose={close}>
    <section className="modal-card modal-panel-surface">
      <div className="panel-header compact-header"><div><h2>Match turnaround</h2><p>{title}</p></div><button className="icon-button" type="button" onClick={close} disabled={busy}>Close</button></div>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Updating inspection…</p>}
      {access && !access.actorId && <p>Sign in with an active season roster account to sign pit checks.</p>}
      {pendingDefects.length > 0 && <details open><summary>Open defects across matches ({pendingDefects.length})</summary><ul>
        {pendingDefects.map(({ round, label, sign }) => <li key={sign.operationId}>
          <button type="button" className="ghost-button" disabled={busy} onClick={() => { if (leaveDraft()) { setStarting(false); clearEditor(); setSelected(round.operationId); setJump({ index: sign.check }); } }}>{round.match} · {label}</button>
          {" · "}{signatureLabel(sign)}
          {sign.note && <div>{sign.note}</div>}
        </li>)}
      </ul></details>}
      <fieldset disabled={busy} className="modal-form">
        {!starting && matches.length > 0 && <label className="field">Match<select value={current?.operationId} onChange={e => {
          if (leaveDraft()) { setSelected(e.target.value); clearEditor(); }
        }}>{matches.map(round => <option key={round.operationId} value={round.operationId}>{round.match}</option>)}</select></label>}
        {!starting && current && <p role="status">{current.match} · {checked} of {current.checks.length} checks passed
          {checked === current.checks.length && (pendingDefects.length ? " · Earlier defects still open" : " · No open defects")}
        </p>}
        {!starting && access?.actorId && <button type="button" className="secondary-action" onClick={() => {
          if (leaveDraft()) { clearEditor(); setChecks(current?.checks.join("\n") ?? ""); setStarting(true); }
        }}>Start match inspection</button>}
        {starting && <>
          {access?.item.schedule?.matches.length ? <label className="field">Fill from shared schedule
            <select value="" onChange={event => setMatchName(event.target.value)}>
              <option value="" disabled>Choose a match…</option>
              {[...new Set(scheduledAlliances(access.item.schedule).map(row => row.match))].map(name =>
                <option key={name}>{name}</option>)}
            </select>
          </label> : null}
          <label className="field">Match label<input maxLength={120} placeholder="Qualification 12" value={matchName} onChange={e => setMatchName(e.target.value)} /></label>
          <label className="field modal-wide">Robot checks, one per line<textarea value={checks} onChange={e => setChecks(e.target.value)} /></label>
          {checkNames.length > 0 && !validTemplate && <p>Use up to 40 distinct checks of up to 120 characters each.</p>}
          <button className="primary-action" type="button" disabled={!matchName.trim() || !validTemplate} onClick={() => submit({ kind: "start", match: matchName.trim(), checks: checkNames })}>Open fresh checks</button>
          <button className="secondary-action" type="button" onClick={() => { if (leaveDraft()) { setStarting(false); setChecks(""); setMatchName(""); } }}>Cancel</button>
        </>}
        {!starting && current && current.checks.map((label, index) => {
          const last = lastCheck(current, index);
          const history = current.history.filter(sign => sign.check === index);
          const editing = editor?.check === index ? editor.action : null;
          const existingDefect = pendingDefects.find(defect => defect.round.operationId !== current.operationId && defect.label.toLowerCase() === label.toLowerCase());
          const needsOwner = editing === "fail" || editing === "reassign" || editing === "reject";
          return <fieldset className="field modal-wide" key={current.operationId + ":" + index} tabIndex={-1} ref={node => { checkRefs.current[index] = node; }}>
            <legend>{label}</legend>
            <p>{last ? signatureLabel(last) : "Unchecked"}</p>
            {last?.note && <p>{last.note}</p>}
            {!last && existingDefect && <p>Resolve the open defect in {existingDefect.round.match} before signing a pass.</p>}
            {access?.actorId && !editing && <div className="modal-actions">
              {nextActions(last, access.actorId).map(action => <button className="secondary-action" type="button" key={action} disabled={action === "pass" && Boolean(existingDefect)} onClick={() => {
                if (!leaveDraft()) return;
                clearEditor(); setEditor({ check: index, action });
              }}>{actions[action]}</button>)}
            </div>}
            {editing && <>
              {needsOwner && <label className="field">Repair owner<select value={assignee} onChange={e => setAssignee(e.target.value)}>
                <option value="">Select crew member</option>{access?.crew.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select></label>}
              {editing !== "pass" && <label className="field">{editing === "repair" ? "Work performed" : "Observation or handoff note"}<textarea maxLength={600} value={note} onChange={e => setNote(e.target.value)} /></label>}
              <button type="button" className="primary-action" disabled={(needsOwner && !assignee) || (editing !== "pass" && !note.trim())} onClick={() => submit({
                kind: editing, matchId: current.operationId, check: index, previousId: last?.operationId ?? null,
                ...(editing !== "pass" ? { note: note.trim() } : {}), ...(needsOwner ? { assigneeId: assignee } : {}),
              })}>Sign: {actions[editing]}</button>
              <button type="button" className="secondary-action" onClick={() => { if (leaveDraft()) clearEditor(); }}>Cancel entry</button>
            </>}
            {history.length > 0 && <details><summary>Signatures ({history.length})</summary><ul>{history.map(sign => <li key={sign.operationId}>
              {states[sign.kind]} · {sign.actorName} · {new Date(sign.recordedAt).toLocaleString()}{sign.assigneeName && " · Assigned to " + sign.assigneeName}{sign.note && " · " + sign.note}
            </li>)}</ul></details>}
          </fieldset>;
        })}
        <button type="button" className="secondary-action" onClick={() => { if (leaveDraft()) { clearEditor(); setStarting(false); setReload(n => n + 1); } }}>Refresh inspections</button>
      </fieldset>
    </section>
  </ModalDialog>;
}
