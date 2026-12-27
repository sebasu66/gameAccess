/**
 * The sound of the companion (Seba, 2026-12-06): when the player's AI uses a function, a short tone or a spoken line says so.
 * Tones are synthesised here (no files); the voice is the system's (speech synthesis) in the app's language. Both follow the
 * player's choice (buddy.ts) and nothing sounds while the companion is turned off.
 */
import { getAppLocale, translate } from "../i18n";
import { watchMcpWork, type McpEvent } from "./activity";
import { soundsOn } from "../soundPolicy";
import { getBuddySound } from "./buddy";

let context: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): AudioContext | null {
  try {
    const Ctor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!context) { context = new Ctor(); master = context.createGain(); master.gain.value = .9; master.connect(context.destination); }
    if (context.state === "suspended") void context.resume();
    return context;
  } catch { return null; }
}

/** [frequency in Hz, seconds] notes; 0 is a rest. The same short patterns of the first companion. */
const TONES: Record<McpEvent, Array<[number, number]>> = {
  start: [[640, .07]],
  waiting: [[520, .06], [0, .05], [520, .06]],
  ok: [[675, .055], [0, .045], [845, .075]],
  error: [[405, .095], [0, .055], [315, .135]],
};

function tone(event: McpEvent) {
  const ctx = audio();
  if (!ctx || !master) return;
  let at = ctx.currentTime;
  for (const [frequency, length] of TONES[event]) {
    if (frequency > 0) {
      const oscillator = ctx.createOscillator(), gain = ctx.createGain();
      oscillator.type = "sine"; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.exponentialRampToValueAtTime(.1, at + .01);
      gain.gain.exponentialRampToValueAtTime(.0001, at + length);
      oscillator.connect(gain); gain.connect(master);
      oscillator.start(at); oscillator.stop(at + length + .02);
    }
    at += length;
  }
}

/** `library_search` is said as "library search". */
const spoken = (name: string) => name.replace(/[_-]+/g, " ").trim();

function say(event: McpEvent, name: string) {
  if (typeof speechSynthesis === "undefined") return;
  const key = event === "start" ? "mcpSayRunning" : event === "waiting" ? "mcpSayWaiting" : event === "ok" ? "mcpSayOk" : "mcpSayError";
  const text = translate(key, { name: spoken(name) });
  const utterance = new SpeechSynthesisUtterance(text);
  const lang = getAppLocale();
  utterance.lang = lang === "es" ? "es-AR" : "en-US";
  const voice = speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith(lang));
  if (voice) utterance.voice = voice;
  utterance.rate = 1.05; utterance.volume = .8;
  // A new line replaces the one still being said: the AI can call many functions in a second.
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

let lastStart = 0;
let started = false;

/** From the companion, once: listens to what the AI does and makes the sound the player chose. */
export function startBuddyVoice(isOn: () => boolean): void {
  if (started) return;
  started = true;
  watchMcpWork((event, work) => {
    const mode = getBuddySound();
    if (mode === "off" || !isOn() || !soundsOn()) return;
    if (event === "start") { const now = performance.now(); if (now - lastStart < 150) return; lastStart = now; }
    if (mode === "tones") tone(event); else say(event, work.name);
  });
}
