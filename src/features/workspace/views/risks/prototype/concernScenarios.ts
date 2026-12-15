import type { TaskStatus } from "@/types/common";
import type { ConcernContextTask, PrototypeConcern } from "./riskConcernPrototypeModel";

const scenarioTask = (id: string, title: string, subjectIds: string[], status: TaskStatus, blocked = false): ConcernContextTask => ({ id, title, subjectIds, status, blocked, waitingOnDependency: false, scenario: true });

const defaults = {
  status: "open",
  blocksWork: false,
  ownerLabel: "Unassigned",
  mitigation: null,
  temporaryRepair: null,
} as const;

type ScenarioFields = Omit<PrototypeConcern, "scenario" | "projectId">;
type OptionalFields = keyof typeof defaults | "milestones";

function scenarioConcern(fields: Omit<ScenarioFields, OptionalFields> & Partial<Pick<ScenarioFields, OptionalFields>>): PrototypeConcern {
  return { ...defaults, milestones: [], ...fields, projectId: "scenario-project", scenario: true };
}

export function createConcernScenarioTasks(): ConcernContextTask[] {
  return [
    scenarioTask("scenario-task-drive-inspection", "Inspect drive mount after impact", ["mechanism:scenario-drive-mount"], "not-started"),
    scenarioTask("scenario-task-intake-redesign", "Replace patched intake guard", ["mechanism:scenario-intake-guard"], "in-progress"),
    scenarioTask("scenario-task-climber-retest", "Repeat climber load test", ["mechanism:scenario-climber"], "not-started", true),
  ];
}

export function createConcernScenarios(): PrototypeConcern[] {
  return [
    scenarioConcern({
      id: "scenario-fragile-drive-mount",
      title: "Drive mount may be too fragile under a direct hit",
      detail: "The concern is suspected from the current design review; no direct-hit failure has been demonstrated.",
      severity: "high",
      subjects: [{ id: "mechanism:scenario-drive-mount", label: "Drive mount", areaLabel: "Drivetrain" }],
      evidence: [{ id: "review:scenario-drive-review", label: "Illustrative design review note", detail: "Suspected weakness; impact test not yet run.", available: true, kind: "report", role: "source" }],
      verification: { criteria: "Inspect mount after representative impact test", status: "pending" },
    }),
    scenarioConcern({
      id: "scenario-intake-ad-hoc-repair",
      title: "Intake guard was patched ad hoc; redesign remains open",
      detail: "A temporary shim restored clearance. The permanent geometry change still needs review and fit verification.",
      severity: "high",
      status: "in-progress",
      ownerLabel: "Mechanical team (illustrative)",
      subjects: [{ id: "mechanism:scenario-intake-guard", label: "Intake guard", areaLabel: "Manipulator" }],
      evidence: [{ id: "qa-finding:scenario-intake-clearance", label: "Illustrative QA finding", detail: "Guard contacted the frame during assembly.", available: true, kind: "qa-finding", role: "source" }],
      mitigation: { id: "scenario-task-intake-shim", title: "Fit temporary intake shim", status: "complete" },
      temporaryRepair: "Temporary shim fitted; permanent guard geometry remains unchanged.",
      verification: { criteria: "Check clearance across the full mechanism travel after redesign", status: "pending" },
    }),
    scenarioConcern({
      id: "scenario-climber-load-failure",
      title: "Climber bracket failed the repeated load test",
      detail: "The bracket cracked during the second recorded load cycle.",
      severity: "critical",
      blocksWork: true,
      subjects: [{ id: "mechanism:scenario-climber", label: "Climber", areaLabel: "Climber" }],
      evidence: [{ id: "test-result:scenario-climber-test", label: "Illustrative repeated load test", detail: "Recorded test status: fail. Crack observed on cycle two.", available: true, kind: "test-result", role: "source" }],
      mitigation: { id: "scenario-task-climber-retest", title: "Repeat climber load test", status: "not-started" },
      verification: { criteria: "Pass the repeated load test on the revised bracket", status: "pending" },
    }),
    scenarioConcern({
      id: "scenario-shared-belt-tension",
      title: "Belt tension drops across two linked mechanisms",
      detail: "The same tension loss is visible at both the intake and feeder interfaces.",
      severity: "medium",
      ownerLabel: "Mechanical team (illustrative)",
      subjects: [
        { id: "mechanism:scenario-intake", label: "Intake", areaLabel: "Manipulator" },
        { id: "mechanism:scenario-feeder", label: "Feeder", areaLabel: "Manipulator" },
      ],
      evidence: [{ id: "report:scenario-belt-review", label: "Illustrative inspection report", detail: "Tension loss observed at both interfaces.", available: true, kind: "report", role: "source" }],
      verification: { criteria: "Verify belt tension under a full handling cycle", status: "pending" },
    }),
    scenarioConcern({
      id: "scenario-unowned-evidence-gap",
      title: "Frame corner may interfere with the service panel",
      detail: "A concern was raised, but no evidence, owner, action, or date has been recorded.",
      severity: "medium",
      subjects: [{ id: "no-mechanism", label: "No mechanism linked", areaLabel: "No mechanism linked" }],
      evidence: [],
      verification: { criteria: "Not recorded", status: "not-recorded" },
    }),
    scenarioConcern({
      id: "scenario-linked-review-date",
      title: "Intake clearance should be reviewed at design check",
      detail: "The concern is linked to the review date; no requirement says it must be cleared before that milestone.",
      severity: "medium",
      subjects: [{ id: "mechanism:scenario-intake-clearance", label: "Intake clearance", areaLabel: "Manipulator" }],
      evidence: [],
      milestones: [{ id: "scenario-design-check", title: "Illustrative design check", date: "2026-11-12", basis: "linked" }],
      verification: { criteria: "Not recorded", status: "not-recorded" },
    }),
    scenarioConcern({
      id: "scenario-required-before-review",
      title: "Climber verification is required before design review",
      detail: "The example includes an explicit required milestone relation; the review date alone does not create that commitment.",
      severity: "high",
      subjects: [{ id: "mechanism:scenario-climber", label: "Climber", areaLabel: "Climber" }],
      evidence: [],
      milestones: [
        { id: "scenario-load-review", title: "Illustrative load review", date: "2026-11-18", basis: "required", conditions: [{ id: "scenario-condition-load-review", required: true, conditionType: "workflow-state", conditionValue: "resolved", notes: "Illustrative explicit closure requirement." }] },
        { id: "scenario-test-plan-review", title: "Illustrative test-plan review", date: "2026-11-16", basis: "linked", conditions: [{ id: "scenario-condition-test-plan", required: true, conditionType: "custom", conditionValue: "Review test plan", notes: "Review test plan; not clearance before the milestone." }] },
      ],
      verification: { criteria: "Not recorded", status: "not-recorded" },
    }),
    scenarioConcern({
      id: "scenario-unavailable-evidence",
      title: "Gearbox vibration report is unavailable",
      detail: "The concern retains its recorded report reference and makes the missing evidence visible.",
      severity: "medium",
      subjects: [{ id: "mechanism:scenario-gearbox", label: "Gearbox", areaLabel: "Drivetrain" }],
      evidence: [{ id: "report:scenario-missing-vibration-report", label: "Unavailable report · scenario-missing-vibration-report", detail: "Evidence record is unavailable.", available: false, kind: "report", role: "source" }],
      verification: { criteria: "Not recorded", status: "not-recorded" },
    }),
    scenarioConcern({
      id: "scenario-resolved-bracket-review",
      title: "Sensor bracket edge quality verified after rework",
      detail: "The revised edge passed the recorded inspection and the concern was resolved explicitly.",
      severity: "low",
      status: "resolved",
      ownerLabel: "Mechanical team (illustrative)",
      subjects: [{ id: "mechanism:scenario-sensor-bracket", label: "Sensor bracket", areaLabel: "Drivetrain" }],
      evidence: [{ id: "qa-finding:scenario-bracket-inspection", label: "Illustrative verification result", detail: "Inspection passed after rework.", available: true, kind: "qa-finding", role: "supporting" }],
      mitigation: { id: "scenario-task-bracket-rework", title: "Deburr and inspect bracket", status: "complete" },
      verification: { criteria: "Inspect all revised bracket edges", status: "verified", evidence: "Illustrative inspection passed." },
    }),
  ];
}
