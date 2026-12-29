// How each page was left, so that coming back to it opens the same place. Only until the site is closed.
import { useEffect, useState } from "react";

const kept = new Map<string, unknown>();
/** `key` starts with the name of the page. */
export const leave = (key: string, how: unknown) => void kept.set(key, how);
export const leftAt = (key: string) => kept.get(key);
/** For when someone asks to be shown something on a page, which matters more than where they left it. */
export function forget(page: string) {
  for (const key of kept.keys()) if (key.startsWith(page)) kept.delete(key);
}
/** State that is still there after going to another page and back. */
export function useKept<T>(key: string, first: () => T) {
  const [value, set] = useState<T>(() => (kept.has(key) ? (leftAt(key) as T) : first()));
  useEffect(() => leave(key, value), [key, value]);
  return [value, set] as const;
}
