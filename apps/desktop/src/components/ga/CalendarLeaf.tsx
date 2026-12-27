import { useI18n } from "../../i18n";
import "./calendar-leaf.css";

/**
 * **Una hoja de calendario** (Seba, 2026-12-15): la fecha como la hoja de un taco de pared, con sus dos anillos arriba,
 * la franja del mes, el día grande y el día de la semana debajo. Sirve para todo lo que se ordena por día (los juegos
 * nuevos). Sin fecha, muestra lo que se le pase (por ejemplo «Últimos · 30 · días»).
 *
 * Solo dice qué pone; las medidas salen de `templates/base.css` (`--ga-leaf-*`) y el aspecto del sabor.
 */
export default function GaCalendarLeaf({ date, band, big, under, today = false, className }: {
  /** La fecha que muestra. */
  date?: Date;
  /** En vez de la fecha: la franja de arriba, el número grande y la línea de abajo. */
  band?: string;
  big?: string;
  under?: string;
  /** Es hoy: la hoja se resalta. */
  today?: boolean;
  className?: string;
}) {
  const { localeTag } = useI18n();
  const top = band ?? (date ? date.toLocaleDateString(localeTag, { month: "short" }).replace(".", "") : "");
  const number = big ?? (date ? String(date.getDate()) : "");
  const bottom = under ?? (date ? date.toLocaleDateString(localeTag, { weekday: "long" }) : "");
  const year = date && date.getFullYear() !== new Date().getFullYear() ? String(date.getFullYear()) : null;
  return <div className={"ga-leaf" + (className ? ` ${className}` : "")} data-today={today || undefined}>
    <span className="ga-leaf-rings" aria-hidden="true" />
    {date ? <time className="ga-leaf-sr" dateTime={date.toISOString().slice(0, 10)}>{date.toLocaleDateString(localeTag, { dateStyle: "full" })}</time> : null}
    <span className="ga-leaf-band" aria-hidden={date ? true : undefined}>{top}{year ? <small>{year}</small> : null}</span>
    <b className="ga-leaf-day" aria-hidden={date ? true : undefined}>{number}</b>
    <span className="ga-leaf-week" aria-hidden={date ? true : undefined}>{bottom}</span>
  </div>;
}
