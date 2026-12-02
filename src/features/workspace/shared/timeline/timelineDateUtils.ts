import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  formatLocalDate,
  localTodayDate,
} from "@/lib/dateUtils";

export type TimelineViewInterval = "week" | "month";

const MONTH_LABEL_FORMATTER = new Intl.DateTimeFormat(undefined, { month: "long" });
const MONTH_ABBREVIATED_LABEL_FORMATTER = new Intl.DateTimeFormat(undefined, { month: "short" });

export function formatMonthYearLabel(day: string) {
  const monthLabel = MONTH_ABBREVIATED_LABEL_FORMATTER.format(new Date(`${day.slice(0, 7)}-01T00:00:00`));
  const yearShort = day.slice(2, 4);
  return `${monthLabel} '${yearShort}`;
}

function formatMonthDayShortYearFromDay(day: string) {
  const [year, month, monthDay] = day.split("-");
  if (!year || !month || !monthDay) {
    return day;
  }

  return `${Number.parseInt(month, 10)}/${Number.parseInt(monthDay, 10)}/${year.slice(2, 4)}`;
}

export function datePortion(dateTime: string) {
  return dateTime.includes("T") ? formatLocalDate(new Date(dateTime)) : dateTime;
}

export function timePortion(dateTime: string) {
  if (!dateTime.includes("T")) return "";
  const date = new Date(dateTime);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function buildMilestoneInterval(start: string | null, end: string | null, original?: { startAt: string | null; endAt: string | null }) {
  const localMinute = (value: string) => `${datePortion(value)}T${timePortion(value)}`;
  const unchangedValue = (input: string | null, value?: string | null) =>
    value && input === localMinute(value) ? value : null;
  const originalStart = unchangedValue(start, original?.startAt);
  const originalEnd = unchangedValue(end, original?.endAt);
  // An unchanged endpoint establishes whether the interval uses instants or floating wall times.
  const reference = originalStart ?? originalEnd ?? original?.startAt ?? original?.endAt;
  const zoned = /(?:Z|[+-]\d{2}:\d{2})$/i.test(reference ?? "");
  if (zoned && [start, end].some(input => input && localMinute(input) !== input)) return null;
  const serialize = (input: string | null) => {
    if (!input) return null;
    const local = `${input}:00`;
    if (!zoned) return local;
    const offset = -new Date(local).getTimezoneOffset();
    const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
    const minutes = String(Math.abs(offset) % 60).padStart(2, "0");
    return `${local}${offset < 0 ? "-" : "+"}${hours}:${minutes}`;
  };
  return {
    startAt: originalStart ?? serialize(start),
    endAt: originalEnd ?? serialize(end),
  };
}

export function compareDateTimes(a: string, b: string) {
  const aMs = new Date(a).getTime();
  const bMs = new Date(b).getTime();
  return aMs - bMs;
}

export function withColumnOverlayTint(color: string) {
  const rgbaMatch = color.match(
    /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/i,
  );
  if (!rgbaMatch) {
    return color;
  }

  const alpha = Number.parseFloat(rgbaMatch[4] ?? "0.1");
  const overlayAlpha = Math.min(0.62, alpha + 0.36);
  return `rgba(${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}, ${overlayAlpha})`;
}

export { localTodayDate };

export const addDaysToDay = addDaysToLocalDate;
export const addMonthsToDay = addMonthsToLocalDate;

export function startOfTimelineWeek(day: string) {
  const weekStart = new Date(`${day}T12:00:00`);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  return formatLocalDate(weekStart);
}

export function endOfTimelineWeek(day: string) {
  return addDaysToDay(startOfTimelineWeek(day), 6);
}

export function midpointOfTimelineWeek(day: string) {
  return addDaysToDay(startOfTimelineWeek(day), 3);
}

export function midpointOfTimelineDays(days: string[]) {
  if (days.length === 0) {
    return null;
  }

  return days[Math.floor(days.length / 2)] ?? null;
}

export function monthStartFromDay(day: string) {
  return `${day.slice(0, 7)}-01`;
}

export function monthEndFromDay(day: string) {
  const [yearText, monthText] = day.split("-");
  const year = Number.parseInt(yearText, 10);
  const month = Number.parseInt(monthText, 10);
  const dayCount = new Date(year, month, 0).getDate();
  return `${yearText}-${monthText}-${String(dayCount).padStart(2, "0")}`;
}

export function getSchedulePeriodBounds(day: string, interval: TimelineViewInterval) {
  const startDate = interval === "week"
    ? startOfTimelineWeek(day)
    : monthStartFromDay(day);
  const endDate = interval === "week"
    ? endOfTimelineWeek(day)
    : monthEndFromDay(day);
  return { startDate, endDate };
}

export function monthLabelFromDay(day: string) {
  return MONTH_LABEL_FORMATTER.format(new Date(`${day.slice(0, 7)}-01T00:00:00`));
}

export function formatTimelinePeriodLabel(viewInterval: TimelineViewInterval, days: string[]) {
  const startDay = days[0];
  if (!startDay) {
    return viewInterval === "week" ? "No week" : "No month";
  }

  if (viewInterval === "month") {
    return formatMonthYearLabel(startDay);
  }

  return formatMonthDayShortYearFromDay(startDay);
}
