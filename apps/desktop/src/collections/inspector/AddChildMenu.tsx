import type { ReactNode } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Cloud, Image as ImageIcon, Plus, Shapes, Type } from "lucide-react";
import { GaButton } from "../../components/ga/Buttons";
import { useI18n } from "../../i18n";
import type { AdornKind } from "../../adorn/adorn";

const KINDS: ReadonlyArray<{ kind: AdornKind; icon: ReactNode; label: "adornImage" | "adornText" | "adornIcon" | "adornSmoke" }> = [
  { kind: "image", icon: <ImageIcon size={14} aria-hidden="true" />, label: "adornImage" },
  { kind: "text", icon: <Type size={14} aria-hidden="true" />, label: "adornText" },
  { kind: "icon", icon: <Shapes size={14} aria-hidden="true" />, label: "adornIcon" },
  { kind: "smoke", icon: <Cloud size={14} aria-hidden="true" />, label: "adornSmoke" },
];

/** «+ Agregar hijo»: a menu with what a frame can hold (picture, text, icon, smoke). `compact` is the small «+» of a tree row. */
export default function AddChildMenu({ onPick, compact = false, target }: { onPick: (kind: AdornKind) => void; compact?: boolean; target: string }) {
  const { t } = useI18n();
  return <Menu.Root>
    <Menu.Trigger asChild>
      {compact
        ? <button type="button" className="ga-tree-add" aria-label={t("colInspectorAddTo", { part: target })} title={t("colInspectorAddTo", { part: target })}><Plus size={14} aria-hidden="true" /></button>
        : <GaButton icon={<Plus size={16} aria-hidden="true" />}>{t("colInspectorAdd")}</GaButton>}
    </Menu.Trigger>
    <Menu.Portal>
      <Menu.Content className="ga-insp-menu" align="start" sideOffset={4}>
        {KINDS.map(item => <Menu.Item key={item.kind} className="ga-insp-menu-item" onSelect={() => onPick(item.kind)}>{item.icon}{t(item.label)}</Menu.Item>)}
      </Menu.Content>
    </Menu.Portal>
  </Menu.Root>;
}
