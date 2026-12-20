import { useMemo, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { getTaskWaitingOnDependencies } from "@/lib/taskDependencies";
import { formatLoggedTime, localTodayDate } from "@/lib/dateUtils";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { WorkLogRecord } from "@/types/recordsExecution";
import { LocalDraft } from "../../shared/LocalDraft";
import { formatTaskDetailStatus } from "../../shared/model/workspaceOptions";
import { taskContext } from "../../shared/task/handoff";

export function isRecapLog(log: WorkLogRecord): log is WorkLogRecord & { date: string; hours: number } {
  return Boolean(log.date) && log.hours !== null && (!log.recordType || log.recordType === "recorded");
}

export function dailyRecap(date: string, logs: WorkLogRecord[], bootstrap: BootstrapPayload) {
  const groups = new Map<string, { hours: number; notes: Set<string> }>();
  const people = new Set<string>();
  let hours = 0;
  for (const log of logs) {
    if (log.date !== date || !isRecapLog(log)) continue;
    const group = groups.get(log.taskId) ?? { hours: 0, notes: new Set<string>() };
    group.hours += log.hours;
    if (log.notes.trim()) group.notes.add(log.notes.trim());
    groups.set(log.taskId, group);
    for (const person of log.participantIds) people.add(person);
    hours += log.hours;
  }
  if (!groups.size) return "";

  const tasks = new Map(bootstrap.tasks.map(task => [task.id, task]));
  const lines = [
    "Build recap · " + date,
    "Participants: " + people.size + " · Logged task time: " + formatLoggedTime(hours),
  ];
  for (const [id, group] of groups) {
    const task = tasks.get(id);
    lines.push("", "• " + (task?.title ?? "Unavailable task") + " (" + formatLoggedTime(group.hours) + ")");
    for (const note of group.notes) lines.push("  " + note);
    if (!task) continue;

    const { owner, blockers, mitigations, findings } = taskContext(bootstrap, task);
    const due = task.dueDate && task.status !== "complete" ? " · Due " + task.dueDate : "";
    lines.push("  Now: " + formatTaskDetailStatus(task.status) + " · " + owner + due);
    const waiting = task.status === "complete" ? [] : getTaskWaitingOnDependencies(id, bootstrap);
    if (task.isBlocked && !blockers.length) lines.push("  Blocked");
    if (task.status !== "complete" && task.isWaitingOnDependency && !waiting.length) lines.push("  Waiting on a prerequisite");
    for (const edge of waiting) {
      const prerequisite = edge.kind === "task" ? tasks.get(edge.refId)?.title
        : edge.kind === "milestone" ? bootstrap.milestones.find(item => item.id === edge.refId)?.title
        : "Physical part";
      lines.push("  Waiting on: " + (prerequisite ?? "Unavailable prerequisite"));
    }
    for (const risk of blockers) {
      lines.push("  Blocked by: " + risk.title);
      const next = risk.mitigationTaskId ? tasks.get(risk.mitigationTaskId) : undefined;
      if (next && next.id !== id) {
        const person = bootstrap.members.find(member => member.id === next.ownerId);
        lines.push("  Follow-up: " + next.title + " · " + (person?.name ?? "Unassigned"));
      }
    }
    for (const risk of mitigations) lines.push("  Addresses: " + risk.title);
    for (const finding of findings) lines.push("  Open QA: " + finding.title);
  }
  return lines.join("\n");
}

type RecapProps = {
  bootstrap: BootstrapPayload;
  logs?: WorkLogRecord[];
  initialDate?: string;
  onClose: () => void;
};

export function WorkRecap({ bootstrap, logs, initialDate, onClose }: RecapProps) {
  const [date, setDate] = useState(() => initialDate ?? localTodayDate());
  const [notice, setNotice] = useState("");
  const [source] = useState(() => ({ logs: logs ?? bootstrap.workLogs, bootstrap }));
  const [editedDraft, setEditedDraft] = useState(false);
  const [editedText, setEditedText] = useState<string>();
  const original = useMemo(() => dailyRecap(date, source.logs, source.bootstrap), [date, source]);
  const text = editedText ?? original;
  const changed = useMemo(() => {
    const current = logs ?? bootstrap.workLogs;
    if (source.logs === current && source.bootstrap === bootstrap) return false;
    return original !== dailyRecap(date, current, bootstrap);
  }, [bootstrap, date, logs, original, source]);
  const canLeave = () => (!editedDraft && original === text) || window.confirm("Discard your edited handoff?");
  const close = () => { if (canLeave()) onClose(); };
  return <ModalDialog label="Daily recap" onClose={close}>
    <section className="modal-card modal-panel-surface">
      <header className="panel-header compact-header"><h2>Daily recap</h2>
        <button type="button" className="secondary-action" onClick={close}>Close</button>
      </header>
      <label className="field">Date<input type="date" value={date} onChange={event => {
        if (!canLeave()) return;
        setEditedText(undefined); setEditedDraft(false); setDate(event.target.value); setNotice("");
      }} /></label>
      <p>{logs ? "Recorded work matching the current filters." : "All recorded work for this day in the selected projects."} Owners, blockers and QA reflect current records.</p>
      {original ? <>
        <label className="field">Review before sharing
          <textarea aria-label="Daily recap text" rows={12} readOnly={editedDraft} value={text}
            onChange={event => { setEditedText(event.target.value); setNotice(""); }} />
        </label>
        {editedDraft && <p>Discard the edited AI handoff to change its source.</p>}
        <div className="modal-actions"><button type="button" className="primary-action" disabled={!text.trim()} onClick={async () => {
          try { await navigator.clipboard.writeText(text); setNotice("Copied."); }
          catch { setNotice("Select and copy the recap text manually."); }
        }}>Copy recap</button></div>
        {new TextEncoder().encode(text).length <= 6000 &&
          <LocalDraft kind="recap" text={text} onEdited={setEditedDraft} />}
      </> : <p>No recorded work for this date and scope.</p>}
      {changed && <p role="status">Workspace data changed. Reopen to include updates.</p>}
      <p role="status">{notice}</p>
    </section>
  </ModalDialog>;
}
