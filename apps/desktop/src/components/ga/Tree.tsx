import { createContext, useContext, useRef, type CSSProperties, type ReactNode } from "react";
import { ChevronRight, Eye, EyeOff } from "lucide-react";
import { Tree, type NodeRendererProps, type TreeApi } from "react-arborist";
import "./tree.css";

export interface GaTreeNode {
  id: string;
  label: string;
  icon?: ReactNode;
  children?: GaTreeNode[];
  /** Muestra el ojo: `true` es visible, `false` oculto. Sin dato, el nodo no se puede ocultar. */
  visible?: boolean;
  /** Los botones de la fila (el «+» de un marco), a la derecha, antes del ojo. */
  actions?: ReactNode;
  /** Se puede agarrar para reordenarlo, y soltar adentro de otro (un marco). */
  movable?: boolean;
  accepts?: boolean;
}

/** The height of a row, read from the `--ga-prop-h` token (react-arborist lays rows out by number). */
const rowHeight = () => (typeof document === "undefined" ? 28 : parseInt(getComputedStyle(document.documentElement).getPropertyValue("--ga-prop-h"), 10) || 28);
const indentStep = () => (typeof document === "undefined" ? 14 : parseInt(getComputedStyle(document.documentElement).getPropertyValue("--ga-tree-indent"), 10) || 14);

interface RowTools { onSelect: (id: string) => void; onToggle?: (id: string, visible: boolean) => void; showLabel: string; hideLabel: string }
const RowContext = createContext<RowTools>({ onSelect: () => undefined, showLabel: "", hideLabel: "" });

/** One row. It lives outside the tree component so react-arborist keeps it mounted between renders. */
function Row({ node, style, dragHandle }: NodeRendererProps<GaTreeNode>) {
  const { onSelect, onToggle, showLabel, hideLabel } = useContext(RowContext);
  const data = node.data;
  return <div ref={dragHandle} style={style} className="ga-tree-row" role="treeitem" aria-selected={node.isSelected} aria-level={node.level + 1}
    aria-expanded={node.isInternal ? node.isOpen : undefined} data-hidden={data.visible === false || undefined} data-drop={node.willReceiveDrop || undefined}
    onClick={() => onSelect(data.id)}>
    {node.isInternal
      ? <button type="button" className="ga-tree-fold" aria-label={data.label} aria-expanded={node.isOpen} data-open={node.isOpen || undefined}
        onClick={event => { event.stopPropagation(); node.toggle(); }}><ChevronRight size={12} aria-hidden="true" /></button>
      : <span className="ga-tree-fold" aria-hidden="true" />}
    <span className="ga-tree-name">{data.icon}<span>{data.label}</span></span>
    {data.actions ? <span className="ga-tree-actions" onClick={event => event.stopPropagation()}>{data.actions}</span> : null}
    {data.visible !== undefined && onToggle
      ? <button type="button" className="ga-tree-eye" aria-label={data.visible ? hideLabel : showLabel} aria-pressed={data.visible}
        onClick={event => { event.stopPropagation(); onToggle(data.id, !data.visible); }}>
        {data.visible ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}</button> : null}
  </div>;
}

/**
 * The tree of parts of a page, as in an element inspector (Seba, 2026-12-05). It is `react-arborist` (the tree of code
 * editors: fold and unfold, arrows, Home/End, drag to reorder), dressed with the interface's tokens. Picking a row is how
 * the properties panel knows what to show.
 */
export default function GaTree({ nodes, selected, onSelect, onToggle, onMove, label, showLabel, hideLabel, maxRows = 9 }: {
  nodes: GaTreeNode[]; selected: string; onSelect: (id: string) => void; onToggle?: (id: string, visible: boolean) => void;
  /** Se soltó un nodo adentro de otro (`parentId`), en el lugar `index` de sus hijos. */
  onMove?: (id: string, parentId: string | null, index: number) => void;
  label: string; showLabel: string; hideLabel: string; maxRows?: number;
}) {
  const api = useRef<TreeApi<GaTreeNode> | undefined>(undefined);
  const count = (list: GaTreeNode[]): number => list.reduce((sum, node) => sum + 1 + count(node.children ?? []), 0);
  const height = Math.min(count(nodes), maxRows) * rowHeight();

  return <RowContext.Provider value={{ onSelect, onToggle, showLabel, hideLabel }}><div className="ga-tree" aria-label={label} style={{ "--ga-tree-h": `${height}px` } as CSSProperties}>
    <Tree<GaTreeNode> ref={api} data={nodes} idAccessor="id" childrenAccessor="children" width="100%" height={height} rowHeight={rowHeight()} indent={indentStep()}
      openByDefault selection={selected} disableMultiSelection disableEdit padding={0}
      disableDrag={node => !node.movable} disableDrop={({ parentNode }) => !parentNode.data?.accepts}
      onSelect={picked => { const first = picked[0]; if (first && first.id !== selected) onSelect(first.id); }}
      onMove={({ dragIds, parentId, index }) => onMove?.(dragIds[0], parentId, index)}>
      {Row}
    </Tree>
  </div></RowContext.Provider>;
}
