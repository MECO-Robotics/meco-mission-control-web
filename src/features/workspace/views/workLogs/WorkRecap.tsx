import { useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { formatLoggedTime, localTodayDate } from "@/lib/dateUtils";
import type { WorkLogRecord } from "@/types/recordsExecution";

type Tasks = Record<string, { title: string }>;

export function dailyRecap(date: string, logs: WorkLogRecord[], tasks: Tasks) {
  const entries = logs.filter(log => log.date === date && log.hours !== null &&
    (!log.recordType || log.recordType === "recorded"));
  if (!entries.length) return "";
  const people = new Set(entries.flatMap(log => log.participantIds));
  const hours = entries.reduce((sum, log) => sum + (log.hours ?? 0), 0);
  return [
    "Build recap · " + date,
    "Participants: " + people.size + " · Logged task time: " + formatLoggedTime(hours),
    ...entries.map(log => "• " + (tasks[log.taskId]?.title ?? "Unavailable task") +
      " (" + formatLoggedTime(log.hours!) + ")" + (log.notes.trim() ? " — " + log.notes.trim() : "")),
  ].join("\n");
}

export function WorkRecap({ logs, tasks, onClose }: { logs: WorkLogRecord[]; tasks: Tasks; onClose: () => void }) {
  const [date, setDate] = useState(localTodayDate);
  const [notice, setNotice] = useState("");
  const text = dailyRecap(date, logs, tasks);
  return <ModalDialog label="Daily recap" onClose={onClose}>
    <section className="modal-card modal-panel-surface">
      <header className="panel-header compact-header"><h2>Daily recap</h2>
        <button type="button" className="ghost-button" onClick={onClose}>Close</button>
      </header>
      <label className="field">Date<input type="date" value={date} onChange={event => {
        setDate(event.target.value); setNotice("");
      }} /></label>
      {text ? <>
        <label className="field">Recorded work matching current filters
          <textarea aria-label="Daily recap text" rows={10} readOnly value={text} />
        </label>
        <button type="button" className="primary-action" onClick={async () => {
          try { await navigator.clipboard.writeText(text); setNotice("Copied."); }
          catch { setNotice("Select and copy the recap text manually."); }
        }}>Copy recap</button>
      </> : <p>No recorded work matches this date and the current filters.</p>}
      <p role="status">{notice}</p>
    </section>
  </ModalDialog>;
}
