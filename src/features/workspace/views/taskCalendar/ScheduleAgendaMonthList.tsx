import { useState } from "react";
import type { MeetingRecord } from "@/types/recordsExecution";
import { toEventDateKey } from "@/lib/dateUtils";
import { canOpenTaskCalendarEvent, type TaskCalendarEvent } from "./taskCalendarEvents";
import { type groupTaskCalendarEventsByMonth } from "./taskCalendarLayout";

function timeLabel(value: string) {
  const date = new Date(value);
  if (!value.includes("T") || Number.isNaN(date.getTime())) return null;
  const zoned = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZoneName: zoned ? "short" : undefined });
}

function MeetingPlan({ meeting, event }: { meeting: MeetingRecord; event: TaskCalendarEvent }) {
  const [notice, setNotice] = useState("");
  const { title, start, extendedProps: { contextLabel } } = event;
  const day = toEventDateKey(start);
  const { endAt, location, description } = meeting;
  const end = endAt && [toEventDateKey(endAt) !== day && toEventDateKey(endAt), timeLabel(endAt)].filter(Boolean).join(" ");
  const when = [day, timeLabel(start), end && "– " + end].filter(Boolean).join(" ");
  const plan = [when, location, description].filter(Boolean).join("\n");
  return (
    <details onToggle={() => setNotice("")}>
      <summary className="task-calendar-day-details-title" aria-label={contextLabel ? `${title} · ${contextLabel}` : undefined}>{title}</summary>
      <p>{plan}</p>
      <button className="secondary-action" type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText([contextLabel, `Meeting: ${title}`].filter(Boolean).join(" | ") + "\n" + plan);
          setNotice("Copied.");
        } catch {
          setNotice("Select the meeting text to copy it manually.");
        }
      }}>Copy meeting plan</button>
      <small role="status">{notice}</small>
    </details>
  );
}

export function ScheduleAgendaMonthList({
  groups,
  onOpenEvent,
  onRepeatMeeting,
  onAttendance,
  onRecap,
}: {
  groups: ReturnType<typeof groupTaskCalendarEventsByMonth>;
  onRecap: (day: string) => (() => void) | undefined;
  onAttendance: (id: string) => (() => void) | undefined;
  onRepeatMeeting: (id: string) => void;
  onOpenEvent: (event: TaskCalendarEvent) => void;
}) {
  return (
    <div aria-label="Schedule agenda by month" className="schedule-agenda-months" role="region">
      {groups.map(({ monthKey, events }) => {
        const monthLabel = new Date(`${monthKey}-01T00:00:00`).toLocaleDateString(undefined, {
          month: "long",
          year: "numeric",
        });

        const days = new Map<string, TaskCalendarEvent[]>();
        for (const event of events) {
          const day = toEventDateKey(event.start);
          const entries = days.get(day);
          if (entries) entries.push(event);
          else days.set(day, [event]);
        }

        return (
          <section aria-label={monthLabel} className="schedule-agenda-month" key={monthKey}>
            <h2>{monthLabel}</h2>
            {Array.from(days, ([day, dayEvents]) => {
              const recap = dayEvents.some(event => event.extendedProps.type === "meeting") && onRecap(day);
              return (
                <div className="schedule-agenda-day" key={day}>
                  <div className="schedule-agenda-date"><h3><time dateTime={day}>{new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</time></h3>
                    {recap && <button type="button" className="secondary-action" onClick={recap}>Daily recap</button>}
                  </div>
                  <ol className="schedule-agenda-list">
                    {dayEvents.map((event) => {
                      const recordAttendance = event.extendedProps.type === "meeting" && onAttendance(event.extendedProps.recordId);
                      const canOpen = canOpenTaskCalendarEvent(event);
                      const startTime = timeLabel(event.start);
                      const meeting = event.extendedProps.meeting;
                      return (
                        <li key={event.id}>
                          {meeting ? <MeetingPlan meeting={meeting} event={event} /> : canOpen ? (
                            <button className="task-calendar-day-details-title" aria-label={event.extendedProps.contextLabel ? `${event.title} · ${event.extendedProps.contextLabel}` : undefined} onClick={() => onOpenEvent(event)} type="button">
                              {event.title}
                            </button>
                          ) : <span className="task-calendar-day-details-title">{event.title}</span>}
                          <small>
                            <span>
                              {event.extendedProps.contextLabel && `${event.extendedProps.contextLabel} · `}
                              {startTime && <><time dateTime={event.start}>{startTime}</time>{" · "}</>}
                              {event.extendedProps.type.replaceAll("-", " ")}{event.extendedProps.status ? ` · ${event.extendedProps.status.replaceAll("-", " ")}` : ""}
                            </span>
                            {recordAttendance && <button className="secondary-action" onClick={recordAttendance} type="button">Attendance</button>}
                            {event.extendedProps.type === "meeting" && (
                              <button className="secondary-action" onClick={() => onRepeatMeeting(event.extendedProps.recordId)} type="button">
                                Repeat next week
                              </button>
                            )}
                          </small>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
