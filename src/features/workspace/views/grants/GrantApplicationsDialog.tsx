import { outreachTotalsLabel } from "@/lib/outreachEvidence";
import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { newLocalId } from "@/lib/localWorkspace/commandValues";
import { GrantActionFields, readGrantCommand } from "./GrantActionFields";
import { currency, type GrantCommand, type GrantDesk } from "./grantDesk";

type Props = { projectId: string; onClose: () => void; onUnauthorized: () => void };

function summarize(command: GrantCommand, desk: GrantDesk) {
  const member = (id: string) => desk.members.find(m => m.id === id)?.name ?? id;
  switch (command.kind) {
    case "open": return command.funder + " · " + command.title + " · " + currency(command.requestedCents) + " requested · due " + command.deadline + " · " + member(command.leadId);
    case "screen": return (command.eligible ? "Eligible to apply" : "Closed as ineligible") + " · " + command.criteria;
    case "submit": return "Submitted " + command.submitted + " · " + command.reference + " · " + (desk.packets.find(p => p.id === command.packetId)?.title ?? command.packetId);
    case "decision": return (command.outcome === "awarded" ? "Awarded " + currency(command.awardedCents) : "Declined") + " · " + command.reference;
    case "report": return "Report submitted " + command.submitted + " · " + command.reference;
  }
}

export function GrantApplicationsDialog({ projectId, onClose, onUnauthorized }: Props) {
  const local = Boolean(getLocalWorkspaceMode());
  const path = "/grants/" + encodeURIComponent(projectId);
  const [desk, setDesk] = useState<GrantDesk>();
  const [{ selected, reportId }, setSelection] = useState({ selected: "", reportId: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [dirty, setDirty] = useState(false);
  const expire = useRef(onUnauthorized);
  const request = useRef({ key: "", operationId: "", id: "" });
  useEffect(() => { expire.current = onUnauthorized; }, [onUnauthorized]);
  useEffect(() => {
    if (local) return;
    let current = true;
    requestApi<{ item: GrantDesk }>(path, {}, () => expire.current()).then(({ item }) => {
      if (current) setDesk(item);
    }).catch((cause: Error) => { if (current) setError(cause.message); });
    return () => { current = false; };
  }, [path, reload, local]);
  const grant = desk?.grants.find(g => g.id === selected);
  const commands = grant?.entries.map(entry => entry.command) ?? [];
  const decision = commands.find(command => command.kind === "decision");
  const pending = desk?.grants.flatMap(application => {
    const history = application.entries.map(entry => entry.command);
    const start = history.find(c => c.kind === "open");
    const award = history.find(c => c.kind === "decision");
    if (!start || !award) return [];
    return award.reports.filter(report => !history.some(c => c.kind === "report" && c.reportId === report.id))
      .map(report => ({ grantId: application.id, start, report, canSubmit: desk.canDecide || desk.actor === report.leadId }));
  }).sort((a, b) => a.report.due.localeCompare(b.report.due)) ?? [];
  const outstanding = pending.filter(row => row.grantId === selected);
  const reports = outstanding.filter(row => row.canSubmit).map(row => row.report);
  const opening = commands.find(command => command.kind === "open");
  const screen = commands.find(command => command.kind === "screen");
  const action = !grant ? "open" : !screen ? "screen" : !commands.some(c => c.kind === "submit") ? "submit" : !decision ? "decision" : "report";
  const canLead = opening?.leadId === desk?.actor || desk?.canDecide;
  const editable = action === "open" || (action === "screen" && canLead) || (action === "submit" && screen?.eligible && canLead)
    || (action === "decision" && desk?.canDecide) || (action === "report" && reports.length > 0);
  const mayDiscard = () => !busy && (!dirty || window.confirm("Discard unsaved grant changes?"));

  function select(selected: string, reportId = "") {
    if (!mayDiscard()) return;
    setSelection({ selected, reportId });
    setDirty(false);
    setError("");
  }

  async function save(data: FormData) {
    if (busy || !desk) return;
    const command = readGrantCommand(data, action);
    const revision = commands.length;
    const key = JSON.stringify([selected, revision, command]);
    if (request.current.key !== key) request.current = { key, id: grant?.id ?? newLocalId(), operationId: newLocalId() };
    const { id, operationId } = request.current;
    setBusy(true); setError("");
    try {
      setDesk(await requestItem<GrantDesk, object>(path, "POST", { id, operationId, revision, command }, onUnauthorized));
      setSelection({ selected: id, reportId: "" }); setDirty(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Saving the grant action failed."); }
    finally { setBusy(false); }
  }
  const close = () => { if (mayDiscard()) onClose(); };
  return <ModalDialog label="Grant applications" onClose={close}><section className="modal-card modal-panel-surface">
    <div className="panel-header compact-header"><h2>Grant applications</h2><button type="button" onClick={close} className="icon-button">Close</button></div>
    {local && <p>Sign in to record grant applications with your team.</p>}
    {error && <p role="alert">{error} <button className="secondary-action" type="button" disabled={busy} onClick={() => {
      if (!mayDiscard()) return;
      setError(""); setDirty(false); setSelection({ selected, reportId: "" }); setDesk(undefined); setReload(n => n + 1);
    }}>Refresh grant records</button></p>}
    {desk && <>
      <label className="field">Application<select disabled={busy} value={selected} onChange={e => select(e.target.value)}><option value="">New application</option>{desk.grants.map(g => {
        const opening = g.entries[0].command;
        return opening.kind === "open" && <option key={g.id} value={g.id}>{opening.funder} · {opening.title}</option>;
      })}</select></label>
      {!selected && pending.length > 0 && <>
        <h3>Outstanding reports ({pending.length})</h3>
        <ul>{pending.map(({ grantId, start, report, canSubmit }) => (
          <li key={JSON.stringify([grantId, report.id])}>
            <strong>{report.due} · {start.funder} · {start.title}</strong>
            <div>{report.title} · {desk.members.find(member => member.id === report.leadId)?.name ?? report.leadId}</div>
            <button type="button" className="secondary-action" disabled={busy}
              onClick={() => select(grantId, canSubmit ? report.id : "")}>{canSubmit ? "Record submission" : "View application"}</button>
          </li>
        ))}</ul>
      </>}
      {grant && <ol>{grant.entries.map(({ operationId, command, at, actorName, packet }) => <li key={operationId}>
        {command.kind === "submit" && packet ? "Submitted " + command.submitted + " · " + command.reference + " · " + packet.title + " · " + packet.from + " through " + packet.through + " · " + outreachTotalsLabel(packet) : summarize(command, desk)} · {actorName} · {new Date(at).toLocaleString()}
        {command.kind === "decision" && command.reports.length > 0 && <ul>{command.reports.map(r => <li key={r.id}>
          {r.title} · due {r.due} · {desk.members.find(m => m.id === r.leadId)?.name ?? r.leadId} · {outstanding.some(o => o.report.id === r.id) ? "Outstanding" : "Submitted"}
        </li>)}</ul>}
        {command.kind === "report" && <span> · {decision?.reports.find(r => r.id === command.reportId)?.title}</span>}
      </li>)}</ol>}
      {editable && <form key={JSON.stringify([selected, commands.length, reload])} onChange={() => setDirty(true)} onSubmit={e => { e.preventDefault(); void save(new FormData(e.currentTarget)); }}>
        <fieldset className="modal-form" disabled={busy}><legend>{action === "open" ? "Application details" : "Next action"}</legend><GrantActionFields kind={action} desk={desk} reports={reports} reportId={reportId} /></fieldset>
      </form>}
      {!editable && (action === "screen" || action === "submit" && screen?.eligible) && <p>The application lead or a mentor must sign the next action.</p>}
      {!editable && action === "decision" && <p>A mentor or admin must record the funding decision.</p>}
    </>}
  </section></ModalDialog>;
}
