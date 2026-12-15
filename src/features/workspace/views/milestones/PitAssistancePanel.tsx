import { useRef, useState } from "react";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";

type Kind = "request" | "offer" | "accept" | "withdraw" | "fulfill" | "cancel";
type Command = { kind: Kind; operationId: string; team?: number; need?: string; meetingPoint?: string; neededBy?: string; pickup?: string; supply?: string; note?: string; offerId?: string; replacesOfferId?: string | null };
interface Entry { command: Command; actorId: string; actorName: string; at: string }
interface Offer { id: string; team: number; supply: string; pickup: string; actorId: string; withdrawn: boolean }
interface PitRequest { id: string; history: Entry[]; offers: Offer[]; acceptedId: string | null; status: "open" | "arranged" | "fulfilled" | "cancelled" }
interface Sheet { requests: PitRequest[]; actorId: string | null; coordinator: boolean }
const actions: Record<Kind,string> = { request: "Record request", offer: "Record offer", accept: "Accept offer", withdraw: "Withdraw offer", fulfill: "Confirm handoff", cancel: "Cancel request" };

export function PitAssistancePanel({ eventId, onUnauthorized }: { eventId: string; onUnauthorized: () => void }) {
  const path = "/milestones/" + encodeURIComponent(eventId) + "/pit-assistance";
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [selection, setSelection] = useState("");
  const [closed, setClosed] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const [offerId, setOffer] = useState("");
  const [team, setTeam] = useState("");
  const [detail, setDetail] = useState("");
  const [location, setLocation] = useState("");
  const [neededBy, setNeededBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const retry = useRef({ signature: "", id: "" });
  const current = sheet?.requests.find(record => record.id === selection);
  const open = current?.status === "open" || current?.status === "arranged";
  const manages = !!sheet?.actorId && (sheet.coordinator || current?.history[0].actorId === sheet.actorId);
  function edit(action: Kind | null, offer = "") {
    setKind(action); setOffer(offer); setTeam(""); setDetail(""); setLocation(""); setNeededBy(""); setMessage("");
    retry.current = { signature: "", id: "" };
  }
  async function load() {
    setBusy(true); setSheet(null); edit(null);
    try { setSheet(await requestApi<Sheet>(path, {}, onUnauthorized)); edit(null); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : "Could not load event requests."); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!kind || busy || !sheet) return;
    const fields = kind === "request" ? { team: Number(team), need: detail, meetingPoint: location, neededBy }
      : kind === "offer" ? { team: Number(team), supply: detail, pickup: location }
      : { note: detail, ...(kind === "withdraw" || kind === "accept" ? { offerId } : {}) };
    const body = { kind, ...fields, ...(kind === "accept" ? { replacesOfferId: current?.acceptedId ?? null } : {}), ...(kind === "request" ? {} : { requestId: current?.id, previousId: current?.history.at(-1)?.command.operationId }) };
    const signature = JSON.stringify(body);
    if (retry.current.signature !== signature) retry.current = { signature, id: createClientOperationId() };
    setBusy(true); setMessage("");
    try {
      const updated = await requestItem<PitRequest, unknown>(path, "POST", { ...body, operationId: retry.current.id }, onUnauthorized);
      setSheet(previous => previous && { ...previous, requests: [...previous.requests.filter(row => row.id !== updated.id), updated] });
      setSelection(updated.id); edit(null);
      if (updated.status === "fulfilled" || updated.status === "cancelled") setClosed(true);
      setMessage("Pit request updated.");
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Could not record the pit action."); }
    finally { setBusy(false); }
  }
  function describe(entry: Entry, record: PitRequest) {
    const cmd = entry.command;
    if (cmd.kind === "request") return "Requested by team " + cmd.team + " · " + cmd.need + " · " + cmd.meetingPoint + (cmd.neededBy ? " · Needed by " + cmd.neededBy : "");
    if (cmd.kind === "offer") return "Team " + cmd.team + " offered " + cmd.supply + " · " + cmd.pickup;
    const source = record.offers.find(offer => offer.id === cmd.offerId);
    const replaced = record.offers.find(offer => offer.id === cmd.replacesOfferId);
    return ({ accept: "Accepted", withdraw: "Withdrawn", fulfill: "Fulfilled", cancel: "Cancelled" })[cmd.kind] + (source ? " · Team " + source.team + " · " + source.supply : "") + (replaced ? " · Replaced team " + replaced.team + " · " + replaced.supply : "") + " · " + cmd.note;
  }
  return <details className="modal-wide" onToggle={event => { if (event.target === event.currentTarget && event.currentTarget.open && !kind && !busy && !getLocalWorkspaceMode()) void load(); }}>
    <summary>Pit assistance requests</summary>
    {getLocalWorkspaceMode() ? <p>Sign in to coordinate requests with the event crew.</p> : <fieldset disabled={busy}>
      {sheet && <>
        <label><input type="checkbox" checked={closed} onChange={event => { setClosed(event.target.checked); setSelection(""); edit(null); }}/> Include closed requests</label>
        <label className="field">Pit request<select aria-label="Pit request" value={selection} onChange={event => { setSelection(event.target.value); edit(null); }}>
          <option value="">Choose a request</option>{sheet.requests.filter(record => closed || ["open","arranged"].includes(record.status)).map(record => {
            const ask = record.history[0].command;
            return <option key={record.id} value={record.id}>Team {ask.team} · {ask.need} · {record.status}</option>;
          })}
        </select></label>
        {sheet.actorId && !kind && <button type="button" onClick={() => edit("request")}>Record request</button>}
        {current && kind !== "request" && <>
          <p>{describe(current.history[0], current)}</p>
          {current.offers.length > 0 && <ul>{current.offers.map(offer => <li key={offer.id}>
            Team {offer.team} · {offer.supply} · {offer.pickup} · {offer.withdrawn ? "Withdrawn" : offer.id === current.acceptedId ? "Accepted" : "Available offer"}
            {open && !kind && !offer.withdrawn && <>{manages && offer.id !== current.acceptedId && <button type="button" onClick={() => edit("accept",offer.id)}>{current.acceptedId ? "Switch to" : "Accept"} team {offer.team} offer</button>}
              {(offer.actorId === sheet.actorId || sheet.coordinator) && <button type="button" onClick={() => edit("withdraw",offer.id)}>Withdraw team {offer.team} offer</button>}</>}
          </li>)}</ul>}
          {open && sheet.actorId && !kind && <><button type="button" onClick={() => edit("offer")}>Record offer</button>
            {manages && <>{current.acceptedId && <button type="button" onClick={() => edit("fulfill")}>Confirm handoff</button>}
              <button type="button" onClick={() => edit("cancel")}>Cancel request</button></>}</>}
          <details><summary>Request history</summary><ol>{current.history.map(entry => <li key={entry.command.operationId}>{describe(entry,current)} · {entry.actorName} · {new Date(entry.at).toLocaleString()}</li>)}</ol></details>
        </>}
        {kind && <form onSubmit={event => { event.preventDefault(); void save(); }}><fieldset><legend>{actions[kind]}</legend>
          {kind === "accept" && current?.acceptedId && <p>Replace the accepted offer from team {current.offers.find(offer => offer.id === current.acceptedId)?.team} with team {current.offers.find(offer => offer.id === offerId)?.team}. Confirm the switch with both pits before dispatch.</p>}
          {(kind === "request" || kind === "offer") && <label className="field">{kind === "request" ? "Requesting team" : "Offering team"}<input type="number" min="1" max="99999" step="1" required value={team} onChange={event => setTeam(event.target.value)}/></label>}
          <label className="field">{kind === "request" ? "What is needed?" : kind === "offer" ? "What can this team provide?" : "Decision or handoff note"}<input value={detail} required maxLength={400} onChange={event => setDetail(event.target.value)}/></label>
          {(kind === "request" || kind === "offer") && <label className="field">{kind === "request" ? "Request meeting point" : "Pickup or meeting point"}<input value={location} required maxLength={400} onChange={event => setLocation(event.target.value)}/></label>}
          {kind === "request" && <label className="field">Needed by (optional)<input value={neededBy} maxLength={100} onChange={event => setNeededBy(event.target.value)}/></label>}
          <button type="submit">Sign {kind === "request" || kind === "offer" ? kind : "decision"}</button><button type="button" onClick={() => edit(null)}>Discard draft</button>
        </fieldset></form>}
      </>}
      {!kind && <button type="button" onClick={() => void load()}>Refresh requests</button>}
      {message && <p role="status">{message}</p>}
    </fieldset>}
  </details>;
}
