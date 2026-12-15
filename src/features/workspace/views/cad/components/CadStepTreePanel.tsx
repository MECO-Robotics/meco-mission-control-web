import { useMemo, useState } from "react";

import { IconChevronRight } from "@/components/shared/Icons";
import type {
  CadStepImportRunRecord,
  CadStepTreePartInstanceRecord,
  CadStepTreeNode
} from "../model/cadStepTypes";

function mappingTone(mapping?: CadStepTreeNode["mapping"] | CadStepTreeNode["partInstances"][number]["mapping"] | null) {
  if (!mapping || mapping.status === "NEEDS_REVIEW" || mapping.targetKind === "UNMAPPED") {
    return "needs-review";
  }
  if (mapping.status === "CONFIRMED") {
    return "confirmed";
  }
  return "proposed";
}

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleString() : "not available";
}

function pluralize(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

interface CountedNode extends CadStepTreeNode {
  assemblies: number;
  parts: number;
  children: CountedNode[];
}

function withCounts(node: CadStepTreeNode): CountedNode {
  const children = node.children.map(withCounts);
  let assemblies = children.length;
  let parts = node.partInstances.reduce((sum, instance) => sum + Math.max(instance.quantity, 1), 0);
  for (const child of children) {
    assemblies += child.assemblies;
    parts += child.parts;
  }
  return { ...node, assemblies, parts, children };
}

function TreeToggle({ expanded, label, onToggle }: { expanded: boolean; label: string; onToggle: () => void }) {
  return (
    <button aria-expanded={expanded} aria-label={label} className="cad-tree-fold-button"
      onClick={onToggle} title={label} type="button">
      <span data-expanded={expanded}><IconChevronRight /></span>
    </button>
  );
}

function isGroupedPartInstance(
  instance: CadStepTreePartInstanceRecord,
): instance is Extract<CadStepTreePartInstanceRecord, { kind: "part_instance_group" }> {
  return "kind" in instance && instance.kind === "part_instance_group";
}

function partInstanceKey(instance: CadStepTreePartInstanceRecord) {
  return isGroupedPartInstance(instance) ? instance.groupId : instance.id;
}

function PartInstanceRow({ instance }: { instance: CadStepTreePartInstanceRecord }) {
  const [isExpanded, setIsExpanded] = useState(false);
  if (!isGroupedPartInstance(instance)) {
    return (
      <li data-mapping={mappingTone(instance.mapping)}>
        <span>{instance.partDefinition?.name ?? instance.instancePath}</span>
        <small>qty {instance.quantity}</small>
      </li>
    );
  }

  const members = instance.instances ?? instance.instancePaths.map((instancePath, index) => {
    const id = instance.instanceIds[index] ?? instancePath;
    return { id, instancePath, quantity: null, mapping: instance.mappings.find((mapping) => mapping.sourceId === id) ?? null };
  });
  const toggleLabel = `${isExpanded ? "Collapse" : "Expand"} ${instance.displayName} repeated instances`;

  return (
    <li data-mapping={mappingTone(instance.mapping)} data-grouped="true">
      <div className="cad-tree-part-group-row">
        <TreeToggle expanded={isExpanded} label={toggleLabel} onToggle={() => setIsExpanded(!isExpanded)} />
        <span>{instance.displayName}</span>
        <small>{"\u00d7"}{instance.quantity}</small>
      </div>
      {isExpanded ? (
        <ul className="cad-tree-part-group-instances">
          {members.map((member) => (
            <li key={`${instance.groupId}-${member.id}`} data-mapping={mappingTone(member.mapping)}>
              <span>{member.instancePath.split("/").filter(Boolean).at(-1) ?? member.instancePath}</span>
              <small>
                {member.quantity !== null && member.quantity > 1 ? `×${member.quantity} · ` : ""}
                {member.mapping ? `${member.mapping.status.toLowerCase().replace(/_/g, " ")} · ${member.mapping.targetKind.toLowerCase().replace(/_/g, " ")}` : "unmapped"}
                {` · ${member.id}`}
              </small>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function TreeNode({ node }: { node: CountedNode }) {
  const [isExpanded, setIsExpanded] = useState(node.depth === 0);
  const hasNestedItems = node.children.length > 0 || node.partInstances.length > 0;
  const toggleLabel = `${isExpanded ? "Collapse" : "Expand"} ${node.name} branch`;

  return (
    <li className="cad-tree-node" data-mapping={mappingTone(node.mapping)}>
      <div className="cad-tree-node-main">
        <div className="cad-tree-node-title-row">
          {hasNestedItems ? (
            <TreeToggle expanded={isExpanded} label={toggleLabel} onToggle={() => setIsExpanded(!isExpanded)} />
          ) : <span className="cad-tree-fold-spacer" />}
          <strong>{node.name}</strong>
        </div>
        <div className="cad-tree-counts">
          <span>{pluralize(node.assemblies, "assembly", "assemblies")}</span>
          <span>{pluralize(node.parts, "part", "parts")}</span>
        </div>
        <span>{node.inferredType.replace(/_/g, " ").toLowerCase()}</span>
        <code>{node.instancePath}</code>
      </div>
      {isExpanded && node.partInstances.length ? (
        <ul className="cad-tree-parts">
          {node.partInstances.map((instance) => (
            <PartInstanceRow instance={instance} key={partInstanceKey(instance)} />
          ))}
        </ul>
      ) : null}
      {isExpanded && node.children.length ? (
        <ul className="cad-tree-children">
          {node.children.map((child) => <TreeNode key={child.id} node={child} />)}
        </ul>
      ) : null}
    </li>
  );
}

export function CadStepTreePanel({
  importRun,
  isViewingOlderSnapshot,
  tree,
}: {
  importRun: CadStepImportRunRecord | null;
  isViewingOlderSnapshot: boolean;
  tree: CadStepTreeNode[];
}) {
  const roots = useMemo(() => tree.map(withCounts), [tree]);
  return (
    <section className="cad-card">
      <div className="cad-section-heading">
        <span className="cad-eyebrow">Detected hierarchy</span>
        <h3>Assembly tree</h3>
      </div>
      {importRun ? (
        <dl className="cad-tree-import-meta">
          <div><dt>Imported file</dt><dd>{importRun.originalFilename}</dd></div>
          <div><dt>Import created</dt><dd>{formatDate(importRun.createdAt)}</dd></div>
        </dl>
      ) : null}
      {isViewingOlderSnapshot ? (
        <p className="cad-old-snapshot-alert" role="status">You are viewing an older CAD snapshot.</p>
      ) : null}
      {tree.length ? (
        <ul className="cad-step-tree">{roots.map((node) => <TreeNode key={node.id} node={node} />)}</ul>
      ) : <p className="cad-empty-copy">Upload a STEP file to inspect the detected assembly tree.</p>}
    </section>
  );
}
