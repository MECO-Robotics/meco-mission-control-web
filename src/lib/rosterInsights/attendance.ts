import type { BootstrapPayload } from "@/types/bootstrap";
import { DAY_MS, utcTimestamp } from "./dates";

type Attendance = BootstrapPayload["attendanceRecords"][number];

export function rosterAttendance(records: Attendance[], memberIds: Set<string>, today: number, season?: BootstrapPayload["seasons"][number]) {
  const tomorrow = today + DAY_MS;
  const seasonStart = utcTimestamp(season?.startDate ?? null);
  const seasonEnd = utcTimestamp(season?.endDate ?? null);
  const scoped = records.flatMap(record => {
    if (!memberIds.has(record.memberId)) return [];
    const time = utcTimestamp(record.date);
    if (time === null || time >= tomorrow) return [];
    if (seasonStart !== null && seasonEnd !== null && (time < seasonStart || time > seasonEnd)) return [];
    return [{ record, time }];
  }).sort((left, right) => right.record.date.localeCompare(left.record.date));

  const byMember = new Map<string, { week: number; fortnight: number; month: number; sessions: number }>();
  const byDate = new Map<string, { hours: number; members: Set<string> }>();
  for (const { record, time } of scoped) {
    if (time < today - 29 * DAY_MS) continue;
    const metrics = byMember.get(record.memberId) ?? { week: 0, fortnight: 0, month: 0, sessions: 0 };
    metrics.month += record.totalHours;
    metrics.sessions += 1;
    if (time >= today - 13 * DAY_MS) metrics.fortnight += record.totalHours;
    if (time >= today - 6 * DAY_MS) metrics.week += record.totalHours;
    byMember.set(record.memberId, metrics);

    const key = new Date(time).toISOString().slice(0, 10);
    const bucket = byDate.get(key) ?? { hours: 0, members: new Set<string>() };
    bucket.hours += record.totalHours;
    bucket.members.add(record.memberId);
    byDate.set(key, bucket);
  }

  return {
    byMember,
    recent: scoped.slice(0, 30).map(({ record }) => record),
    timeline: [...byDate].map(([date, { hours, members }]) => ({
      date, totalHours: Number(hours.toFixed(1)), memberCount: members.size,
    })).sort((left, right) => right.date.localeCompare(left.date)),
  };
}
