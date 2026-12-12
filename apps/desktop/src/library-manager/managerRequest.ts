/**
 * What the Library Manager's grid shows (filter chip, order, name search), asked for and read from outside it (the
 * player's AI). A request waits here until the manager is on screen; the manager reports what it ends up showing.
 */
export type ManagerFilter = "all" | "help" | "outside" | "errors" | "partial" | "frozen" | "nofolder";
export type ManagerSortKey = "name" | "status" | "path" | "size" | "kind" | "plays" | "idle";
/** `import`: the manager opens with "Import games" already started (the guide of the Game Access page). */
export interface ManagerRequest { filter?: ManagerFilter; sort?: { key: ManagerSortKey; dir: 1 | -1 }; search?: string; import?: boolean }
export interface ManagerShown { filter: ManagerFilter; sort: { key: ManagerSortKey; dir: 1 | -1 }; search: string; rows: number }

let pending: ManagerRequest | null = null;
let shown: ManagerShown | null = null;
const listeners = new Set<() => void>();

export function requestManagerView(request: ManagerRequest): void {
  pending = { ...pending, ...request };
  listeners.forEach(listener => listener());
}
export const takeManagerRequest = () => { const asked = pending; pending = null; return asked; };
export const onManagerRequest = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const reportManagerShown = (next: ManagerShown | null) => { shown = next; };
export const managerShownNow = () => shown;
