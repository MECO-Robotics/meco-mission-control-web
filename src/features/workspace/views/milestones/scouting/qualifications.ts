export const stations = ["Red 1", "Red 2", "Red 3", "Blue 1", "Blue 2", "Blue 3"];

export function qualifications(source: string) {
  const matches = new Map<number, number[]>();
  if (!source.trim()) return matches;
  for (const line of source.trim().split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = line.trim().split(/\s*[,\t]\s*| +/);
    const [match, ...teams] = cells.map(Number);
    if (cells.length !== 7 || cells.some(value => !/^\d{1,5}$/.test(value) || Number(value) < 1)
      || match > 250 || matches.has(match) || new Set(teams).size !== 6) {
      throw new Error("Use one unique qualification number (1–250) and six different team numbers per row.");
    }
    matches.set(match, teams);
  }
  return matches;
}

export function scoutPlan(matches: Map<number, number[]>, assigned: { match: number; station: string }[],
  priorities: number[], scout: number) {
  const byMatch = new Map(assigned.map(slot => [slot.match, slot.station]));
  return Array.from(matches, ([match, teams]) => {
    const station = byMatch.get(match);
    // Preserve official shifts, including breaks. Only suggest unassigned work on a free sheet.
    const targets = priorities.filter(team => teams.includes(team));
    const team = station ? teams[stations.indexOf(station)] : !assigned.length ? targets[scout - 1] : undefined;
    return { match, teams, station: station ?? stations[teams.indexOf(team ?? 0)] };
  }).sort((a, b) => a.match - b.match);
}
