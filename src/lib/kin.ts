import { ancestor, callName, depth, eachTree, lineTo, nth, root, sideDepth, wholeTree } from "@/lib/fan";
import { byAge, childrenOf, people, tree } from "@/lib/tree";
// Everyone beside the direct line: aunts, uncles, cousins and the people they married.
import type { Person } from "@/types";

/** `up` runs from the start of the tree to the shared ancestor (only the start itself, for their descendants), `down` from that ancestor to the person. */
export interface Kin {
  person: Person;
  up: Person[];
  down: Person[];
  partner?: Person;
  half: boolean;
}
const parents = (p: Person) =>
  [p.fatherId, p.motherId].map((id) => (id ? people.get(id) : undefined)).filter((q) => !!q);
function find(person: Person): Kin | undefined {
  let best: Person[] | undefined,
    cost = Infinity;
  const seen = new Set([person.id]),
    queue = [[person]];
  for (const path of queue)
    for (const q of parents(path[0])) {
      const g = depth.get(q.id);
      if (g !== undefined) {
        if (g + path.length < cost) {
          cost = g + path.length;
          best = [q, ...path];
        }
      } else if (!seen.has(q.id)) {
        seen.add(q.id);
        queue.push([q, ...path]);
      }
    }
  if (!best) return;
  const up = lineTo(best[0]),
    ours = up.at(-2),
    theirs = best[1],
    other = (c: Person) => (c.fatherId === best[0].id ? c.motherId : c.fatherId),
    partner = other(theirs);
  return {
    person,
    up,
    down: best,
    half: !!ours && !!partner && !!other(ours) && partner !== other(ours),
    partner: partner ? people.get(partner) : undefined,
  };
}
export let kin: Map<string, Kin>;
eachTree(() => {
  kin = new Map();
  for (const p of tree.people)
    if (!depth.has(p.id)) {
      const k = find(p);
      if (k) kin.set(p.id, k);
    }
});

const great = (k: number, w: string) => (k < 1 ? w : k === 1 ? `great-${w}` : `${nth(k)} great-${w}`);
function name(g: number, n: number, sex: Person["sex"], half: boolean): string {
  const by = (m: string, f: string, u: string) => (sex === "M" ? m : sex === "F" ? f : u),
    h = half ? "half-" : "";
  if (g === 0)
    return great(
      n - 2,
      n === 1 ? by("son", "daughter", "child") : by("grandson", "granddaughter", "grandchild"),
    );
  if (g === 1 && n === 1) return h + by("brother", "sister", "sibling");
  if (n === 1) return h + great(g - 2, by("uncle", "aunt", "aunt or uncle"));
  if (g === 1) return h + great(n - 2, by("nephew", "niece", "niece or nephew"));
  const away = Math.abs(g - n);
  return `${h}${nth(Math.min(g, n) - 1)} cousin${away ? `, ${away === 1 ? "once" : away === 2 ? "twice" : `${away} times`} removed` : ""}`;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const probable = (p: Person) => p.parentEvidence?.confidence === "probable";
const qualify = (label: string, likely: boolean) => (likely ? `likely ${label}` : label);
/** How someone is related to the person at step `from` of our line: 0 is the start of the tree, 2 a grandparent. */
function plain(p: Person, from: number): string | undefined {
  const g = depth.get(p.id),
    k = kin.get(p.id);
  if (g !== undefined)
    return g > from ? qualify(ancestor(p, g - from), lineTo(p).slice(from, -1).some(probable)) : undefined;
  if (k)
    return !from || k.up.length - 1 > from
      ? qualify(
          name(k.up.length - 1 - from, k.down.length - 1, p.sex, k.half),
          probableLinks(k, from).length > 0,
        )
      : undefined;
  // "Married" stays true after a divorce or a death, which "husband" and "wife" may not.
  const s = (p.spouseIds ?? [])
      .map((id) => people.get(id))
      .find((q) => q && (kin.has(q.id) || depth.has(q.id))),
    r = s && plain(s, from);
  if (s && depth.get(s.id) === from)
    return p.familyOnly
      ? `married ${callName(s)}`
      : p.sex === "M"
        ? "husband"
        : p.sex === "F"
          ? "wife"
          : "spouse";
  return r && `married ${callName(root)}’s ${r}`;
}
export const relation = (p: Person) => {
  if (depth.get(p.id) === 0) return "Start of the tree";
  return cap(plain(p, 0) ?? (wholeTree ? "Family" : "Related by marriage"));
};
/** The same person as seen by the one their side is named after: "Mateo’s great-grandmother". */
export function sideRelation(p: Person): string | undefined {
  const line = depth.has(p.id) ? lineTo(p) : (kin.get(p.id)?.up ?? []),
    r = line.length > sideDepth + 1 ? plain(p, sideDepth) : undefined;
  return r && `${callName(line[sideDepth])}’s ${r}`;
}
/**
 * Whose side of the family someone is on: "Clara’s side". An aunt or 1st cousin comes through both grandparents, so
 * "Art and Ruth’s side". Nothing for the people sides are named after and anyone closer, who need no telling.
 */
export function sidesOf(p: Person): Person[] {
  if ((depth.get(p.id) ?? Infinity) <= sideDepth) return [];
  const through = [p.id, ...(p.spouseIds ?? [])].find((id) => depth.has(id) || kin.has(id)),
    k = through ? kin.get(through) : undefined,
    line = k ? k.up : through ? lineTo(people.get(through)!) : [];
  if (line.length < 3) return [];
  const both = k && line.length === sideDepth + 1 && !k.half && k.partner && depth.has(k.partner.id);
  return both ? [line[sideDepth], k.partner!] : [line[sideDepth]];
}
export function sideOf(p: Person): string | undefined {
  const sides = sidesOf(p);
  if (!sides.length) return;
  return `${sides
    .toSorted((a, b) => b.sex.localeCompare(a.sex))
    .map(callName)
    .join(" and ")}’s side`;
}
export const siblingsOf = (p: Person) =>
  [...new Set(parents(p).flatMap((q) => childrenOf(q.id)))].filter((q) => q.id !== p.id).toSorted(byAge);
/** The shared ancestor’s own parents are above the fork, outside both lines. */
export const probableLinks = (k: Kin, from = 0) =>
  [...k.up.slice(from, -1), ...k.down.slice(1)].filter(probable);

export let wellKnown: Kin[];
eachTree(() => {
  wellKnown = [...kin.values()]
    .filter((k) => k.person.known)
    .toSorted((a, b) => a.up.length + a.down.length - b.up.length - b.down.length);
});
