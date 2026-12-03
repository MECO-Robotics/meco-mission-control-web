import { useState, type FormEvent } from "react";
import { useMachineRecord } from "@/features/workspace/shared/machineTraining/useMachineRecord";

type Action = "rank" | "remove" | "focus" | "invitation" | "undo";
interface Command {
  kind: Action;
  operationId: string;
  team?: number;
  role?: string;
  outcome?: string;
  alliance?: string;
  position?: number;
  targetId?: string;
  reason: string;
}
interface Board {
  previousId: string | null;
  canManage: boolean;
  focus: string;
  roles: { role: string; ranked: { team: number; reason: string }[] }[];
  invitations: (Command & { team: number; outcome: string })[];
  history: { actorName: string; at: string; command: Command }[];
}
const outcomes: Record<string, string> = {
  joinedUs: "Joined our alliance",
  joinedOther: "Joined another alliance",
  declinedUs: "Declined our invitation",
  declinedOther: "Declined another alliance’s invitation",
  potentialCaptain: "Potential captain · still available",
  captain: "Committed as alliance captain",
};
const actions: Record<Action, string> = {
  rank: "Rank a team",
  remove: "Remove from role",
  focus: "Change target role",
  invitation: "Record invitation outcome",
  undo: "Correct invitation outcome",
};

export function AllianceSelection({
  path,
  records,
}: {
  path: string;
  records: { data: { team: number; match: string; status: string } }[];
}) {
  const { data, load, busy, message } = useMachineRecord<Board>(
    path + "/selection",
  );
  const [editing, setEditing] = useState<Action>();
  const [role, setRole] = useState("");
  const [availableOnly, setAvailableOnly] = useState(true);
  const [outcome, setOutcome] = useState("joinedUs");
  const active =
    data?.roles.find((row) => row.role === (role || data.focus)) ??
    data?.roles[0];
  const invitations = new Map(data?.invitations.map((row) => [row.team, row]));
  function reset() {
    setEditing(undefined);
    setOutcome("joinedUs");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !editing) return;
    const form = new FormData(event.currentTarget);
    const fields = Object.fromEntries(form);
    const command = {
      ...fields,
      ...(form.has("team") ? { team: Number(fields.team) } : {}),
      ...(form.has("position") ? { position: Number(fields.position) } : {}),
      ...(editing === "invitation" && !form.has("alliance")
        ? { alliance: "" }
        : {}),
      kind: editing,
      previousId: data.previousId,
    };
    if (await load(command)) {
      if (editing === "focus") setRole("");
      reset();
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget === e.target && e.currentTarget.open) {
          reset();
          void load();
        }
      }}
    >
      <summary>Alliance selection</summary>
      {busy && <p role="status">Updating selection board…</p>}
      {message && <p role="alert">{message}</p>}
      <fieldset disabled={busy}>
        <legend>Captain's pick list</legend>
        {data && (
          <>
            {data.focus && <p>Current target role · {data.focus}</p>}
            {active && (
              <label className="field">
                View role
                <select
                  aria-label="View role"
                  value={active.role}
                  onChange={(e) => {
                    setRole(e.target.value);
                    reset();
                  }}
                >
                  {data.roles.map((r) => (
                    <option key={r.role}>{r.role}</option>
                  ))}
                </select>
              </label>
            )}
            {active && (
              <label>
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                />{" "}
                Show available teams only
              </label>
            )}
            {active &&
              availableOnly &&
              active.ranked.every((row) => {
                const seen = invitations.get(row.team);
                return seen && seen.outcome !== "potentialCaptain";
              }) && <p>No available teams in this role.</p>}
            {active && (
              <ol>
                {active.ranked.map((row, index) => {
                  const decision = invitations.get(row.team);
                  if (
                    decision &&
                    decision.outcome !== "potentialCaptain" &&
                    availableOnly
                  )
                    return null;
                  const matches = new Set(
                    records
                      .filter(
                        (r) =>
                          r.data.team === row.team &&
                          r.data.status === "observed",
                      )
                      .map((r) => r.data.match),
                  );
                  return (
                    <li key={row.team} value={index + 1}>
                      <strong>Team {row.team}</strong> ·{" "}
                      {decision ? outcomes[decision.outcome] : "Available"}
                      {decision?.alliance && " · " + decision.alliance}
                      <p>
                        {row.reason} · Observed in {matches.size}{" "}
                        {matches.size === 1 ? "match" : "matches"}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
            {data.invitations.length > 0 && (
              <details>
                <summary>
                  Recorded invitation outcomes ({data.invitations.length})
                </summary>
                <ul>
                  {data.invitations.map((row) => (
                    <li key={row.team}>
                      Team {row.team} · {outcomes[row.outcome]} {row.alliance} ·{" "}
                      {row.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {data.canManage &&
              !editing &&
              (Object.keys(actions) as Action[])
                .filter(
                  (k) =>
                    k === "rank" ||
                    k === "invitation" ||
                    (k === "undo"
                      ? data.invitations.length > 0
                      : active?.ranked.length),
                )
                .map((k) => (
                  <button
                    key={k}
                    className="ghost-button"
                    type="button"
                    onClick={() => setEditing(k)}
                  >
                    {actions[k]}
                  </button>
                ))}
            {editing && (
              <form key={editing} onSubmit={save}>
                <strong>{actions[editing]}</strong>
                {(editing === "rank" || editing === "invitation") && (
                  <label className="field">
                    Team number
                    <input
                      name="team"
                      required
                      type="number"
                      min={1}
                      max={99999}
                    />
                  </label>
                )}
                {editing === "rank" && (
                  <>
                    <label className="field">
                      Pick role
                      <input
                        required
                        name="role"
                        defaultValue={active?.role}
                        maxLength={80}
                      />
                    </label>
                    <label className="field">
                      Rank within role
                      <input
                        required
                        name="position"
                        type="number"
                        min="1"
                        max="1000"
                        defaultValue="1"
                      />
                    </label>
                  </>
                )}
                {editing === "focus" && (
                  <label className="field">
                    Target role
                    <select
                      required
                      name="role"
                      aria-label="Target role"
                      defaultValue={active?.role}
                    >
                      {data.roles
                        .filter((r) => r.ranked.length)
                        .map((r) => (
                          <option key={r.role}>{r.role}</option>
                        ))}
                    </select>
                  </label>
                )}
                {editing === "remove" && active && (
                  <>
                    <input type="hidden" name="role" value={active.role} />
                    <label className="field">
                      Team to remove
                      <select name="team" aria-label="Team to remove">
                        {active.ranked.map((row) => (
                          <option key={row.team}>{row.team}</option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                {editing === "invitation" && (
                  <>
                    <label className="field">
                      Outcome
                      <select
                        name="outcome"
                        aria-label="Outcome"
                        value={outcome}
                        onChange={(e) => setOutcome(e.target.value)}
                      >
                        {Object.entries(outcomes).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {(outcome === "joinedOther" ||
                      outcome === "declinedOther") && (
                      <label className="field">
                        Alliance or captain
                        <input required name="alliance" maxLength={80} />
                      </label>
                    )}
                  </>
                )}
                {editing === "undo" && (
                  <label className="field">
                    Decision to correct
                    <select
                      required
                      name="targetId"
                      aria-label="Decision to correct"
                    >
                      {data.invitations.map((row) => (
                        <option key={row.operationId} value={row.operationId}>
                          Team {row.team} · {outcomes[row.outcome]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="field">
                  Reason or evidence
                  <textarea required name="reason" maxLength={400} />
                </label>
                <button type="submit" className="secondary-action">
                  Sign selection decision
                </button>
                <button type="button" className="ghost-button" onClick={reset}>
                  Cancel
                </button>
              </form>
            )}
            {data.history.length > 0 && (
              <details>
                <summary>Decision history ({data.history.length})</summary>
                <ol>
                  {data.history.map(({ command, actorName, at }) => (
                    <li key={command.operationId}>
                      {actions[command.kind]} ·{" "}
                      {command.team ??
                        data.history.find(
                          (e) => e.command.operationId === command.targetId,
                        )?.command.team}{" "}
                      {command.role}{" "}
                      {command.outcome && outcomes[command.outcome]} ·{" "}
                      {command.reason} · {actorName} ·{" "}
                      {new Date(at).toLocaleString()}
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </>
        )}
        <button
          type="button"
          className="ghost-button"
          onClick={() => {
            reset();
            void load();
          }}
        >
          Refresh selection board
        </button>
      </fieldset>
    </details>
  );
}
