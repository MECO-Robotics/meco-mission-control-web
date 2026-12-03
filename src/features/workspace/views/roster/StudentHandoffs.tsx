import { useEffect, useState, type FormEvent } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { useMachineRecord } from "@/features/workspace/shared/machineTraining/useMachineRecord";

type Person = { id: string; name: string };
type Kind =
  | "plan"
  | "demonstrate"
  | "assess"
  | "replace"
  | "cancel"
  | "resolve";
type Entry = {
  command: {
    kind: Kind;
    operationId: string;
    procedure?: string;
    criterion?: string;
    exception?: string;
    evidence?: string;
    proof?: string;
    sourceId?: string | null;
    outcome?: string;
    observation?: string;
    reason?: string;
    resolution?: string;
  };
  actor: Person;
  at: string;
  successor?: Person;
  proofLabel?: string;
};
type Handoff = {
  id: string;
  duty: string;
  outgoing: Person;
  fromSeasonId: string;
  successor: Person;
  awaitingAssessment: boolean;
  transferred: boolean;
  canceled: boolean;
  pendingException: boolean;
  history: Entry[];
};
type Desk = {
  actorId: string | null;
  manager: boolean;
  students: Person[];
  former: (Person & { seasons: string[] })[];
  seasons: Person[];
  proofs: { id: string; kind: string; label: string; date: string }[];
  handoffs: Handoff[];
};
const actions: Record<Kind, string> = {
  plan: "Plan handoff",
  demonstrate: "Sign demonstration",
  assess: "Assess demonstration",
  replace: "Change nominee",
  cancel: "Cancel handoff",
  resolve: "Resolve carried exception",
};
function Field({
  label,
  name,
  optional = false,
}: {
  label: string;
  name: string;
  optional?: boolean;
}) {
  return (
    <label className="field">
      {label}
      <textarea name={name} required={!optional} maxLength={600} />
    </label>
  );
}
const options = (people: Person[]) =>
  people.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
function state(row: Handoff) {
  return row.canceled
    ? "Canceled"
    : row.transferred
      ? "Transferred"
      : row.awaitingAssessment
        ? "Awaiting witness"
        : "Practice in progress";
}
export function StudentHandoffs({
  seasonId,
  create,
  onClose,
}: {
  seasonId: string;
  create: boolean;
  onClose: () => void;
}) {
  const { data, load, busy, message } = useMachineRecord<Desk>(
    "/student-handoffs/" + encodeURIComponent(seasonId),
  );
  const [selected, setSelected] = useState(""),
    [mode, setMode] = useState<Kind | null>(create ? "plan" : null);
  const [loadInitially] = useState(() => load);
  useEffect(() => {
    void loadInitially();
  }, [loadInitially]);
  const [from, setFrom] = useState(seasonId),
    [outgoing, setOutgoing] = useState(""),
    [source, setSource] = useState("observed"),
    [base, setBase] = useState("");
  const row = data?.handoffs.find((h) => h.id === selected),
    plan = row?.history[0].command;
  function begin(kind: Kind | null) {
    setMode(kind);
    setBase(row?.history.at(-1)?.command.operationId ?? "");
    setFrom(seasonId);
    setOutgoing("");
    setSource("observed");
  }
  const close = () => {
    if (!busy) onClose();
  };
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!mode || busy) return;
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    const command =
      mode === "plan"
        ? { ...fields, kind: mode }
        : {
            ...fields,
            kind: mode,
            handoffId: selected,
            previousId: base,
            ...(mode === "demonstrate"
              ? { sourceId: fields.sourceId || null }
              : {}),
          };
    if (await load(command)) begin(null);
  }
  const button = (kind: Kind) => (
    <button className="ghost-button" type="button" onClick={() => begin(kind)}>
      {actions[kind]}
    </button>
  );
  return (
    <ModalDialog label="Leadership handoffs" onClose={close}>
      <section className="modal-card modal-panel-surface">
        <header className="panel-header compact-header">
          <h2>Leadership handoffs</h2>
          <button type="button" disabled={busy} onClick={close}>
            Close
          </button>
        </header>
        <>
          {message && <p role="alert">{message}</p>}
          <fieldset disabled={busy}>
            {!mode && (
              <button
                className="ghost-button"
                type="button"
                onClick={() => void load()}
              >
                Refresh handoffs
              </button>
            )}
            {data && (
              <>
                {!mode && (
                  <>
                    <label className="field">
                      Season responsibility
                      <select
                        aria-label="Season responsibility"
                        value={selected}
                        onChange={(e) => setSelected(e.target.value)}
                      >
                        <option value="">Choose a handoff</option>
                        {data.handoffs.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.duty} · {h.successor.name} · {state(h)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                {row && mode !== "plan" && (
                  <>
                    <h3>{row.duty}</h3>
                    <p>
                      {row.outgoing.name} → {row.successor.name} · {state(row)}
                    </p>
                    <p>Procedure · {plan?.procedure}</p>
                    <p>Demonstration criterion · {plan?.criterion}</p>
                    {plan?.exception && (
                      <p>
                        {row.canceled
                          ? "Exception at cancellation"
                          : row.pendingException
                            ? row.transferred
                              ? "Open exception · " + row.successor.name
                              : "Exception to carry"
                            : "Resolved exception"}{" "}
                        · {plan.exception}
                      </p>
                    )}
                    <ol>
                      {row.history.map((e) => (
                        <li key={e.command.operationId}>
                          <strong>{actions[e.command.kind]}</strong>
                          {e.successor && " · " + e.successor.name}
                          {e.command.evidence && <p>{e.command.evidence}</p>}
                          {e.proofLabel && (
                            <p>Source record · {e.proofLabel}</p>
                          )}
                          {e.command.observation && (
                            <p>
                              {e.command.outcome === "transfer"
                                ? "Duty transferred"
                                : "Further practice required"}{" "}
                              · {e.command.observation}
                            </p>
                          )}
                          {(e.command.reason || e.command.resolution) && (
                            <p>{e.command.reason || e.command.resolution}</p>
                          )}
                          <p>
                            <small>Signed by {e.actor.name} · {new Date(e.at).toLocaleString()}</small>
                          </p>
                        </li>
                      ))}
                    </ol>
                    {!mode &&
                      !row.canceled &&
                      (row.transferred ? (
                        row.pendingException &&
                        (data.manager || data.actorId === row.successor.id) &&
                        button("resolve")
                      ) : (
                        <>
                          {!row.awaitingAssessment &&
                            data.actorId === row.successor.id &&
                            button("demonstrate")}
                          {row.awaitingAssessment &&
                            data.actorId !== row.successor.id &&
                            (data.manager ||
                              data.actorId === row.outgoing.id) &&
                            button("assess")}
                          {data.manager && (
                            <>
                              {button("replace")}
                              {button("cancel")}
                            </>
                          )}
                        </>
                      ))}
                  </>
                )}
                {mode === "plan" && !data.manager && (
                  <p>
                    A receiving-season lead or mentor must plan this handoff.
                  </p>
                )}
                {mode && (mode !== "plan" || data.manager) && (
                  <form onSubmit={save} key={mode}>
                    <fieldset>
                      <legend>{actions[mode]}</legend>
                      {mode === "plan" && (
                        <>
                          <label className="field">
                            Outgoing season
                            <select
                              name="fromSeasonId"
                              value={from}
                              onChange={(e) => {
                                setFrom(e.target.value);
                                setOutgoing("");
                              }}
                            >
                              {options(data.seasons)}
                            </select>
                          </label>
                          <label className="field">
                            Outgoing holder
                            <select
                              name="outgoingId"
                              value={outgoing}
                              required
                              onChange={(e) => setOutgoing(e.target.value)}
                            >
                              <option value="">Choose holder</option>
                              {options(
                                data.former.filter((m) =>
                                  m.seasons.includes(from),
                                ),
                              )}
                            </select>
                          </label>
                          <Field label="Recurring responsibility" name="duty" />
                          <Field
                            label="Procedure or runbook reference"
                            name="procedure"
                          />
                          <Field
                            label="What the student must demonstrate"
                            name="criterion"
                          />
                          <Field
                            label="Unresolved exception to carry (optional)"
                            name="exception"
                            optional
                          />
                        </>
                      )}
                      {(mode === "plan" || mode === "replace") && (
                        <label className="field">
                          Student successor
                          <select required name="successorId" defaultValue="">
                            <option value="">Choose student</option>
                            {options(
                              data.students.filter((p) =>
                                mode === "plan"
                                  ? p.id !== outgoing
                                  : p.id !== row?.outgoing.id &&
                                    p.id !== row?.successor.id,
                              ),
                            )}
                          </select>
                        </label>
                      )}
                      {mode === "demonstrate" && (
                        <>
                          <label className="field">
                            Demonstration evidence
                            <select
                              name="proof"
                              value={source}
                              onChange={(e) => setSource(e.target.value)}
                            >
                              <option value="observed">
                                Live witnessed demonstration
                              </option>
                              <option value="stock-count">
                                Approved workspace shelf count
                              </option>
                              <option value="work-log">
                                Recorded project work
                              </option>
                            </select>
                          </label>
                          {source !== "observed" && (
                            <label className="field">
                              Source record
                              <select
                                required
                                key={source}
                                name="sourceId"
                                defaultValue=""
                              >
                                <option value="">
                                  Choose your recorded work
                                </option>
                                {data.proofs
                                  .filter((p) => {
                                    const since =
                                      [...(row?.history ?? [])]
                                        .reverse()
                                        .find((e) => e.successor || e.command.kind==="assess")?.at ?? "";
                                    return (
                                      p.kind === source &&
                                      !row?.history.some(e=>e.command.kind==="demonstrate" && e.command.proof===source && e.command.sourceId===p.id) &&
                                      (source === "work-log"
                                        ? p.date >= since.slice(0, 10)
                                        : Date.parse(p.date) >=
                                          Date.parse(since))
                                    );
                                  })
                                  .map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.label}
                                    </option>
                                  ))}
                              </select>
                            </label>
                          )}
                          <Field
                            label="What did you demonstrate?"
                            name="evidence"
                          />
                        </>
                      )}
                      {mode === "assess" && (
                        <>
                          <label className="field">
                            Witness decision
                            <select name="outcome" defaultValue="" required>
                              <option value="">Choose outcome</option>
                              <option value="practice">
                                Further practice required
                              </option>
                              <option value="transfer">
                                Transfer responsibility and carry open exception
                              </option>
                            </select>
                          </label>
                          <Field
                            label="What did you witness against the criterion?"
                            name="observation"
                          />
                        </>
                      )}
                      {(mode === "replace" || mode === "cancel") && (
                        <Field label="Reason for change" name="reason" />
                      )}
                      {mode === "resolve" && (
                        <Field
                          label="How was the exception resolved?"
                          name="resolution"
                        />
                      )}
                      <button className="secondary-action" type="submit">
                        Sign handoff entry
                      </button>
                      <button type="button" onClick={() => begin(null)}>
                        Discard draft
                      </button>
                    </fieldset>
                  </form>
                )}
              </>
            )}
          </fieldset>
        </>
      </section>
    </ModalDialog>
  );
}
