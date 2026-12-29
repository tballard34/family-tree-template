import url from "@/data/rest.json?url";
import { familyConfig } from "@/family-config";
import { familyPeople } from "@/lib/family";
import { depth, eachTree, people, wholeTree } from "@/lib/fan";
import { fetchJson } from "@/lib/later";
import type { Artifact, Chapter, FamilyEvent, Lead, Person, Source, Tree } from "@/types";

const [loaded, family] = await Promise.all([fetchJson<Tree>(url), familyPeople()]);
export let unlocked = family.length > 0;
export const tree = loaded;
tree.people.push(...family);
/** Oldest first, for brothers and sisters. */
export const byAge = (a: Person, b: Person) =>
  (a.order ?? 0) - (b.order ?? 0) || (a.birthYear ?? 9999) - (b.birthYear ?? 9999);
tree.people = tree.people.map((p) => {
  p.events ??= [];
  p.spouseIds ??= [];
  const known = people.get(p.id);
  if (known) return Object.assign(known, p);
  people.set(p.id, p);
  return p;
});
tree.artifacts.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
export { people };
export const sources = new Map(tree.sources.map((s) => [s.id, s]));
export const artifacts = new Map(tree.artifacts.map((a) => [a.id, a]));
export const artifactsByPerson = new Map<string, Artifact[]>();
for (const a of tree.artifacts)
  for (const id of a.personIds) {
    let list = artifactsByPerson.get(id);
    if (!list) artifactsByPerson.set(id, (list = []));
    if (list.at(-1) !== a) list.push(a);
  }
export const leadsByPerson = new Map<string, Lead[]>();
for (const l of tree.leads) {
  if (!l.personId) continue;
  let list = leadsByPerson.get(l.personId);
  if (!list) leadsByPerson.set(l.personId, (list = []));
  list.push(l);
}
export const full = (a: Artifact) => `/${a.file}`;
export const thumb = (a: Artifact) =>
  `/thumbs/${a.file.replace(/^artifacts\//, "").replace(/\.\w+$/, ".webp")}`;

const kids = new Map<string, Person[]>();
function findKids() {
  kids.clear();
  for (const p of tree.people)
    for (const id of [p.fatherId, p.motherId]) {
      if (!id) continue;
      let list = kids.get(id);
      if (!list) kids.set(id, (list = []));
      list.push(p);
    }
}
findKids();
const sharedEventsByPerson = new Map<string, FamilyEvent[]>();
function indexSharedEvents(p: Person) {
  for (const e of p.events)
    for (const id of e.withPersonIds ?? []) {
      let list = sharedEventsByPerson.get(id);
      if (!list) sharedEventsByPerson.set(id, (list = []));
      list.push(e);
    }
}
for (const p of tree.people) indexSharedEvents(p);
/** Puts the family-only people in the tree. `redraw` in lib/url-state.ts then shows it. */
export function setFamily(list: Person[]) {
  if (unlocked) return;
  unlocked = true;
  for (const p of list) {
    p.events ??= [];
    p.spouseIds ??= [];
    people.set(p.id, p);
    indexSharedEvents(p);
  }
  tree.people = [...tree.people, ...list];
  findKids();
}
/** Oldest first. */
export const childrenOf = (id: string) => kids.get(id)?.toSorted(byAge) ?? [];
/** In someone's own tree: their ancestors, everyone descended from those, and the husbands and wives. */
let inTree: Set<string>;
eachTree(() => {
  const byBlood = new Set(depth.keys());
  for (const id of byBlood) for (const p of kids.get(id) ?? []) byBlood.add(p.id); // goes on to those it adds
  inTree = new Set([...byBlood].flatMap((id) => [id, ...(people.get(id)?.spouseIds ?? [])]));
});
/** Whether to list someone in the tree we are looking at. The whole tree lists everyone. */
export const isListed = (id: string) => wholeTree || inTree.has(id);
/** A person's own events, plus shared ones kept on a relative (a wedding is stored once). */
export const eventsInOrder = (p: Person) =>
  [
    ...p.events,
    ...(sharedEventsByPerson.get(p.id) ?? []).filter(
      (e) => !p.events.some((x) => x.type === e.type && x.year === e.year),
    ),
  ].toSorted((a, b) => (a.year ?? 1e4) - (b.year ?? 1e4) || 0);

export interface DatedEvent {
  person: Person;
  event: FamilyEvent;
}
export let allEvents: DatedEvent[];
export interface Place {
  name: string;
  lat: number;
  lon: number;
  items: (DatedEvent & { partner?: Person })[];
}
export let places: Place[];
export let placesByName: Map<string, Place>;
eachTree(() => {
  allEvents = tree.people
    .filter((p) => isListed(p.id))
    .flatMap((person) => person.events.map((event) => ({ person, event })));
  placesByName = new Map();
  const weddings = new Map<string, Place["items"][number]>();
  for (const it of allEvents) {
    const { place, lat, lon, type, date, withPersonIds } = it.event;
    if (!place || lat === undefined || lon === undefined) continue;
    let at = placesByName.get(place);
    if (!at) placesByName.set(place, (at = { name: place, lat, lon, items: [] }));
    // Both spouses can have a record. Pair only reciprocal entries on the same date at this place.
    if (type === "marriage" && date && withPersonIds?.length === 1) {
      const other = withPersonIds[0];
      const key = JSON.stringify([place, date, it.person.id, other]);
      const match = weddings.get(key);
      if (match) {
        match.partner = it.person;
        weddings.delete(key);
        continue;
      }
      weddings.set(JSON.stringify([place, date, other, it.person.id]), it);
    }
    at.items.push(it);
  }
  places = [...placesByName.values()];
});

/** One thing the tree rests on: a picture, or a source we only have words from. */
export interface Item {
  id: string;
  title: string;
  group: string;
  date?: string;
  year?: number;
  personIds: string[];
  art?: Artifact;
  source?: Source;
}
export const groups = [
  "Photos and keepsakes",
  "Newspapers",
  "Books",
  "Public records",
  "Cemeteries and other trees",
  "Other",
] as const;
const artGroup = (k: Artifact["kind"]) =>
  k === "newspaper"
    ? groups[1]
    : k === "book page"
      ? groups[2]
      : ["census", "vital record", "military", "land"].includes(k)
        ? groups[3]
        : groups[0];
const sourceGroup: Record<Source["kind"], string> = {
  newspaper: groups[1],
  obituary: groups[1],
  "published book": groups[2],
  "original record": groups[3],
  "record index": groups[3],
  "compiled tree": groups[4],
  other: groups[5],
};
const citedBy = new Map<string, Set<string>>();
for (const p of tree.people)
  for (const id of [
    ...p.sourceIds,
    ...(p.parentEvidence?.sourceIds ?? []),
    ...p.events.flatMap((e) => e.sourceIds),
  ])
    citedBy.set(id, (citedBy.get(id) ?? new Set()).add(p.id));
/** Someone on our line, or a brother or sister of someone on it. */
export const isNear = (id: string) =>
  [id, people.get(id)?.fatherId, people.get(id)?.motherId].some((x) => x && depth.has(x));
/** Whether a story belongs in the tree we are looking at: through a grandparent of the root person, or at least half of what it cites. */
export function isOurStory(c: Chapter) {
  if (wholeTree || c.grandparentIds.some(isNear)) return true;
  const cited = [...new Set([...c.body.matchAll(/\[\^([^\]]+)\]/g)].map((m) => m[1]))],
    ours = cited.filter((s) => [...(citedBy.get(s) ?? [])].some((id) => depth.has(id)));
  return ours.length * 2 >= cited.length;
}
const groupRank = new Map<string, number>(groups.map((g, i) => [g, i]));
const pictured = new Set(tree.artifacts.map((a) => a.sourceId));
const firstYear = (s: string) => Number(s.match(/\b1[5-9]\d\d\b|\b20[0-2]\d\b/)?.[0]) || undefined;
const allItems: Item[] = [
  ...tree.artifacts.map((a) => ({
    id: a.id,
    title: a.title,
    group: artGroup(a.kind),
    date: a.date,
    year: a.year,
    personIds: a.personIds,
    art: a,
    source: sources.get(a.sourceId),
  })),
  ...tree.sources
    .filter((s) => !pictured.has(s.id) && s.repository !== familyConfig.familySourceRepository)
    .map((s) => ({
      id: s.id,
      title: s.title,
      group: sourceGroup[s.kind],
      year: firstYear(s.title) ?? firstYear(s.citation),
      personIds: [...(citedBy.get(s.id) ?? [])],
      source: s,
    })),
].toSorted(
  (a, b) =>
    (groupRank.get(a.group) ?? 99) - (groupRank.get(b.group) ?? 99) || (a.year ?? 9999) - (b.year ?? 9999),
);
export const items = new Map(allItems.map((i) => [i.id, i]));
export let everything: Item[];
export let gallery: Item[];
export let ourStories: Chapter[];
eachTree(() => {
  everything = allItems.filter((i) => wholeTree || i.personIds.some(isListed));
  gallery = everything
    .filter((i) => i.art && i.art.tier !== "everything")
    .toSorted((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
  ourStories = tree.chapters.filter(isOurStory);
});
const bySource = new Map<string, Item[]>();
for (const i of allItems) {
  if (!i.source) continue;
  let list = bySource.get(i.source.id);
  if (!list) bySource.set(i.source.id, (list = []));
  list.push(i);
}
/** The page to open for a source: its picture when we have one, best of all one that shows `personId`. */
export const itemFor = (s: Source, personId = "") => {
  const from = bySource.get(s.id);
  return from?.find((i) => i.personIds.includes(personId)) ?? from?.[0];
};
/** Everything we have on someone, pictures first, and what the family told us that has no page of its own. */
export function artifactsOf(p: Person) {
  const cited = [
      ...new Set([
        ...p.sourceIds,
        ...(p.parentEvidence?.sourceIds ?? []),
        ...p.events.flatMap((e) => e.sourceIds),
      ]),
    ]
      .map((id) => sources.get(id))
      .filter((s) => !!s),
    pictures = (artifactsByPerson.get(p.id) ?? []).map((a) => items.get(a.id)!),
    all = new Set([...pictures, ...cited.map((s) => itemFor(s, p.id)).filter((i) => !!i)]);
  return {
    list: [...all].toSorted((a, b) => +!a.art - +!b.art || (a.year ?? 9999) - (b.year ?? 9999)),
    told: cited.filter((s) => !itemFor(s)),
  };
}
