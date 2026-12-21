export function formatLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function toEventDateKey(start: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(start)) return start;
  const parsed = new Date(start);
  return Number.isNaN(parsed.getTime()) ? start.slice(0, 10) : formatLocalDate(parsed);
}

// Only calendar decisions use the example day. Elapsed timers and audit stamps use real time.
const DEMO_DAY = "2026-04-08";
let localExamples = false;

export function setExampleCalendar(enabled: boolean) {
  localExamples = enabled;
}

export function workspaceNow(actual = new Date()) {
  return localExamples ? new Date(DEMO_DAY + "T19:30:00") : actual;
}

export function workspaceUtcDay() {
  return localExamples ? DEMO_DAY : new Date().toISOString().slice(0, 10);
}

export function localTodayDate(date = workspaceNow()) {
  return formatLocalDate(date);
}

function parseDateParts(day: string) {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return { year, month, date };
}

export function parseLocalDate(day: string) {
  const { year, month, date } = parseDateParts(day.slice(0, 10));
  const candidate = new Date(year, month - 1, date);

  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== date
  ) {
    return null;
  }

  return candidate;
}

export function addDaysToLocalDate(day: string, dayCount: number) {
  const { year, month, date } = parseDateParts(day);
  const candidate = new Date(year, month - 1, date, 12);
  candidate.setDate(candidate.getDate() + dayCount);
  return formatLocalDate(candidate);
}

export function addMonthsToLocalDate(day: string, monthCount: number) {
  const { year, month, date } = parseDateParts(day);
  const targetMonthStart = new Date(year, month - 1 + monthCount, 1, 12);
  const targetMonthEnd = new Date(
    targetMonthStart.getFullYear(),
    targetMonthStart.getMonth() + 1,
    0,
    12,
  );
  targetMonthStart.setDate(Math.min(date, targetMonthEnd.getDate()));
  return formatLocalDate(targetMonthStart);
}

export function formatLoggedTime(hours: number) {
  const minutes = Math.round(hours * 60);
  const remainder = minutes % 60;
  if (!remainder) return `${minutes / 60}h`;
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${remainder}m`;
}
