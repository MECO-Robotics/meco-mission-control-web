import { taskWorkHistory } from "../../shared/task/handoff";
import { useRef, useState } from "react";
import { isMemberActiveInSeason, toErrorMessage } from "@/lib/appUtils/common";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import type { RiskPayload } from "@/types/payloads";
import { isOpenHelp, taskHelp } from "../../shared/task/taskRequests";

export function TaskHelp({ task, bootstrap, onCreate, memberId, onResolve }: {
  task: TaskRecord;
  memberId?: string | null;
  onResolve: (id: string) => Promise<void>;
  bootstrap: BootstrapPayload;
  onCreate: (draft: RiskPayload) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [recipient, setRecipient] = useState(task.mentorId ?? "");
  const [error, setError] = useState("");
  const [state, setState] = useState<"ready" | "saving" | "sent">("ready");
  const lock = useRef(false);
  const existing = bootstrap.risks.filter(risk => isOpenHelp(risk, task.id));
  if (existing.length) return <section className="modal-wide">
    <h3>Help requested</h3>
    {existing.map(risk => <p key={risk.id}>{bootstrap.members.find(m => m.id === risk.ownerMemberId)?.name ?? "Unassigned"} · {risk.detail}
      {memberId && memberId === risk.ownerMemberId && <button type="button" className="secondary-action"
        disabled={state === "saving"} onClick={() => void send(risk.id)}>Mark resolved</button>}
    </p>)}
    {error && <p role="alert">{error}</p>}
  </section>;
  if (state === "sent") return <p className="modal-wide" role="status">Help requested. Refresh to see the request.</p>;
  const project = bootstrap.projects.find(p => p.id === task.projectId);
  if (!project || task.status === "complete") return null;
  const { latest } = taskWorkHistory(bootstrap, task.id);
  const mentors = bootstrap.members.filter(m => m.role === "mentor" && isMemberActiveInSeason(m, project.seasonId));
  const mentor = mentors.find(m => m.id === recipient) ?? (mentors.length === 1 ? mentors[0] : null);
  async function send(riskId?: string) {
    if (lock.current) return;
    lock.current = true;
    setState("saving");
    setError("");
    try {
      if (riskId) {
        await onResolve(riskId);
        setReason("");
        setState("ready");
      } else if (mentor && reason.trim()) {
        await onCreate(taskHelp(task, mentor.id, reason));
        setState("sent");
      }
    } catch (cause) {
      setError(toErrorMessage(cause));
      setState("ready");
    } finally {
      lock.current = false;
    }
  }
  return <details className="modal-wide">
    <summary>Request help</summary>
    {mentors.length ? <>
      <label className="field">Mentor
        <select disabled={state === "saving"} value={mentor?.id ?? ""} onChange={event => setRecipient(event.target.value)}>
          <option value="">Choose a mentor</option>
          {mentors.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>
      <label className="field">What do you need?
        <textarea rows={2} disabled={state === "saving"} value={reason} onChange={event => setReason(event.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      {latest && !reason && <button type="button" className="secondary-action" disabled={state === "saving"}
        onClick={() => setReason(latest.notes)}>Use work note · {latest.date}</button>}
      <button type="button" className="secondary-action" disabled={!mentor || !reason.trim() || state === "saving"}
        onClick={() => void send()}>{state === "saving" ? "Sending…" : "Send request"}</button>
    </> : <p>No active mentor in this season.</p>}
  </details>;
}
