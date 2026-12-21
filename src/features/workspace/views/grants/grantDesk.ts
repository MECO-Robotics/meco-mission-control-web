import type { reportTotals } from "@/lib/outreachEvidence";

export interface ReportObligation { id: string; title: string; due: string; leadId: string }
export type GrantCommand =
  | { kind: "open"; title: string; funder: string; deadline: string; leadId: string; requestedCents: number }
  | { kind: "screen"; eligible: boolean; criteria: string }
  | { kind: "submit"; packetId: string; submitted: string; reference: string }
  | { kind: "decision"; outcome: "awarded" | "declined"; awardedCents: number; reference: string; reports: ReportObligation[] }
  | { kind: "report"; reportId: string; submitted: string; reference: string };
export interface Grant {
  id: string;
  entries: { actor: string; actorName: string; at: string; operationId: string; command: GrantCommand; packet?: GrantDesk["packets"][number] }[];
}
export interface GrantDesk {
  grants: Grant[];
  members: { id: string; name: string }[];
  packets: Array<ReturnType<typeof reportTotals> & { id: string; title: string; from: string; through: string; activities: number }>;
  actor: string;
  canDecide: boolean;
}
export const currency = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
