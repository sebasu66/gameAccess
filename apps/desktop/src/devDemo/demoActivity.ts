import { recordActivity } from "../activity/activity";
import { uiDemo } from "./uiDemo";

/**
 * Un aviso de cada tipo en la vista previa (Seba, 2026-11-28): sin nada que haya pasado, la pila de la derecha y
 * el centro de la campanita están vacíos y no hay forma de mirar cómo quedan. Acá hay uno de cada categoría y de
 * cada estado —error, aviso, hecho, en curso y al pasar—, con textos de distinto largo, incluido uno bien largo,
 * que es donde se ve si el texto desborda la tarjeta.
 *
 * Se siembran una sola vez: si ya hay actividad guardada en este navegador no se tocan, para poder probar lo que
 * pasa de verdad. `?uiDemo=1&demoNotices=1` los vuelve a tirar.
 */
const SEEDED_KEY = "gameaccess:demo-notices";

interface Seed {
  title: string;
  text: string;
  tone: "ok" | "info" | "frost" | "danger" | "error";
  state: "running" | "done" | "failed" | "info";
  category: "news" | "catalog" | "downloads" | "library" | "app" | "taste" | "other";
  appId?: number;
}

const SEEDS: Seed[] = [
  { title: "Descargando", text: "ELDEN RING · 42 % · quedan unos 12 minutos", tone: "info", state: "running", category: "downloads", appId: 1245620 },
  { title: "Descarga terminada", text: "Hollow Knight ya está instalado y listo para jugar.", tone: "ok", state: "done", category: "downloads", appId: 367520 },
  // El largo: si la tarjeta corta mal o se le escapa el texto, se ve acá.
  { title: "No se pudo reparar", text: "La carpeta de Cyberpunk 2077 tiene archivos de una instalación anterior que no coinciden con la versión instalada, así que la verificación se detuvo sin tocar nada. Probá reinstalarlo o quitá la copia vieja a mano antes de volver a intentarlo.", tone: "error", state: "failed", category: "library", appId: 1091500 },
  { title: "Catálogo actualizado", text: "12 juegos nuevos se pueden descargar.", tone: "info", state: "info", category: "catalog" },
  { title: "Poco espacio", text: "En C: quedan 18 GB. Una descarga grande puede no entrar.", tone: "danger", state: "info", category: "app" },
  { title: "Tus gustos", text: "Aprendí que te gustan los juegos de rol largos.", tone: "ok", state: "done", category: "taste" },
];

export function seedDemoActivity(): void {
  if (!import.meta.env.DEV || !uiDemo()) return;
  const forced = new URLSearchParams(window.location.search).has("demoNotices");
  try {
    if (!forced && localStorage.getItem(SEEDED_KEY)) return;
    localStorage.setItem(SEEDED_KEY, "1");
  } catch { /* sin almacenamiento se siembran igual, una vez por carga */ }
  // Uno detrás de otro y con un rato entre medio: así entran apilándose, como entran de verdad.
  SEEDS.forEach((seed, index) => {
    window.setTimeout(() => recordActivity({ ...seed, kind: `demo-${index}` }), 900 + index * 700);
  });
}
