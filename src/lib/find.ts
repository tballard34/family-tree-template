// How a search matches names and puts the likeliest first.
import { callName, depth, people } from "@/lib/fan";
import { kin } from "@/lib/kin";
import type { Person } from "@/types";

/** The words in some text, without capitals, accents or punctuation, so "obrien" finds O’Brien. */
export const wordsIn = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
/** How well some text matches what was typed, by the word that matches worst: 0 is a whole word, 1 the start of one and 2 the middle. Nothing if a word isn't there. */
export function match(typed: string[], text: string[]): number | undefined {
  let worst = 0;
  for (const t of typed) {
    let best = 3;
    for (const w of text) {
      if (w === t) best = 0;
      else if (w.startsWith(t)) best = Math.min(best, 1);
      else if (w.includes(t)) best = Math.min(best, 2);
      if (!best) break;
    }
    if (best > 2) return;
    worst = Math.max(worst, best);
  }
  return worst;
}
export const spousesOf = (p: Person) => (p.spouseIds ?? []).flatMap((id) => people.get(id) ?? []);
/** The tree has birth names, but people look for Ruth Linden, not Ruth Halstead. */
export const husbandsOf = (p: Person) =>
  p.sex === "F" ? spousesOf(p).filter((s) => s.sex === "M" && s.surname) : [];
export const namesOf = (p: Person) =>
  wordsIn([p.name, callName(p), p.known, ...husbandsOf(p).map((h) => h.surname)].filter(Boolean).join(" "));
const byBlood = (p: Person) => {
  const k = kin.get(p.id);
  return depth.get(p.id) ?? (k ? k.up.length + k.down.length : 999);
};
/** How far someone is from the start of the tree. A husband or wife comes right after who they married. */
export const steps = (p: Person) => Math.min(byBlood(p), ...spousesOf(p).map((s) => byBlood(s) + 0.5));
