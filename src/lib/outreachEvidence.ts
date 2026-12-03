export interface OutreachEvidence {
  projectId: string;
  id: string;
  revision: number;
  date: string;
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
  return rows.reduce((sum, row) => ({
    visits: sum.visits + row.visits, volunteers: sum.volunteers + row.volunteers,
  }), { visits: 0, volunteers: 0 });
}

export function downloadAwardPacket(packet: AwardPacket) {
  const total = reportTotals(packet.evidence);
  const rows = [packet.title, packet.from + " through " + packet.through, "Frozen " + packet.createdAt,
    packet.evidence.length + " activities; " + total.visits + " participant visits; " + total.volunteers + " volunteer shifts"];
  for (const row of packet.evidence) {
    rows.push("", row.date + "  " + row.activity, row.visits + " participant visits; " + row.volunteers + " volunteer shifts",
      "Source: " + row.source, row.sourceUri);
  }
  const url = URL.createObjectURL(new Blob([rows.join("\r\n")], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "outreach-evidence-" + packet.from + "-" + packet.through + ".txt";
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
