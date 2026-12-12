import { extraSoundsOn } from "./soundPolicy";

export type UiSoundKind = "move" | "activate";

const SOUND_FILES: Record<UiSoundKind, string> = {
  move: "/sounds/library-move.mp3",
  activate: "/sounds/library-activate.mp3",
};

const VOLUME: Record<UiSoundKind, number> = { move: 0.48, activate: 0.68 };
const navigationAudio = new Map<UiSoundKind, HTMLAudioElement>();

export function playUiSound(kind: UiSoundKind) {
  if (typeof Audio === "undefined" || !extraSoundsOn()) return;
  try {
    let audio = navigationAudio.get(kind);
    if (!audio) {
      audio = new Audio(SOUND_FILES[kind]);
      audio.volume = VOLUME[kind];
      audio.preload = "auto";
      audio.addEventListener("error", () => navigationAudio.delete(kind), { once: true });
      navigationAudio.set(kind, audio);
    } else {
      audio.currentTime = 0;
    }
    void audio.play().catch(() => undefined);
  } catch {
    // Missing optional sound assets must never affect navigation.
  }
}

/** Quiet two-part bell, synthesized locally; no network or optional asset. */
export function playCatalogBell() {
  if (!extraSoundsOn()) return;
  try {
    const context = new AudioContext();
    void context.resume().then(() => {
      const now = context.currentTime;
      [1046.5, 1568].forEach((frequency, index) => {
        const oscillator = context.createOscillator(), gain = context.createGain();
        const start = now + index * .08;
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(.0001, start);
        gain.gain.exponentialRampToValueAtTime(index ? .025 : .045, start + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, start + .75);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(start); oscillator.stop(start + .8);
      });
      window.setTimeout(() => void context.close(), 1100);
    }).catch(() => void context.close());
  } catch { /* Notifications remain visible if audio is unavailable. */ }
}

/** Three rising notes ("tin tin tin"), synthesized locally: a feature has just become available. */
export function playUnlockChime() {
  if (!extraSoundsOn()) return;
  try {
    const context = new AudioContext();
    void context.resume().then(() => {
      const now = context.currentTime;
      [1046.5, 1318.5, 1568].forEach((frequency, index) => {
        const oscillator = context.createOscillator(), gain = context.createGain();
        const start = now + index * .11;
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(.0001, start);
        gain.gain.exponentialRampToValueAtTime(.04, start + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, start + .55);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(start); oscillator.stop(start + .6);
      });
      window.setTimeout(() => void context.close(), 1200);
    }).catch(() => void context.close());
  } catch { /* The switch still lights up without audio. */ }
}

let lastAlertToneTime = 0;
/** Two-tone warning chirp synthesized locally for profiler/resource alerts.
 *  This limiter is the only one: it keeps a burst of alerts audible without
 *  letting a sustained spike turn into a solid tone. */
export function playResourceAlertTone(force = false): void {
  if (!extraSoundsOn()) return;
  const now = Date.now();
  if (!force && now - lastAlertToneTime < 1200) return;
  lastAlertToneTime = now;
  try {
    const AudioContextCtor = window.AudioContext
      ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    const context = new AudioContextCtor();
    void context.resume().then(() => {
      const start = context.currentTime;
      [587.33, 880].forEach((freq, idx) => {
        const osc = context.createOscillator();
        const gain = context.createGain();
        const toneStart = start + idx * 0.12;
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, toneStart);
        gain.gain.setValueAtTime(0.0001, toneStart);
        gain.gain.exponentialRampToValueAtTime(0.08, toneStart + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, toneStart + 0.14);
        osc.connect(gain);
        gain.connect(context.destination);
        osc.start(toneStart);
        osc.stop(toneStart + 0.15);
      });
      window.setTimeout(() => void context.close(), 600);
    }).catch(() => void context.close());
  } catch {
    // Audio alerts are optional diagnostics.
  }
}
