/**
 * The sounds of the hive (Seba, 2026-12-06): the hexagons are like the keys of a small electronic instrument. All of them are
 * synthesised here, with one shared audio context, so there are no files to load. They are quiet on purpose, and the player can
 * turn them off (hive.ts: useHiveSound).
 *   key    a soft tick when the pointer reaches a hexagon; its pitch follows the hexagon's place, so moving over the hive plays a scale.
 *   pip    the electronic beep of a click.
 *   morph  a quieter blip for a hexagon that changes what it shows (a genre turning into a game, and back).
 */
type Voice = { type: OscillatorType; from: number; to?: number; peak: number; length: number; at?: number; low?: number };

let context: AudioContext | null = null;
let master: GainNode | null = null;
let allowed = true;

export const setHiveSoundOn = (on: boolean) => { allowed = on; };

function ready(): AudioContext | null {
  if (!allowed || typeof window === "undefined") return null;
  try {
    const Ctor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!context) {
      context = new Ctor();
      master = context.createGain();
      master.gain.value = .9;
      master.connect(context.destination);
    }
    if (context.state === "suspended") void context.resume();
    return context;
  } catch { return null; }
}

function play(voices: Voice[]) {
  const audio = ready();
  if (!audio || !master) return;
  const now = audio.currentTime;
  for (const voice of voices) {
    const oscillator = audio.createOscillator(), gain = audio.createGain(), filter = audio.createBiquadFilter();
    const start = now + (voice.at ?? 0);
    oscillator.type = voice.type;
    oscillator.frequency.setValueAtTime(voice.from, start);
    if (voice.to) oscillator.frequency.exponentialRampToValueAtTime(voice.to, start + voice.length);
    filter.type = "lowpass";
    filter.frequency.value = voice.low ?? 5200;
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(voice.peak, start + .006);
    gain.gain.exponentialRampToValueAtTime(.0001, start + voice.length);
    oscillator.connect(filter); filter.connect(gain); gain.connect(master);
    oscillator.start(start); oscillator.stop(start + voice.length + .02);
  }
}

/** A pentatonic scale, so any run of hexagons sounds fine together. */
const SCALE = [0, 2, 4, 7, 9];
const pitch = (step: number, octave = 0) => 440 * Math.pow(2, ((SCALE[((step % 5) + 5) % 5] + 12 * (Math.floor(step / 5) % 3)) + octave * 12 - 12) / 12);

let lastKey = 0;
export function hiveKey(q: number, r: number) {
  const nowMs = performance.now();
  if (nowMs - lastKey < 45) return;
  lastKey = nowMs;
  const step = Math.abs(q * 3 + r * 2);
  play([{ type: "triangle", from: pitch(step), peak: .03, length: .07, low: 3200 }]);
}

/** The jukebox dials (Seba, 2026-12-10): louder than the hive, and each dial with its own voice. */
let lastDial = 0;
function dial(voices: Voice[]) {
  const nowMs = performance.now();
  if (nowMs - lastDial < 45) return;
  lastDial = nowMs;
  play(voices);
}
/** The games dial: a short bright click, like a ratchet. */
export function jukeGameTick(step: number) {
  dial([
    { type: "triangle", from: pitch(Math.abs(step), 1), peak: .14, length: .08, low: 4200 },
    { type: "square", from: 2600, peak: .04, length: .02, low: 5200 },
  ]);
}
/** The genres dial: a deeper clunk followed by its note. */
export function jukeGenreClunk(step: number) {
  dial([
    { type: "sine", from: 210, to: 90, peak: .32, length: .2, low: 1400 },
    { type: "square", from: pitch(Math.abs(step) + 2, -1), peak: .09, length: .16, at: .06, low: 1800 },
  ]);
}

export function hivePip() {
  play([
    { type: "square", from: 1180, peak: .035, length: .06, low: 4200 },
    { type: "square", from: 1760, peak: .03, length: .09, at: .055, low: 4200 },
  ]);
}

export function hiveMorph(order = 0) {
  const step = (order % 10) + 3;
  play([{ type: "sine", from: pitch(step), to: pitch(step) * 1.5, peak: .016, length: .12, low: 3000 }]);
}
