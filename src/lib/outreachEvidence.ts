export interface OutreachEvidence {
  projectId: string;
  id: string;
  revision: number;
  date: string;
  durationHours?: number;
  volunteerHours?: number;
  estimatedReach?: number;
  visits: number;
  volunteers: number;
  sourceId: string;
  source: string;
  sourceUri: string;
  activity: string;
}

export interface AwardPacket {
  id: string;
  projectId: string;
  title: string;
  from: string;
  through: string;
  createdAt: string;
  evidence: OutreachEvidence[];
}

export interface OutreachRegister {
  events: { id: string; title: string; revision: number }[];
  sources: { id: string; title: string }[];
  evidence: OutreachEvidence[];
  packets: AwardPacket[];
}

export function reportTotals(rows: OutreachEvidence[]) {
  const sum = (key: "durationHours" | "volunteerHours" | "estimatedReach") =>
    rows.length && rows.every(row => row[key] != null) ? rows.reduce((n, row) => n + row[key]!, 0) : null;
  return {
    visits: rows.reduce((n, row) => n + row.visits, 0),
    volunteers: rows.reduce((n, row) => n + row.volunteers, 0),
    durationHours: sum("durationHours"), volunteerHours: sum("volunteerHours"), estimatedReach: sum("estimatedReach"),
  };
}

export function outreachTotalsLabel(total: ReturnType<typeof reportTotals>) {
  const hours = (n: number) => Number(n.toFixed(4));
  return [total.visits + " participant visits",
    total.volunteers != null && total.volunteers + " volunteer shifts",
    total.durationHours != null && hours(total.durationHours) + " activity hours",
    total.volunteerHours != null && hours(total.volunteerHours) + " volunteer hours",
    total.estimatedReach != null && "Combined estimated reach " + total.estimatedReach,
  ].filter(Boolean).join(" · ");
}

export function activitySummary(row: OutreachEvidence) {
  return [row.activity + " · " + row.date,
    [row.visits + " participant visits", row.volunteers + " volunteer shifts",
      row.durationHours != null && row.durationHours + " activity hours",
      row.volunteerHours != null && row.volunteerHours + " volunteer hours",
      row.estimatedReach != null && "Estimated reach " + row.estimatedReach,
    ].filter(Boolean).join(" · "),
    "Source · " + row.source, row.sourceUri,
  ].filter(Boolean).join("\n");
}

export function evidenceSummary(evidence: OutreachEvidence[]) {
  return [
    (evidence.length === 1 ? "1 activity" : evidence.length + " activities") + " · " + outreachTotalsLabel(reportTotals(evidence)),
    ...evidence.map(activitySummary),
  ].join("\r\n\r\n");
}

export function downloadAwardPacket(packet: AwardPacket) {
  const rows = [packet.title, packet.from + " through " + packet.through, "Frozen " + packet.createdAt,
    evidenceSummary(packet.evidence)];
  const url = URL.createObjectURL(new Blob([rows.join("\r\n")], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "outreach-evidence-" + packet.from + "-" + packet.through + ".txt";
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
