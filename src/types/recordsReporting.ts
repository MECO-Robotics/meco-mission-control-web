import type { DomainReference, RiskSeverity } from "./common";

export type ReportStatus = "draft" | "submitted" | "reviewed";

export type PracticeTrial = { setup: "A" | "B" } & (
  { status: "measured"; value: number } | { status: "excluded"; reason: string }
);

export interface PracticeComparison {
  drill: string;
  metric: string;
  unit: string;
  setupA: string;
  setupB: string;
  trials: PracticeTrial[];
  decision: "A" | "B" | "retest";
  rationale: string;
}

export interface ReportRecord {
  practiceComparison?: PracticeComparison;
  id: string;
  projectId: string;
  reportType: "qa" | "practice" | "competition" | "review";
  targetRefs: DomainReference[];
  createdByMemberId: string | null;
  participantIds: string[];
  mentorId: string | null;
  requestedById: string | null;
  summary: string;
  notes: string;
  evidenceNotes?: string;
  photoUrl?: string;
  createdAt: string;
  status: ReportStatus;
  result: string | null;
  reviewedById?: string | null;
  reviewedAt?: string | null;
  followUpTaskId?: string | null;
  followUpRiskId?: string | null;
  inspectedPartInstanceIds?: string[];
  reviewOrder?: number;
  needsReverification?: boolean;
}

export interface QaFindingRecord {
  id: string;
  reportId: string | null;
  projectId: string;
  targetRefs: DomainReference[];
  title: string;
  detail: string;
  severity: RiskSeverity;
  status: "open" | "in-progress" | "resolved";
  createdAt: string;
  updatedAt: string;
  correctiveTaskId?: string | null;
  riskId?: string | null;
  /** Server-owned retest records. The platform owns reviewer attribution and other fields. */
  retests?: FindingRetestRecord[];
}

export interface FindingRetestRecord {
  /** Present on retries supported by the current API; omitted on older history. */
  operationId?: string;
  sourceType?: "qa" | "test";
  result: "pass" | "fail";
  notes: string;
  evidenceNotes?: string;
  observedAt?: string;
  reviewedAt: string;
  reviewedById: string;
  order: number;
  verificationOrder?: number;
  targetRevisions?: Record<string, string>;
  inspectedPartInstanceIds?: string[];
  supersedesId?: string;
}

export interface TestResultRecord {
  id: string;
  projectId: string;
  targetRefs: DomainReference[];
  title: string;
  status: "pass" | "fail" | "blocked";
}

export interface TestFindingRecord extends QaFindingRecord {
  testResultId: string;
}

export interface RiskRecord {
  id: string;
  createdByMemberId?: string | null;
  projectId: string;
  title: string;
  detail: string;
  category: "dependency" | "design" | "manufacturing" | "supply" | "schedule" | "qa" | "inventory" | "help" | "other";
  severity: RiskSeverity;
  status: "open" | "in-progress" | "blocked" | "resolved";
  blocksWork: boolean;
  source:
    | { kind: "manual" }
    | { kind: "task" | "task-dependency" | "qa-finding" | "test-finding" | "qa-request" | "test-result" | "report" | "event" | "milestone" | "manufacturing-details" | "part-instance" | "material"; id: string };
  relatedTargets: DomainReference[];
  mitigationTaskId: string | null;
  ownerGroupId: string | null;
  ownerMemberId: string | null;
  mitigationDueDate: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface DesignIterationRecord {
  id: string;
  sourceType: "qa" | "test";
  findingId: string;
  projectId: string;
  targetRefs: DomainReference[];
  notes: string;
  status: "planned" | "in-progress" | "complete";
  createdAt: string;
  updatedAt: string;
}
