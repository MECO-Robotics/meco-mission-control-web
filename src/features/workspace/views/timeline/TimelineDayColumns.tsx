import { createContext, useContext, useMemo, useState, type ReactNode, type RefObject } from "react";
import { startOfTimelineWeek } from "@/features/workspace/shared/timeline/timelineDateUtils";

const HoveredDay = createContext<string | null>(null);
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: "narrow" });
const fullDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full" });

type GridRef = RefObject<HTMLDivElement | null>;

export function TimelineHoverRegion({ shellRef, datesRef, days, children }: {
  shellRef: GridRef;
  datesRef: GridRef;
  days: string[];
  children: ReactNode;
}) {
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  return (
    <HoveredDay.Provider value={hoveredDay}>
      <div ref={shellRef} className="product-timeline-shell" data-tutorial-target="timeline-grid" role="region" aria-label="Product timeline" tabIndex={0}
        onPointerMove={(event) => {
          if (event.pointerType === "touch" || !(event.target instanceof Element) || !event.target.closest(".product-timeline-dates, .product-timeline-track, .schedule-milestone-track")) {
            setHoveredDay(null);
            return;
          }
          const dates = datesRef.current?.getBoundingClientRect();
          const index = dates && dates.width > 0 ? Math.floor((event.clientX - dates.left) / dates.width * days.length) : -1;
          setHoveredDay(days[index] ?? null);
        }}
        onPointerLeave={() => setHoveredDay(null)} onPointerCancel={() => setHoveredDay(null)} onScroll={() => setHoveredDay(null)}>
        {children}
      </div>
    </HoveredDay.Provider>
  );
}

interface DayColumnProps {
  days: string[];
  today: string;
  weekEnds: Set<string>;
}

export function TimelineDateHeader({ datesRef, days, today, selectedDate, weekEnds, onSelectDate }: DayColumnProps & {
  datesRef: GridRef;
  selectedDate: string | null;
  onSelectDate: (day: string) => void;
}) {
  const hoveredDay = useContext(HoveredDay);
  const labels = useMemo(() => days.map(day => {
    const date = new Date(`${day}T12:00:00`);
    return { day, weekday: weekdayFormat.format(date), full: fullDateFormat.format(date), startsWeek: day === startOfTimelineWeek(day) };
  }), [days]);
  return (
    <div ref={datesRef} className="product-timeline-dates">
      {labels.map(({ day, weekday, full, startsWeek }) => (
        <button type="button" key={day} className={`product-timeline-day${day === today ? " is-today" : ""}${day === selectedDate ? " is-selected" : ""}${weekEnds.has(day) ? " is-week-end" : ""}${startsWeek ? " is-week-start" : ""}${day === hoveredDay ? " is-hovered" : ""}`}
          aria-label={`${weekday} ${day.slice(8)} — Show agenda for ${full}`} aria-pressed={day === selectedDate} title={full} onClick={() => onSelectDate(day)}>
          <span>{weekday} </span><span>{day.slice(8)}</span>
        </button>
      ))}
    </div>
  );
}

export function TimelineDayGrid({ days, today, weekEnds }: DayColumnProps) {
  const hoveredDay = useContext(HoveredDay);
  return (
    <div className="product-timeline-day-grid" aria-hidden="true">
      {days.map(day => <span key={day} className={[day === today ? "is-today" : "", weekEnds.has(day) ? "is-week-end" : "", day === hoveredDay ? "is-hovered" : ""].filter(Boolean).join(" ") || undefined} />)}
    </div>
  );
}
