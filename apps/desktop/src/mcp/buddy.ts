/**
 * The companion that shows what the player's AI is doing (McpWorking.tsx): which of the three drawings of Seba's the player chose,
 * or none. Kept on this PC. The drawings are in public/ga/robot/<id>/<pose>; the robots are still pictures, the orb is an animation.
 */
import { useSyncExternalStore } from "react";

export const BUDDIES = ["cute_robot", "robot_head", "triangle_orb"] as const;
export type BuddyId = typeof BUDDIES[number];
export type Buddy = BuddyId | "off";

const KEY = "ga.mcp.buddy";
const read = (): Buddy => {
  try { const value = localStorage.getItem(KEY); return value === "off" || BUDDIES.includes(value as BuddyId) ? value as Buddy : "robot_head"; } catch { return "robot_head"; }
};

let current = read();
const listeners = new Set<() => void>();

export const getBuddy = (): Buddy => current;

export function setBuddy(next: Buddy): void {
  current = next;
  try { localStorage.setItem(KEY, next); } catch { /* the choice stays for this session */ }
  listeners.forEach(listener => listener());
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useBuddy = (): Buddy => useSyncExternalStore(subscribe, () => current, () => current);

/** The picture of a pose (the orb moves, so its poses are animated images). */
export const buddyArt = (id: BuddyId, pose: string): string => `/ga/robot/${id}/${pose}.${id === "triangle_orb" ? "webp" : "png"}`;

/** What the companion lets the player hear: nothing, short tones (a blip when a function starts, two notes when it ends well, two low ones when it fails) or a voice that says it. */
export const BUDDY_SOUNDS = ["off", "tones", "voice"] as const;
export type BuddySound = typeof BUDDY_SOUNDS[number];
const SOUND_KEY = "ga.mcp.buddy.sound";
const readSound = (): BuddySound => {
  try { const value = localStorage.getItem(SOUND_KEY); return BUDDY_SOUNDS.includes(value as BuddySound) ? value as BuddySound : "tones"; } catch { return "tones"; }
};
let sound = readSound();
const soundListeners = new Set<() => void>();
export const getBuddySound = () => sound;
export function setBuddySound(next: BuddySound): void {
  sound = next;
  try { localStorage.setItem(SOUND_KEY, next); } catch { /* the choice stays for this session */ }
  soundListeners.forEach(listener => listener());
}
const subscribeSound = (listener: () => void) => { soundListeners.add(listener); return () => { soundListeners.delete(listener); }; };
export const useBuddySound = (): BuddySound => useSyncExternalStore(subscribeSound, () => sound, () => sound);
