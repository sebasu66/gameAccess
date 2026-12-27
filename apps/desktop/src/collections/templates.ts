/**
 * Los **diseños de plantilla** que vienen con la aplicación: qué distribución usan, de qué género salen los juegos,
 * qué juego de imágenes les corresponde (gallery.ts) y cómo arranca su banner. Todos comparten la lógica de las
 * franjas y el editor; sumar uno para otro género es agregar sus imágenes y una entrada acá.
 */
import type { Adorn, AdornLayer } from "../adorn/adorn";
import { newLayer } from "../adorn/adorn";
import { galleryRef } from "./gallery";
import type { RaceTemplate } from "./raceTemplate";

export interface CollectionTemplate {
  id: string;
  genre: string;
  /** La carpeta de sus imágenes en `biblioteca-imagenes`. */
  gallery: string;
  race: Pick<RaceTemplate, "bars" | "setup">;
  banner: Adorn;
}

const image = (id: string, src: string, extra: Partial<AdornLayer>) => newLayer("image", { id, src, motion: "none", ...extra });
const smoke = (id: string, x: number, y: number, size: number, opacity: number, time: number, color = "#ffffff", depth = 60) =>
  newLayer("smoke", { id, x, y, size, opacity, time, color, depth });

const racing = (name: string) => galleryRef("carreras", "recortes", name);
const wheel = (id: string, x: number, y: number) => image(id, racing("rueda-27"), { x, y, size: 9.36, motion: "spin-back", time: .9 });

/** El banner de carreras tal como quedó armado: bandera, auto con sus dos ruedas girando, piloto y humo en la base. */
const RACING_BANNER: Adorn = {
  focus: 0, focusDepth: 50, smoke: 1, parallax: 1,
  layers: [
    image("fondo", galleryRef("carreras", "fondos", "bandera"), { x: 50, y: 56, size: 104, depth: 10, opacity: .92, blur: 1 }),
    smoke("humo-1", 68, 88, 60, .35, 9, "#ffffff", 20),
    image("auto", racing("auto-27"), { x: 66, y: 52, size: 60 }),
    wheel("rueda-trasera", 52.62, 69.54),
    wheel("rueda-delantera", 82.26, 69.18),
    smoke("humo-2", 92, 86, 26, .8, 3.5),
    smoke("humo-3", 88, 92, 20, .35, 4.5, "#ff9a1f", 70),
    smoke("humo-4", 60, 98, 22, .5, 5),
    image("piloto", racing("piloto-27"), { x: 39, y: 72, size: 14.5, depth: 78, motion: "float", time: 5 }),
    smoke("base-1", 54, 91, 17, .9, 2.6),
    smoke("base-2", 57, 95, 24, .65, 4.2),
    smoke("base-3", 84, 90, 19, .95, 2.2),
    smoke("base-4", 90, 93, 28, .75, 3.8),
    smoke("base-5", 82, 97, 16, .45, 3, "#ff9a1f"),
  ],
};

export const COLLECTION_TEMPLATES: readonly CollectionTemplate[] = [
  { id: "carreras", genre: "racing", gallery: "carreras", race: { bars: 6 }, banner: RACING_BANNER },
];

export const DEFAULT_TEMPLATE = COLLECTION_TEMPLATES[0];

/** El humo que se agrega al encenderlo en un banner que no tiene ninguno. */
export const defaultSmoke = (): AdornLayer[] => [smoke("humo-a", 62, 92, 34, .7, 4), smoke("humo-b", 86, 94, 30, .6, 3)];
