/** Keeps a reference to successfully loaded navigation and library art for this app window. */
const images = new Map<string, HTMLImageElement>();

export function retainSessionImage(source: string, image: HTMLImageElement): void {
  if (image.naturalWidth > 0 && !images.has(source)) images.set(source, image);
}

export function hasSessionImage(source: string): boolean {
  return images.has(source);
}

export function forgetSessionImage(source: string): void {
  images.delete(source);
}
