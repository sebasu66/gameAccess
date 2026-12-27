import "./source-tabs.css";

export interface SourceTab { title: string; detail: string }

/** A row of cards that open one section at a time under them; pressing the open one closes it. */
export function GaSourceTabs({ tabs, open, onToggle }: { tabs: SourceTab[]; open: number; onToggle: (index: number) => void }) {
  return <div className="ga-source-tabs">
    {tabs.map((tab, index) => <button key={tab.title} type="button" className="ga-source-tab" aria-expanded={open === index} onClick={() => onToggle(index)}>
      <span className="ga-source-title">{tab.title}</span>
      <span className="ga-source-chevron" aria-hidden="true">{open === index ? "⌃" : "⌄"}</span>
      <span className="ga-source-sub">{tab.detail}</span>
    </button>)}
  </div>;
}
