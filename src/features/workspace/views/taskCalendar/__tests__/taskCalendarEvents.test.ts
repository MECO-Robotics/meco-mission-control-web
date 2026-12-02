import { EMPTY_BOOTSTRAP } from "@/features/workspace/shared/model/bootstrapDefaults";
import { buildTaskCalendarEvents, isTaskDueSoon } from "@/features/workspace/views/taskCalendar/taskCalendarEvents";
import type { BootstrapPayload } from "@/types/bootstrap";

const base = (): BootstrapPayload => ({
  ...structuredClone(EMPTY_BOOTSTRAP),
  seasons: [{ id: "season-1", teamId: "team", name: "2026", type: "season", startDate: "2026-01-01", endDate: "2026-12-31" }],
  projects: [{ id: "robot", seasonId: "season-1", name: "Robot", projectType: "robot", description: "", status: "active" }],
  meetings: [{ id: "meeting", seasonId: "season-1", projectIds: ["robot"], title: "Build night", meetingType: "build", startAt: "2026-05-07T18:00:00", endAt: "2026-05-07T20:00:00", location: "Lab", description: "" }],
  events: [{ id: "event", seasonId: "season-1", projectIds: ["robot"], title: "District competition", eventType: "competition", startAt: "2026-05-08", endAt: "2026-05-09", location: "Arena", description: "" }],
  milestones: [{ id: "milestone", seasonId: "season-1", projectIds: ["robot"], title: "Robot review", type: "internal-review", status: "planned", startAt: "2026-05-09", endAt: null, description: "", readinessStatus: "not-ready" }],
});

describe("buildTaskCalendarEvents", () => {
  it("treats a local date-only deadline as due today", () => {
    expect(isTaskDueSoon("2026-05-07", new Date(2026, 4, 7, 8))).toBe(true);
  });

  it("shows meetings, events, and milestones together in Schedule with project context", () => {
    const bootstrap = base();
    const events = buildTaskCalendarEvents({
      activePersonFilter: [], bootstrap, isAllProjectsView: true,
      projectsById: Object.fromEntries(bootstrap.projects.map((project) => [project.id, project])),
    });
    expect(events.map(({ id }) => id)).toEqual(["milestone:milestone", "meeting:meeting", "event:event"]);
    expect(events.find(({ id }) => id === "meeting:meeting")).toMatchObject({
      start: "2026-05-07T18:00:00", title: "Robot | Meeting: Build night",
      extendedProps: { type: "meeting" },
    });
    expect(events.find(({ id }) => id === "event:event")).toMatchObject({
      start: "2026-05-08", title: "Robot | District competition",
      extendedProps: { type: "event", status: "competition" },
    });
  });

  it("omits undated records from the day agenda", () => {
    const bootstrap = base();
    for (const record of [...bootstrap.milestones, ...bootstrap.meetings, ...bootstrap.events]) {
      record.startAt = null;
      record.dateLabel = "TBD";
    }
    expect(buildTaskCalendarEvents({ activePersonFilter: [], bootstrap, isAllProjectsView: true, projectsById: {} })).toEqual([]);
  });

  it("filters project-owned schedule records to the active project", () => {
    const bootstrap = base();
    bootstrap.events.push({ id: "outreach-event", seasonId: "season-1", projectIds: ["outreach"], title: "Outreach", eventType: "other", startAt: "2026-05-10", endAt: null, location: "", description: "" });
    const events = buildTaskCalendarEvents({
      activePersonFilter: [], bootstrap, isAllProjectsView: false,
      projectsById: Object.fromEntries(bootstrap.projects.map((project) => [project.id, project])),
    });
    expect(events.map(({ id }) => id)).toContain("event:event");
    expect(events.map(({ id }) => id)).not.toContain("event:outreach-event");
  });

  it("uses the Task deadline as the only manufacturing work deadline in Schedule", () => {
    const bootstrap = base();
    bootstrap.tasks.push({
      id: "manufacturing-task", projectId: "robot", workTypeId: "robot:manufacturing", responsibleGroupId: null,
      workstreamIds: [], title: "Fabricate gearbox plate", summary: "", subsystemIds: [], mechanismIds: [],
      partInstanceIds: [], scheduleRefs: [], requestedById: null, ownerId: null, assigneeIds: [], mentorId: null,
      startDate: "2026-05-01", dueDate: "2026-05-12", priority: "high", status: "in-progress", checklistItems: [],
      manufacturingDetails: {
        part: { kind: "provisional", partNumber: "GB-01", revision: "A" }, quantity: 1, processId: "cnc",
        fulfillmentSource: "in-house", material: { kind: "specified-material", name: "Aluminum" },
        fileArtifactIds: [], tolerances: [], qaRequirements: [],
      }, estimatedHours: 0, actualHours: 0, requiresDocumentation: false,
    });
    const events = buildTaskCalendarEvents({
      activePersonFilter: [], bootstrap, isAllProjectsView: false,
      projectsById: Object.fromEntries(bootstrap.projects.map((project) => [project.id, project])),
    });

    expect(events.filter(({ extendedProps }) => extendedProps.type === "task-due")).toMatchObject([
      { id: "task:manufacturing-task", start: "2026-05-12" },
    ]);
  });
});
