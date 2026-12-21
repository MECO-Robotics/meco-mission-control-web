import { useState } from "react";
import { Box, Boxes, ChevronRight, ChevronsDown, ChevronsUp } from "lucide-react";
import type { CadAssemblyNode, CadMesh } from "./cadGeometry";
import type { CadLink } from "./demoAssembly";
import { normalizeCadPartName } from "./cadPartLabelMapping";

interface TreeNode {
  id: string;
  label: string;
  meshIndex?: number;
  meshIndices: number[];
  children: TreeNode[];
  partCount?: number;
  groupingKey?: string;
  source?: string;
}

function normalizeSiblingPartName(name: string) {
  return normalizeCadPartName(name).replace(/(?:\s+\(\d+\)|_\d+)$/, "");
}

export function groupSiblingParts(parentId: string, nodes: TreeNode[]): TreeNode[] {
  const counts = new Map<string, number>();
  for (const node of nodes) {
    if (node.meshIndex === undefined || node.children.length) continue;
    const key = node.groupingKey ?? normalizeSiblingPartName(node.label);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const emitted = new Set<string>();
  return nodes.flatMap((node) => {
    if (node.meshIndex === undefined || node.children.length) return [node];
    const key = node.groupingKey ?? normalizeSiblingPartName(node.label);
    if ((counts.get(key) ?? 0) < 2) return [node];
    if (emitted.has(key)) return [];
    emitted.add(key);
    const members = nodes.filter((candidate) => candidate.meshIndex !== undefined
      && !candidate.children.length && (candidate.groupingKey ?? normalizeSiblingPartName(candidate.label)) === key);
    return [{
      id: `${parentId}:part-group:${encodeURIComponent(key)}`,
      label: node.label.replace(/(?:\s+\(\d+\)|_\d+)$/, ""),
      meshIndices: members.flatMap((member) => member.meshIndices),
      children: members,
      partCount: members.length,
    }];
  });
}

function buildTreeNode(node: CadAssemblyNode, meshes: CadMesh[], mappedPartNames: ReadonlyMap<string, string>, links?: ReadonlyMap<number, CadLink>): TreeNode {
  const assemblyChildren = node.children.map((child) => buildTreeNode(child, meshes, mappedPartNames, links));
  const directMeshes = node.meshIndices.map((meshIndex) => ({
    id: `${node.id}:mesh:${meshIndex}`,
    label: mappedPartNames.get(normalizeCadPartName(meshes[meshIndex]?.name || "")) || meshes[meshIndex]?.name || `Part ${meshIndex + 1}`,
    meshIndex,
    meshIndices: [meshIndex],
    children: [],
    groupingKey: normalizeSiblingPartName(meshes[meshIndex]?.name || `part-${meshIndex}`),
  }));
  const sourceLabel = node.name.trim() || (node.id === "root" ? "<robot>" : "Assembly");
  const label = node.id === "root"
    ? sourceLabel
    : mappedPartNames.get(normalizeCadPartName(sourceLabel)) || sourceLabel;
  if (node.id !== "root" && assemblyChildren.length === 0 && directMeshes.length === 1) {
    const meshIndex = directMeshes[0].meshIndex;
    const link = links?.get(meshIndex);
    if (link) return { ...directMeshes[0], id: node.id, groupingKey: link.part.id, source: sourceLabel,
      label: link.part.name + " · " + link.part.partNumber + " · " + link.part.revision };
    return { id: node.id, label: mappedPartNames.get(normalizeCadPartName(sourceLabel)) || directMeshes[0].label, meshIndex, meshIndices: [meshIndex], children: [], groupingKey: directMeshes[0].groupingKey };
  }
  const children = groupSiblingParts(node.id, [...assemblyChildren, ...directMeshes]);
  return {
    id: node.id,
    label,
    meshIndices: children.flatMap((child) => child.meshIndices),
    children,
  };
}

function filterTree(node: TreeNode, query: string): TreeNode | null {
  if (!query) return node;
  if (node.meshIndex !== undefined) return [node.label, node.source, node.id].some(value => value?.toLowerCase().includes(query)) ? node : null;
  if (node.label.toLowerCase().includes(query)) return node;
  const children = node.children.map((child) => filterTree(child, query)).filter((child): child is TreeNode => child !== null);
  return children.length ? { ...node, children, meshIndices: children.flatMap((child) => child.meshIndices), partCount: node.partCount === undefined ? undefined : children.length } : null;
}

export function CadAssemblyTree({ meshes, root, search = "", selected, onSelect, links, mappedPartNames = new Map() }: {
  meshes: CadMesh[];
  root: CadAssemblyNode;
  search?: string;
  selected: number[];
  onSelect: (meshIndices: number[]) => void;
  links?: ReadonlyMap<number, CadLink>;
  mappedPartNames?: ReadonlyMap<string, string>;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const query = search.trim().toLowerCase();
  const sourceTree = buildTreeNode(root, meshes, mappedPartNames, links);
  sourceTree.label = "<robot>";
  const tree = filterTree(sourceTree, query) ?? { ...sourceTree, children: [] };
  const noMatches = query.length > 0 && tree.children.length === 0;
  const expandableIds: string[] = [];
  const collectExpandableIds = (node: TreeNode) => {
    if (node.children.length) expandableIds.push(node.id);
    node.children.forEach(collectExpandableIds);
  };
  collectExpandableIds(sourceTree);

  const toggle = (id: string) => setExpanded((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const renderNode = (node: TreeNode) => {
    const isExpanded = query.length > 0 || expanded.has(node.id);
    const hasChildren = node.children.length > 0;
    return <li key={node.id}>
      <div className="cad-assembly-tree-row">
        {hasChildren ? <button type="button" className={`cad-assembly-tree-toggle${isExpanded ? " is-expanded" : ""}`} aria-label={`${isExpanded ? "Collapse" : "Expand"} ${node.label}`} aria-expanded={isExpanded} onClick={() => toggle(node.id)}><ChevronRight aria-hidden="true" size={15} /></button> : <span className="cad-assembly-tree-spacer" />}
        <button type="button" className="cad-assembly-tree-label" aria-current={node.meshIndices.length > 0 && node.meshIndices.length === selected.length && node.meshIndices.every((index) => selected.includes(index)) ? "true" : undefined} title={node.source ? node.label + " · " + node.source + " · " + node.id : node.label} onClick={() => onSelect(node.meshIndices)}>{hasChildren ? <Boxes aria-hidden="true" size={14} /> : <Box aria-hidden="true" size={14} />}<span>{node.label}</span>{node.partCount ? <small className="cad-assembly-tree-count">×{node.partCount}</small> : null}</button>
      </div>
      {hasChildren && isExpanded ? <ul>{node.children.map(renderNode)}</ul> : null}
    </li>;
  };

  return <nav className="cad-assembly-tree" aria-label="CAD assembly browser">
    <div className="cad-assembly-tree-header">
      <span>Browser</span>
      <div className="cad-assembly-tree-actions">
        <button type="button" className="cad-assembly-tree-action" aria-label="Expand all" title="Expand all" onClick={() => setExpanded(new Set(expandableIds))}><ChevronsDown aria-hidden="true" size={15} /></button>
        <button type="button" className="cad-assembly-tree-action" aria-label="Collapse all" title="Collapse all" onClick={() => setExpanded(new Set())}><ChevronsUp aria-hidden="true" size={15} /></button>
      </div>
    </div>
    <div className="cad-assembly-tree-content">
      <ul>{renderNode(tree)}</ul>
      {noMatches ? <p className="cad-assembly-tree-empty">No components match “{search.trim()}”.</p> : null}
    </div>
  </nav>;
}
