import type { ReactNode } from "react";
import { useI18n } from "./i18n";
import type { McpArticle } from "./mcpSuggestions";
import "./report-magazine.css";

export interface MagazinePage {
  title: string;
  /** The line over the headline and the one under it. */
  kicker: string;
  standfirst: string;
  byline: string;
  /** The template's sections, as the player's AI filled them. */
  article: McpArticle;
  /** In order: the opening, the world, how it plays, the comparison, and two for "before you start". */
  pictures: string[];
  /** The boxed facts beside the first section (cover, score, modes...). */
  card: ReactNode;
  /** The radar, at the head of the comparison with the player's games. */
  radar?: ReactNode;
  good?: string | string[];
  bad?: string | string[];
  /** The narrated review, when the AI made one. */
  review?: ReactNode;
  watch?: ReactNode;
  links?: ReactNode;
  /** A sample: marked on its opening picture. */
  sample?: string;
}

const WORDS_PER_MINUTE = 220;
const paragraphs = (text?: string) => (text ?? "").split(/\n{2,}/).map(part => part.trim()).filter(Boolean);
const Text = ({ text, lead }: { text?: string; lead?: boolean }) => <>{paragraphs(text).map((part, index) => <p key={index} className={lead && !index ? "ga-mag-first" : undefined}>{part}</p>)}</>;
const Quote = ({ text }: { text?: string }) => text ? <blockquote className="ga-mag-quote">{text}</blockquote> : null;

function Side({ title, tone, content }: { title: string; tone: "good" | "bad"; content?: string | string[] }) {
  if (!content?.length) return null;
  return <div className="ga-mag-side" data-tone={tone}>
    <h4 className="ga-mag-heading">{title}</h4>
    {Array.isArray(content) ? <ul>{content.map(item => <li key={item}>{item}</li>)}</ul> : <Text text={content} />}
  </div>;
}

/**
 * A report set as a page of a games magazine. The template is fixed: each section has its title, its layout and its place
 * for pictures, and the AI only fills them (McpArticle); a section it left empty is not drawn. The sample uses the same.
 */
export default function ReportMagazine(page: MagazinePage) {
  const { t } = useI18n();
  const { article, pictures } = page;
  const comparisons = article.comparisons ?? [];
  const words = [article.hook, article.game, article.world, article.gameplay, ...comparisons.map(item => item.text), article.practical, article.reception, article.verdict].join(" ").split(/\s+/).length;
  const figure = (index: number, shape: string) => pictures[index] ? <figure className={`ga-mag-figure is-${shape}`}>
    <img src={pictures[index]} alt="" loading="lazy" draggable={false} />
    {article.captions?.[index - 1] ? <figcaption>{article.captions[index - 1]}</figcaption> : null}
  </figure> : null;
  const extra = pictures.slice(6);

  return <div className="ga-mag">
    <header className="ga-mag-opener">
      {pictures[0] ? <img src={pictures[0]} alt="" draggable={false} onError={event => { event.currentTarget.hidden = true; }} /> : null}
      <div>
        <span className="ga-mag-kicker">{page.kicker}</span>
        <h3 className="ga-mag-headline">{page.title}</h3>
        {article.headline ? <span className="ga-mag-subhead">{article.headline}</span> : null}
      </div>
      {page.sample ? <span className="ga-sample-tag">{page.sample}</span> : null}
    </header>
    <div className="ga-mag-intro">
      <p className="ga-mag-standfirst">{page.standfirst}</p>
      <span className="ga-mag-byline">{page.byline} · {t("aiArticleMinutes", { count: Math.max(1, Math.round(words / WORDS_PER_MINUTE)) })}</span>
    </div>
    {page.review}

    <section className="ga-mag-section">
      <aside className="ga-mag-card">{page.card}</aside>
      <Text text={article.hook} lead />
      {article.game ? <><h4 className="ga-mag-heading">{t("aiMagGame")}</h4><Text text={article.game} /></> : null}
    </section>

    {article.world ? <section className="ga-mag-section" data-layout="columns">
      <h4 className="ga-mag-heading">{t("aiMagWorld")}</h4>
      {figure(1, "panorama")}
      <div className="ga-mag-body"><Text text={article.world} /><Quote text={article.quotes?.[0]} /></div>
    </section> : null}

    {article.gameplay ? <section className="ga-mag-section">
      <h4 className="ga-mag-heading">{t("aiMagPlay")}</h4>
      {figure(2, "slant")}
      <Text text={article.gameplay} />
    </section> : null}

    {comparisons.length ? <>
      <section className="ga-mag-compare">
        {page.radar}
        <div>
          <h4 className="ga-mag-heading">{t("aiMagYours")}</h4>
          <ul>{comparisons.map(item => <li key={item.game}>{item.game}</li>)}</ul>
        </div>
      </section>
      <section className="ga-mag-section">
        {figure(3, "round")}
        {comparisons.map((item, index) => <div key={item.game} className="ga-mag-versus">
          <h5 className="ga-mag-subheading">{t("aiMagVersus", { name: item.game })}</h5>
          <Text text={item.text} />
          {index === 0 ? <Quote text={article.quotes?.[1]} /> : null}
        </div>)}
      </section>
    </> : null}

    {article.practical ? <section className="ga-mag-section" data-layout="columns">
      <h4 className="ga-mag-heading">{t("aiMagPractical")}</h4>
      {pictures[4] ? <div className="ga-mag-pair">{figure(4, "pair")}{figure(5, "pair")}</div> : null}
      <div className="ga-mag-body"><Text text={article.practical} /></div>
    </section> : null}

    {extra.length ? <div className="ga-mag-strip">{extra.map((src, index) => <figure key={src} className="ga-mag-figure"><img src={src} alt="" loading="lazy" draggable={false} />{article.captions?.[index + 5] ? <figcaption>{article.captions[index + 5]}</figcaption> : null}</figure>)}</div> : null}

    {article.reception ? <section className="ga-mag-section" data-layout="columns">
      <h4 className="ga-mag-heading">{t("aiMagReception")}</h4>
      <div className="ga-mag-body"><Text text={article.reception} /></div>
    </section> : null}
    {page.good?.length || page.bad?.length ? <section className="ga-mag-verdict">
      <Side title={t("aiStudyGood")} tone="good" content={page.good} />
      <Side title={t("aiStudyBad")} tone="bad" content={page.bad} />
    </section> : null}

    {article.verdict ? <section className="ga-mag-final">
      <h4 className="ga-mag-heading">{t("aiMagVerdict")}</h4>
      <Text text={article.verdict} />
    </section> : null}

    {page.watch ? <section className="ga-mag-section"><h4 className="ga-mag-heading">{t("aiReportWatch")}</h4>{page.watch}</section> : null}
    {page.links}
  </div>;
}
