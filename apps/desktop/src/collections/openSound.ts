import { useEffect, useSyncExternalStore } from "react";
import { gamePlaying } from "../motion/gamePause";
import { OPEN_SOUNDS, playOpenSound, type OpenSound } from "../library-hive/hiveSound";
import { soundsOn } from "../soundPolicy";
import type { CollectionLayout } from "./collections";

/**
 * El sonido al abrir la página de una colección. Lo elige el jugador (o ninguno) para cada tipo de colección y queda
 * guardado. Sin elegir, las de carreras arrancan con el motor de un auto (Seba, 2026-12-11) y las demás con campanitas.
 */
export const OPEN_CHOICES = ["none", ...Object.keys(OPEN_SOUNDS), "engine"] as readonly ("none" | OpenSound | "engine")[];
export type OpenChoice = typeof OPEN_CHOICES[number];

/**
 * Los sonidos que son un archivo (public/sounds), cada uno con su propio volumen: se mide el archivo, se lo deja a un
 * nivel parejo con el resto de la aplicación y se reproduce a una fracción fija. El motor (3 s, -15,7 LUFS, pico -0,2 dBFS)
 * sale a 0,6 de lo que trae, cerca de -20 LUFS, parecido a las campanitas.
 */
const FILES = { engine: { src: "/sounds/car-engine.mp3", volume: .6 } } as const;
/** El archivo se prepara la primera vez que suena, nunca antes: con el sonido en silencio no se carga nada. */
const loaded = new Map<string, HTMLAudioElement>();
function playChoice(choice: Exclude<OpenChoice, "none">) {
  if (!soundsOn()) return;
  if (choice !== "engine") { playOpenSound(choice); return; }
  try {
    const { src, volume } = FILES.engine;
    let audio = loaded.get(src);
    if (!audio) { audio = new Audio(src); audio.preload = "auto"; loaded.set(src, audio); }
    audio.volume = volume;
    audio.currentTime = 0;
    void audio.play().catch(() => undefined);
  } catch { /* a missing sound never gets in the way of opening the page */ }
}
const KEY = "gameaccess:coleccion-sonido:v2";
const DEFAULTS: Partial<Record<CollectionLayout, OpenChoice>> = { carreras: "engine" };

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const saved = (): Partial<Record<string, OpenChoice>> => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}; } catch { return {}; }
};
const read = (layout: CollectionLayout): OpenChoice => {
  const choice = saved()[layout];
  return choice && OPEN_CHOICES.includes(choice) ? choice : DEFAULTS[layout] ?? "chime";
};

export function useOpenSound(layout: CollectionLayout) {
  const choice = useSyncExternalStore(subscribe, () => read(layout), () => read(layout));
  const choose = (next: OpenChoice) => {
    localStorage.setItem(KEY, JSON.stringify({ ...saved(), [layout]: next }));
    listeners.forEach(listener => listener());
    // Al elegir uno se escucha, para saber cuál es.
    if (next !== "none") playChoice(next);
  };
  return [choice, choose] as const;
}

/** Suena al abrirse la página, salvo en silencio o mientras hay un juego andando. */
export function useOpenSoundOnMount(layout: CollectionLayout) {
  useEffect(() => {
    const choice = read(layout);
    if (soundsOn() && choice !== "none" && !gamePlaying()) playChoice(choice);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
