import { workspaceUtcDay } from "@/lib/dateUtils";
import { useRef, useState } from "react";
import { newLocalId } from "@/lib/localWorkspace/commandValues";
import { actionLabels, type SponsorAgreement, type SponsorCommand, type SponsorDesk } from "./sponsorDesk";

type Props = { desk: SponsorDesk; projectId: string; record?: SponsorAgreement; commitmentId?: string; action: SponsorCommand["kind"]; busy: boolean;
  onChange: () => void; onSave: (command: SponsorCommand) => void; onCancel: () => void };

export function SponsorActionForm({ desk, projectId, record, commitmentId, action, busy, onChange, onSave, onCancel }: Props) {
  const [destination, setDestination] = useState(projectId);
  const id = useRef("");
  const members = desk.targets.find(p => p.id === destination)?.leads ?? [];
  const pending = record?.commitments.filter(c => !c.completed) ?? [];
  function submit(form: HTMLFormElement) {
    const values = new FormData(form);
    const field = (name: string) => String(values.get(name) ?? "").trim();
    if (!id.current) id.current = newLocalId();
    switch (action) {
      case "open": return onSave({ kind: action, sponsor: field("sponsor"), agreement: field("agreement"), renewal: field("renewal"), leadId: field("lead") });
      case "promise": return onSave({ kind: action, commitment: { id: id.current, title: field("title"), due: field("due"), party: field("party") === "team" ? "team" : "sponsor" } });
      case "complete": return onSave({ kind: action, id: field("commitment"), completed: field("date"), evidence: field("note") });
      case "handoff": return onSave({ kind: action, leadId: field("lead"), note: field("note") });
      case "withdraw":
      case "accept": return onSave({ kind: action, note: field("note") });
      case "renew": return onSave({ kind: action, projectId: destination, nextId: id.current, agreement: field("agreement"), renewal: field("renewal"), leadId: field("lead") });
    }
  }
  return <form onChange={onChange} onSubmit={e => { e.preventDefault(); submit(e.currentTarget); }}><fieldset disabled={busy} className="modal-form">
    <legend>{actionLabels[action]}</legend>
    {action === "open" && <label className="field">Sponsor organization<input name="sponsor" required maxLength={160} /></label>}
    {(action === "open" || action === "renew") && <>
      {action === "renew" && <label className="field">Renewal project<select value={destination} onChange={e => setDestination(e.target.value)}>
        {desk.targets.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      <label className="field">Agreement or term<input name="agreement" required maxLength={160} /></label>
      <label className="field">Renewal date<input name="renewal" type="date" required /></label>
    </>}
    {(action === "open" || action === "handoff" || action === "renew") && <label className="field">Responsible lead<select name="lead" key={destination} required defaultValue="">
      <option value="">Choose a team member</option>{members.filter(m => action !== "handoff" || m.id !== record?.owner.id).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
    </select></label>}
    {action === "promise" && <>
      <label className="field">Who promised this?<select name="party"><option value="team">Our team</option><option value="sponsor">Sponsor</option></select></label>
      <label className="field">Promised benefit or contribution<input name="title" required maxLength={160} /></label>
      <label className="field">Due date<input name="due" type="date" required /></label>
    </>}
    {action === "complete" && <>
      <label className="field">Outstanding commitment<select name="commitment" required defaultValue={commitmentId ?? (pending.length === 1 ? pending[0].id : "")}><option value="">Select a commitment</option>
        {pending.map(c => <option value={c.id} key={c.id}>{c.title} · {c.party} · due {c.due}</option>)}</select></label>
      <label className="field">Fulfilled on<input name="date" required type="date" max={workspaceUtcDay()} /></label>
    </>}
    {(action === "complete" || action === "handoff" || action === "accept" || action === "withdraw") && <label className="field">
      {action === "complete" ? "Completion evidence or reference" : "Handoff note"}<textarea name="note" required maxLength={600} /></label>}
    {action === "renew" && <div className="modal-wide"><strong>Outstanding commitments carried forward ({pending.length})</strong>
      <ul>{pending.map(c => <li key={c.id}>{c.title} · {c.party} · due {c.due}</li>)}</ul></div>}
    <button className="primary-action">Sign and save</button><button className="secondary-action" type="button" onClick={onCancel}>Cancel</button>
  </fieldset></form>;
}
