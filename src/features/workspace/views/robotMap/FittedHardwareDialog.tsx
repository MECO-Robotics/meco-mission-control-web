import { useContext, useEffect, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { WorkspaceSessionExpiry } from "@/features/workspace/shared/WorkspaceSessionExpiry";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";

type Robot = "practice" | "competition";
interface Part { instanceId: string; definitionId: string; name: string; revision: string; installed: boolean }
interface Result { id: string; title: string; status: string; basis: string; targetRevisions: Record<string, string>; instanceIds: string[]; subsystemWide: boolean }
interface Capture {
  id: string; capturedAt: string; actorName: string; request: { robot: Robot; label: string };
  parts: Part[]; results: Result[];
}
interface Sheet { installed: Part[]; history: Capture[]; results: Result[]; canCapture: boolean; basis: string }
const robots: Robot[] = ["practice", "competition"];

function FittedComparison({ first, second }: { first: Capture; second: Capture }) {
  const firstParts = new Map(first.parts.map(part => [part.instanceId, part]));
  const secondParts = new Map(second.parts.map(part => [part.instanceId, part]));
  const changed = new Set<string>();
  const rows = [];
  for (const id of new Set([...firstParts.keys(), ...secondParts.keys()])) {
    const a = firstParts.get(id);
    const b = secondParts.get(id);
    if (!!a?.installed === !!b?.installed && (!a?.installed || (a.revision && a.revision === b?.revision))) continue;
    const label = (part?: Part) => part?.installed ? part.revision || "Revision unknown" : "Absent";
    changed.add(id);
    const fitted = a?.installed ? a : b;
    const other = a?.installed ? second.parts : first.parts;
    const sameDesign = other.some(part => part.installed && part.definitionId === fitted?.definitionId && part.revision === fitted?.revision);
    const reason = !fitted?.revision || (b?.installed && !b.revision) ? "Identify the revision before relying on tests."
      : a?.installed && b?.installed ? "Revision changed. Check tests against the new revision."
      : sameDesign ? "Same design revision, different fitted units. Check individual inspection records."
      : "Fit changed. Review installation and subsystem tests.";
    rows.push(<li key={id}>
      <strong>{(a ?? b)?.name} · {id}</strong>
      <div>Practice · {label(a)}</div>
      <div>Competition · {label(b)}</div>
      <p>{reason}</p>
    </li>);
  }
  return <section><h3>Fitted differences and unknown revisions</h3>
    {rows.length ? <ul style={{ overflowWrap: "anywhere" }}>{rows}</ul> : <p>All fitted components match on their recorded revisions.</p>}
    {changed.size > 0 && <><h3>Test evidence to review</h3>
      {[first, second].map(capture => {
        const tests = capture.results.filter(result => (result.subsystemWide && result.instanceIds.length === 0) || result.instanceIds.some(id => changed.has(id)));
        return <div key={capture.id}><strong>{capture.request.label} · {capture.request.robot}</strong>
          {tests.length ? <ul>{tests.map(test => <li key={test.id}>{test.title} · {test.status} · {test.instanceIds.length
            ? "Linked units " + test.instanceIds.filter(id => changed.has(id)).join(", ")
            : "Subsystem test · confirm the setup still applies"}</li>)}</ul> : <p>No linked tests cover the changed hardware.</p>}</div>;
      })}</>}
  </section>;
}

function CaptureForm({ sheet, path, saved, cancel, setBusy, busy }: {
  sheet: Sheet; path: string; saved: (capture: Capture) => void; cancel: () => void;
  setBusy: (value: boolean) => void; busy: boolean;
}) {
  const unauthorized = useContext(WorkspaceSessionExpiry);
  const [robot, setRobot] = useState<Robot>("practice");
  const [label, setLabel] = useState("");
  const [source, setSource] = useState("");
  const [parts, setParts] = useState(sheet.installed);
  const [tests, setTests] = useState<string[]>([]);
  const [operationId] = useState(createClientOperationId);
  const [error, setError] = useState("");
  const original = sheet.history.find(row => row.id === source)?.parts ?? sheet.installed;
  const originalIds = new Set(original.map(part => part.instanceId));
  const additions = parts.filter(part => !originalIds.has(part.instanceId)).map(part => part.instanceId);
  const base = new Map([...sheet.installed, ...original].map(part => [part.instanceId, part]));
  const fitted = parts.filter(part => part.installed);
  const eligibleTests = sheet.results.filter(test => {
    const targets = fitted.filter(part => test.instanceIds.includes(part.instanceId));
    return ((test.subsystemWide && test.instanceIds.length === 0) || targets.length > 0)
      && targets.every(part => part.revision && test.targetRevisions[part.definitionId] === part.revision)
      && (test.instanceIds.length > 0 || fitted.every(part => !(part.definitionId in test.targetRevisions) || test.targetRevisions[part.definitionId] === part.revision));
  });
  const extraParts = sheet.installed.filter(part => !parts.some(row => row.instanceId === part.instanceId));
  function changeSource(id: string) {
    setSource(id);
    setParts(sheet.history.find(row => row.id === id)?.parts ?? sheet.installed);
    setTests([]);
  }
  async function save() {
    if (busy) return;
    setBusy(true); setError("");
    const changes = parts.flatMap(part => {
      const initial = base.get(part.instanceId);
      if (part.installed === initial?.installed && part.revision === initial.revision) return [];
      return [{ instanceId: part.instanceId, revision: part.revision, installed: part.installed }];
    });
    const body = { robot, label, sourceId: source || null, basis: sheet.basis, operationId, changes, additions, evidence: eligibleTests.filter(test => tests.includes(test.id)).map(({ id, basis }) => ({ id, basis })) };
    try { saved(await requestItem<Capture, typeof body>(path, "POST", body, unauthorized)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not capture fitted hardware."); }
    finally { setBusy(false); }
  }
  function edit(id: string, patch: Partial<Pick<Part, "installed" | "revision">>) {
    setParts(current => current.map(part => part.instanceId === id ? { ...part, ...patch } : part));
  }
  return <form onSubmit={event => { event.preventDefault(); void save(); }}><fieldset disabled={busy}><legend>Capture fitted hardware</legend>
    <label className="field">Robot<select aria-label="Robot" value={robot} onChange={event => setRobot(event.target.value as Robot)}>{robots.map(role => <option key={role}>{role}</option>)}</select></label>
    <label className="field">Capture label<input value={label} maxLength={120} required onChange={event => setLabel(event.target.value)} /></label>
    <label className="field">Start from<select aria-label="Start from" value={source} onChange={event => changeSource(event.target.value)}><option value="">Current installed catalog parts</option>
      {sheet.history.map(row => <option key={row.id} value={row.id}>{row.request.label} · {row.request.robot} · {new Date(row.capturedAt).toLocaleString()}</option>)}</select></label>
    {parts.length === 0 && <p>Install a catalog component on this subsystem to capture its fitted revision.</p>}
    {parts.map(part => <fieldset key={part.instanceId}><legend>{part.name} · {part.instanceId}</legend>
      <label><input type="checkbox" checked={part.installed} onChange={event => edit(part.instanceId, { installed: event.target.checked })}/> Fitted</label>
      <label className="field">Observed revision<input maxLength={80} disabled={!part.installed} value={part.revision} onChange={event => edit(part.instanceId, { revision: event.target.value })}/></label>
    </fieldset>)}
    {source && extraParts.length > 0 && <label className="field">Include replacement component<select value="" onChange={event => {
      const extra = extraParts.find(part => part.instanceId === event.target.value);
      if (extra) setParts(current => [...current, extra]);
    }}><option value="">Choose installed catalog component</option>{extraParts.map(part => <option key={part.instanceId} value={part.instanceId}>{part.name} · {part.instanceId}</option>)}</select></label>}
    {eligibleTests.length > 0 && <fieldset><legend>Tests run on this build</legend>
      {eligibleTests.map(test => <label className="field" key={test.id}><span><input type="checkbox" checked={tests.includes(test.id)} onChange={event => setTests(current => event.target.checked ? [...current, test.id] : current.filter(id => id !== test.id))}/> {test.title} · {test.status}</span></label>)}</fieldset>}
    {error && <p role="alert">{error}</p>}
    <button type="submit" disabled={!fitted.length || !label.trim()}>Save capture</button><button type="button" onClick={cancel}>Cancel</button>
  </fieldset></form>;
}

export function FittedHardwareDialog({ subsystemId, name, onClose }: { subsystemId: string; name: string; onClose: () => void }) {
  const path = "/robot-configurations/" + encodeURIComponent(subsystemId);
  const unauthorized = useContext(WorkspaceSessionExpiry);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [selection, setSelection] = useState({ practice: "", competition: "" });
  const [captureSource, setCaptureSource] = useState<Sheet | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const local = Boolean(getLocalWorkspaceMode());
  useEffect(() => {
    if (local) return;
    let current = true;
    requestApi<Sheet>(path, {}, unauthorized).then(fresh => {
      if (!current) return;
      setSheet(fresh); setError("");
      setSelection({
        practice: fresh.history.filter(row => row.request.robot === "practice").at(-1)?.id ?? "",
        competition: fresh.history.filter(row => row.request.robot === "competition").at(-1)?.id ?? "",
      });
    }).catch((cause: Error) => { if (current) setError(cause.message); });
    return () => { current = false; };
  }, [path, unauthorized, local, revision]);
  const practice = sheet?.history.find(row => row.id === selection.practice);
  const competition = sheet?.history.find(row => row.id === selection.competition);
  function saved(capture: Capture) {
    setSheet(current => current && { ...current, history: [...current.history.filter(row => row.id !== capture.id), capture] });
    setSelection(current => ({ ...current, [capture.request.robot]: capture.id }));
    setCaptureSource(null);
  }
  return <ModalDialog label="Compare fitted hardware" onClose={() => { if (!busy) onClose(); }}><section className="modal-card modal-panel-surface" style={{ color: "var(--text-copy)" }}>
    <header className="panel-header compact-header"><div><h2>Compare fitted hardware</h2><p>{name}</p></div><button className="secondary-action" type="button" disabled={busy} onClick={onClose}>Close</button></header>
    {local ? <p>Sign in to compare the team’s fitted hardware.</p> : <>
      {error && <p role="alert">{error}</p>}
      {captureSource ? <CaptureForm sheet={captureSource} path={path} saved={saved} cancel={() => setCaptureSource(null)} busy={busy} setBusy={setBusy}/> : <>
        <button className="secondary-action" type="button" onClick={() => setRevision(value => value + 1)}>Refresh captures</button>
        {sheet?.canCapture && <button className="secondary-action" type="button" onClick={() => setCaptureSource(sheet)}>Capture fitted hardware</button>}
        {sheet && <>{robots.map(role => {
          const capture = role === "practice" ? practice : competition;
          return <div key={role}><label className="field">{role === "practice" ? "Practice capture" : "Competition capture"}
            <select aria-label={role === "practice" ? "Practice capture" : "Competition capture"} value={selection[role]} onChange={event => setSelection(current => ({ ...current, [role]: event.target.value }))}>
              <option value="">Select capture</option>{sheet.history.filter(row => row.request.robot === role).map(row => <option key={row.id} value={row.id}>{row.request.label} · {new Date(row.capturedAt).toLocaleString()}</option>)}
            </select></label>{capture && <small>Captured by {capture.actorName}</small>}</div>;
        })}{practice && competition ? <FittedComparison first={practice} second={competition}/> : <p>Choose one capture from each robot to compare revisions and test coverage.</p>}</>}
      </>}
    </>}
  </section></ModalDialog>;
}
