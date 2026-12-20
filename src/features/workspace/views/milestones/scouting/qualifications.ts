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

export interface Schedule {
  revision: string;
  team: number | null;
  matches: { match: number; teams: number[] }[];
}

export function scheduleRows(matches: Schedule["matches"]) {
  return matches.map(({ match, teams }) => [match, ...teams].join(",")).join("\n");
}

export function importSchedule(text: string) {
  if (text.length > 4_000_000) throw new Error("Choose a schedule under 4 MB.");
  if (!text.trim().startsWith("[")) return { source: text, event: "" };
  const rows: unknown[] = JSON.parse(text);
  let event = "";
  const lines: string[] = [];
  for (const row of rows) {
    const match = row as { comp_level: string; event_key: string; match_number: number;
      alliances: Record<string, { team_keys: string[] }> };
    if (match?.comp_level !== "qm") continue;
    if (!match.event_key || typeof match.event_key !== "string" || (event && event !== match.event_key))
      throw new Error("Choose a single event's qualification schedule.");
    event = match.event_key;
    const teams = ["red", "blue"].flatMap(color => {
      const keys = match.alliances?.[color]?.team_keys;
      if (!Array.isArray(keys) || keys.length !== 3 || keys.some(key => typeof key !== "string" || !/^frc\d+$/.test(key)))
        throw new Error("Each alliance needs three FRC team keys.");
      return keys.map(key => key.slice(3));
    });
    if (!Number.isInteger(match.match_number)) throw new Error("Invalid qualification number.");
    lines.push([match.match_number, ...teams].join(","));
  }
  if (!lines.length) throw new Error("No qualification matches found.");
  return { source: lines.join("\n"), event };
}

export function scheduledAlliances(schedule?: Schedule | null) {
  return (schedule?.matches ?? []).flatMap(({ match, teams }) =>
    ["Red", "Blue"].flatMap((alliance, index) => {
      const members = teams.slice(index * 3, index * 3 + 3);
      return schedule?.team && !members.includes(schedule.team) ? [] :
        [{ match: "Q" + match, alliance, teams: members }];
    }));
}
