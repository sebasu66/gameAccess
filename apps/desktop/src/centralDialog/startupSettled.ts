/**
 * The order of a start (Seba, 2026-12-10): the opening (and the parent's key, when parental control is on); then what
 * runs in the foreground —the app's own update and the preparation of the database—; and only then what asks the player
 * something: the setup companion and the antivirus question. Whoever does foreground work at start holds the rest with
 * `holdStartup`; whoever comes after reads `useStartupSettled`.
 */
import { useSyncExternalStore } from "react";
import { useOpeningSettled } from "./openingSettled";

let holds = 0;
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const idle = () => holds === 0;

/** What comes after waits until this work ends, however it ends. */
export function holdStartup(work: Promise<unknown>): void {
  holds += 1;
  emit();
  const release = () => { holds -= 1; emit(); };
  void work.then(release, release);
}

export function useStartupSettled(): boolean {
  const opened = useOpeningSettled();
  const free = useSyncExternalStore(subscribe, idle, idle);
  return opened && free;
}
