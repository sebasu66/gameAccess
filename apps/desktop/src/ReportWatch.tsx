import { ExternalLink, Play } from "lucide-react";
import { useState } from "react";
import { openWebPage } from "./externalLinks";
import { useI18n } from "./i18n";

const YOUTUBE_ID = /^[\w-]{11}$/;

/** The id of a YouTube video address (watch, youtu.be, shorts, embed, live), or null for any other page. */
function youtubeId(address: string): string | null {
  let url: URL;
  try { url = new URL(address); } catch { return null; }
  const host = url.hostname.replace(/^(www|m)\./, "");
  const id = host === "youtu.be" ? url.pathname.slice(1)
    : host === "youtube.com" || host === "youtube-nocookie.com" ? url.searchParams.get("v") ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]
      : null;
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/**
 * One video of a report. A YouTube one plays here (its player is only loaded once the player presses it); it keeps a way
 * out to the browser, and any other page opens there.
 */
export default function ReportWatch({ title, url }: { title: string; url: string }) {
  const { t } = useI18n();
  const [playing, setPlaying] = useState(false);
  const id = youtubeId(url);
  const open = () => void openWebPage(url);
  if (!id) return <button type="button" className="ga-report-video" onClick={open} aria-label={t("aiReportVideoOpen", { title })}><span><Play size={18} aria-hidden="true" /></span><b>{title}</b></button>;
  return <figure className="ga-report-embed">
    {playing
      ? <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      : <button type="button" onClick={() => setPlaying(true)} aria-label={t("aiReportVideoPlay", { title })}><img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" draggable={false} /><span><Play size={28} aria-hidden="true" /></span></button>}
    <figcaption><b>{title}</b><button type="button" onClick={open} aria-label={t("aiReportVideoOpen", { title })}><ExternalLink size={16} aria-hidden="true" /></button></figcaption>
  </figure>;
}
