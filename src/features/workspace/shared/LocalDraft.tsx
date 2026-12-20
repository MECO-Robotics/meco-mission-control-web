import { useContext, useEffect, useRef, useState } from "react";
import { requestApi } from "@/lib/auth/core/request";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { WorkspaceSessionExpiry } from "./WorkspaceSessionExpiry";

type Proposal = { title?: string; summary: string };
type Props = { text: string } & (
  | { kind: "task"; onUse: (draft: Required<Proposal>) => void }
  | { kind: "recap"; onEdited: (edited: boolean) => void }
);

export function LocalDraft(props: Props) {
  const expire = useContext(WorkspaceSessionExpiry);
  const latestExpiry = useRef(expire);
  useEffect(() => { latestExpiry.current = expire; }, [expire]);
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (getLocalWorkspaceMode()) return;
    const controller = new AbortController();
    void requestApi<{ enabled: boolean }>("/drafts", { signal: controller.signal }, () => latestExpiry.current?.())
      .then(data => { if (!controller.signal.aborted) setEnabled(data.enabled); })
      .catch(() => {}); // The optional local model must never block manual editing.
    return () => controller.abort();
  }, []);
  if (!enabled || !props.text.trim() || getLocalWorkspaceMode()) return null;
  return <Suggestion key={props.text} {...props} />;
}

function Suggestion(props: Props) {
  const expire = useContext(WorkspaceSessionExpiry);
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<Proposal>();
  useEffect(() => () => pending.current?.abort(), []);

  async function generate() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const result = await requestApi<Proposal>("/drafts", {
        method: "POST", signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: props.kind, text: props.text }),
      }, expire);
      if (!controller.signal.aborted) setDraft(result);
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Continue manually or retry.");
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const task = props.kind === "task";
  return <div className="field modal-wide">
    {draft ? <>
      <strong>Local AI draft · Review before use</strong>
      {draft.title && <strong>{draft.title}</strong>}
      {props.kind === "task" ? <>
        <p>{draft.summary}</p>
        <button type="button" className="secondary-action" onClick={() => {
          if (draft.title) props.onUse({ title: draft.title, summary: draft.summary });
        }}>Use title and summary</button>
      </> : <>
        <textarea rows={6} aria-label="Editable handoff" value={draft.summary}
          onChange={event => { props.onEdited(true); setMessage(""); setDraft({ summary: event.target.value }); }} />
        <button type="button" className="secondary-action" onClick={async () => {
          try { await navigator.clipboard.writeText(draft.summary); setMessage("Copied handoff."); }
          catch { setMessage("Select the handoff text to copy it."); }
        }}>Copy handoff</button>
      </>}
      <button type="button" className="ghost-button" onClick={() => { if (props.kind === "recap") {
          if (!window.confirm("Discard this handoff?")) return;
          props.onEdited(false);
        }
        setDraft(undefined); setMessage(""); }}>Discard draft</button>
    </> : <button className="secondary-action" type="button" disabled={busy} onClick={generate}>
      {busy ? "Drafting locally…" : task ? "Suggest title and summary with local AI" : "Draft shift handoff with local AI"}
    </button>}
    {message && <span role="status">{message}</span>}
  </div>;
}
