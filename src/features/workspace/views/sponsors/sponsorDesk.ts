export interface SponsorLead { id: string; name: string }
export interface Commitment { id: string; title: string; due: string; party: "sponsor" | "team" }
export type SponsorCommand =
  | { kind: "open"; sponsor: string; agreement: string; renewal: string; leadId: string }
  | { kind: "promise"; commitment: Commitment }
  | { kind: "complete"; id: string; completed: string; evidence: string }
  | { kind: "handoff"; leadId: string; note: string }
  | { kind: "withdraw"; note: string }
  | { kind: "accept"; note: string }
  | { kind: "renew"; nextId: string; projectId: string; agreement: string; renewal: string; leadId: string };
export interface SponsorAgreement {
  id: string;
  period: { projectId: string; sponsor: string; agreement: string; renewal: string; previous?: { id: string; projectId: string; agreement: string }; signedAt: string; signedBy: SponsorLead; lead: SponsorLead; commitments: Commitment[] };
  history: { signer: SponsorLead; at: string; operationId: string; command: SponsorCommand; incoming?: SponsorLead }[];
  predecessor?: Omit<SponsorAgreement, "predecessor">;
  owner: SponsorLead; incoming?: SponsorLead; renewed: string;
  commitments: (Commitment & { completed: string; evidence: string })[];
}
export interface SponsorDesk {
  actor: string; mentor: boolean; records: SponsorAgreement[];
  targets: { id: string; name: string; leads: SponsorLead[] }[];
}
export const actionLabels = {
  open: "Open agreement", promise: "Add commitment", complete: "Record fulfillment",
  handoff: "Propose lead handoff", accept: "Accept handoff", withdraw: "Withdraw handoff", renew: "Renew agreement",
};
