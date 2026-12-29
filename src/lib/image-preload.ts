const MAX = 2;
const images = new Map<string, HTMLImageElement>();

/** Fetch and decode a picture ahead of time. Holding on to the last few keeps them ready to paint at once. */
export function preloadImage(url: string) {
  const image = images.get(url) ?? new Image();
  images.delete(url);
  images.set(url, image);
  if (!image.src) {
    image.fetchPriority = "low";
    image.src = url;
    image.decode().catch(() => images.delete(url));
  }
  if (images.size > MAX) images.delete(images.keys().next().value!);
}

/** Releases preloaded image references when leaving a viewer so mobile browsers can reclaim decoded bitmaps. */
export function clearPreloadedImages() {
  images.clear();
}
