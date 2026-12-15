import type { PracticeComparison } from "@/types/recordsReporting";

export function practiceStats(comparison: PracticeComparison, setup: "A" | "B") {
  const scores = comparison.trials.flatMap(run => run.setup === setup && run.status === "measured" && Number.isFinite(run.value) ? [run.value] : []).sort((a, b) => a - b);
  if (!scores.length) return "No measured trials";
  const mid = Math.floor(scores.length / 2);
  const median = scores.length % 2 ? scores[mid] : scores[mid - 1] / 2 + scores[mid] / 2;
  return scores.length + " measured · median " + median + " " + comparison.unit + " · range " + scores[0] + "–" + scores[scores.length - 1];
}

function validText(value: unknown, limit: number) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= limit;
}

export function comparisonProblem(comparison: PracticeComparison) {
  if (!comparison || ![comparison.drill, comparison.metric, comparison.unit, comparison.setupA, comparison.setupB].every(text => validText(text, 160))) {
    return "Enter the drill, measure, unit and both configuration names.";
  }
  if (comparison.setupA.trim().toLowerCase() === comparison.setupB.trim().toLowerCase()) return "Give each configuration a distinct name.";
  if (!Array.isArray(comparison.trials) || comparison.trials.length < 2 || comparison.trials.length > 200) return "Include between two and 200 runs.";
  for (const run of comparison.trials) {
    if (!run || !["A", "B"].includes(run.setup)) return "Choose a configuration for each run.";
    if (run.status === "excluded" && validText(run.reason, 500)) continue;
    if (run.status === "measured" && Number.isFinite(run.value)) continue;
    return "Enter a measurement or a reason for excluding each run.";
  }
  for (const setup of ["A", "B"]) {
    if (!comparison.trials.some(run => run.setup === setup && run.status === "measured")) return "Record a measured trial for each configuration.";
  }
  if (!["A", "B", "retest"].includes(comparison.decision) || !validText(comparison.rationale, 2000)) return "Choose a decision and record its rationale.";
  return "";
}
