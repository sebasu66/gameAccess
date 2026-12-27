import { useSyncExternalStore } from "react";

export type DetailViewMode = "sheet" | "stage";

const STORAGE_KEY = "ga.detailViewMode";
const listeners = new Set<() => void>();

function readQueryMode(): DetailViewMode | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("detailView");
  if (value === "stage" || value === "sheet") return value;
  return null;
}

export function getDetailViewMode(): DetailViewMode {
  const query = readQueryMode();
  if (query) return query;
  if (typeof window === "undefined") return "sheet";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "stage" || stored === "sheet") return stored;
  } catch { /* storage unavailable */ }
  return "sheet";
}

export function setDetailViewMode(mode: DetailViewMode): void {
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(STORAGE_KEY, mode); } catch { /* ignore */ }
  }
  for (const listener of listeners) listener();
}

export function toggleDetailViewMode(): DetailViewMode {
  const next: DetailViewMode = getDetailViewMode() === "stage" ? "sheet" : "stage";
  setDetailViewMode(next);
  return next;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useDetailViewMode(): DetailViewMode {
  return useSyncExternalStore(subscribe, getDetailViewMode, () => "sheet");
}
