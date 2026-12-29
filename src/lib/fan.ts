// What the fan chart needs, small enough to ship with the page. lib/tree.ts adds the rest when it arrives.
import "@/lib/old-links"; // before the address is read below
import raw from "@/data/fan.json";
import { familyConfig } from "@/family-config";
import { treeCode } from "@/lib/tree-code";
import type { Person } from "@/types";

interface Maybe {
  father?: string;
  mother?: string;
}
const fan = raw as unknown as {
  rootId: string;
  people: Person[];
  maybes: Record<string, Maybe>;
  cousins: number;
};
export const people = new Map(fan.people.map((p) => [p.id, p]));
export const callName = (p: Person) => {
  const base = p.familyOnly ? p.given : p.name.split(/,? /)[0];
  return familyConfig.callNameOverrides[base] ?? base;
};
const parentsOf = (list: (Person | undefined)[]) =>
  list.flatMap((p) => [p?.fatherId, p?.motherId]).map((id) => (id ? people.get(id) : undefined));
const start = people.get(fan.rootId)!;
/** Whose tree is in the list: the starting person, their parents and grandparents, `gen` steps up. */
export const starts = [[start], parentsOf([start]), parentsOf(parentsOf([start]))].flatMap((list, gen) =>
  list.filter((p) => !!p).map((person) => ({ person, gen })),
);
const isStart = (p: Person) => starts.some((s) => s.person === p);
/** Who else can be the start of a tree: a relative behind the password, unless they married in and we know no parents. */
export const canStart = (p: Person) => isStart(p) || !!(p.familyOnly && (p.fatherId || p.motherId));
const slug = (p: Person) => (isStart(p) ? callName(p).toLowerCase() : treeCode(p.id));
/** How the address names whose tree it is, e.g. `/ruth`. The root person's is the whole tree and needs no name. */
export const asName = (p: Person) => (p === start ? undefined : slug(p));
const asked = () => location.pathname.split("/")[1].toLowerCase();
const isCode = (as: string) => /^t\d+$/.test(as);
/** Whose tree the address asks for. */
export const named = () => {
  const as = asked(),
    list = isCode(as) ? [...people.values()].filter(canStart) : starts.map((s) => s.person);
  return list.find((p) => slug(p) === as) ?? start;
};
/** The address of a tree we can't show yet: that relative isn't in the first download, and may need the password. */
export const waiting = () => (isCode(asked()) && named() === start ? asked() : undefined);
/** Whose tree is on screen. */
export let root = named();
const perTree: (() => void)[] = [];
/** For whatever depends on whose tree it is: works it out now, and again each time that changes. */
export function eachTree(work: () => void) {
  work();
  perTree.push(work);
}
export const treeChanged = () => named() !== root;
/** Starts the tree from whoever the address names. */
export function changeTree() {
  root = named();
  for (const work of perTree) work();
}
export let wholeTree: boolean;
/** Sides are named after the root person's grandparents, e.g. "Clara’s side", or in anyone else's tree after their own parents. */
export let sideDepth: number;
/** The people the sides are named after, in the order of the fan. */
export let sides: (Person | undefined)[];
eachTree(() => {
  wholeTree = root === start;
  sideDepth = wholeTree ? 2 : 1;
  sides = wholeTree ? parentsOf(parentsOf([root])) : parentsOf([root]);
});
export const siteTitle = () => (wholeTree ? familyConfig.siteTitle : `${callName(root)}’s Family Tree`);
export const hasCousins = fan.cousins > 0;
/** Names for missing parents that aren't certain enough to be in the tree, by the id of the child. */
export const maybes = new Map(Object.entries(fan.maybes));
export const maybeNames = (m: Maybe) => [m.father, m.mother].filter(Boolean).join(" and ");
/** "Maybe Thomas Linden’s father" */
export const maybeWhose = (m: Maybe, child: Person) =>
  `Maybe ${child.name}’s ${m.father && m.mother ? "parents" : m.father ? "father" : "mother"}`;

export interface Slot {
  person?: Person;
  /** The name of who it may be, when there is no `person`. */
  maybe?: string;
  childId?: string;
  gen: number;
  index: number;
  a0: number;
  a1: number;
  side: number;
}

const SPAN = 105; // degrees each side of straight up
// Longer known lines get more of the fan, so deep generations stay wide enough to read.
const weights = new Map<string, number>();
function weight(id?: string, maybe?: string): number {
  const p = id ? people.get(id) : undefined;
  if (!p) return maybe ? 1 : 0;
  const m = maybes.get(p.id);
  if (!weights.has(p.id))
    weights.set(p.id, Math.max(1, weight(p.fatherId, m?.father) + weight(p.motherId, m?.mother)));
  return weights.get(p.id)!;
}
/** Everyone in the fan, and the maybes. Where nobody is known there is no place. */
export let slots: Slot[];
function walk(
  id: string | undefined,
  childId: string | undefined,
  gen: number,
  index: number,
  a0: number,
  a1: number,
  maybe?: string,
) {
  const person = id ? people.get(id) : undefined;
  if (!person && !maybe) return;
  slots.push({
    person,
    maybe: person ? undefined : maybe,
    childId,
    gen,
    index,
    a0,
    a1,
    side: gen < 2 ? -1 : Math.floor(index / 2 ** (gen - 2)),
  });
  if (!person) return;
  const { father, mother } = maybes.get(person.id) ?? {},
    f = Math.sqrt(weight(person.fatherId, father)),
    m = Math.sqrt(weight(person.motherId, mother)),
    mid = a0 + ((a1 - a0) * f) / (f + m || 1);
  walk(person.fatherId, person.id, gen + 1, index * 2, a0, mid, father);
  walk(person.motherId, person.id, gen + 1, index * 2 + 1, mid, a1, mother);
}
export let generations: number;
/** Generations back from the start of the tree, for direct ancestors only. */
export let depth: Map<string, number>;
let shallowSlot: Map<string, Slot>;
let lineCache: Map<string, Person[]>;
eachTree(() => {
  slots = [];
  walk(root.id, undefined, 0, 0, -SPAN, SPAN);
  generations = 1 + Math.max(...slots.filter((s) => s.person).map((s) => s.gen));
  depth = new Map();
  shallowSlot = new Map();
  lineCache = new Map();
  for (const s of slots)
    if (s.person && !(depth.get(s.person.id)! <= s.gen)) {
      depth.set(s.person.id, s.gen);
      shallowSlot.set(s.person.id, s);
    }
});

export const nth = (n: number) => {
  const t = n % 100;
  return `${n}${t > 10 && t < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};
/** The shortest line of descent, from the start of the tree up to this person. */
export function lineTo(p: Person): Person[] {
  const cached = lineCache.get(p.id);
  if (cached) return cached;
  const s = shallowSlot.get(p.id);
  if (!s) return [];
  const line = [root]; // the bits of a slot's index say father (0) or mother (1) at each step
  for (let g = s.gen - 1; g >= 0; g--) {
    const last = line[line.length - 1];
    line.push(people.get(((s.index >> g) & 1 ? last.motherId : last.fatherId)!)!);
  }
  lineCache.set(p.id, line);
  return line;
}
export function ancestor(p: Person, g: number): string {
  const w = p.sex === "M" ? "father" : p.sex === "F" ? "mother" : "parent";
  if (g < 4) return ["", w, `grand${w}`, `great-grand${w}`][g];
  return `${nth(g - 2)} great-grand${w}`;
}
const about = (s?: string) => (s?.startsWith("c.") ? "c. " : "");
export function years(p: Person): string {
  if (p.living) return "Living";
  if (p.familyOnly) return ""; // some have died, and the family wants no dates
  const b = p.birthYear ? about(p.birth) + p.birthYear : p.birth || "",
    d = p.deathYear ? about(p.death) + p.deathYear : p.death || "";
  return b && d ? `${b} – ${d}` : b ? `Born ${b}` : d ? `Died ${d}` : "Dates unknown";
}
export const initials = (p: Person) => ((p.given?.[0] ?? "") + (p.surname?.[0] ?? "")).toUpperCase();
