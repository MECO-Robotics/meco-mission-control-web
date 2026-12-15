import { useContext, useRef, useState } from "react";
import { WorkspaceSessionExpiry } from "@/features/workspace/shared/WorkspaceSessionExpiry";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";

type Kind = "align" | "mark" | "decision" | "check";
type Command =
  | {
      kind: "align";
      operationId: string;
      label: string;
      videoRef: string;
      logRef: string;
      syncEvent: string;
      videoAnchorMs: number;
      logAnchorMs: number;
    }
  | {
      kind: "mark";
      operationId: string;
      videoMs: number;
      logMs: number;
      videoObservation: string;
      logEvent: string;
    }
  | {
      kind: "decision";
      operationId: string;
      markerIds: string[];
      change: string;
      criterion: string;
    }
  | {
      kind: "check";
      operationId: string;
      trialReportId: string;
      trialIndex: number;
      outcome: string;
      reason: string;
    };
interface Trial {
  id: string;
  trialIndex: number;
  reportTitle: string;
  drill: string;
  setup: string;
  metric: string;
  unit: string;
  value: number;
}
interface Entry {
  actorName: string;
  at: string;
  command: Command;
  trial?: Omit<Trial, "id" | "trialIndex">;
}
interface Review {
  id: string;
  history: Entry[];
  trials: Trial[];
}
interface Sheet {
  canWrite: boolean;
  reviews: Review[];
}
const seconds = (ms: number) => Number((ms / 1000).toFixed(3)) + " s";
const titles: Record<Kind, string> = {
  align: "Align video and log",
  mark: "Record paired observation",
  decision: "Sign drive-team decision",
  check: "Verify using a later trial",
};
function Source({ value }: { value: string }) {
  const link = URL.canParse(value) ? new URL(value) : null;
  if (link && (link.protocol === "http:" || link.protocol === "https:")) {
    return (
      <a target="_blank" rel="noreferrer" href={link.href}>
        {value}
      </a>
    );
  }
  return <span>{value}</span>;
}
function EvidenceField({
  label,
  name,
  time = false,
}: {
  label: string;
  name: string;
  time?: boolean;
}) {
  return (
    <label className="field">
      {label}
      {time ? (
        <input
          type="number"
          name={name}
          min="0"
          max="86400"
          step="0.001"
          required
        />
      ) : (
        <input name={name} maxLength={600} required />
      )}
    </label>
  );
}
export function DriveEvidencePanel({
  sourceId,
  startAlignment = false,
  onBusy,
}: {
  sourceId: string;
  startAlignment?: boolean;
  onBusy?: (busy: boolean) => void;
}) {
  const path = "/reports/" + encodeURIComponent(sourceId) + "/drive-evidence",
    unauthorized = useContext(WorkspaceSessionExpiry);
  const [sheet, setSheet] = useState<Sheet | null>(null),
    [selected, setSelected] = useState(""),
    [mode, setMode] = useState<Kind | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const retry = useRef({ sig: "", id: "" });
  const record = sheet?.reviews.find((row) => row.id === selected),
    anchor = record?.history[0].command;
  const aligned = anchor?.kind === "align" ? anchor : null,
    offset = aligned ? aligned.logAnchorMs - aligned.videoAnchorMs : 0;
  const markers =
    record?.history.flatMap((row) =>
      row.command.kind === "mark" ? [row.command] : [],
    ) ?? [];
  const decided = record?.history.some(
    (row) => row.command.kind === "decision",
  );
  const available =
    record?.trials.filter(
      (trial) =>
        !record.history.some(
          (entry) =>
            entry.command.kind === "check" &&
            entry.command.trialReportId === trial.id &&
            entry.command.trialIndex === trial.trialIndex,
        ),
    ) ?? [];
  const local = Boolean(getLocalWorkspaceMode());
  function edit(next: Kind | null) {
    setMode(next);
    setError("");
    retry.current = { sig: "", id: "" };
  }
  async function load() {
    if (busy || mode || local) return;
    setBusy(true);
    setError("");
    try {
      const fresh = await requestApi<Sheet>(path, {}, unauthorized);
      setSheet(fresh);
      if (startAlignment && !selected && fresh.canWrite) setMode("align");
      if (startAlignment && !fresh.canWrite)
        setError("An active robot-project crew member must sign a new review.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not load drive reviews.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function save(form: HTMLFormElement) {
    if (!mode || busy) return;
    const data = new FormData(form),
      text = (name: string) => String(data.get(name) ?? "").trim(),
      ms = (name: string) => Math.round(Number(text(name)) * 1000);
    let fields: Record<string, unknown>;
    switch (mode) {
      case "align":
        fields = {
          label: text("label"),
          videoRef: text("video"),
          logRef: text("log"),
          syncEvent: text("sync"),
          videoAnchorMs: ms("videoAnchor"),
          logAnchorMs: ms("logAnchor"),
        };
        break;
      case "mark":
        fields = {
          videoMs: ms("videoMs"),
          logMs: ms("logMs"),
          videoObservation: text("observation"),
          logEvent: text("logEvent"),
        };
        break;
      case "decision":
        fields = {
          markerIds: data.getAll("marker"),
          change: text("change"),
          criterion: text("criterion"),
        };
        break;
      case "check": {
        const trial = available[Number(text("trial"))];
        if (!trial) return;
        fields = {
          trialReportId: trial.id,
          trialIndex: trial.trialIndex,
          outcome: text("outcome"),
          reason: text("reason"),
        };
        break;
      }
    }
    const body = {
      ...fields,
      kind: mode,
      ...(mode === "align"
        ? {}
        : {
            reviewId: record?.id,
            previousId: record?.history.at(-1)?.command.operationId,
          }),
    };
    onBusy?.(true);
    const sig = JSON.stringify(body);
    if (sig !== retry.current.sig)
      retry.current = { sig, id: createClientOperationId() };
    setBusy(true);
    setError("");
    try {
      const saved = await requestItem<Review, unknown>(
        path,
        "POST",
        { ...body, operationId: retry.current.id },
        unauthorized,
      );
      setSheet(
        (current) =>
          current && {
            ...current,
            reviews: [
              ...current.reviews.filter((row) => row.id !== saved.id),
              saved,
            ],
          },
      );
      setSelected(saved.id);
      edit(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not sign the drive review.",
      );
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  return (
    <details
      open={startAlignment || undefined}
      onToggle={(event) => {
        if (
          event.target === event.currentTarget &&
          event.currentTarget.open &&
          !mode
        )
          void load();
      }}
    >
      <summary>Drive-team film and log review</summary>
      {local ? (
        <p>Sign in to share synchronized evidence with the drive team.</p>
      ) : (
        <>
          {error && <p role="alert">{error}</p>}
          <fieldset disabled={busy}>
            {!mode && (
              <button type="button" onClick={() => void load()}>
                Refresh drive reviews
              </button>
            )}
            {sheet && (
              <>
                {!mode && (
                  <>
                    <label className="field">
                      Evidence review
                      <select
                        aria-label="Evidence review"
                        value={selected}
                        onChange={(e) => {
                          setSelected(e.target.value);
                          edit(null);
                        }}
                      >
                        <option value="">Choose review</option>
                        {sheet.reviews.map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.history[0].command.kind === "align" &&
                              row.history[0].command.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                {record && aligned && mode !== "align" && (
                  <>
                    <p>
                      Video · <Source value={aligned.videoRef} />
                      <br />
                      Driver Station log · <Source value={aligned.logRef} />
                    </p>
                    <p>
                      {aligned.syncEvent} · Video{" "}
                      {seconds(aligned.videoAnchorMs)} · Log{" "}
                      {seconds(aligned.logAnchorMs)} · Log minus video{" "}
                      {seconds(offset)}
                      <br />
                      <small>
                        Aligned by {record.history[0].actorName} ·{" "}
                        {new Date(record.history[0].at).toLocaleString()}
                      </small>
                    </p>
                    <ol>
                      {record.history.slice(1).map((entry) => {
                        const cmd = entry.command;
                        return (
                          <li key={cmd.operationId}>
                            {cmd.kind === "mark" && (
                              <>
                                <strong>{cmd.videoObservation}</strong>
                                <p>
                                  Video {seconds(cmd.videoMs)} maps to log{" "}
                                  {seconds(cmd.videoMs + offset)}. Recorded log
                                  event {seconds(cmd.logMs)} · {cmd.logEvent} ·
                                  Difference{" "}
                                  {seconds(cmd.logMs - cmd.videoMs - offset)}
                                </p>
                              </>
                            )}
                            {cmd.kind === "decision" && (
                              <>
                                <strong>Agreed change · {cmd.change}</strong>
                                <p>Verification criterion · {cmd.criterion}</p>
                                <ul>
                                  {markers
                                    .filter((marker) =>
                                      cmd.markerIds.includes(
                                        marker.operationId,
                                      ),
                                    )
                                    .map((marker) => (
                                      <li key={marker.operationId}>
                                        {seconds(marker.videoMs)} ·{" "}
                                        {marker.videoObservation}
                                      </li>
                                    ))}
                                </ul>
                              </>
                            )}
                            {cmd.kind === "check" && entry.trial && (
                              <>
                                <strong>
                                  {cmd.outcome} · {cmd.reason}
                                </strong>
                                <p>
                                  {entry.trial.reportTitle} · Run{" "}
                                  {cmd.trialIndex + 1} · {entry.trial.drill} ·{" "}
                                  {entry.trial.setup} · {entry.trial.metric}{" "}
                                  {entry.trial.value} {entry.trial.unit}
                                </p>
                              </>
                            )}
                            <small>
                              {entry.actorName} ·{" "}
                              {new Date(entry.at).toLocaleString()}
                            </small>
                          </li>
                        );
                      })}
                    </ol>
                    {!mode &&
                      sheet.canWrite &&
                      (!decided ? (
                        <>
                          <button type="button" onClick={() => edit("mark")}>
                            {titles.mark}
                          </button>
                          {markers.length > 0 && (
                            <button
                              type="button"
                              onClick={() => edit("decision")}
                            >
                              {titles.decision}
                            </button>
                          )}
                        </>
                      ) : available.length ? (
                        <button type="button" onClick={() => edit("check")}>
                          {titles.check}
                        </button>
                      ) : (
                        <p>
                          Record a measured practice run observed after this
                          decision in the same robot project, then refresh.
                        </p>
                      ))}
                  </>
                )}
                {mode && (
                  <form
                    key={mode}
                    onSubmit={(event) => {
                      event.preventDefault();
                      void save(event.currentTarget);
                    }}
                  >
                    <fieldset>
                      <legend>{titles[mode]}</legend>
                      {mode === "align" && (
                        <>
                          <EvidenceField label="Review label" name="label" />
                          <EvidenceField
                            label="Video link or file reference"
                            name="video"
                          />
                          <EvidenceField
                            label="Driver Station log reference"
                            name="log"
                          />
                          <EvidenceField
                            label="Common event visible in both sources"
                            name="sync"
                          />
                          <EvidenceField
                            time
                            label="Video sync time (seconds from start)"
                            name="videoAnchor"
                          />
                          <EvidenceField
                            time
                            label="Log sync time (seconds from start)"
                            name="logAnchor"
                          />
                        </>
                      )}
                      {mode === "mark" && (
                        <>
                          <EvidenceField
                            time
                            label="Video moment (seconds from start)"
                            name="videoMs"
                          />
                          <EvidenceField
                            label="Video observation"
                            name="observation"
                          />
                          <EvidenceField
                            time
                            label="Log event (seconds from start)"
                            name="logMs"
                          />
                          <EvidenceField
                            label="Driver Station event or message"
                            name="logEvent"
                          />
                        </>
                      )}
                      {mode === "decision" && (
                        <>
                          <fieldset>
                            <legend>Source observations</legend>
                            {markers.map((marker) => (
                              <label key={marker.operationId}>
                                <input
                                  type="checkbox"
                                  name="marker"
                                  value={marker.operationId}
                                />{" "}
                                {seconds(marker.videoMs)} ·{" "}
                                {marker.videoObservation}
                              </label>
                            ))}
                          </fieldset>
                          <EvidenceField label="Agreed change" name="change" />
                          <EvidenceField
                            label="How a later trial will test it"
                            name="criterion"
                          />
                        </>
                      )}
                      {mode === "check" && (
                        <>
                          <label className="field">
                            Later measured run
                            <select
                              name="trial"
                              aria-label="Later measured run"
                              defaultValue=""
                              required
                            >
                              <option value="">Choose practice trial</option>
                              {available.map((row, i) => (
                                <option
                                  key={row.id + ":" + row.trialIndex}
                                  value={i}
                                >
                                  {row.reportTitle} · Run {row.trialIndex + 1} ·{" "}
                                  {row.setup} · {row.value} {row.unit}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="field">
                            Check outcome
                            <select
                              name="outcome"
                              aria-label="Check outcome"
                              defaultValue=""
                              required
                            >
                              <option value="">Choose outcome</option>
                              <option value="supported">Supported</option>
                              <option value="not-supported">
                                Not supported
                              </option>
                              <option value="inconclusive">Inconclusive</option>
                            </select>
                          </label>
                          <EvidenceField
                            label="What did the run show?"
                            name="reason"
                          />
                        </>
                      )}
                      <button type="submit">Sign entry</button>
                      <button type="button" onClick={() => edit(null)}>
                        Cancel
                      </button>
                    </fieldset>
                  </form>
                )}
              </>
            )}
          </fieldset>
        </>
      )}
    </details>
  );
}
