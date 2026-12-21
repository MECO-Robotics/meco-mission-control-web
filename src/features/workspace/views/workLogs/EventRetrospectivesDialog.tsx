import { workspaceNow, workspaceUtcDay } from "@/lib/dateUtils";
import { useContext, useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { WorkspaceSessionExpiry } from "@/features/workspace/shared/WorkspaceSessionExpiry";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";

interface EventRef {
  id: string;
  title: string;
  date: string;
  endDate?: string;
  startAt?: string|null;
}
interface Line {
  id: string;
  item: string;
  container: string;
  planned: number;
  packed: number;
}
type Event = EventRef & { startAt: string | null; revision: number; lines: Line[] };
function hasStarted(event: Event) {
  return event.startAt ? Date.parse(event.startAt) <= workspaceNow().getTime() : event.date <= workspaceUtcDay();
}
type Kind = "open" | "implement" | "verify" | "revise" | "reschedule";
interface Work {
  id: string;
  taskTitle: string;
  notes: string;
  date: string | null;
}
interface Entry {
  actorName: string;
  recordedAt: string;
  ownerName?: string;
  target?: EventRef;
  manifestLine?: Line | null;
  command: {
    kind: Kind;
    operationId: string;
    issue?: string;
    change?: string;
    check?: string;
    ownerId?: string;
    nextEventId?: string;
    evidence?: string;
    outcome?: string;
    logContext?: string;
    reason?: string;
  };
}
interface Action {
  id: string;
  source: EventRef;
  workLog: Work;
  history: Entry[];
}
interface Sheet {
  actions: Action[];
  crew: { id: string; name: string }[];
  events: Event[];
  workLogs: Work[];
  actorId: string | null;
  lead: boolean;
}
const titles: Record<Kind, string> = {
  open: "Plan corrective action",
  implement: "Record implementation",
  verify: "Verify at target event",
  revise: "Plan another check",
  reschedule: "Change verification plan",
};
function status(record: Action) {
  const last = record.history.at(-1)?.command;
  if (!last) return "";
  if (last.kind === "verify")
    return (
      {
        effective: "Verified effective",
        recurred: "Recurred",
        inconclusive: "Inconclusive",
      }[last.outcome ?? ""] ?? "Verified"
    );
  return last.kind === "implement" ? "Awaiting event check" : "Assigned";
}

function RetrospectiveRegister({ projectId, create }: { projectId: string; create: boolean }) {
  const path =
    "/event-retrospectives/" + encodeURIComponent(projectId);
  const unauthorized = useContext(WorkspaceSessionExpiry);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [selected, setSelected] = useState("");
  const [mode, setMode] = useState<Kind | null>(create ? "open" : null);
  const [source, setSource] = useState("");
  const [logId, setLogId] = useState("");
  const [issue, setIssue] = useState<string | null>("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const retry = useRef({ signature: "", id: "" });
  const local = Boolean(getLocalWorkspaceMode());
  useEffect(() => {
    if (local) return;
    let current = true;
    requestApi<Sheet>(path, {}, unauthorized)
      .then((fresh) => {
        if (current) {
          setSheet(fresh);
          setError("");
        }
      })
      .catch((cause: Error) => {
        if (current) setError(cause.message);
      });
    return () => {
      current = false;
    };
  }, [local, path, unauthorized, refresh]);
  const record = sheet?.actions.find((row) => row.id === selected);
  const last = record?.history.at(-1);
  const plan =
    record &&
    [...record.history]
      .reverse()
      .find((entry) =>
        ["open", "revise", "reschedule"].includes(entry.command.kind),
      );
  const target = sheet?.events.find((row) => row.id === plan?.target?.id);
  const own = Boolean(
    sheet?.actorId && (sheet.lead || plan?.command.ownerId === sheet.actorId),
  );
  function edit(next: Kind | null) {
    setMode(next);
    setSource("");
    setLogId("");
    setIssue("");
    setError("");
    retry.current = { signature: "", id: "" };
  }
  async function save(form: HTMLFormElement) {
    if (!mode || !sheet || pending) return;
    const data = new FormData(form);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const body: Record<string, unknown> = { kind: mode };
    if (mode !== "open") {
      body.actionId = record?.id;
      body.previousId = last?.command.operationId;
    }
    if (mode === "open") {
      body.eventId = source;
      body.workLogId = logId;
      body.logContext = field("logContext");
      body.issue = field("issue");
    }
    if (mode === "reschedule") body.reason = field("reason");
    if (mode === "open" || mode === "revise" || mode === "reschedule") {
      body.nextEventId = field("next");
      body.ownerId = field("owner");
      body.change = field("change");
      body.check = field("check");
    }
    if (mode === "implement") {
      body.lineId = field("line") || null;
      body.manifestRevision = body.lineId ? target?.revision : null;
    }
    if (mode === "verify") body.outcome = field("outcome");
    if (mode === "implement" || mode === "verify")
      body.evidence = field("evidence");
    const signature = JSON.stringify(body);
    if (retry.current.signature !== signature)
      retry.current = { signature, id: createClientOperationId() };
    setPending(true);
    setError("");
    try {
      const updated = await requestItem<Action, unknown>(
        path,
        "POST",
        { ...body, operationId: retry.current.id },
        unauthorized,
      );
      setSheet(
        (current) =>
          current && {
            ...current,
            actions: [
              ...current.actions.filter((row) => row.id !== updated.id),
              updated,
            ],
          },
      );
      setSelected(updated.id);
      edit(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not sign the retrospective action.",
      );
    } finally {
      setPending(false);
    }
  }
  const sourceEvent = sheet?.events.find((row) => row.id === source);
  const sourceLog = sheet?.workLogs.find((row) => row.id === logId);
  const sourceNotes = sourceLog?.notes?.trim() ?? "";
  const verifyEvent =
    record &&
    [...record.history]
      .reverse()
      .find((entry) => entry.command.kind === "verify")?.target;
  const after =
    mode === "revise"
      ? (verifyEvent ?? plan?.target)
      : mode === "reschedule"
        ? (verifyEvent ?? record?.source)
        : sourceEvent;
  const duringEvent = (log: Work) => Boolean(sourceEvent && log.date &&
    log.date >= sourceEvent.date && log.date <= (sourceEvent.endDate ?? sourceEvent.date));
  const background = sourceEvent && sourceLog && !duringEvent(sourceLog);
  const logs = sheet?.workLogs ?? [];
  if (local)
    return (
      <p>Sign in to share retrospective actions and verification evidence.</p>
    );
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {!mode && (
        <button
          type="button"
          onClick={() => {
            setSheet(null);
            setRefresh((n) => n + 1);
          }}
        >
          Refresh actions
        </button>
      )}
      {sheet && (
        <fieldset disabled={pending}>
          {!mode && (
            <>
              <label className="field">
                Corrective action
                <select
                  aria-label="Corrective action"
                  value={selected}
                  onChange={(event) => {
                    setSelected(event.target.value);
                    edit(null);
                  }}
                >
                  <option value="">Choose action</option>
                  {sheet.actions.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.history[0].command.issue} · {status(row)}
                    </option>
                  ))}
                </select>
              </label>

            </>
          )}
          {record && mode !== "open" && (
            <>
              <h3>{record.history[0].command.issue}</h3>
              <p>
                {record.source.title} · {record.source.date}
              </p>
              <p>
                Source work log · {record.workLog.date ?? "Undated"} ·{" "}
                {record.workLog.taskTitle} · {record.workLog.notes}
                {record.history[0].command.logContext && (
                  <small>
                    {" "}
                    · Background evidence:{" "}
                    {record.history[0].command.logContext}
                  </small>
                )}
              </p>
              <ol>
                {record.history.map((entry) => (
                  <li key={entry.command.operationId}>
                    <strong>{titles[entry.command.kind]}</strong> ·{" "}
                    {entry.actorName} ·{" "}
                    {new Date(entry.recordedAt).toLocaleString()}
                    {entry.command.reason && <p>{entry.command.reason}</p>}
                    {entry.target && entry.command.kind !== "verify" && (
                      <p>
                        {entry.ownerName} · {entry.target.title} ·{" "}
                        {entry.target.date}
                        <br />
                        {entry.command.change}
                        <br />
                        Verification criterion · {entry.command.check}
                      </p>
                    )}
                    {entry.command.evidence && (
                      <p>
                        {entry.command.outcome && entry.command.outcome + " · "}
                        {entry.command.evidence}
                      </p>
                    )}
                    {entry.manifestLine && (
                      <p>
                        {entry.manifestLine.container} ·{" "}
                        {entry.manifestLine.item} · {entry.manifestLine.packed}{" "}
                        of {entry.manifestLine.planned} packed
                      </p>
                    )}
                  </li>
                ))}
              </ol>
              {!mode &&
                own &&
                (last?.command.kind === "open" ||
                  last?.command.kind === "revise" ||
                  last?.command.kind === "reschedule") && (
                  <button type="button" onClick={() => edit("implement")}>
                    Record implementation
                  </button>
                )}
              {!mode &&
                sheet.actorId &&
                last?.command.kind === "implement" &&
                (target && hasStarted(target) ? (
                  <button type="button" onClick={() => edit("verify")}>
                    Verify at target event
                  </button>
                ) : (
                  <p>
                    Verification opens {target?.startAt ? new Date(target.startAt).toLocaleString() : target?.date ?? plan?.target?.date}.
                  </p>
                ))}
              {!mode && own && last?.command.kind !== "verify" && (
                <button type="button" onClick={() => edit("reschedule")}>
                  Change verification plan
                </button>
              )}
              {!mode &&
                own &&
                last?.command.kind === "verify" &&
                last.command.outcome !== "effective" && (
                  <button type="button" onClick={() => edit("revise")}>
                    Plan another check
                  </button>
                )}
            </>
          )}
          {mode==="open" && !sheet.actorId && <p>Sign in as a member of this project season to plan a corrective action.</p>}
          {mode && (mode!=="open" || sheet.actorId) && (
            <form
              key={mode}
              onSubmit={(event) => {
                event.preventDefault();
                void save(event.currentTarget);
              }}
            >
              <fieldset>
                <legend>{titles[mode]}</legend>
                {mode === "open" && (
                  <>
                    <label className="field">
                      Source event
                      <select
                        aria-label="Source event"
                        required
                        value={source}
                        onChange={(event) => setSource(event.target.value)}
                      >
                        <option value="">Choose event</option>
                        {sheet.events
                          .filter(hasStarted)
                          .map((event) => (
                            <option key={event.id} value={event.id}>
                              {event.title} · {event.date}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="field">
                      Source work log
                      <select
                        aria-label="Source work log"
                        required
                        value={logId}
                        onChange={(event) => {
                          if (issue === null) setIssue("");
                          setLogId(event.target.value);
                        }}
                      >
                        <option value="">Choose supporting record</option>
                        {(sourceEvent ? [...logs.filter(duringEvent), ...logs.filter(log => !duringEvent(log))] : logs).map((log) => (
                          <option key={log.id} value={log.id}>
                            {duringEvent(log) && "Event dates · "}{log.date ?? "Undated"} · {log.taskTitle} ·{" "}
                            {log.notes}
                          </option>
                        ))}
                      </select>
                    </label>
                    {background && (
                      <label className="field">
                        How does this background work log relate to the event?
                        <textarea required maxLength={600} name="logContext" />
                      </label>
                    )}
                    <label className="field">
                      Observed problem
                      <textarea required maxLength={600} name="issue" value={issue ?? sourceNotes} onChange={event => setIssue(event.target.value)} />
                    </label>
                    {issue === "" && sourceNotes && sourceNotes.length <= 600 && (
                      <button type="button" className="secondary-action" onClick={() => setIssue(null)}>Use work log notes as problem</button>
                    )}
                  </>
                )}
                {mode === "reschedule" && (
                  <label className="field">
                    Reason for changing the plan
                    <textarea name="reason" required maxLength={600} />
                  </label>
                )}
                {(mode === "open" ||
                  mode === "revise" ||
                  mode === "reschedule") && (
                  <>
                    <label className="field">
                      Verification event
                      <select
                        key={after?.id}
                        aria-label="Verification event"
                        required
                        defaultValue={mode === "reschedule" ? plan?.command.nextEventId ?? "" : ""}
                        name="next"
                      >
                        <option value="">Choose later event</option>
                        {sheet.events
                          .filter((e) => after && e.id!==after.id && (e.startAt && after.startAt ? Date.parse(e.startAt)>Date.parse(after.startAt) : e.date > after.date))
                          .map((e) => (
                            <option key={e.id} value={e.id}>
                              {e.title} · {e.startAt ? new Date(e.startAt).toLocaleString() : e.date}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="field">
                      Change owner
                      <select
                        aria-label="Change owner"
                        required
                        defaultValue={plan?.command.ownerId ?? ""}
                        name="owner"
                      >
                        <option value="">Choose season crew</option>
                        {sheet.crew.map((member) => (
                          <option key={member.id} value={member.id}>
                            {member.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      Change to make
                      <textarea
                        name="change"
                        defaultValue={
                          mode === "reschedule" ? plan?.command.change : ""
                        }
                        required
                        maxLength={600}
                      />
                    </label>
                    <label className="field">
                      How the crew will verify it
                      <textarea
                        name="check"
                        defaultValue={
                          mode === "reschedule" ? plan?.command.check : ""
                        }
                        required
                        maxLength={600}
                      />
                    </label>
                  </>
                )}
                {mode === "implement" && !!target?.lines.length && (
                  <label className="field">
                    Target packing line (optional)
                    <select aria-label="Target packing line" name="line">
                      <option value="">Other implementation evidence</option>
                      {target.lines.map((line) => (
                        <option key={line.id} value={line.id}>
                          {line.container} · {line.item} · {line.planned}{" "}
                          planned
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {mode === "verify" && (
                  <label className="field">
                    Event outcome
                    <select
                      aria-label="Event outcome"
                      name="outcome"
                      required
                      defaultValue=""
                    >
                      <option value="">Choose outcome</option>
                      <option value="effective">Change effective</option>
                      <option value="recurred">Problem recurred</option>
                      <option value="inconclusive">Inconclusive</option>
                    </select>
                  </label>
                )}
                {(mode === "verify" || mode === "implement") && (
                  <label className="field">
                    {mode === "verify"
                      ? "What happened at the target event?"
                      : "What changed?"}
                    <textarea name="evidence" required maxLength={600} />
                  </label>
                )}
                <button type="submit">Sign entry</button>
                <button type="button" onClick={() => edit(null)}>
                  Cancel
                </button>
              </fieldset>
            </form>
          )}
        </fieldset>
      )}
    </>
  );
}

export function EventRetrospectivesDialog({
  create,
  projects,
  selectedId,
  onClose,
}: {
  projects: { id: string; name: string }[];
  selectedId: string | null;
  onClose: () => void;
  create: boolean;
}) {
  const [project, setProject] = useState(selectedId ?? projects[0]?.id ?? "");
  return (
    <ModalDialog label="Event retrospectives" onClose={onClose}>
      <section className="modal-card modal-panel-surface">
        <header className="panel-header compact-header">
          <h2>Event retrospectives</h2>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </header>
        {!selectedId && projects.length > 1 && (
          <label className="field">
            Project
            <select
              aria-label="Project"
              value={project}
              onChange={(event) => setProject(event.target.value)}
            >
              {projects.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {project && <RetrospectiveRegister key={project} projectId={project} create={create} />}
      </section>
    </ModalDialog>
  );
}
