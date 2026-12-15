export interface PitReturn {
  id: string;
  quantity: number;
  at: string;
  actorMemberId: string | null;
}

export interface PitLoan {
  id: string;
  materialId: string;
  team: number;
  disposition: "loan" | "donation";
  quantity: number;
  due: string | null;
  issuedAt: string;
  actorMemberId: string | null;
  returns: PitReturn[];
}

export type IssueEquipment = Pick<PitLoan, "materialId" | "team" | "disposition" | "quantity" | "due"> & { operationId: string };
export type EquipmentOperation = { kind: "issue"; body: IssueEquipment } | { kind: "return"; loanId: string; body: { operationId: string; quantity: number } };

export function outstanding(row: PitLoan) {
  return row.disposition === "donation" ? 0 : row.quantity - row.returns.reduce((sum, entry) => sum + entry.quantity, 0);
}
