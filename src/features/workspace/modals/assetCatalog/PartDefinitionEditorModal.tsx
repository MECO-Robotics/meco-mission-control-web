import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { RevisionDispositions, useRevisionSheet } from "./RevisionDispositions";
import { EditorModalShell } from "@/features/workspace/modals/EditorModalShell";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { PartDefinitionPayload } from "@/types/payloads";
import { buildIterationOptions, formatIterationVersion } from "@/lib/appUtils/common";
import { PhotoUploadField } from "@/features/workspace/shared/media/PhotoUploadField";

interface PartDefinitionEditorModalProps {
  bootstrap: BootstrapPayload;
  activePartDefinitionId: string | null;
  closePartDefinitionModal: () => void;
  handleDeletePartDefinition: (id: string) => void;
  handleTogglePartDefinitionArchived: (id: string) => void;
  handlePartDefinitionSubmit: (milestone: FormEvent<HTMLFormElement>, revisionBasis?: string) => void;
  isDeletingPartDefinition: boolean;
  isSavingPartDefinition: boolean;
  requestPhotoUpload: (projectId: string, file: File) => Promise<string>;
  partDefinitionDraft: PartDefinitionPayload;
  partDefinitionModalMode: "create" | "edit";
  setPartDefinitionDraft: Dispatch<SetStateAction<PartDefinitionPayload>>;
}

const fieldInputMonoStyle = {
  fontFamily: "var(--font-mono)",
} as const;

const checkboxLabelStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "0.5rem",
  color: "var(--text-title)",
} as const;

export function PartDefinitionEditorModal(props: PartDefinitionEditorModalProps) {
  return <PartEditor key={props.activePartDefinitionId} {...props} />;
}

function PartEditor({
  bootstrap,
  activePartDefinitionId,
  closePartDefinitionModal,
  handleDeletePartDefinition,
  handleTogglePartDefinitionArchived,
  handlePartDefinitionSubmit,
  isDeletingPartDefinition,
  isSavingPartDefinition,
  requestPhotoUpload,
  partDefinitionDraft,
  partDefinitionModalMode,
  setPartDefinitionDraft,
}: PartDefinitionEditorModalProps) {
  const partDefinitionIterationOptions = buildIterationOptions(
    bootstrap.partDefinitions.map((partDefinition) => partDefinition.iteration),
    partDefinitionDraft.iteration,
  );
  const partDefinitionPhotoProjectId = bootstrap.projects[0]?.id ?? null;

  const sheet = useRevisionSheet(activePartDefinitionId);
  const original = bootstrap.partDefinitions.find(part => part.id === activePartDefinitionId);
  const changing = original && !getLocalWorkspaceMode() && original.revision !== partDefinitionDraft.revision.trim();
  const preview = sheet.data?.preview;
  const blocked = changing && (!preview || sheet.busy || preview.revision !== original.revision);
  return (
    <EditorModalShell
      dialogLabel="Part definition editor"
      eyebrowLabel="Part definition editor"
      title={partDefinitionModalMode === "create" ? "Add part definition" : "Edit part definition"}
      onClose={closePartDefinitionModal}
      onSubmit={event => blocked ? event.preventDefault() : handlePartDefinitionSubmit(event, changing ? preview?.basis : undefined)}
    >
      <label className="field modal-wide">
        <span style={{ color: "var(--text-title)" }}>Name</span>
        <input
          onChange={(milestone) =>
            setPartDefinitionDraft((current) => ({ ...current, name: milestone.target.value }))
          }
          required
          value={partDefinitionDraft.name}
        />
      </label>
      <label className="field">
        <span style={{ color: "var(--text-title)" }}>Part number</span>
        <input
          onChange={(milestone) =>
            setPartDefinitionDraft((current) => ({
              ...current,
              partNumber: milestone.target.value,
            }))
          }
          required
          style={fieldInputMonoStyle}
          value={partDefinitionDraft.partNumber}
        />
      </label>
      <label className="field">
        <span style={{ color: "var(--text-title)" }}>Revision</span>
        <input
          onChange={(milestone) =>
            setPartDefinitionDraft((current) => ({ ...current, revision: milestone.target.value }))
          }
          required
          style={fieldInputMonoStyle}
          value={partDefinitionDraft.revision}
        />
      </label>
      {changing && <section className="modal-wide">
        <strong>Revision impact · {original.revision} → {partDefinitionDraft.revision}</strong>
        {sheet.message && <p role="alert">{sheet.message}</p>}
        {preview && (preview.revision !== original.revision ? <p role="alert">The saved revision changed. Reload the workspace and reopen this part.</p> :
          preview.targets.length ? <ul>{preview.targets.map(target => <li key={target.id}>
            {target.label} · {target.context}
            {target.priorEvidence.map(row => <div key={row.kind + row.id}>{row.kind} · {row.title} · {row.result}</div>)}
          </li>)}</ul> : <p>No affected instances or open jobs found.</p>)}
        <button type="button" className="secondary-action" disabled={sheet.busy || isSavingPartDefinition} onClick={() => void sheet.load()}>
          {sheet.busy ? "Checking impact…" : preview ? "Refresh impact" : "Preview impact before saving"}
        </button>
      </section>}
      {partDefinitionModalMode === "edit" ? (
        <label className="field">
          <span style={{ color: "var(--text-title)" }}>Iteration</span>
          <select
            onChange={(milestone) =>
              setPartDefinitionDraft((current) => ({
                ...current,
                iteration: Number(milestone.target.value),
              }))
            }
            value={partDefinitionDraft.iteration ?? 1}
          >
            {partDefinitionIterationOptions.map((iteration) => (
              <option key={iteration} value={iteration}>
                {formatIterationVersion(iteration)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="field">
        <span style={{ color: "var(--text-title)" }}>Type</span>
        <input
          onChange={(milestone) =>
            setPartDefinitionDraft((current) => ({ ...current, type: milestone.target.value }))
          }
          required
          value={partDefinitionDraft.type}
        />
      </label>
      <div className="field">
        <span style={{ color: "var(--text-title)" }}>Part type</span>
        <div>
          <label style={checkboxLabelStyle}>
            <input
              checked={partDefinitionDraft.isHardware}
              onChange={(milestone) =>
                setPartDefinitionDraft((current) => ({
                  ...current,
                  isHardware: milestone.target.checked,
                }))
              }
              type="checkbox"
            />
            Hardware part
          </label>
        </div>
      </div>
      <label className="field modal-wide">
        <span style={{ color: "var(--text-title)" }}>Default material</span>
        <select
          onChange={(milestone) =>
            setPartDefinitionDraft((current) => ({
              ...current,
              materialId: milestone.target.value || null,
            }))
          }
          value={partDefinitionDraft.materialId ?? ""}
        >
          <option value="">No material</option>
          {bootstrap.materials.filter((material) => material.category !== "tool").map((material) => (
            <option key={material.id} value={material.id}>
              {material.name}
            </option>
          ))}
        </select>
      </label>
      <div className="field modal-wide">
        <span style={{ color: "var(--text-title)" }}>Vendor part numbers</span>
        {Object.entries(partDefinitionDraft.vendorPartNumbers ?? {}).map(([vendorId, value]) => (
          <label className="field" key={vendorId}>
            <span>{bootstrap.vendors.find((vendor) => vendor.id === vendorId)?.name ?? vendorId}</span>
            <input
              onChange={(event) => setPartDefinitionDraft((current) => ({
                ...current,
                vendorPartNumbers: { ...current.vendorPartNumbers, [vendorId]: event.target.value },
              }))}
              value={value}
            />
          </label>
        ))}
        <select
          aria-label="Add vendor part number"
          onChange={(event) => {
            const vendorId = event.target.value;
            if (vendorId) setPartDefinitionDraft((current) => ({
              ...current,
              vendorPartNumbers: { ...current.vendorPartNumbers, [vendorId]: "" },
            }));
          }}
          value=""
        >
          <option value="">Add vendor part number…</option>
          {bootstrap.vendors.filter((vendor) => !(vendor.id in (partDefinitionDraft.vendorPartNumbers ?? {}))).map((vendor) => (
            <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
          ))}
        </select>
      </div>
      <label className="field modal-wide">
        <span style={{ color: "var(--text-title)" }}>Description</span>
        <textarea
          onChange={(milestone) =>
            setPartDefinitionDraft((current) => ({
              ...current,
              description: milestone.target.value,
            }))
          }
          rows={3}
          value={partDefinitionDraft.description}
        />
      </label>
      {activePartDefinitionId && partDefinitionModalMode === "edit" && <RevisionDispositions key={activePartDefinitionId} sheet={sheet} />}
      <PhotoUploadField
        currentUrl={partDefinitionDraft.photoUrl}
        label="Part photo"
        onChange={(value) =>
          setPartDefinitionDraft((current) => ({ ...current, photoUrl: value }))
        }
        onUpload={async (file) => {
          if (!partDefinitionPhotoProjectId) {
            throw new Error("No project is available for photo upload.");
          }

          return requestPhotoUpload(partDefinitionPhotoProjectId, file);
        }}
      />
      <div className="modal-actions modal-wide">
        {partDefinitionModalMode === "edit" && activePartDefinitionId ? (
          <button
            className={partDefinitionDraft.isArchived ? "secondary-action" : "danger-action"}
            disabled={isDeletingPartDefinition || isSavingPartDefinition}
            onClick={() => handleTogglePartDefinitionArchived(activePartDefinitionId)}
            type="button"
          >
            {partDefinitionDraft.isArchived
              ? "Restore part definition"
              : "Archive part definition"}
          </button>
        ) : null}
        {partDefinitionModalMode === "edit" && activePartDefinitionId ? (
          <button
            className="danger-action"
            disabled={isDeletingPartDefinition || isSavingPartDefinition}
            onClick={() => handleDeletePartDefinition(activePartDefinitionId)}
            type="button"
          >
            {isDeletingPartDefinition ? "Deleting..." : "Delete part definition"}
          </button>
        ) : null}
        <button
          className="secondary-action"
          onClick={closePartDefinitionModal}
          type="button"
        >
          Cancel
        </button>
        <button
          className="primary-action"
          disabled={blocked || isSavingPartDefinition || isDeletingPartDefinition}
          type="submit"
        >
          {isSavingPartDefinition
            ? "Saving..."
            : partDefinitionModalMode === "create"
              ? "Add part"
              : "Save changes"}
        </button>
      </div>
    </EditorModalShell>
  );
}
