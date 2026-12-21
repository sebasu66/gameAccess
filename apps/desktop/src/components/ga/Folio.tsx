import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Layers, Library } from "lucide-react";
import { useI18n } from "../../i18n";
import type { Folio, Photo, Spread } from "../../mcp/folio";
import { GaButton } from "./Buttons";
import "./folio.css";

function Plate({ photo, role, fallback }: { photo: Photo; role: string; fallback?: string }) {
  const [broken, setBroken] = useState<string[]>([]);
  const src = [photo.src, fallback].find(value => value && !broken.includes(value));
  if (!src) return null;
  return <figure className={"ga-folio-plate is-" + role}>
    <span><img src={src} alt="" style={{ objectPosition: (photo.x ?? 50) + "% " + (photo.y ?? 50) + "%" }}
      onError={() => setBroken(previous => [...previous, src])} /></span>
    {src === photo.src && photo.caption && <figcaption>{photo.caption}</figcaption>}
  </figure>;
}

const paras = (value: string) => value.split(/\n+/).filter(Boolean).map((text, n) => <p className="ga-folio-paragraph" key={n}>{text}</p>);

function Feature({ page, name, cover, shots }: { page: Spread; name: string; cover?: string; shots: string[] }) {
  const free = page.layout === "free";
  const photos = [...page.images];
  for (const src of new Set(shots)) {
    if (src && !photos.some(photo => photo.src === src)) photos.push({ src });
  }
  const plate = (i: number, role: string) => photos[i] && <Plate key={i} role={role} photo={photos[i]} fallback={shots.find(s => s !== photos[i].src)} />;
  return <div className="ga-folio-spread" data-layout={page.layout}>
    {free ? plate(0, "art") : cover && <Plate role="cover" photo={{ src: cover }} fallback={shots[0]} />}
    <div className="ga-folio-story">
      <div className="ga-folio-copy">
        <div className="ga-folio-kicker">{name}</div>
        <h2 className="ga-folio-title">{page.title}{page.accent && <> <em>{page.accent}</em></>}</h2>
        {paras(page.body)}
      </div>
      <div className="ga-folio-pair">{free ? plate(1, "inset") : <>{plate(0, "still")}{plate(1, "still")}</>}</div>
    </div>
    <aside className="ga-folio-aside">
      {!free && plate(2, "wide")}
      {page.quote && <blockquote>{page.quote}</blockquote>}
      <div><h3 className="ga-folio-sub">{page.asideTitle}</h3>{paras(page.aside)}</div>
      {!free && plate(3, "wide")}
    </aside>
  </div>;
}

interface Props {
  folio: Folio; name: string; cover?: string; shots?: string[]; actions?: ReactNode;
  onList?: () => void; onBack?: () => void;
}

export function GaFolio({ folio, name, cover, shots = [], actions, onList, onBack }: Props) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [override, setOverride] = useState<Spread["layout"]>();
  const pos = Math.min(index, folio.pages.length - 1);
  const page = folio.pages[pos];
  const layout = override ?? page.layout;
  const turn = (next: number) => { setIndex(next); setOverride(undefined); };
  return <article className="ga-folio" aria-label={name}>
    <header className="ga-folio-bar">
      {onList && <GaButton icon={<Library />} onClick={onList}>{t("aiReportsList")}</GaButton>}
      {actions}
      <GaButton icon={<Layers />} onClick={() => setOverride(layout === "free" ? "modular" : "free")}>{t(layout === "free" ? "folioModular" : "folioFree")}</GaButton>
      {onBack && <GaButton icon={<ArrowLeft />} onClick={onBack}>{t("navSmartSearch")}</GaButton>}
    </header>
    <div className="ga-folio-scroll" key={pos + layout} tabIndex={0} aria-live="polite">
      <Feature page={{ ...page, layout }} name={name} cover={folio.cover || cover} shots={shots} />
    </div>
    <footer className="ga-folio-bar">
      <div className="ga-folio-evidence">
        <strong>{t("folioBasis")}</strong>
        {folio.evidence.map(s => <span key={s.key}>{s.name} · {t(({ liked: "folioLike", disliked: "folioDislike", steam: "folioHours", starts: "folioStarts" } as const)[s.kind], { count: s.value ?? 0 })}</span>)}
      </div>
      {folio.pages.length > 1 && <>
        <GaButton disabled={!pos} aria-label={t("folioPrev")} onClick={() => turn(pos - 1)}><ArrowLeft /></GaButton>
        <b>{pos + 1} / {folio.pages.length}</b>
        <GaButton disabled={pos + 1 === folio.pages.length} aria-label={t("folioNext")} onClick={() => turn(pos + 1)}><ArrowRight /></GaButton>
      </>}
    </footer>
  </article>;
}
