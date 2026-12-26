import { createRoot } from "react-dom/client";
import { useState } from "react";
import { CodeXml, Repeat2, Copy, Sparkles } from "lucide-react";
import "../src/templates/base.css";
import "../src/templates/flavor-terminal.css";
import "../src/templates/scene-fonts.css";
import "../src/gameaccess-theme.css";
import "../src/ga-design.css";
import "../src/components/ga/content.css";
import { GaButton } from "../src/components/ga/Buttons";
import { GaFolio } from "../src/components/ga/Folio";
import { setAppLocale, useI18n } from "../src/i18n";
import { parseFolio, type Signal } from "../src/mcp/folio";
import { registerTools, callTool } from "../src/mcp/tools";
import "./preview.css";

setAppLocale("es");
// Only the preview uses simulated data. The real tool reads the app's history.
const signals: Signal[] = [
  { key: "liked:42", name: "Deus Ex: Human Revolution", kind: "liked" },
  { key: "steam:292030", name: "The Witcher 3", kind: "steam", value: 38 },
  { key: "liked:93", name: "Mass Effect 2", kind: "liked" },
];
const samples = [
  { app_id: 1091500, evidence: ["liked:42", "steam:292030"], pages: [
    { layout: "free", title: "Una misión,", accent: "tres entradas",
      body: "Le diste un voto positivo a Deus Ex: Human Revolution. Si lo que disfrutaste fue decidir cómo entrar a un lugar vigilado, en Cyberpunk 2077 hay una buena razón para volver a probarlo.\nEn los encargos de Watson podés mirar por las cámaras antes de entrar. A veces alcanza con distraer a una persona para que el pasillo quede libre.",
      quote: "¿Hasta dónde podés llegar sin que te vean?", asideTitle: "Por dónde empezaría",
      aside: "Probaría un encargo corto con un ciberdeck. Si preferís explorar a pie, buscá una entrada lateral. Algunas rutas van a depender de los atributos de tu personaje." },
    { layout: "modular", title: "El ritmo", accent: "de Night City",
      body: "En The Witcher 3 acumulaste 38 horas. Si te enganchaban las historias que aparecían en un desvío, en Night City te conviene alternar la trama principal con las misiones de los personajes que vas conociendo.\nCuando te llamen para pedirte un favor, dales tiempo. Algunas de las mejores conversaciones llegan después de la misión.",
      quote: "Un favor puede ser el comienzo de una historia.", asideTitle: "Una diferencia importante",
      aside: "La cámara en primera persona cambia la experiencia. En una charla vas a estar frente al personaje y podrás mirar alrededor mientras te habla." },
  ] },
  { app_id: 292030, evidence: ["liked:93"], pages: [
    { layout: "modular", title: "El precio", accent: "de elegir",
      body: "Marcaste que te gusta Mass Effect 2. Si todavía te acordás de lo que hiciste por tus compañeros, prestá atención a los personajes que le piden ayuda a Geralt.\nUn contrato puede empezar con una cifra y terminar con dos versiones incompatibles de lo que pasó. Antes de elegir a quién creerle, vale la pena escuchar a los dos.",
      quote: "¿Cambiarías de opinión después de aceptar el contrato?", asideTitle: "Un comienzo más lento",
      aside: "El primer tramo te pide tiempo para recorrer aldeas y seguir rastros. Probá con el contrato del pozo en Huerto Blanco para ver si ese ritmo te convence." },
  ] },
];
const names = new Map([[1091500, "Cyberpunk 2077"], [292030, "The Witcher 3"]]);
const savedArt = import.meta.glob("../../../tools/prueba-vision-local/cache/{1091500,292030}/*.jpg", { eager: true, import: "default" });
const originals = import.meta.glob("../src/assets/smart-covers/neon-*.jpg", { eager: true, import: "default" });
function artwork(id: number) {
  const art = (key: string) => savedArt["../../../tools/prueba-vision-local/cache/" + id + "/" + key + ".jpg"] as string;
  const neon = (key: string) => originals["../src/assets/smart-covers/neon-" + key + ".jpg"] as string;
  const url = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/" + id + "/";
  const hero = art("hero_image") || url + "library_hero.jpg";
  return { cover: art("capsule_image") || url + "library_600x900.jpg",
    shots: id === 1091500 ? [neon("rooftops"), neon("workshop"), neon("skyline"), neon("chase"), hero].filter(Boolean) :
      [hero, art("header_image"), art("hero_capsule")].filter(Boolean) };
}
// Exercise the same registry and payload validator, without writes to the player's shelf.
registerTools([{ name: "preview_folio", title: "Preview", description: "Local preview",
  inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true },
  run: async args => {
    if (!names.has(Number(args.app_id))) throw new Error("Usá 1091500 o 292030 en esta muestra.");
    return parseFolio(args, signals);
  } }]);

function Preview() {
  const { t } = useI18n();
  const [data, setData] = useState(samples[0]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [revision, setRevision] = useState(0);
  const folio = parseFolio(data, signals);
  const [slot, setSlot] = useState("0");
  const [page, setPage] = useState(0);
  const importPhoto = async (file?: File) => {
    if (!file) return;
    try {
      const next = JSON.parse(draft);
      const reader = new FileReader();
      const src = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      if (slot === "cover") next.cover = src;
      else {
        const current = next.pages[page];
        current.images ??= [];
        if (Number(slot) > current.images.length) throw new Error("Completá primero las imágenes anteriores.");
        current.images[Number(slot)] = { ...current.images[Number(slot)], src };
      }
      parseFolio(next, signals);
      setDraft(JSON.stringify(next, null, 2));
      setError(""); setCopied(false);
    } catch (e) { setError(String(e)); }
  };
  const apply = async () => {
    try {
      const next = JSON.parse(draft);
      const result = await callTool("preview_folio", next);
      if ("isError" in result && result.isError) throw new Error(result.content[0].text);
      setData(next); setRevision(revision + 1); setDraft("");
    } catch (e) { setError(String(e)); }
  };
  return <>
    <GaFolio key={revision} folio={folio} name={names.get(data.app_id)!} {...artwork(data.app_id)}
      actions={<><strong className="preview-label"><Sparkles /> GAME ACCESS · {t("folioDemo")}</strong>
        <GaButton icon={<Repeat2 />} onClick={() => { setData(samples[data.app_id === 1091500 ? 1 : 0]); setRevision(revision + 1); }}>{t("folioSwitch")}</GaButton>
        <GaButton icon={<CodeXml />} onClick={() => { setPage(0); setSlot("0"); setError(""); setCopied(false); setDraft(JSON.stringify(data, null, 2)); }}>{t("folioEdit")}</GaButton></>} />
    {draft && <dialog open className="preview-editor">
      <label htmlFor="json" className="ga-label">magazine_publish · JSON</label>
      <div className="ga-actions">
        <select aria-label="Página" value={page} onChange={e => { setSlot("0"); setPage(Number(e.target.value)); }}>
          {folio.pages.map((_, i) => <option key={i} value={i}>Página {i+1}</option>)}
        </select>
        <select aria-label="Imagen" value={slot} onChange={e => setSlot(e.target.value)}>
          <option value="cover">Portada</option>
          {Array.from({ length: folio.pages[page].layout === "free" ? 2 : 4 }, (_, i) => <option key={i} value={i}>Imagen {i+1}</option>)}
        </select>
        <input type="file" aria-label="Imagen propia" accept="image/jpeg,image/png,image/webp" onChange={e => { void importPhoto(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <textarea id="json" spellCheck={false} value={draft} onChange={e => { setDraft(e.target.value || " "); setCopied(false); }} />
      {error && <div role="alert">{error}</div>}
      <div className="ga-actions">
        <GaButton icon={<Copy />} onClick={async () => { try { await navigator.clipboard.writeText(draft); setCopied(true); } catch (e) { setError(String(e)); } }}>{t(copied ? "folioCopied" : "folioCopy")}</GaButton>
        <GaButton onClick={() => setDraft("")}>{t("folioCancel")}</GaButton>
        <GaButton variant="primary" onClick={apply}>{t("folioApply")}</GaButton>
      </div>
    </dialog>}
  </>;
}
createRoot(document.getElementById("root")!).render(<Preview />);
