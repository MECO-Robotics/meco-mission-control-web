import { comparisonProblem, practiceStats } from "@/lib/practiceComparison";
import type { PracticeComparison, PracticeTrial } from "@/types/recordsReporting";

export function emptyComparison(): PracticeComparison {
  return {
    drill: "", metric: "", unit: "", setupA: "", setupB: "", decision: "retest", rationale: "",
    trials: ["A", "B"].map(setup => ({ setup: setup as "A" | "B", status: "measured", value: NaN })),
  };
}

export function PracticeComparisonFields({ value, change }: { value: PracticeComparison; change: (next: PracticeComparison) => void }) {
  function update(index: number, trial: PracticeTrial) {
    change({ ...value, trials: value.trials.map((row, i) => i === index ? trial : row) });
  }
  return <fieldset className="field modal-wide">
    <legend>Configuration comparison</legend>
    {([["drill", "Repeatable drill and conditions"], ["metric", "Measure"], ["unit", "Unit"], ["setupA", "Configuration A"], ["setupB", "Configuration B"]] as const).map(([key, label]) =>
      <label key={key} className="field">{label}<input required maxLength={160} value={value[key]} onChange={e => change({ ...value, [key]: e.target.value })} /></label>)}
    {value.trials.map((trial, index) => <fieldset key={index} className="field">
      <legend>Run {index + 1}</legend>
      <label>Configuration<select aria-label={`Configuration for run ${index + 1}`} value={trial.setup} onChange={e => update(index, { ...trial, setup: e.target.value as "A" | "B" })}>
        <option value="A">{value.setupA || "A"}</option><option value="B">{value.setupB || "B"}</option>
      </select></label>
      <label className="checkbox-field"><input type="checkbox" checked={trial.status === "excluded"} onChange={e => update(index, e.target.checked
        ? { setup: trial.setup, status: "excluded", reason: "" } : { setup: trial.setup, status: "measured", value: NaN })} />Exclude disrupted run</label>
      {trial.status === "excluded" ? <label>Reason<input required maxLength={500} value={trial.reason} onChange={e => update(index, { ...trial, reason: e.target.value })} /></label> :
        <label>{value.metric || "Measurement"} ({value.unit || "unit"})<input required type="number" step="any" value={Number.isFinite(trial.value) ? trial.value : ""} onChange={e => update(index, { ...trial, value: e.target.valueAsNumber })} /></label>}
      <button type="button" className="secondary-action" onClick={() => change({ ...value, trials: value.trials.filter((_, i) => i !== index) })}>Remove run {index + 1}</button>
    </fieldset>)}
    <button type="button" className="secondary-action" disabled={value.trials.length >= 200} onClick={() => change({ ...value, trials: [...value.trials, { setup: "A", status: "measured", value: NaN }] })}>Record another run</button>
    <p>A · {practiceStats(value, "A")}<br />B · {practiceStats(value, "B")}</p>
    <label className="field">Decision<select aria-label="Decision" value={value.decision} onChange={e => change({ ...value, decision: e.target.value as PracticeComparison["decision"] })}>
      <option value="retest">Run another test</option><option value="A">{value.setupA || "Configuration A"}</option><option value="B">{value.setupB || "Configuration B"}</option>
    </select></label>
    <label className="field">Decision rationale<textarea required maxLength={2000} value={value.rationale} onChange={e => change({ ...value, rationale: e.target.value })} /></label>
    {comparisonProblem(value) && <p>{comparisonProblem(value)}</p>}
  </fieldset>;
}
