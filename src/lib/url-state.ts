import { useMemo, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

import { asName, changeTree, named, siteTitle, treeChanged, waiting } from "@/lib/fan";
import type { Person } from "@/types";

// What is open lives in the address, so a link can be texted and Back closes what was opened last.
// The path is the page: /ruth starts the tree from Ruth (lib/fan.ts), /relatives is a view, /ruth/relatives is both.
// A relative behind the password is a number, /t2718281828/relatives.
// A story, a film or a tab of a view comes next: /summary/story-harbor-fog · /relatives/first-cousins.
// What is open on it comes after: /relatives?person=linden-arthur-1936 · /relatives?family=… · /places?place=… · /?artifact=… · /?maybe=linden-thomas-1850 · /?leads
export const VIEWS = ["Ancestors", "Relatives", "Artifacts", "Timeline", "Places", "Summary"] as const;
export type View = (typeof VIEWS)[number];
export interface UrlState {
  as?: string;
  view: View;
  /** The relative whose line is lit up in Relatives. */
  family?: string;
  /** A story, gallery, film or mystery in Summary. In Relatives, a side of the family or how far the tree goes (lib/reach.ts). */
  show?: string;
  person?: string;
  place?: string;
  /** Whose missing parents, by the child's id. */
  maybe?: string;
  leads?: boolean;
  artifact?: string;
  /** In Artifacts one opens beside the others, and this makes it fill the screen, as it always does elsewhere. */
  full?: boolean;
}

export const inMysteries = (show?: string) => !!show?.startsWith("mystery-");
export const inVideos = (show?: string) => !!show && !show.startsWith("story-") && !inMysteries(show);

const address = () => location.pathname + location.search;
function read(at: string): UrlState {
  const [path, search] = at.split("?"),
    q = new URLSearchParams(search),
    parts = path.split("/"),
    view = VIEWS.find((v) => parts.some((p) => p.toLowerCase() === v.toLowerCase())) ?? "Ancestors";
  return {
    as: waiting() ?? asName(named()),
    view,
    family: q.get("family") ?? undefined,
    show: parts[parts.findIndex((p) => p.toLowerCase() === view.toLowerCase()) + 1] || undefined,
    person: q.get("person") ?? undefined,
    place: q.get("place") ?? undefined,
    maybe: q.get("maybe") ?? undefined,
    leads: q.has("leads"),
    artifact: q.get("artifact") ?? undefined,
    full: q.has("full"),
  };
}
function write(s: UrlState): string {
  const q = new URLSearchParams(),
    path = [
      s.as,
      s.view === "Ancestors" ? undefined : s.view.toLowerCase(),
      s.view === "Summary" || s.view === "Relatives" ? s.show : undefined,
    ]
      .filter((p) => !!p)
      .join("/");
  if (s.view === "Relatives" && s.family) q.set("family", s.family);
  if (s.person) q.set("person", s.person);
  else if (s.place) q.set("place", s.place);
  else if (s.maybe) q.set("maybe", s.maybe);
  else if (s.leads) q.set("leads", "");
  if (s.artifact) q.set("artifact", s.artifact);
  if (s.artifact && s.full) q.set("full", "");
  return `/${path}${q.size ? `?${q}` : ""}`;
}

/** Goes to someone's own tree on the same page: as far out in Relatives as before, with them in the middle. */
export const toTree = (p: Person, { view, show, family }: UrlState): Partial<UrlState> => ({
  as: asName(p),
  place: undefined,
  ...(view === "Relatives" && { family: undefined, person: undefined }),
  show:
    view === "Relatives"
      ? show?.startsWith("side-")
        ? undefined
        : (show ?? (family && "second-cousins"))
      : inVideos(show)
        ? "videos"
        : inMysteries(show)
          ? "mystery-1"
          : undefined,
});

const listeners = new Set<() => void>();
const treeListeners = new Set<() => void>();
let leaving = false; // history.back() is on its way; a second tap must not go back twice
const tell = () => {
  for (const l of listeners) l();
};
const change = () =>
  flushSync(() => {
    changeTree();
    document.title = siteTitle();
    for (const l of treeListeners) l();
    tell();
  });
/** Works the tree out again and fades from the old one to the new. */
export function redraw(animate = true) {
  // Older phones have no view transitions, and just change.
  if (!animate || !("startViewTransition" in document)) return change();
  document.startViewTransition(change).ready.catch(() => {}); // cut short by the next one
}
/** Shows what the address now says. Going to someone else's tree fades from one to the other. */
const show = (animate = true) => {
  if (!treeChanged()) return tell();
  const { view } = read(address());
  redraw(animate && view !== "Ancestors" && view !== "Relatives");
};
addEventListener("popstate", (e) => {
  leaving = false;
  show(!e.hasUAVisualTransition); // a swipe back on a phone has its own
});
export const hrefTo = (change: Partial<UrlState>) => write({ ...read(address()), ...change });
export function navigate(change: Partial<UrlState>, { replace = false } = {}) {
  const from = address(),
    to = hrefTo(change);
  if (to === from || leaving) return;
  if (replace) history.replaceState(history.state, "", to);
  else if (history.state?.from === to) {
    // Closing what was just opened is the same as Back.
    leaving = true;
    history.back();
    return;
  } else history.pushState({ from }, "", to);
  show();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const subscribeTree = (l: () => void) => {
  treeListeners.add(l);
  return () => {
    treeListeners.delete(l);
  };
};
export function useUrlState(): UrlState {
  const at = useSyncExternalStore(subscribe, address);
  return useMemo(() => read(at), [at]);
}
/** A list that depends on whose tree it is, kept up to date: `useTree(() => places)`. */
export const useTree = <T>(get: () => T): T => useSyncExternalStore(subscribeTree, get);
