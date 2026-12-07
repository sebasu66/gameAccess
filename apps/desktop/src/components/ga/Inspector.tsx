import type { ReactNode } from "react";
import { useI18n } from "../../i18n";
import GaFloat, { type GaFloatProps } from "./FloatPanel";
import GaTree, { type GaTreeNode } from "./Tree";
import "./inspector.css";

const find = (nodes: readonly GaTreeNode[], id: string): GaTreeNode | undefined => {
  for (const node of nodes) {
    const found = node.id === id ? node : find(node.children ?? [], id);
    if (found) return found;
  }
  return undefined;
};

/**
 * The one editor behind every pencil (Seba, 2026-12-07; docs/GUI_DESIGN.md §0d): the same floating window everywhere, with
 * the tree of parts of what is being edited on top and the properties of the selected part below. Picking a part on screen
 * or in the tree is the same thing, so the caller holds `selected`.
 */
export default function GaInspector({ nodes, selected, onSelect, onToggle, onMove, treeLabel, tools, note, children, ...panel }:
  Omit<GaFloatProps, "title" | "variant" | "children"> & {
    nodes: GaTreeNode[]; selected: string; onSelect: (id: string) => void; onToggle?: (id: string, visible: boolean) => void;
    onMove?: (id: string, parentId: string | null, index: number) => void; treeLabel?: string;
    /** The buttons that act on the tree (add, copy, remove), under it. */
    tools?: ReactNode;
    /** A short word beside the name of the selected part (its kind). */
    note?: ReactNode;
    children: ReactNode;
  }) {
  const { t } = useI18n();
  const picked = find(nodes, selected);
  return <GaFloat {...panel} variant="inspector" title={t("colInspector")}>
    <div className="ga-insp-tree">
      <GaTree nodes={nodes} selected={selected} onSelect={onSelect} onToggle={onToggle} onMove={onMove}
        label={treeLabel ?? t("inspectorTree")} showLabel={t("adornShown")} hideLabel={t("adornHidden")} />
    </div>
    {tools}
    <div className="ga-insp-props">
      <div className="ga-insp-title">{picked?.icon}<span>{picked?.label}</span>{note ? <small className="ga-hint">{note}</small> : null}</div>
      {children}
    </div>
  </GaFloat>;
}
