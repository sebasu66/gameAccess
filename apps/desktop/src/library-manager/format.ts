/** Desde cuántos GB un juego pasa a mediano, grande, muy grande e inmenso. */
const SIZE_STEPS_GB = [5, 20, 50, 100];
/** El tamaño de un juego en cinco niveles: 1 pequeño … 5 inmenso. */
export const sizeLevel = (bytes: number) => 1 + SIZE_STEPS_GB.filter(step => bytes >= step * 1024 ** 3).length;

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"]; let value = bytes; let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}
