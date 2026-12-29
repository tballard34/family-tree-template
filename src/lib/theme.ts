import { useSyncExternalStore } from "react";

const KEY = "theme",
  device = matchMedia("(prefers-color-scheme: dark)"),
  page = document.documentElement.classList,
  listeners = new Set<() => void>();

function show(dark: boolean) {
  page.toggle("dark", dark);
  for (const l of listeners) l();
}
function saved(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
device.addEventListener("change", () => {
  if (!saved()) show(device.matches);
});
function toggle() {
  const dark = !page.contains("dark");
  show(dark);
  try {
    // Back in step with the device: follow it again instead of pinning a choice.
    if (dark === device.matches) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, dark ? "dark" : "light");
  } catch {
    // Storage is blocked: the choice lasts until the page closes.
  }
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
/** Follows the device until someone picks the other one. */
export const useTheme = () => ({
  dark: useSyncExternalStore(subscribe, () => page.contains("dark")),
  toggle,
});
