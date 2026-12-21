import { gsap } from "../../motion/gsap";
import { pixelReveal } from "../../motion/detailMorph";

/**
 * **La página armándose en vivo** (Seba, 2026-12-15): la primera vez que se ve una presentación recién hecha, su primera
 * página se construye delante del jugador, como si se estuviera generando en ese momento. Primero el fondo; después el
 * contorno del panel se dibuja como una línea y el vidrio se rellena; la captura se materializa en cubitos (el mismo
 * efecto de las tarjetas, motion/detailMorph.ts); el texto se va escribiendo; y al final los botones y las demás piezas
 * aparecen con un salto corto. Devuelve con qué cortarla: deja la página como estaba, entera.
 *
 * Solo anima lo que ya está en la página: no cambia el contenido ni el lugar de nada (el panel se fija en su alto
 * mientras se escribe, para que no salte).
 */
export function buildSlide(page: HTMLElement, deck: HTMLElement, onDone: () => void): () => void {
  const card = page.querySelector<HTMLElement>(".ga-slides-card");
  const slot = page.querySelector<HTMLElement>(".ga-slides-card-slot");
  const shot = page.querySelector<HTMLElement>(".ga-slides-shot");
  const column = page.querySelector<HTMLElement>(".ga-slides-column");
  const all = (selector: string, root: ParentNode = page) => [...root.querySelectorAll<HTMLElement>(selector)];
  const ui = [
    ...all(".ga-slides-actions, .ga-slides-extra"),
    ...all(".ga-slides-base > *, .ga-slides-aside, .ga-slides-note"),
    ...all(deck.dataset.layout === "report" ? ":scope > .ga-slides-tools" : ":scope > .ga-slides-footer > *, :scope > .ga-slides-tools", deck),
  ];
  const masthead = all(".ga-slides-masthead");
  const typed = all(".ga-slides-number, .ga-slides-kicker, .ga-slides-title, .ga-slides-lead, .ga-slides-copy");
  const timeline = gsap.timeline({ defaults: { ease: "power2.out" }, onComplete: () => { finish(); onDone(); } });
  let stopCubes: (() => void) | undefined;

  // El texto se escribe letra por letra sobre los mismos nodos de texto (React los sigue teniendo), y vuelve entero al final.
  const texts: { node: Text; full: string }[] = [];
  for (const block of typed) {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      if (node.nodeValue?.trim()) texts.push({ node, full: node.nodeValue });
    }
  }
  const total = texts.reduce((sum, item) => sum + item.full.length, 0);
  const type = (shown: number) => {
    let left = shown;
    for (const item of texts) {
      const take = Math.max(0, Math.min(item.full.length, left));
      if (item.node.nodeValue !== item.full.slice(0, take)) item.node.nodeValue = item.full.slice(0, take);
      left -= item.full.length;
    }
  };

  // El contorno: un trazo con la misma forma del panel (las esquinas cortadas del sabor, `--ga-slides-cut`).
  let outline: SVGSVGElement | null = null;
  if (card && slot) {
    const w = card.offsetWidth, h = card.offsetHeight;
    const cut = Math.min(w, h) > 0 ? Number.parseFloat(getComputedStyle(card).getPropertyValue("--ga-slides-cut")) || 0 : 0;
    outline = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    outline.classList.add("ga-slides-outline");
    outline.setAttribute("aria-hidden", "true");
    outline.setAttribute("viewBox", `0 0 ${w} ${h}`);
    Object.assign(outline.style, { left: `${card.offsetLeft}px`, top: `${card.offsetTop}px`, width: `${w}px`, height: `${h}px` });
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", `M${cut} 0H${w - cut}L${w} ${cut}V${h - cut}L${w - cut} ${h}H${cut}L0 ${h - cut}V${cut}Z`);
    path.setAttribute("pathLength", "1");
    outline.append(path);
    slot.append(outline);
    card.style.height = `${h}px`;
  }

  const finish = () => {
    type(total);
    outline?.remove();
    if (card) card.style.height = "";
    gsap.set([card, shot, column, ...masthead, ...ui, ...all(".ga-slides-wash, .ga-slides-floor")].filter(Boolean), { clearProps: "opacity,transform,visibility" });
  };

  type(0);
  gsap.set([card, shot, ...masthead, ...ui, ...all(".ga-slides-wash, .ga-slides-floor")].filter(Boolean), { opacity: 0 });
  const progress = { chars: 0 };
  timeline
    .to(all(".ga-slides-wash"), { opacity: 1, duration: .8 }, 0)
    .fromTo(outline?.querySelector("path") ?? [], { strokeDashoffset: 1, strokeDasharray: 1 }, { strokeDashoffset: 0, duration: 1, ease: "power1.inOut" }, .2)
    .to(card, { opacity: 1, duration: .6 }, 1.1)
    .to(outline ?? [], { opacity: 0, duration: .5 }, 1.6)
    .fromTo(masthead, { opacity: 0, scale: .9 }, { opacity: 1, scale: 1, duration: .6 }, 1.4)
    .add(() => {
      if (!shot) return;
      const img = shot.querySelector("img");
      const reveal = () => { stopCubes = pixelReveal(shot, { duration: 1.6 }); if (!stopCubes) gsap.to(shot, { opacity: 1, duration: .4 }); };
      if (img && !img.complete) img.addEventListener("load", reveal, { once: true }); else reveal();
    }, 1.2)
    .to(all(".ga-slides-floor"), { opacity: 1, duration: .8 }, 2.4)
    .to(progress, { chars: total, duration: Math.min(4, Math.max(1.2, total / 260)), ease: "none", onUpdate: () => type(Math.round(progress.chars)) }, 1.7)
    .fromTo(ui, { opacity: 0, scale: .86, y: 12 }, { opacity: 1, scale: 1, y: 0, duration: .45, ease: "back.out(1.8)", stagger: .07 }, ">-0.3");

  return () => {
    timeline.kill();
    stopCubes?.();
    finish();
  };
}
