import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";
import { newLocalId } from "@/lib/localWorkspace/commandValues";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { SponsorActionForm } from "./SponsorActionForm";
import { actionLabels, type SponsorAgreement, type SponsorCommand, type SponsorDesk } from "./sponsorDesk";

type Props = { projectId: string; onClose: () => void; onUnauthorized: () => void };
export function SponsorAgreementsDialog({projectId, onClose, onUnauthorized}: Props) {
  const path = "/sponsors/" + encodeURIComponent(projectId);
  const local = Boolean(getLocalWorkspaceMode());
  const [desk,setDesk] = useState<SponsorDesk>();
  const [selection,setSelection] = useState("");
  const [editor,setEditor] = useState<{ action: SponsorCommand["kind"]; commitmentId?: string }>();
  const action = editor?.action;
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [dirty,setDirty] = useState(false);
  const [reload,setReload] = useState(0);
  const retry = useRef({ key: "", id: "", operationId: "" });
  const auth = useRef(onUnauthorized);
  useEffect(() => { auth.current = onUnauthorized; },[onUnauthorized]);
  useEffect(() => {
    if (local) return;
    let current = true;
    requestApi<{item: SponsorDesk}>(path,{},() => auth.current()).then(({item}) => {
      if (current) setDesk(item);
    }).catch((e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  },[path,reload,local]);
  const record = desk?.records.find(row => row.id === selection);
  const mayDiscard = () => !busy && (!dirty || window.confirm("Discard unsaved sponsor agreement changes?"));
  const cancel = () => { if (mayDiscard()) { setEditor(undefined); setDirty(false); } };
  const close = () => { if (mayDiscard()) onClose(); };
  async function sign(command: SponsorCommand) {
    if (busy) return;
    const revision = record?.history.length ?? 0;
    const key = JSON.stringify([selection,revision,command]);
    if (key !== retry.current.key) retry.current = { key, id: record?.id ?? newLocalId(), operationId: newLocalId() };
    const {id,operationId} = retry.current;
    setError(""); setBusy(true);
    try {
      const result = await requestItem<SponsorDesk, object>(path,"POST",{id,revision,operationId,command},onUnauthorized);
      retry.current = { key: "", id: "", operationId: "" };
      setDesk(result); setEditor(undefined); setDirty(false);
      setSelection(command.kind === "renew" && command.projectId === projectId ? command.nextId : id);
    } catch(cause) { setError(cause instanceof Error ? cause.message : "Signing the agreement failed."); }
    finally { setBusy(false); }
  }
  const renewal = record?.history.map(e=>e.command).find(c=>c.kind==="renew");
  const manages = (agreement: SponsorAgreement) => desk?.mentor || agreement.owner.id === desk?.actor;
  const outstanding = !selection && !action && desk ? desk.records.flatMap(agreement =>
    agreement.renewed ? [] : agreement.commitments.filter(c => !c.completed).map(commitment => ({ agreement, commitment }))
  ).sort((a,b) => a.commitment.due.localeCompare(b.commitment.due)) : [];
  const actions: SponsorCommand["kind"][] = [];
  if (record && !record.renewed) {
    if (manages(record)) {
      actions.push("promise","handoff");
      if (record.commitments.some(c => !c.completed)) actions.push("complete");
      actions.push(record.incoming ? "withdraw" : "renew");
    }
    if (record.incoming?.id === desk?.actor) actions.push("accept");
  }
  return <ModalDialog label="Sponsor agreements" onClose={close}><section className="modal-card modal-panel-surface">
    <div className="panel-header compact-header"><h2>Sponsor agreements</h2><button type="button" className="icon-button" onClick={close}>Close</button></div>
    {local && <p>Sign in to manage sponsor agreements with your team.</p>}
    {error && <p role="alert">{error} <button className="secondary-action" disabled={busy} onClick={() => {
      if (!mayDiscard()) return;
      setEditor(undefined); setDirty(false); setError(""); setDesk(undefined); setReload(n=>n+1);
    }}>Refresh agreements</button></p>}
    {desk && <>
      <label className="field">Agreement<select disabled={busy} value={selection} onChange={e=>{
        if (mayDiscard()) { setSelection(e.target.value); setEditor(undefined); setDirty(false); }
      }}><option value="">All agreements</option>{desk.records.map(r=><option value={r.id} key={r.id}>{r.period.sponsor} · {r.period.agreement}{r.renewed ? " · Renewed" : ""}</option>)}</select></label>
      {!action && <button type="button" className="secondary-action" onClick={()=>{ setSelection(""); setEditor({ action: "open" }); }}>Open agreement</button>}
      {!!outstanding.length && <>
        <h3>Outstanding commitments ({outstanding.length})</h3>
        <ul>{outstanding.map(({ agreement, commitment }) =>
          <li key={JSON.stringify([agreement.id, commitment.id])}>
            <strong>{commitment.due} · {agreement.period.sponsor} · {agreement.period.agreement}</strong>
            <div>{commitment.title} · {commitment.party} · lead {agreement.owner.name}</div>
            <button type="button" className="secondary-action" onClick={() => {
              setSelection(agreement.id);
              if (manages(agreement)) setEditor({ action: "complete", commitmentId: commitment.id });
            }}>{manages(agreement) ? actionLabels.complete : "View agreement"}</button>
          </li>)}</ul>
      </>}
      {record && <>
        <p>{record.period.sponsor} · {record.period.agreement} · renewal {record.period.renewal} · lead {record.owner.name}</p>
        {record.incoming && <p>Handoff awaiting {record.incoming.name}</p>}
        {renewal && <p>Renewed into {renewal.agreement} · next renewal {renewal.renewal}</p>}
        <SponsorHistory record={record} />
        {record.predecessor && <details><summary>Previous term · {record.predecessor.period.agreement}</summary>
          <SponsorHistory record={record.predecessor} />
        </details>}
        {!action && actions.map(value=><button type="button" className="secondary-action" key={value} onClick={()=>setEditor({ action: value })}>{actionLabels[value]}</button>)}
      </>}
      {action && <SponsorActionForm key={selection+action} desk={desk} projectId={projectId} record={record} commitmentId={editor?.commitmentId} action={action} busy={busy} onChange={()=>setDirty(true)} onCancel={cancel} onSave={command=>void sign(command)} />}
    </>}
  </section></ModalDialog>;
}

function SponsorHistory({ record }: { record: SponsorAgreement }) {
  return <>
    <ul>{record.commitments.map(c=><li key={c.id}><strong>{c.title}</strong> · {c.party} · due {c.due} · {c.completed ? "Fulfilled "+c.completed+" · "+c.evidence : "Outstanding"}</li>)}</ul>
        <details><summary>Signed history ({record.history.length})</summary>
          {record.period.previous && <p>Renewed from {record.period.previous.agreement} by {record.period.signedBy.name} on {new Date(record.period.signedAt).toLocaleDateString()} · carried {record.period.commitments.length} outstanding commitments.</p>}
          <ol>{record.history.map(e=><li key={e.operationId}>{actionLabels[e.command.kind]} · {e.signer.name} · {new Date(e.at).toLocaleString()}
            {e.command.kind === "open" && " · "+e.command.agreement}
            {e.command.kind === "promise" && " · "+e.command.commitment.title}
            {e.command.kind === "complete" && " · "+e.command.evidence}
            {e.command.kind === "renew" && " · "+e.command.agreement+" · "+e.command.renewal}
            {(e.command.kind === "accept" || e.command.kind === "handoff" || e.command.kind === "withdraw") && " · "+(e.incoming ? e.incoming.name+" · " : "")+e.command.note}
          </li>)}</ol>
        </details>
  </>;
}
