import { usePlanStatus } from "../planStatus";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { Archive, Bell, Download, HardDrive, Puzzle, TriangleAlert } from "lucide-react";
import BackendStatus from "../BackendStatus";
import { getInstalledPlugins, subscribePluginStatuses } from "../catalog/PluginRuntime";
import { setAppScreen } from "../appScreen";
import { useActiveDownloads } from "../downloads/useActiveDownloadCount";
import { openSection } from "../gameArea";
import { freezeTitle, openFreezeConsole, useFreezeConsole } from "../freezeJobs";
import { useI18n } from "../i18n";
import { useLibraryScan } from "../libraryScan";
import { markActivitySeen, useActivity } from "../activity/activity";
import ActivityCenter from "../activity/ActivityCenter";
import { openPluginSection } from "../pluginNav";
import { selectNavigationSection } from "./navigationSelection";
import { showGameAccessCard } from "./gameAccessCard";
import { ACTIVATION_CHANGED_EVENT, getActivationTier } from "../activation";
import { useState } from "react";
import { loadDrives, useLibraryDrives } from "../library-manager/libraryDrives";
import { disksInUse, formatSpeed, useAppVersion } from "./statusBarData";
import SoundSwitch from "./SoundSwitch";

const openNews = () => { showGameAccessCard("news"); setAppScreen("home"); };
/** Cuántas celdas tiene la barra de progreso del pie. */
const CELLS = 12;
/** La chapa del plan lleva a su lugar: Game Access, con la ficha de la suscripción abierta. */
const openPlan = () => { showGameAccessCard("plan"); setAppScreen("home"); };
/** Los discos de la barra llevan a Administrar › Espacio, que es donde se ve cada uno, no al inventario (Seba, 2026-11-24). */
const openSpace = () => { selectNavigationSection("manage", "space"); openSection("manager"); };

/** The shell's status bar (vault/Rediseño de navegación.md §4.5): each part opens its place. */
export default function StatusBar() {
  const { t, locale } = useI18n();
  const plugins = useSyncExternalStore(subscribePluginStatuses, getInstalledPlugins, getInstalledPlugins);
  const livePlugins = plugins.filter(plugin => plugin.alive && plugin.enabled !== false).length;
  const downloads = useActiveDownloads();
  // La compresión (o el traslado) en curso: es un proceso largo y tiene que verse siempre, no solo en la campanita.
  const working = useFreezeConsole().jobs.filter(job => !job.outcome);
  const packing = working.find(job => !job.queued) ?? working[0];
  const packPercent = Math.round(packing?.progress?.percent ?? 0);
  useLibraryScan();
  // Every disk turned on for games, worst first; while they are not known yet, the games folder's own disk.
  const { drives } = useLibraryDrives();
  useEffect(() => { void loadDrives().catch(() => undefined); }, []);
  const disks = disksInUse(drives);
  /** Los que andan bajos: son los únicos que se nombran en la barra. */
  const low = disks.filter(one => one.level !== "fine");
  const busy = downloads.inProgress > 0;
  /**
   * Lo que está pasando ahora manda, **pero solo cuando falta lugar** (Seba, 2026-11-28): mientras la mitad
   * izquierda entre entera, el espacio libre de los discos se queda con su separador y todo; si no entra, se va él
   * primero y la descarga se queda. Se mide lo que la fila **querría** medir y se compara con lo que hay.
   */
  const side = useRef<HTMLDivElement>(null);
  const want = useRef(0);
  const [tight, setTight] = useState(false);
  useLayoutEffect(() => {
    const row = side.current;
    if (!row) return;
    const check = () => {
      if (!row.hasAttribute("data-tight")) want.current = row.scrollWidth;
      setTight(want.current > row.clientWidth + 1);
    };
    // Lo que hay adentro cambió: se vuelve a medir desde cero, sin recortar nada.
    want.current = 0;
    setTight(false);
    const frame = requestAnimationFrame(check);
    const watch = new ResizeObserver(check);
    watch.observe(row);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); };
  }, [busy, low.length, plugins.length, downloads.inProgress, packing?.appId]);
  const version = useAppVersion();
  // La campanita queda encendida mientras haya algo sin ver: los avisos pasan como toast y se van solos, así que
  // tiene que quedar una marca de que pasó algo (Seba, 2026-11-27).
  const unseen = useActivity().filter(entry => !entry.seen).length;
  /** Los avisos guardados, en la columna de la derecha; la campanita los muestra y los esconde (Seba, 2026-11-28). */
  const [history, setHistory] = useState(false);
  // El plan se mudó acá abajo (Seba, 2026-11-27): arriba era una chapa suelta que se comía el encabezado entero.
  const [tier, setTier] = useState(getActivationTier);
  useEffect(() => {
    const read = () => setTier(getActivationTier());
    window.addEventListener(ACTIVATION_CHANGED_EVENT, read);
    return () => window.removeEventListener(ACTIVATION_CHANGED_EVENT, read);
  }, []);

  const pc = usePlanStatus();
  const planName = pc.trial ? t("navPlanTrial", { n: pc.trialDays }) : t(tier ? "navPlanPlus" : "navPlanBase");

  // Dos mitades con un hueco al medio: ahí abajo está la botonera de los modos, y nada se imprime detrás de ella
  // (Seba, 2026-11-22). El ancho del hueco lo mide el marco (`--ga-modes-w`, DeviceFrame.tsx).
  return <footer className="ga-nav-status" aria-label={t("navStatusAria")}>
    <div className="ga-nav-status-side" ref={side} data-tight={tight && busy ? "" : undefined}>
    <BackendStatus />
    {/* Los plugins, solo si hay: «Plugins —» no le dice nada a nadie (Seba, 2026-11-28). */}
    {plugins.length ? <>
    <span className="ga-nav-status-sep" aria-hidden="true" />
    <button type="button" className="ga-nav-status-item" data-state={livePlugins ? "on" : "bad"}
      onClick={() => openPluginSection(plugins[0]?.id ?? "")}>
      <Puzzle aria-hidden="true" /><b>{t("statusPlugins", { live: livePlugins, total: plugins.length })}</b>
    </button></> : null}
    {/* El espacio libre **solo cuando falta** (Seba, 2026-11-27): mientras sobra, no hay nada que avisar y la barra
        queda para lo que sí está pasando. */}
    {low.length ? <>
    <span className="ga-nav-status-sep ga-nav-status-sep-disks" aria-hidden="true" />
    <button type="button" className="ga-nav-status-item ga-nav-disks" title={disks.map(one => `${one.letter} ${one.name ? `${one.name} ` : ""}${one.percent} %`).join(" · ")}
      onClick={openSpace}>
      <HardDrive aria-hidden="true" />
      {/* The figure stays in the bar's own ink: only a mark beside it says that one is running out (§4.52). */}
      {low.slice(0, 3).map(one => <span key={one.letter} className="ga-nav-disk">
        <b>{one.name ? t("navDiskNamedFree", { letter: one.letter, name: one.name, pct: one.percent }) : t("navDiskOneFree", { letter: one.letter, pct: one.percent })}</b>
        <TriangleAlert className="ga-nav-disk-warn" data-level={one.level} aria-label={t(one.level === "critical" ? "navDiskCritical" : "navDiskLow", { letter: one.letter })} />
      </span>)}
    </button></> : null}
    {/* Las descargas **solo cuando hay alguna**: «0 en curso» no es una noticia. */}
    {busy ? <>
    <span className="ga-nav-status-sep" aria-hidden="true" />
    <button type="button" className="ga-nav-status-item ga-nav-status-accent" onClick={() => openSection("downloads")}>
      <Download aria-hidden="true" /><b>{t("statusDownloads", { count: downloads.inProgress })}{downloads.speedBps > 0 ? ` · ${formatSpeed(downloads.speedBps, locale)}` : ""}</b>
      {/* Cuánto lleva, en celdas que se van llenando: se lee de reojo sin tener que leer un número (Seba). */}
      <span className="ga-nav-cells" role="progressbar" aria-valuenow={downloads.progress} aria-valuemin={0} aria-valuemax={100}
        aria-label={t("statusDownloadProgress", { pct: downloads.progress })}>
        {Array.from({ length: CELLS }, (_, cell) => <i key={cell} data-on={cell < Math.round((downloads.progress / 100) * CELLS) || undefined} />)}
      </span>
    </button></> : null}
    {packing ? <>
    <span className="ga-nav-status-sep" aria-hidden="true" />
    <button type="button" className="ga-nav-status-item ga-nav-status-accent" onClick={() => openFreezeConsole(packing.appId)}>
      <Archive aria-hidden="true" /><b>{freezeTitle(packing.mode, packing.name, packing.drive)}{packing.queued ? "" : ` · ${packPercent} %`}{working.length > 1 ? ` (+${working.length - 1})` : ""}</b>
      <span className="ga-nav-cells" role="progressbar" aria-valuenow={packPercent} aria-valuemin={0} aria-valuemax={100} aria-label={`${freezeTitle(packing.mode, packing.name, packing.drive)} ${packPercent} %`}>
        {Array.from({ length: CELLS }, (_, cell) => <i key={cell} data-on={cell < Math.round((packPercent / 100) * CELLS) || undefined} />)}
      </span>
    </button></> : null}
    </div>
    <span className="ga-nav-status-hole" aria-hidden="true" />
    <div className="ga-nav-status-side is-end">
    {/* Cómo venía el catálogo se fue de acá: eso es un aviso y va en la actividad, no en la barra. En su lugar, el
        plan, que antes era una chapa arriba (Seba, 2026-11-27). */}
    <button type="button" className="ga-nav-status-item ga-nav-plan" data-plan={tier || pc.trial ? "plus" : "base"} onClick={openPlan}
      aria-label={`${t("navSumPlan")}: ${planName}`}>
      <b>{planName}</b>
    </button>
    {/* El sonido, siempre a la vista y a un toque: pasa de siempre a espaciado y a silencio (soundPolicy.ts). */}
    <SoundSwitch />
    {version && <><span className="ga-nav-status-sep" aria-hidden="true" />
      <button type="button" className="ga-nav-status-item" onClick={openNews}>{t("navVersion")} <b>{version}</b></button></>}
    <span className="ga-nav-status-sep" aria-hidden="true" />
    {/* «Ayuda» se mudó a la botonera del marco (vault/Navegación por tiras.md §3b): acá quedaba duplicada. */}
    {/* La campanita: rellena y más grande que el resto, porque es chica y tiene que verse. Con avisos sin ver
        late despacio y muestra cuántos; al abrirla, el historial completo en el panel que flota. */}
    <button type="button" className="ga-nav-status-item ga-nav-status-bell" data-live={unseen > 0 || undefined}
      aria-expanded={history} onClick={() => { setHistory(open => !open); markActivitySeen(); }}
      aria-label={unseen ? t("statusBell", { count: unseen }) : t("statusBellNone")}>
      <Bell aria-hidden="true" fill="currentColor" />{unseen > 0 && <em>{unseen}</em>}
    </button>
    {history ? <ActivityCenter onClose={() => setHistory(false)} /> : null}
    </div>
  </footer>;
}
