import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";
import { newLocalId } from "@/lib/localWorkspace/commandValues";
import { isPackingMilestone, packingProblem, type PackingLine, type PackingManifest } from "@/lib/packingManifest";
import type { MilestoneRecord } from "@/types/recordsExecution";

type Stage = "Plan" | "Load out" | "Return";
type Count = "planned" | "packed" | "returned" | "consumed";

function manifestPath(id: string) {
  return "/milestones/" + encodeURIComponent(id) + "/packing";
}

function readManifest(id: string, onUnauthorized: () => void) {
  return requestApi<{ item: PackingManifest }>(manifestPath(id), {}, onUnauthorized).then(response => response.item);
}

export function EventPackingDialog({ milestone, milestones, onClose, onUnauthorized }: {
  onUnauthorized: () => void;
  milestone: MilestoneRecord;
  milestones: MilestoneRecord[];
  onClose: () => void;
}) {
  const expireSession = useRef(onUnauthorized);
  useEffect(() => { expireSession.current = onUnauthorized; }, [onUnauthorized]);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const [stage, setStage] = useState<Stage>("Plan");
  const [saved, setSaved] = useState<PackingManifest | null>(null);
  const [lines, setLines] = useState<PackingLine[]>([]);
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const dirty = saved !== null && JSON.stringify(lines) !== JSON.stringify(saved.lines);
  const problem = packingProblem(lines);

  useEffect(() => {
    let active = true;
    setSaved(null);
    setError("");
    readManifest(milestone.id, () => expireSession.current()).then(manifest => {
      if (!active) return;
      setSaved(manifest);
      setLines(manifest.lines);
    }).catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [milestone.id, reload]);

  function discard() {
    return !dirty || window.confirm("Discard unsaved packing counts?");
  }

  function update(id: string, patch: Partial<PackingLine>) {
    setLines(current => current.map(row => row.id === id ? { ...row, ...patch } : row));
  }

  async function save() {
    if (!saved || problem || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await requestItem<PackingManifest, Pick<PackingManifest, "revision" | "lines">>(
        manifestPath(milestone.id), "PUT", { revision: saved.revision, lines }, onUnauthorized,
      );
      if (!active.current) return;
      setSaved(result);
      setLines(result.lines);
    } catch (cause) {
      if (active.current) setError(cause instanceof Error ? cause.message : "Saving the manifest failed.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  async function copyPlan() {
    if (!source || lines.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const manifest = await readManifest(source, onUnauthorized);
      if (!active.current) return;
      if (!manifest.lines.length) setError("That event has no packing lines.");
      setLines(manifest.lines.map(row => ({ ...row, id: newLocalId(), packed: 0, returned: 0, consumed: 0 })));
    } catch (cause) {
      if (active.current) setError(cause instanceof Error ? cause.message : "Loading the earlier plan failed.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  function countField(row: PackingLine, key: Count, label: string) {
    return <label className="field">{label}
      <input type="number" min={key === "planned" ? 1 : 0} max={100000} step="1" value={Number.isNaN(row[key]) ? "" : row[key]}
        onChange={event => update(row.id, { [key]: event.currentTarget.valueAsNumber })} />
    </label>;
  }

  const templates = milestones.filter(item => item.id !== milestone.id && isPackingMilestone(item.type));
  const packedIds = new Set(saved?.lines.filter(row => row.packed > 0).map(row => row.id));
  const containerNames = new Set(lines.map(row => row.container.trim()).filter(Boolean));
  const missing = lines.reduce((total, row) => total + (stage === "Return" ? row.packed - row.returned - row.consumed : row.planned - row.packed), 0);
  function close() { if (!busy && discard()) onClose(); }

  return <ModalDialog label="Packing manifest" onClose={close}>
    <section className="modal-card modal-panel-surface">
      <div className="panel-header compact-header">
        <div><h2>Packing manifest</h2><p>{milestone.title}</p></div>
        <button type="button" className="icon-button" disabled={busy} onClick={close}>Close</button>
      </div>
      {error && <div role="alert">{error} <button type="button" disabled={busy} onClick={() => { if (discard()) setReload(value => value + 1); }}>Reload saved manifest</button></div>}
      {!saved && !error && <p role="status">Loading manifest…</p>}
      {saved && <fieldset disabled={busy} className="modal-form">
        <label className="field">Stage<select value={stage} onChange={event => setStage(event.target.value as Stage)}>
          <option>Plan</option><option>Load out</option><option>Return</option>
        </select></label>
        <p className="muted-copy">{containerNames.size} containers · {lines.length} lines
          {!problem && stage !== "Plan" && (" · " + missing + (stage === "Return" ? " unaccounted for" : " left to pack"))}</p>
        {!lines.length && stage === "Plan" && templates.length > 0 && <>
          <label className="field">Reuse another event’s plan<select value={source} onChange={event => setSource(event.target.value)}>
            <option value="">Select event</option>{templates.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
          <button type="button" className="secondary-action" disabled={!source} onClick={copyPlan}>Copy planned quantities</button>
        </>}
        {!lines.length && stage !== "Plan" && <p>Add containers and items in Plan first.</p>}
        {lines.map((row, index) => <fieldset className="field modal-wide" key={row.id}>
          <legend>{row.container || "Container"} · {row.item || "Item " + (index + 1)}</legend>
          {stage === "Plan" ? <>
            <label className="field">Container<input disabled={packedIds.has(row.id)} maxLength={120} value={row.container} onChange={event => update(row.id, { container: event.target.value })} /></label>
            <label className="field">Item<input disabled={packedIds.has(row.id)} maxLength={160} value={row.item} onChange={event => update(row.id, { item: event.target.value })} /></label>
            {countField(row, "planned", "Planned")}
            {row.packed === 0 && !packedIds.has(row.id) && <button type="button" className="secondary-action" onClick={() => setLines(current => current.filter(line => line.id !== row.id))}>Remove line</button>}
          </> : stage === "Load out" ? <>
            <p>Planned {row.planned}</p>{countField(row, "packed", "Packed")}
          </> : <>
            <p>Packed {row.packed}</p>{countField(row, "returned", "Returned")}{countField(row, "consumed", "Consumed at event")}
            {!problem && <p>Unaccounted for: {row.packed - row.returned - row.consumed}</p>}
          </>}
        </fieldset>)}
        {stage === "Plan" && lines.length < 500 && <button type="button" className="secondary-action" onClick={() => setLines(current => [...current,
          { id: newLocalId(), container: current.at(-1)?.container ?? "", item: "", planned: 1, packed: 0, returned: 0, consumed: 0 },
        ])}>Add packing line</button>}
        {problem && <p role="status">{problem}</p>}
        <div className="modal-actions modal-wide"><button type="button" className="primary-action" disabled={!dirty || Boolean(problem)} onClick={save}>{busy ? "Working…" : "Save manifest"}</button></div>
      </fieldset>}
    </section>
  </ModalDialog>;
}
