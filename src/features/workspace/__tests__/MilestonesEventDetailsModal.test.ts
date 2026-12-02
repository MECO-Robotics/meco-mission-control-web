/// <reference types="jest" />

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { EMPTY_BOOTSTRAP } from "@/features/workspace/shared/model/bootstrapDefaults";
import { MilestonesEventDetailsModal } from "@/features/workspace/views/milestones/MilestonesEventDetailsModal";
import { MilestoneEditScheduleField } from "@/features/workspace/views/milestones/MilestonesEventDetailsModalParts";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { MilestoneRecord } from "@/types/recordsExecution";

jest.mock("react-dom", () => {
  const actual = jest.requireActual<typeof import("react-dom")>("react-dom");

  return {
    ...actual,
    createPortal: (node: React.ReactNode) => node,
  };
});

(globalThis as typeof globalThis & { React: typeof React }).React = React;

function createBootstrap(): BootstrapPayload {
  return {
    ...EMPTY_BOOTSTRAP,
    projects: [
      {
        id: "project-1",
        seasonId: "season-1",
        name: "Robot",
        projectType: "robot",
        description: "",
        status: "active",
      },
    ],
    milestones: [
      {
        id: "milestone-1",
        title: "Subsystem review",
        type: "deadline",
        status: "planned",
        seasonId: "season-1",
        startAt: "2026-05-04T12:00:00.000Z",
        endAt: null,
        description: "Review the drivebase subsystem",
        projectIds: ["project-1"],
      },
    ],
    milestoneRequirements: [
      {
        id: "milestone-1:requirement:1",
        milestoneId: "milestone-1",
        targetRefs: [{ kind: "subsystem", id: "subsystem-1" }],
        conditionType: "iteration",
        conditionValue: "iteration = 1",
        required: true,
        sortOrder: 1,
        notes: "",
      },
    ],
    subsystems: [
      {
        id: "subsystem-1",
        projectId: "project-1",
        name: "Drivebase",
        description: "",
        iteration: 1,
        isCore: true,
        parentSubsystemId: null,
        responsibleEngineerId: null,
        mentorIds: [],
      },
    ],
    tasks: [
      {
        id: "task-1",
        projectId: "project-1",
        workstreamIds: [],
        title: "Build frame rails",
        summary: "",
        subsystemIds: ["subsystem-1"],
        workTypeId: "work-type-design",
        responsibleGroupId: null,
        mechanismIds: [],
        partInstanceIds: [],
        scheduleRefs: [],
        requestedById: null,
        ownerId: null,
        assigneeIds: [],
        mentorId: null,
        startDate: "2026-05-01",
        dueDate: "2026-05-03",
        priority: "medium",
        status: "complete",

        checklistItems: [],
        manufacturingDetails: null,
        estimatedHours: 0,
        actualHours: 0,
        requiresDocumentation: false,
      },
    ],
  };
}

describe("MilestonesEventDetailsModal", () => {
  it("renders readiness as a list of milestone requirements and states", () => {
    const bootstrap = createBootstrap();
    const milestone = bootstrap.milestones[0] as MilestoneRecord;
    const modalPortalTarget = {} as HTMLElement;
    const markup = renderToStaticMarkup(
      React.createElement(MilestonesEventDetailsModal, {
        activeMilestone: milestone,
        bootstrap,
        milestoneModalMode: "detail",
        modalPortalTarget,
        onClose: jest.fn(),
        onEditMilestone: jest.fn(),
        projectsById: {
          "project-1": bootstrap.projects[0],
        },
      }),
    );

    expect(markup).toContain("Requirements");
    expect(markup).toContain("Drivebase");
    expect(markup).toContain("Subsystem");
    expect(markup).toContain("Required");
    expect(markup).toContain("Complete");
    expect(markup).toContain("Iteration 1");
    expect(markup).toContain("task-detail-inline-edit-trigger-summary");
    expect(markup).toContain("task-detail-inline-edit-trigger-inline");
    expect(markup).toContain("milestone-detail-inline-value");
  });

  it("renders the task-style shell for milestone editing", () => {
    const bootstrap = createBootstrap();
    const milestone = bootstrap.milestones[0] as MilestoneRecord;
    const modalPortalTarget = {} as HTMLElement;
    const markup = renderToStaticMarkup(
      React.createElement(MilestonesEventDetailsModal, {
        activeMilestone: milestone,
        bootstrap,
        isDeletingMilestone: false,
        isSavingMilestone: false,
        milestoneDraft: {
          title: milestone.title,
          type: milestone.type,
          status: milestone.status,
          description: milestone.description,
          projectIds: milestone.projectIds,
        },
        milestoneEndDate: "",
        milestoneEndTime: "",
        milestoneError: null,
        milestoneModalMode: "edit",
        milestoneStartDate: "2026-05-04",
        milestoneStartTime: "12:00",
        modalPortalTarget,
        onClose: jest.fn(),
        onDelete: jest.fn(),
        onEditMilestone: jest.fn(),
        onSubmit: jest.fn(),
        projectsById: {
          "project-1": bootstrap.projects[0],
        },
        setMilestoneDraft: jest.fn(),
        setMilestoneEndDate: jest.fn(),
        setMilestoneEndTime: jest.fn(),
        setMilestoneStartDate: jest.fn(),
        setMilestoneStartTime: jest.fn(),
      }),
    );

    expect(markup).toContain("milestone-edit-modal");
    expect(markup).toContain('aria-label="Close milestone details"');
    expect(markup).toContain("task-detail-inline-edit-title-shell");
    expect(markup).toContain("task-detail-inline-edit-trigger-summary");
    expect(markup).toContain("task-detail-inline-edit-trigger-chip");
    expect(markup).toContain("task-detail-inline-edit-shell");
    expect(markup).not.toContain("task-detail-inline-edit-input-title");
    expect(markup).toContain("Save milestone");
  });
});

it("lets an existing undated milestone keep an empty schedule in the edit form", () => {
  const markup = renderToStaticMarkup(React.createElement(MilestoneEditScheduleField, {
    activeMilestone: { ...createBootstrap().milestones[0], date: null, startAt: null, endAt: null, dateLabel: "TBD" },
    editingField: "schedule", milestoneStartDate: "", milestoneStartTime: "", milestoneEndDate: "", milestoneEndTime: "",
    setEditingField: jest.fn(), setMilestoneEndDate: jest.fn(), setMilestoneEndTime: jest.fn(),
    setMilestoneStartDate: jest.fn(), setMilestoneStartTime: jest.fn(),
  }));
  expect(markup).toMatch(/aria-label="Start date"/);
  expect(markup).not.toMatch(/required/);
});

it("previews the draft schedule after switching to a different inline field", () => {
  const activeMilestone = { ...createBootstrap().milestones[0], date: "2026-10-01", startAt: null, endAt: null, dateLabel: "TBD" };
  const fields = {
    activeMilestone, editingField: "title" as const,
    milestoneStartDate: "2026-10-08", milestoneStartTime: "", milestoneEndDate: "", milestoneEndTime: "",
    setEditingField: jest.fn(), setMilestoneEndDate: jest.fn(), setMilestoneEndTime: jest.fn(),
    setMilestoneStartDate: jest.fn(), setMilestoneStartTime: jest.fn(),
  };
  const render = (props: Partial<React.ComponentProps<typeof MilestoneEditScheduleField>> = {}) =>
    renderToStaticMarkup(React.createElement(MilestoneEditScheduleField, { ...fields, ...props }));
  const displayedDate = new Date("2026-10-08T12:00:00").toLocaleDateString();
  expect(render()).toContain(displayedDate);
  const removedTimes = render({ activeMilestone: { ...activeMilestone, startAt: "2026-10-01T09:00:00", endAt: "2026-10-01T11:00:00" } });
  expect(removedTimes).toContain(displayedDate);
  expect(removedTimes).not.toContain(" to ");
  expect(render({ activeMilestone: { ...activeMilestone, date: null }, milestoneStartDate: "" })).toContain("TBD");
  const sameDay = render({ milestoneStartTime: "09:00", milestoneEndTime: "10:15" });
  expect(sameDay).toContain(new Date("2026-10-08T10:15:00").toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }));
});
