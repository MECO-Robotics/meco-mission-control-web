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

function meetingHours(meeting: MeetingRecord, date: string) {
  const duration = meeting.startAt && meeting.endAt && toEventDateKey(meeting.endAt) === date
    ? (Date.parse(meeting.endAt) - Date.parse(meeting.startAt)) / 3600000 : 0;
  return duration > 0 && duration <= 24 ? String(Math.round(duration * 100) / 100) : "";
}

type Edit = { previousHours: number | null; hours?: string; name: string };

export function attendanceBatch(bootstrap: BootstrapPayload, seasonId: string, date: string, defaultHours: string, edits: ReadonlyMap<string, Edit>) {
  const hours = new Map<string, number | null>();
  for (const record of bootstrap.attendanceRecords) {
    if (record.date === date) hours.set(record.memberId, hours.has(record.memberId) ? null : record.totalHours);
  }
  const unavailable = new Map(edits);
  const rows = bootstrap.members.filter(member => isMemberActiveInSeason(member, seasonId)).map(({ id, name }) => {
    unavailable.delete(id);
    const previous = hours.get(id);
    const edit = edits.get(id);
    const previousHours = previous ?? null;
    return {
      memberId: id, name, duplicate: previous === null, selected: !!edit, previousHours,
      changed: !!edit && (previous === null || edit.previousHours !== previousHours),
      hours: edit?.hours ?? (previous == null ? defaultHours : String(previous)),
    };
  });
  const blocked = unavailable.size > 0 || rows.some(row => row.changed);
  const entries = blocked ? [] : rows.filter(row => row.selected && Number(row.hours) !== row.previousHours)
    .map(({ memberId, previousHours, hours }) => ({ memberId, previousHours, totalHours: Number(hours) }));
  return { rows, entries, unavailable };
}

export function MeetingAttendanceModal({ meeting, bootstrap, reload, onClose, onUnauthorized }: {
  meeting: MeetingRecord;
  bootstrap: BootstrapPayload;
  reload: () => Promise<unknown>;
  onClose: () => void;
  onUnauthorized: () => void;
}) {
  const [date] = useState(() => attendanceDay(meeting, bootstrap));
  const [defaultHours, setDefaultHours] = useState(() => meetingHours(meeting, date ?? ""));
  const [edits, setEdits] = useState(new Map<string, Edit>());
  const { rows, entries, unavailable } = attendanceBatch(bootstrap, meeting.seasonId, date ?? "", defaultHours, edits);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const pending = useRef(false);
  function edit(memberId: string, value?: Edit) {
    const next = new Map(edits);
    if (value) next.set(memberId, value);
    else next.delete(memberId);
    setEdits(next);
    setError("");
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
      if (!committed) {
        try {
          if (await reload() !== false) {
            setError("Totals refreshed. Review changes before saving again. " + toErrorMessage(cause));
          }
        } catch {
          setError(toErrorMessage(cause) + " Could not refresh totals.");
        }
        pending.current = false;
      }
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
          {rows.some(row => row.previousHours === null && !row.duplicate) && (
            <label className="meeting-attendance-row modal-wide">
              <span>Default hours for new entries</span>
              <input type="number" min="0.01" max="24" step="any" value={defaultHours} disabled={saving || saved}
                onChange={event => setDefaultHours(event.target.value)} />
            </label>
          )}
          {Array.from(unavailable, ([id, member]) => (
            <button key={id} className="secondary-action modal-wide" type="button" disabled={saving || saved}
              onClick={() => edit(id)}>Remove unavailable attendee · {member.name}</button>
          ))}
          {rows.map(row => (
            <div className="meeting-attendance-row modal-wide" key={row.memberId}>
              <label className="meeting-attendance-member">
                <input type="checkbox" checked={row.selected} disabled={saving || saved || (row.duplicate && !row.selected)}
                  onChange={event => edit(row.memberId, event.target.checked ? { name: row.name, previousHours: row.previousHours } : undefined)} />
                {row.name}
              </label>
              {row.changed ? <span role="alert">Changed · uncheck to review</span> : row.duplicate ? <span>Multiple records · skipped</span> : (
                <>
                  <span>{row.previousHours == null ? "No entry" : `Recorded ${row.previousHours} h`}</span>
                  <input type="number" min={row.previousHours == null ? 0.01 : 0} max={24} step="any"
                    aria-label={`Daily hours for ${row.name}`} value={row.hours} disabled={saving || saved || !row.selected} required
                    onChange={event => edit(row.memberId, { name: row.name, previousHours: row.previousHours, hours: event.target.value })} />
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
