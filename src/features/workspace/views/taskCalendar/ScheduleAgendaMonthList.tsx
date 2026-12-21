import { toEventDateKey } from "@/lib/dateUtils";
import { canOpenTaskCalendarEvent, type TaskCalendarEvent } from "./taskCalendarEvents";
import { type groupTaskCalendarEventsByMonth } from "./taskCalendarLayout";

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
                      const date = new Date(event.start);
                      const zone = event.start.match(/(Z|[+-]\d{2}:?\d{2})$/)?.[1];
                      const timeLabel = event.start.includes("T") && !Number.isNaN(date.getTime())
                        ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZoneName: zone ? "short" : undefined })
                        : null;
                      return (
                        <li key={event.id}>
                          {canOpen ? (
                            <button className="task-calendar-day-details-title" onClick={() => onOpenEvent(event)} type="button">
                              {event.title}
                            </button>
                          ) : <span className="task-calendar-day-details-title">{event.title}</span>}
                          <small>
                            <span>
                              {timeLabel && <><time dateTime={event.start}>{timeLabel}</time>{" · "}</>}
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
