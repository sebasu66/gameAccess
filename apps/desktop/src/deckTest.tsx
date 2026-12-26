import "./motion/game-pause.css";
import "./templates/base.css";
import "./templates/flavor-terminal.css";
import "./templates/flavor-1.css";
import "./templates/flavor-2.css";
import "./templates/flavor-3.css";
import "./templates/flavor-4.css";
import "./styles.css";
import "./session.css";
import "./experience.css";
import "./polish.css";
import "./library-room.css";
import "./download-manager.css";
import "./bootstrap.css";
import "./catalog-tabs.css";
import "./library-input-controller.css";
import "./activation.css";
import "./splash-screen.css";
import "./library-sections.css";
import "./i18n.css";
import "./gameaccess-theme.css";
import "./dock.css";
import "./filter-wizard.css";
import "./tabs.css";
import "./pixel-appearance.css";
import "./utility-controls.css";
import "./library-manager/library-manager.css";
import "./ga-design.css";
import "./components/ga/content.css";
import "./components/ga/scrollbars.css";
import "./circle-scrollbar.css";
import ReactDOM from "react-dom/client";
import AiReports from "./AiReports";
import AmbientBackground from "./AmbientBackground";
document.documentElement.dataset.flavor = "terminal";
const q = new URLSearchParams(location.search);
const w = Number(q.get("w") || innerWidth), h = Number(q.get("h") || innerHeight), k = Number(q.get("s") || 1);
const bar = { color: "#7b8794", font: "12px sans-serif", display: "flex", alignItems: "center", padding: "0 14px", gap: 16 } as const;
ReactDOM.createRoot(document.getElementById("root")!).render(
  <><AmbientBackground /><div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, transform: `scale(${k})`, transformOrigin: "0 0", display: "grid", gridTemplateColumns: "68px 1fr", gridTemplateRows: "1fr 30px", border: "2px solid #2a3340", boxSizing: "border-box" }}>
    <nav style={{ borderRight: "1px solid #1f2933", gridRow: "1", display: "grid", alignContent: "start", gap: 14, padding: "20px 0", justifyItems: "center", color: "#7b8794" }}>
      {["G", "⚙", "", "◎", "▣", "★", "♥", "✦", "▥", "▶"].map((x, i) => <span key={i} style={{ width: 40, height: 40, display: "grid", placeItems: "center", border: x ? "1px solid #26303b" : 0, opacity: x ? 1 : 0 }}>{x}</span>)}
    </nav>
    <div style={{ display: "grid", gridTemplateRows: "52px 1fr", minHeight: 0, minWidth: 0 }}>
      <div style={{ ...bar, color: "#d9a441", letterSpacing: ".1em", textTransform: "uppercase" }}>▸ Explorar &nbsp; | &nbsp; Sugerencias IA &nbsp;&nbsp; · Sugerencia personalizada · ejemplo · Neon Vortex</div>
      <div className="ga-stage-content" style={{ position: "relative", minHeight: 0, minWidth: 0 }}><AiReports preferences={{}} onPreference={() => undefined} onOpenGame={() => undefined} /></div>
    </div>
    <div style={{ ...bar, gridColumn: "1 / -1", gridRow: "2", borderTop: "1px solid #1f2933" }}><span>● En línea</span><span>1 de 1 plugins</span><span style={{ marginLeft: "auto" }}>PLUS DE PRUEBA · 13 d &nbsp; Navegación &nbsp; v0.31.0</span></div>
  </div></>);
