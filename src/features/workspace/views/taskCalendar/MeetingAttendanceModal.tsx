import { localTodayDate, toEventDateKey } from "@/lib/dateUtils";
import { useRef, useState, type FormEvent } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { isMemberActiveInSeason, toErrorMessage } from "@/lib/appUtils/common";
import { requestRecord } from "@/lib/auth/records/common";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { MeetingRecord } from "@/types/recordsExecution";

export function attendanceDay(meeting: MeetingRecord, bootstrap: BootstrapPayload) {
  const date = toEventDateKey(meeting.startAt || meeting.date || "");
  const season = bootstrap.seasons.find(item => item.id === meeting.seasonId);
  return season && date >= season.startDate && date <= season.endDate && date <= localTodayDate()
    ? date : null;
}

function attendanceRows(meeting: MeetingRecord, bootstrap: BootstrapPayload, date: string) {
  const duration = meeting.startAt && meeting.endAt && toEventDateKey(meeting.endAt) === date
    ? (Date.parse(meeting.endAt) - Date.parse(meeting.startAt)) / 3600000 : 0;
  const defaultHours = duration > 0 && duration <= 24 ? String(Math.round(duration * 100) / 100) : "";
  const hours = new Map<string, number | null>();
  for (const record of bootstrap.attendanceRecords) {
    if (record.date === date) hours.set(record.memberId, hours.has(record.memberId) ? null : record.totalHours);
  }
  return bootstrap.members.filter(member => isMemberActiveInSeason(member, meeting.seasonId)).map(member => {
    const previous = hours.get(member.id);
    return {
      memberId: member.id, name: member.name, duplicate: previous === null, selected: false,
      previousHours: previous ?? null, hours: previous == null ? defaultHours : String(previous),
    };
  });
}

export function MeetingAttendanceModal({ meeting, bootstrap, reload, onClose, onUnauthorized }: {
  meeting: MeetingRecord;
  bootstrap: BootstrapPayload;
  reload: () => Promise<unknown>;
  onClose: () => void;
  onUnauthorized: () => void;
}) {
  // Freeze comparison values until the reviewer closes and reopens the batch.
  const [date] = useState(() => attendanceDay(meeting, bootstrap));
  const [rows, setRows] = useState(() => attendanceRows(meeting, bootstrap, date ?? ""));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const pending = useRef(false);
  const entries = rows.filter(row => row.selected && !row.duplicate && Number(row.hours) !== row.previousHours)
    .map(({ memberId, previousHours, hours }) => ({ memberId, previousHours, totalHours: Number(hours) }));
  function edit(memberId: string, patch: { selected?: boolean; hours?: string }) {
    setRows(current => current.map(row => row.memberId === memberId ? { ...row, ...patch } : row));
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !date || !entries.length) return;
    pending.current = true;
    setSaving(true);
    setError("");
    const start = new Date(meeting.startAt || date + "T12:00");
    const payload = { date, entries, startOffsetMinutes: -start.getTimezoneOffset(), currentOffsetMinutes: -new Date().getTimezoneOffset() };
    let committed = false;
    try {
      await requestRecord<{ updated: number }, typeof payload>(
        `/meetings/${encodeURIComponent(meeting.id)}/attendance`, "POST", payload, onUnauthorized,
      );
      committed = true;
      setSaved(true);
      if (await reload() === false) throw new Error();
      onClose();
    } catch (cause) {
      setError(committed ? "Attendance saved. Reload the workspace to see the new totals." : toErrorMessage(cause));
      if (!committed) pending.current = false;
      setSaving(false);
    }
  }
  if (!date) return null;
  if (meeting.date && meeting.date !== date) {
    return <ModalDialog label="Attendance date" onClose={onClose}>
      <section className="modal-card meeting-schedule-modal">
        <h3>Attendance · {meeting.date}</h3>
        <p>{meeting.title} falls on {date} in this time zone. Use the meeting’s time zone to review attendance for {meeting.date}.</p>
        <button className="secondary-action" type="button" onClick={onClose}>Close</button>
      </section>
    </ModalDialog>;
  }
  return (
    <ModalDialog label="Record attendance" onClose={() => { if (!saving) onClose(); }}>
      <section className="modal-card meeting-schedule-modal">
        <h3>Attendance · {date}</h3>
        <p>{meeting.title} · Enter each person’s total hours across all meetings that day.</p>
        <form className="compact-form" onSubmit={save}>
          {rows.map(row => (
            <div className="meeting-attendance-row modal-wide" key={row.memberId}>
              <label className="meeting-attendance-member">
                <input type="checkbox" checked={row.selected} disabled={saving || saved || row.duplicate}
                  onChange={event => edit(row.memberId, { selected: event.target.checked })} />
                {row.name}
              </label>
              {row.duplicate ? <span>Multiple records · skipped</span> : (
                <>
                  <span>{row.previousHours == null ? "No entry" : `Recorded ${row.previousHours} h`}</span>
                  <input type="number" min={row.previousHours == null ? 0.01 : 0} max={24} step="any"
                    aria-label={`Daily hours for ${row.name}`} value={row.hours} disabled={saving || saved || !row.selected} required
                    onChange={event => edit(row.memberId, { hours: event.target.value })} />
                </>
              )}
            </div>
          ))}
          {!rows.length && <p>No active members in this season.</p>}
          {error && <p role="alert" className="form-error modal-wide">{error}</p>}
          <div className="modal-actions modal-wide">
            <button className="secondary-action" type="button" onClick={onClose} disabled={saving}>Close</button>
            <button className="primary-action" type="submit" disabled={!entries.length || saving || saved}>
              {saving ? "Saving…" : `Save changes (${entries.length})`}
            </button>
          </div>
        </form>
      </section>
    </ModalDialog>
  );
}
