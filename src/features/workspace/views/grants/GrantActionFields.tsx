import { outreachTotalsLabel } from "@/lib/outreachEvidence";
import { workspaceUtcDay } from "@/lib/dateUtils";
import { useState } from "react";
import { newLocalId } from "@/lib/localWorkspace/commandValues";
import type { Grant, GrantCommand, GrantDesk } from "./grantDesk";

export function readGrantCommand(data: FormData, kind: GrantCommand["kind"]): GrantCommand {
  const field = (name: string) => String(data.get(name) ?? "").trim();
  const cents = (name: string) => Math.round(Number(field(name)) * 100);
  switch (kind) {
    case "open": return { kind, title: field("title"), funder: field("funder"), deadline: field("deadline"), leadId: field("leadId"), requestedCents: cents("requested") };
    case "screen": return { kind, eligible: field("eligibility") === "eligible", criteria: field("criteria") };
    case "submit": return { kind, packetId: field("packetId"), submitted: field("submitted"), reference: field("reference") };
    case "decision": {
      const outcome = field("outcome") === "awarded" ? "awarded" : "declined";
      const reports = data.getAll("reportId").map(String).map(id => ({ id, title: field(id + "-title"), due: field(id + "-due"), leadId: field(id + "-lead") }));
      return { kind, outcome, awardedCents: outcome === "awarded" ? cents("award") : 0, reference: field("reference"), reports };
    }
    case "report": return { kind, reportId: field("obligation"), reference: field("reference"), submitted: field("submitted") };
  }
}

export function GrantActionFields({ kind, desk, grant }: { kind: GrantCommand["kind"]; desk: GrantDesk; grant?: Grant }) {
  const [awarded, setAwarded] = useState(true);
  const [rows, setRows] = useState<string[]>([]);
  const members = desk.members.map(person => <option key={person.id} value={person.id}>{person.name}</option>);
  const decision = grant?.entries.map(entry => entry.command).find(c => c.kind === "decision");
  const reports = decision?.reports.filter(r => (!grant?.entries.some(({ command }) => command.kind === "report" && command.reportId === r.id) && (desk.canDecide || desk.actor === r.leadId))) ?? [];
  if (kind === "open") return <>
    <label className="field">Funder<input name="funder" required maxLength={160} /></label>
    <label className="field">Application title<input name="title" required maxLength={160} /></label>
    <label className="field">Amount requested (USD)<input name="requested" type="number" min=".01" max="100000000" step=".01" required /></label>
    <label className="field">Application deadline<input name="deadline" type="date" required /></label>
    <label className="field">Application lead<select name="leadId" defaultValue="" required><option value="">Choose a member</option>{members}</select></label>
    <button className="primary-action">Create application</button>
  </>;
  if (kind === "screen") return <>
    <label className="field">Eligibility<select name="eligibility" defaultValue="" required><option value="">Choose a result</option>
      <option value="eligible">Eligible to apply</option><option value="closed">Ineligible · close application</option></select></label>
    <label className="field">Funder criteria and evidence checked<textarea name="criteria" required maxLength={600} /></label>
    <button className="primary-action">Record eligibility check</button>
  </>;
  if (kind === "decision") return <>
    <label className="field">Funding decision<select name="outcome" value={awarded ? "awarded" : "declined"} onChange={e => setAwarded(e.target.value === "awarded")}>
      <option value="awarded">Awarded</option><option value="declined">Declined</option></select></label>
    <label className="field">Decision notice or reference<input name="reference" maxLength={600} required /></label>
    {awarded && <>
      <label className="field">Amount awarded (USD)<input name="award" type="number" min=".01" max="100000000" step=".01" required /></label>
      {rows.map(id => <fieldset className="modal-wide" key={id}><legend>Required report</legend><input name="reportId" type="hidden" value={id} />
        <label className="field">Report title<input name={id + "-title"} maxLength={160} required /></label>
        <label className="field">Due date<input name={id + "-due"} type="date" required /></label>
        <label className="field">Report lead<select name={id + "-lead"} defaultValue="" required><option value="">Choose a member</option>{members}</select></label>
        <button type="button" className="secondary-action" onClick={() => setRows(rows.filter(row => row !== id))}>Remove report</button></fieldset>)}
      <button type="button" className="secondary-action" disabled={rows.length >= 30} onClick={() => setRows([...rows, newLocalId()])}>Add required report</button>
    </>}
    <button className="primary-action">Record funding decision</button>
  </>;
  return <>
    {kind === "submit" ? <label className="field modal-wide">Frozen outreach evidence<select required name="packetId" defaultValue="">
      <option value="">Choose a snapshot</option>{desk.packets.map(p => <option value={p.id} key={p.id}>{p.title} · {p.from} to {p.through} · {p.activities} activities · {outreachTotalsLabel(p)}</option>)}</select>
      {!desk.packets.length && <span>Freeze an outreach snapshot in this team's season to attach it here.</span>}</label> :
      <label className="field">Outstanding report<select required name="obligation" defaultValue=""><option value="">Choose a report</option>{reports.map(r => <option key={r.id} value={r.id}>{r.title} · due {r.due}</option>)}</select></label>}
    <label className="field">Submission date<input type="date" name="submitted" max={workspaceUtcDay()} required /></label>
    <label className="field">Submission receipt or reference<input name="reference" maxLength={600} required /></label>
    <button className="primary-action">{kind === "submit" ? "Record application submission" : "Record report submission"}</button>
  </>;
}
