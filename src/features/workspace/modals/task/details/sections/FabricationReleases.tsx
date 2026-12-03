import { useLayoutEffect, useRef, useState } from "react";
import { useMachineRecord } from "@/features/workspace/shared/machineTraining/useMachineRecord";

type FileReference = { id: string; title: string; uri: string; updatedAt: string };
type Packet = { taskTitle: string; partNumber: string; revision: string; quantity: number; material: string; process: string; tolerances: string[]; requirements: string[]; files: FileReference[] };
type Command = { kind: "issue" | "acknowledge" | "inspect"; recipient?: string; instructions?: string; fileHashes?: Record<string,string>; keepUnderPriorRevision?: number;
  contact?: string; communication?: string; releaseId?: string; accepted?: number; rejected?: number; evidence?: string; receipt?: { purchaseId: string; receiptId: string } | null };
type Entry = { id: string; command: Command; packet: Packet | null; allocated: number | null; actorName: string; at: string };
type Lot = { id: string; allocated: number; accepted: number; rejected: number; acknowledged: boolean };
type Sheet = { maximumNew: number; packet: Packet | null; basis: string; issue: string | null; history: Entry[]; lots: Lot[]; canIssue: boolean; canRecord: boolean;
  needsReceipt: boolean; receipts: { purchaseId: string; receiptId: string; available: number; label: string; receivedAt: string | null }[] };

function DrawingChecksum({ file, value, setValue }: { file: FileReference; value: string; setValue: (hash: string) => void }) {
  const sequence = useRef(0);
  useLayoutEffect(() => () => { sequence.current += 1; }, []);
  const [error, setError] = useState("");
  async function hash(drawing?: File) {
    const attempt = ++sequence.current; setError(""); setValue("");
    if (!drawing) return;
    if (drawing.size > 64 * 1024 * 1024) { setError("For files over 64 MB, paste the SHA-256 from your file tool."); return; }
    try {
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await drawing.arrayBuffer()));
      if (attempt === sequence.current) setValue(Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join(""));
    } catch { if (attempt === sequence.current) setError("Could not read that file. Paste its SHA-256 below."); }
  }
  return <fieldset><legend>{file.title}</legend>
    {globalThis.crypto?.subtle && <label className="field">Calculate checksum from drawing<input type="file" onChange={e => void hash(e.target.files?.[0])} /></label>}
    <label className="field">Drawing SHA-256<input value={value} maxLength={64} onChange={e => { sequence.current++; setValue(e.target.value.trim().toLowerCase()); }} /></label>
    {error && <p role="alert">{error}</p>}
  </fieldset>;
}

function download(entry: Entry, outstanding: number, prior?: Entry, successor?: Entry) {
  const packet = entry.packet!;
  const lines = ["External fabrication drawing release", "Release ID: " + entry.id, "Issued: " + entry.at + " by " + entry.actorName,
    "For: " + entry.command.recipient, "Job: " + packet.taskTitle, "Part: " + packet.partNumber + " · Revision: " + packet.revision,
    "Quantity under this release: " + entry.allocated, "Process: " + packet.process, "Material: " + packet.material,
    "Instructions: " + entry.command.instructions, "Tolerances: " + packet.tolerances.join("; "), "Inspection requirements: " + packet.requirements.join("; ")];
  if (successor) lines.unshift(
    "SUPERSEDED DRAWING · Status as of " + new Date().toISOString(),
    "Superseded by release " + successor.id + " on " + successor.at,
    "Uninspected pieces retained when superseded: " + successor.command.keepUnderPriorRevision,
    "Pieces still outstanding under this drawing: " + outstanding,
    "Use the successor packet for all other work.", "", "Original issue follows", ""
  );
  if (prior) lines.push("Supersedes: " + prior.id, "Uninspected pieces retained under preceding release: " + entry.command.keepUnderPriorRevision);
  for (const file of packet.files) lines.push("", file.title, file.uri, "SHA-256: " + entry.command.fileHashes?.[file.id]);
  lines.push("", "Confirm the release ID and drawing checksums with the team before fabrication.");
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = "fabrication-" + entry.id + ".txt"; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function FabricationReleases({ taskId }: { taskId: string }) {
  const { data, load, busy, message } = useMachineRecord<Sheet>("/tasks/" + encodeURIComponent(taskId) + "/fabrication-releases");
  const [editing, setEditing] = useState<"issue" | "acknowledge" | "inspect" | "">("");
  const [selected, setSelected] = useState("");
  const [person, setPerson] = useState("");
  const [note, setNote] = useState("");
  const [keep, setKeep] = useState("0");
  const [accepted, setAccepted] = useState("");
  const [rejected, setRejected] = useState("0");
  const [receipt, setReceipt] = useState("");
  const [hashes, setHashes] = useState<Record<string,string>>({});
  function edit(kind: typeof editing, lotId = "") {
    setEditing(kind); setSelected(lotId); setPerson(""); setNote(""); setKeep(kind === "issue" && releases.length ? "" : "0"); setAccepted(""); setRejected("0"); setReceipt(""); setHashes({});
  }
  const releases = data?.history.filter(row => row.command.kind === "issue") ?? [];
  const chosenRelease = releases.find(row => row.id === selected);
  const previous = data?.history.at(-1)?.id ?? null;
  const selectedReceipt = data?.receipts.find(row => JSON.stringify([row.purchaseId,row.receiptId]) === receipt);
  const valid = editing === "issue" ? person.trim() && note.trim() && data?.packet?.files.every(file => /^[a-f0-9]{64}$/.test(hashes[file.id] ?? "")) && keep !== "" && Number.isInteger(Number(keep)) && Number(keep) >= 0 && data.maximumNew > Number(keep) :
    editing === "acknowledge" ? person.trim() && note.trim() : note.trim() && Number.isInteger(Number(accepted)) && Number(accepted) >= 0 && Number.isInteger(Number(rejected)) && Number(rejected) >= 0 && Number(accepted) + Number(rejected) > 0 && (!data?.needsReceipt || selectedReceipt);
  async function save() {
    if (!valid || !data) return;
    const input = editing === "issue" ? { recipient: person.trim(), instructions: note.trim(), basis: data.basis, fileHashes: hashes, keepUnderPriorRevision: Number(keep) } :
      editing === "acknowledge" ? { releaseId: selected, contact: person.trim(), communication: note.trim() } :
      { releaseId: selected, accepted: Number(accepted), rejected: Number(rejected), evidence: note.trim(), receipt: selectedReceipt ? { purchaseId: selectedReceipt.purchaseId, receiptId: selectedReceipt.receiptId } : null };
    if (await load({ kind: editing, previousId: previous, ...input })) edit("");
  }
  return <details className="task-details-section-collapse modal-wide" onToggle={e => { if (e.target === e.currentTarget && e.currentTarget.open) { edit(""); void load(); } }}>
    <summary>External drawing releases</summary>
    {busy && <p role="status">Checking releases…</p>}{message && <p role="alert">{message}</p>}
    {data && <>
      {data.issue && <p>{data.issue}</p>}
      {releases.map((entry, index) => {
        const lot = data.lots.find(row => row.id === entry.id)!;
        const remaining = lot.allocated - lot.accepted - lot.rejected;
        return <section key={entry.id}><strong>{entry.packet?.partNumber} · {entry.packet?.revision}</strong> · {entry.command.recipient} · {index === releases.length - 1 ? "Current" : "Superseded"}
          <p>Issued {new Date(entry.at).toLocaleString()} by {entry.actorName} · Accepted {lot.accepted} · Rejected {lot.rejected} · Outstanding {remaining}</p>
          <button className="ghost-button" type="button" onClick={() => download(entry, remaining, releases[index - 1], releases[index + 1])}>Download issued packet</button>
          {data.canRecord && remaining > 0 && !editing && <button className="secondary-action" type="button" onClick={() => edit(lot.acknowledged ? "inspect" : "acknowledge",lot.id)}>{lot.acknowledged ? "Inspect returned pieces" : "Record fabricator acknowledgement"}</button>}
          <details><summary>Release history</summary><ul>{data.history.filter(row => row.command.releaseId === lot.id).map(row => <li key={row.id}>{row.actorName} · {new Date(row.at).toLocaleString()} · {row.command.kind === "acknowledge" ? row.command.contact + " confirmed · " + row.command.communication : "Accepted " + row.command.accepted + ", rejected " + row.command.rejected + " · " + row.command.evidence}</li>)}</ul></details>
        </section>;
      })}
      {!releases.length && <p>No drawing packets issued.</p>}
      {data.canIssue && !data.issue && !editing && <button className="secondary-action" type="button" onClick={() => edit("issue")}>{releases.length ? "Issue superseding packet" : "Issue drawing packet"}</button>}
      {editing && <fieldset disabled={busy} className="task-details-section-grid">
        {chosenRelease && <legend>{chosenRelease.packet?.partNumber} · Revision {chosenRelease.packet?.revision} · {chosenRelease.command.recipient}</legend>}
        {editing === "issue" && data.packet && <>
          <p>{data.packet.partNumber} · Revision {data.packet.revision} · Job quantity {data.packet.quantity} · New packet quantity {Math.max(0, data.maximumNew - Number(keep))}</p>
          {data.packet.files.map(file => <DrawingChecksum key={file.id} file={file} value={hashes[file.id] ?? ""}
            setValue={value => setHashes(current => ({ ...current, [file.id]: value }))} />)}
          {releases.length > 0 && <label className="field">Uninspected pieces staying on the preceding drawing<input type="number" min="0" step="1" value={keep} onChange={e => setKeep(e.target.value)} /></label>}
        </>}
        {editing !== "inspect" && <label className="field">{editing === "issue" ? "Fabricator or sponsor receiving packet" : "Fabricator contact who acknowledged this release"}<input maxLength={500} value={person} onChange={e => setPerson(e.target.value)} /></label>}
        {editing === "inspect" && <>
          <label className="field">Pieces accepted<input type="number" min="0" value={accepted} onChange={e => setAccepted(e.target.value)} /></label>
          <label className="field">Pieces rejected<input type="number" min="0" value={rejected} onChange={e => setRejected(e.target.value)} /></label>
          {data.needsReceipt && <label className="field">Manufacturing service receipt<select value={receipt} onChange={e => setReceipt(e.target.value)}><option value="">Choose a recorded purchase receipt</option>{data.receipts.filter(row => row.available > 0).map(row => <option key={JSON.stringify([row.purchaseId,row.receiptId])} value={JSON.stringify([row.purchaseId,row.receiptId])}>{row.label} · {row.receivedAt ?? row.receiptId} · {row.available} available</option>)}</select></label>}
        </>}
        <label className="field">{editing === "issue" ? "Fabricator instructions" : editing === "acknowledge" ? "Confirmation reference or communication" : "Inspection evidence and disposition"}<textarea rows={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>
        <button type="button" className="secondary-action" disabled={!valid} onClick={() => void save()}>{editing === "issue" ? "Sign and issue" : "Record signed entry"}</button>
        <button type="button" className="ghost-button" onClick={() => edit("")}>Cancel</button>
      </fieldset>}
    </>}
    <button type="button" className="ghost-button" disabled={busy} onClick={() => { edit(""); void load(); }}>Refresh releases</button>
  </details>;
}
