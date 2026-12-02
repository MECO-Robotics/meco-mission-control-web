import { datePortion, timePortion } from "@/features/workspace/shared/timeline/timelineDateUtils";
import type { MeetingRecord, MilestoneRecord } from "@/types/recordsExecution";
import { CalendarClock, CalendarDays, ClipboardCheck, Dumbbell, Presentation, Trophy } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getMilestoneTypeStyle } from "@/features/workspace/shared/events/eventStyles";
import "./TimelineMilestoneLane.css";

const milestoneTypeIcons: Record<MilestoneRecord["type"], LucideIcon> = {
  practice: Dumbbell,
  competition: Trophy,
  deadline: CalendarClock,
  "internal-review": ClipboardCheck,
  demo: Presentation,
};

export interface TimelineMilestoneLaneProps {
  days: string[];
  meetings: MeetingRecord[];
  milestones: MilestoneRecord[];
  onSelectMeetingDate: (day: string) => void;
  onOpenMilestone: (id: string) => void;
}

const meetingTypeLabels: Record<MeetingRecord["meetingType"], string> = {
  general: "General meeting",
  build: "Build meeting",
  review: "Review meeting",
  outreach: "Outreach meeting",
  competition: "Competition meeting",
  other: "Meeting",
};

export function TimelineMilestoneLane({ days, meetings, milestones, onSelectMeetingDate, onOpenMilestone }: TimelineMilestoneLaneProps) {
  if (days.length === 0) return null;
  const firstDay = days[0];
  const lastDay = days[days.length - 1];
  const visibleMilestones = milestones.filter((milestone) => {
    const startAt = milestone.startAt ?? milestone.date;
    return Boolean(startAt && datePortion(startAt) <= lastDay && datePortion(milestone.endAt ?? startAt) >= firstDay);
  }).sort((left, right) => (left.startAt ?? left.date ?? "").localeCompare(right.startAt ?? right.date ?? "") || left.id.localeCompare(right.id));
  const visibleMeetings = meetings.filter((meeting) => {
    const start = meeting.startAt ?? meeting.date;
    if (!start) return false;
    const day = datePortion(start);
    return day >= firstDay && day <= lastDay;
  }).sort((left, right) => (left.startAt ?? "").localeCompare(right.startAt ?? "") || left.id.localeCompare(right.id));
  if (visibleMilestones.length === 0 && visibleMeetings.length === 0) return null;

  return (
    <div aria-label="Events" className="schedule-milestone-lane" role="region">
      <div className="schedule-milestone-label"><span>Events</span></div>
      <div className="schedule-milestone-track" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {visibleMilestones.map((milestone) => {
          const startAt = milestone.startAt ?? milestone.date;
          if (!startAt) return null;
          const startDay = datePortion(startAt);
          const endDay = datePortion(milestone.endAt ?? startAt);
          const startIndex = days.findIndex((day) => day >= startDay);
          const endIndex = days.findLastIndex((day) => day <= endDay);
          const typeStyle = getMilestoneTypeStyle(milestone.type);
          const MilestoneIcon = milestoneTypeIcons[milestone.type];
          const dates = startDay === endDay ? startDay : `${startDay} – ${endDay}`;
          const tone = milestone.type === "deadline" ? "danger" : milestone.type === "internal-review" ? "success" : "info";
          return (
            <button
              aria-label={`${milestone.title}, ${typeStyle.label}, ${dates}`}
              className="schedule-milestone-marker"
              data-tone={tone}
              key={milestone.id}
              onClick={() => onOpenMilestone(milestone.id)}
              style={{ gridColumn: `${startIndex + 1} / ${endIndex + 2}` }}
              title={`${milestone.title} · ${typeStyle.label} · ${dates}`}
              type="button"
            >
              <MilestoneIcon className="schedule-milestone-icon" size={13} aria-hidden="true" />
              <span className="schedule-milestone-title">{milestone.title}</span>
            </button>
          );
        })}
        {visibleMeetings.map((meeting) => {
          const startAt = meeting.startAt ?? meeting.date;
          if (!startAt) return null;
          const day = datePortion(startAt);
          const dayIndex = days.indexOf(day);
          const time = timePortion(startAt);
          const details = `${meeting.title} · ${meetingTypeLabels[meeting.meetingType]} · ${day}${time ? ` · ${time}` : ""}`;
          return (
            <button
              aria-label={details}
              className="schedule-milestone-marker is-meeting"
              data-tone="meeting"
              key={`meeting-${meeting.id}`}
              onClick={() => onSelectMeetingDate(day)}
              style={{ gridColumn: `${dayIndex + 1}` }}
              title={details}
              type="button"
            >
              <CalendarDays className="schedule-milestone-icon" size={13} aria-hidden="true" />
              <span className="schedule-milestone-title">{meeting.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
