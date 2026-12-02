import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TimelineMilestoneLane } from "../TimelineMilestoneLane";
import type { MeetingRecord, MilestoneRecord } from "@/types/recordsExecution";

const days = ["2026-04-01", "2026-04-02", "2026-04-03"];
function milestone(id: string, startAt: string, endAt: string | null = null): MilestoneRecord {
  return { id, title: id, startAt, endAt, projectIds: [], seasonId: "season", description: "", status: "planned", type: "deadline" };
}
function meeting(id: string, startAt: string): MeetingRecord {
  return { id, title: id, startAt, endAt: null, projectIds: [], seasonId: "season", meetingType: "build", location: "", description: "" };
}
const laneCallbacks = { onOpenMilestone: jest.fn(), onSelectMeetingDate: jest.fn() };

it("shows inclusive interval overlaps and clamps markers to the visible days", () => {
  const markup = renderToStaticMarkup(React.createElement(TimelineMilestoneLane, {
    days,
    meetings: [],
    milestones: [
      milestone("starts-before", "2026-03-30", "2026-04-01"),
      milestone("ends-after", "2026-04-03", "2026-04-05"),
      milestone("same-day", "2026-04-02"),
      milestone("outside", "2026-04-04"),
    ],
    ...laneCallbacks,
  }));
  expect(markup).toContain("starts-before");
  expect(markup).toContain("ends-after");
  expect(markup).toContain("same-day");
  expect(markup).not.toContain("outside");
  expect(markup).toContain("grid-column:1 / 2");
  expect(markup).toContain("grid-column:3 / 4");
  expect(markup).toContain("grid-column:2 / 3");
  expect(markup).toContain("Deadline, 2026-03-30 – 2026-04-01");
});

it("renders no lane without visible milestones", () => {
  expect(TimelineMilestoneLane({ days: [], meetings: [], milestones: [], ...laneCallbacks })).toBeNull();
  expect(TimelineMilestoneLane({ days, meetings: [], milestones: [milestone("outside", "2026-05-01")], ...laneCallbacks })).toBeNull();
});

it.each([
  ["practice", "dumbbell"],
  ["competition", "trophy"],
  ["deadline", "calendar-clock"],
  ["internal-review", "clipboard-check"],
  ["demo", "presentation"],
] as const)("uses the %s icon for its compact marker", (type, icon) => {
  const record = { ...milestone("review", "2026-04-02"), type };
  const markup = renderToStaticMarkup(React.createElement(TimelineMilestoneLane, { days, meetings: [], milestones: [record], ...laneCallbacks }));
  expect(markup).toContain(`lucide-${icon}`);
  expect(markup).toContain('aria-label="review,');
  expect(markup).toContain('class="schedule-milestone-title">review</span>');
});

it("opens the selected marker through a native button", () => {
  const onOpenMilestone = jest.fn();
  const lane = TimelineMilestoneLane({ days, meetings: [], milestones: [milestone("integration", "2026-04-02")], onOpenMilestone, onSelectMeetingDate: jest.fn() });
  const track = lane!.props.children[1];
  const marker = track.props.children[0][0];
  expect(marker.type).toBe("button");
  marker.props.onClick();
  expect(onOpenMilestone).toHaveBeenCalledWith("integration");
});

it("shows compact meeting markers with meeting details and selects their date", () => {
  const onSelectMeetingDate = jest.fn();
  const markup = renderToStaticMarkup(React.createElement(TimelineMilestoneLane, {
    days,
    meetings: [meeting("Design sync", "2026-04-02T14:30")],
    milestones: [],
    onOpenMilestone: jest.fn(),
    onSelectMeetingDate,
  }));
  expect(markup).toContain('aria-label="Design sync · Build meeting · 2026-04-02 · 14:30"');
  expect(markup).toContain("lucide-calendar-days");
  expect(markup).toContain('class="schedule-milestone-title">Design sync</span>');

  const lane = TimelineMilestoneLane({ days, meetings: [meeting("Design sync", "2026-04-02T14:30")], milestones: [], onOpenMilestone: jest.fn(), onSelectMeetingDate });
  const marker = lane!.props.children[1].props.children[1][0];
  marker.props.onClick();
  expect(onSelectMeetingDate).toHaveBeenCalledWith("2026-04-02");
});

it("places offset milestones and meetings on the editor's local day and opens that day's agenda", () => {
  const start = "2026-10-01T00:15:12+09:00";
  const stamp = new Date(start);
  const day = stamp.toLocaleDateString("en-CA");
  const clock = [stamp.getHours(), stamp.getMinutes()].map((value) => String(value).padStart(2, "0")).join(":");
  const data = { days: [day], meetings: [meeting("Build", start)], milestones: [milestone("Review", start)], ...laneCallbacks };
  const markup = renderToStaticMarkup(React.createElement(TimelineMilestoneLane, data));
  expect(markup).toContain(`Review, Deadline, ${day}`);
  expect(markup).toContain(`Build · Build meeting · ${day} · ${clock}`);
  TimelineMilestoneLane(data)!.props.children[1].props.children[1][0].props.onClick();
  expect(laneCallbacks.onSelectMeetingDate).toHaveBeenCalledWith(day);
});
