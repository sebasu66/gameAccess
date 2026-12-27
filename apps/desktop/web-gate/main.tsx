/**
 * El portón de la aplicación, para la web pública (deploy/website/entrada): el mismo componente (`SplashScreen`) y las
 * mismas hojas, armado aparte como un solo archivo (vite.web-gate.config.ts). Así el portón de la web y el de la app
 * no pueden diferir: cambia uno y cambia el otro.
 */
import { useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import SplashScreen from "../src/SplashScreen";
import { setSoundMode } from "../src/soundPolicy";
import type { OpeningStage } from "../src/openingFlow";
import "../src/splash-screen.css";
import "../src/admin-gate.css";
import "./web-gate.css";

export interface GateHooks { onReady: () => void; onOpening: () => void; onDone: () => void }
export interface GateHandle { open: (withSound: boolean) => void }

function Gate({ hooks, expose }: { hooks: GateHooks; expose: (open: (withSound: boolean) => void) => void }) {
  const [stage, setStage] = useState<OpeningStage>("intro");
  const [gone, setGone] = useState(false);
  const open = useCallback((withSound: boolean) => { setSoundMode(withSound ? "always" : "silent"); setStage("docking"); }, []);
  expose(open);
  if (gone) return null;
  return <SplashScreen stage={stage} onIntroReady={hooks.onReady} onDockStart={hooks.onOpening} onDocked={() => { setGone(true); hooks.onDone(); }} openMs={2400} />;
}

export function mount(element: HTMLElement, hooks: GateHooks): GateHandle {
  let open: (withSound: boolean) => void = () => undefined;
  createRoot(element).render(<Gate hooks={hooks} expose={fn => { open = fn; }} />);
  return { open: withSound => open(withSound) };
}
