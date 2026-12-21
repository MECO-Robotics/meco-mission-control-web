import { useMemo, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { getTaskWaitingOnDependencies } from "@/lib/taskDependencies";
import { formatLoggedTime, localTodayDate, toEventDateKey } from "@/lib/dateUtils";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { WorkLogRecord } from "@/types/recordsExecution";
import { LocalDraft } from "../../shared/LocalDraft";
import { formatTaskDetailStatus } from "../../shared/model/workspaceOptions";
import { isOpenHelp } from "../../shared/task/taskRequests";
import type { RiskRecord } from "@/types/recordsReporting";
import { assignmentLabel, findingGroups, pendingQaHandoffs, taskContext } from "../../shared/task/handoff";

export function isRecapLog(log: WorkLogRecord): log is WorkLogRecord & { date: string; hours: number } {
  return Boolean(log.date) && log.hours !== null && (!log.recordType || log.recordType === "recorded");
}

function helpLine(risk: RiskRecord, bootstrap: BootstrapPayload) {
  const mentor = bootstrap.members.find(member => member.id === risk.ownerMemberId);
  return risk.title + " · " + (mentor ? "Assigned to " + mentor.name : "Mentor needed") + (risk.detail?.trim() ? " · " + risk.detail.trim() : "");
}

// Audit updates don't always identify the changed field. Show current state separately.
export function recapChanges(bootstrap: BootstrapPayload) {
  const days = new Map<string, Map<string, string>>();
  const add = (timestamp: string | null | undefined, key: string, line: string) => {
    if (!timestamp || Number.isNaN(Date.parse(timestamp))) return;
    const day = toEventDateKey(timestamp);
    const entries = days.get(day) ?? new Map<string, string>();
    entries.set(key, line);
    days.set(day, entries);
  };
  const tasks = new Map(bootstrap.tasks.map(task => [task.id, task]));
  for (const action of bootstrap.actions) {
    if (action.entityType !== "task" || action.operation === "delete") continue;
    const task = tasks.get(action.entityId);
    if (task) add(action.timestamp, "task:" + task.id,
      "Task activity · " + task.title + " · Now " + formatTaskDetailStatus(task.status) + " · " + assignmentLabel(bootstrap, task));
  }
  for (const { request, line } of pendingQaHandoffs(bootstrap)) {
    add(request.createdAt, "qa-request:" + request.id, request.subject + " · " + line);
  }
  for (const risk of bootstrap.risks) {
    if (risk.category === "help" && risk.status !== "resolved") {
      const line = helpLine(risk, bootstrap);
      add(risk.createdAt, "help:" + risk.id, line);
      add(risk.updatedAt, "help:" + risk.id, line);
      continue;
    }
    if (!risk.blocksWork && !risk.resolvedAt) continue;
    const followUp = risk.mitigationTaskId && tasks.get(risk.mitigationTaskId);
    const next = followUp && risk.status !== "resolved" ? " · " + followUp.title + " · " + assignmentLabel(bootstrap, followUp) : "";
    const key = "risk:" + risk.id;
    add(risk.createdAt, key, "Risk opened · " + risk.title + " · Now " + risk.status + next);
    add(risk.updatedAt, key, "Risk activity · " + risk.title + " · Now " + risk.status + next);
    add(risk.resolvedAt, key, "Resolved · " + risk.title);
  }
  for (const [kind, findings] of findingGroups(bootstrap)) {
    for (const finding of findings) {
      const key = kind + ":" + finding.id;
      const label = kind + " · " + finding.title + " · Now " + finding.status;
      add(finding.createdAt, key, label);
      if (!finding.retests?.some(test => test.reviewedAt === finding.updatedAt)) {
        add(finding.updatedAt, key, label);
      }
      for (const test of finding.retests ?? []) {
        add(test.reviewedAt, "retest:" + key + ":" + test.order,
          kind + " retest " + test.order + " · " + finding.title + " · " + test.result);
      }
    }
  }
  for (const report of bootstrap.reports) {
    if (report.reportType === "qa") add(report.reviewedAt, "review:" + report.id,
      "QA review · " + report.summary + " · " + (report.result || report.status));
  }
  return days;
}

export function dailyRecap(date: string, logs: WorkLogRecord[] | undefined, bootstrap: BootstrapPayload) {
  const groups = new Map<string, { hours: number; notes: Set<string>; photo: boolean }>();
  const people = new Set<string>();
  let hours = 0;
  for (const log of logs ?? bootstrap.workLogs) {
    if (log.date !== date || !isRecapLog(log)) continue;
    const group = groups.get(log.taskId) ?? { hours: 0, notes: new Set<string>(), photo: false };
    group.hours += log.hours;
    if (log.photoUrl) group.photo = true;
    if (log.notes.trim()) group.notes.add(log.notes.trim());
    groups.set(log.taskId, group);
    for (const person of log.participantIds) people.add(person);
    hours += log.hours;
  }
  const changes = logs ? undefined : recapChanges(bootstrap).get(date);
  if (!groups.size && !changes) return "";

  const tasks = new Map(bootstrap.tasks.map(task => [task.id, task]));
  const lines = [
    "Build recap · " + date,
    groups.size ? "Participants: " + people.size + " · Logged task time: " + formatLoggedTime(hours) : "No time logged.",
  ];
  for (const [id, group] of groups) {
    const task = tasks.get(id);
    lines.push("", "• " + (task?.title ?? "Unavailable task") + " (" + formatLoggedTime(group.hours) + ")");
    for (const note of group.notes) lines.push("  " + note);
    if (group.photo) lines.push("  Photo attached in Work logs");
    if (!task) continue;

    const { blockers, mitigations, findings, reviews } = taskContext(bootstrap, task);
    const due = task.dueDate && task.status !== "complete" ? " · Due " + task.dueDate : "";
    lines.push("  Now: " + formatTaskDetailStatus(task.status) + " · " + assignmentLabel(bootstrap, task) + due);
    const waiting = task.status === "complete" ? [] : getTaskWaitingOnDependencies(id, bootstrap);
    if (task.isBlocked && !blockers.length) lines.push("  Blocked");
    if (task.status !== "complete" && task.isWaitingOnDependency && !waiting.length) lines.push("  Waiting on a prerequisite");
    for (const edge of waiting) {
      const prerequisite = edge.kind === "task" ? tasks.get(edge.refId)?.title
        : edge.kind === "milestone" ? bootstrap.milestones.find(item => item.id === edge.refId)?.title
        : "Physical part";
      lines.push("  Waiting on: " + (prerequisite ?? "Unavailable prerequisite"));
    }
    for (const { request, line } of reviews) {
      changes?.delete("qa-request:" + request.id);
      lines.push("  " + line);
    }
    for (const risk of bootstrap.risks) {
      if (!isOpenHelp(risk, id)) continue;
      changes?.delete("help:" + risk.id);
      lines.push("  " + helpLine(risk, bootstrap));
    }
    for (const risk of blockers) {
      lines.push("  Blocked by: " + risk.title);
      const next = risk.mitigationTaskId ? tasks.get(risk.mitigationTaskId) : undefined;
      if (next && next.id !== id) {
        lines.push("  Follow-up: " + next.title + " · " + assignmentLabel(bootstrap, next));
      }
    }
    for (const risk of mitigations) lines.push("  Addresses: " + risk.title);
    for (const finding of findings) lines.push("  Open " + finding.kind + ": " + finding.title);
  }
  if (changes) {
    const updates = Array.from(changes, ([key, line]) => key.startsWith("task:") && groups.has(key.slice(5)) ? "" : "• " + line).filter(Boolean);
    if (updates.length) lines.push("", "Board updates", ...updates);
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
  const [source] = useState(() => ({ logs, bootstrap }));
  const [editedDraft, setEditedDraft] = useState(false);
  const [editedText, setEditedText] = useState<string>();
  const original = useMemo(() => dailyRecap(date, source.logs, source.bootstrap), [date, source]);
  const text = editedText ?? original;
  const changed = useMemo(() => {
    const current = logs;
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
      <p>{logs ? "Recorded work matching the current filters." : "Recorded work and board updates in the selected projects."} Owners, blockers and open findings reflect current records.</p>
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
      </> : <p>No matching activity for this date.</p>}
      {changed && <p role="status">Workspace data changed. Reopen to include updates.</p>}
      <p role="status">{notice}</p>
    </section>
  </ModalDialog>;
}
