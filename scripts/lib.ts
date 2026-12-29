import fs from "node:fs";
import path from "node:path";

import type { Branch, Person, Tree } from "../src/types.ts";

export const root = path.resolve(import.meta.dirname, "..");
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- names the shape of a file we wrote
export const readJson = <T>(f: string): T => JSON.parse(fs.readFileSync(f, "utf8"));

const ids = (a: { id: string }[]) => new Set(a.map((x) => x.id));
type Data = Pick<Tree | Branch, "people" | "sources" | "artifacts" | "leads">;
/** Everyone who turns up among their own ancestors. */
function loops(people: Map<string, Person>): string[] {
  const done = new Set<string>(),
    found: string[] = [];
  const up = (id: string | undefined, below: Set<string>) => {
    const p = id ? people.get(id) : undefined;
    if (!p || done.has(p.id)) return;
    if (below.has(p.id)) {
      found.push(p.id);
      return;
    }
    below.add(p.id);
    up(p.fatherId, below);
    up(p.motherId, below);
    below.delete(p.id);
    done.add(p.id);
  };
  for (const id of people.keys()) up(id, new Set());
  return found;
}
/** The last name two relatives have in common: that of the closest couple they both come from, or the one ancestor if only half related. */
export function sharedFamily(people: Map<string, Person>, a: string, b: string): string | undefined {
  const above = (id: string) => {
    const steps = new Map([[id, 0]]);
    for (const [at, n] of steps) {
      const p = people.get(at);
      for (const q of [p?.fatherId, p?.motherId]) if (q && !steps.has(q)) steps.set(q, n + 1);
    }
    return steps;
  };
  const ours = above(a),
    shared = [...above(b)]
      .filter(([id]) => ours.has(id))
      .map(([id, n]) => ({ p: people.get(id)!, away: n + ours.get(id)! })),
    nearest = Math.min(...shared.map((s) => s.away)),
    couple = shared.filter((s) => s.away === nearest).map((s) => s.p);
  return (couple.find((p) => p.sex === "M") ?? couple[0])?.surname;
}
/** Problems that must stop a build. `whole` also checks links between branches. */
export function validate(d: Data, { whole = false } = {}): string[] {
  const errs: string[] = [];
  const P = ids(d.people),
    S = ids(d.sources),
    A = ids(d.artifacts),
    byId = new Map(d.people.map((p) => [p.id, p]));
  for (const [n, a] of [
    ["person", d.people],
    ["source", d.sources],
    ["artifact", d.artifacts],
  ] as const) {
    const seen = new Set<string>();
    for (const x of a) {
      if (seen.has(x.id)) errs.push(`duplicate ${n} ${x.id}`);
      seen.add(x.id);
    }
  }
  const src = (list: string[] | undefined, at: string) => {
    for (const s of list ?? []) if (!S.has(s)) errs.push(`${at}: unknown source ${s}`);
  };
  for (const id of loops(byId)) errs.push(`${id}: is their own ancestor`);
  for (const p of d.people) {
    src(p.sourceIds, p.id);
    if (p.living || p.familyOnly) {
      if (p.birth || p.birthYear || p.death || p.deathYear || p.events?.length || p.story)
        errs.push(`${p.id}: living and family-only people carry no dates, events or story`);
    } else if (!p.sourceIds?.length) errs.push(`${p.id}: no sources`);
    if (p.fatherId || p.motherId) {
      if (!p.parentEvidence) errs.push(`${p.id}: parents without parentEvidence`);
      else {
        src(p.parentEvidence.sourceIds, `${p.id} parents`);
        if (p.parentEvidence.confidence === "possible")
          errs.push(`${p.id}: "possible" parents belong in leads, not the tree`);
      }
    }
    for (const [k, sex, lo, hi] of [
      ["fatherId", "M", 14, 80],
      ["motherId", "F", 13, 52],
    ] as const) {
      const parent = p[k];
      if (!parent) continue;
      const q = byId.get(parent);
      if (!q) {
        if (whole) errs.push(`${p.id}: ${k} ${parent} missing`);
        continue;
      }
      if (q.sex !== sex) errs.push(`${p.id}: ${k} has sex ${q.sex}`);
      if (p.birthYear && q.birthYear) {
        const g = p.birthYear - q.birthYear;
        if (g < lo || g > hi) errs.push(`${p.id}: ${k} was ${g} at birth`);
      }
      if (p.birthYear && q.deathYear && p.birthYear > q.deathYear + (k === "fatherId" ? 1 : 0))
        errs.push(`${p.id}: born after ${k} died`);
    }
    if (p.birthYear && p.deathYear && (p.deathYear < p.birthYear || p.deathYear - p.birthYear > 108))
      errs.push(`${p.id}: impossible lifespan`);
    for (const e of p.events ?? []) {
      if (!e.sourceIds?.length) errs.push(`${p.id}/${e.id}: no source`);
      src(e.sourceIds, `${p.id}/${e.id}`);
      if (whole)
        for (const id of e.withPersonIds ?? [])
          if (!P.has(id)) errs.push(`${p.id}/${e.id}: unknown person ${id}`);
      for (const a of e.artifactIds ?? []) if (!A.has(a)) errs.push(`${p.id}/${e.id}: unknown artifact ${a}`);
      if (e.year && p.birthYear && e.year < p.birthYear - 1) errs.push(`${p.id}/${e.id}: before birth`);
    }
  }
  const guessed = new Set<string>();
  for (const l of d.leads) {
    if (!l.maybe) continue;
    const p = l.personId ? byId.get(l.personId) : undefined;
    if (!p) {
      if (whole) errs.push(`lead "${l.claim}": a maybe needs the person it is for`);
      continue;
    }
    if (guessed.has(p.id)) errs.push(`${p.id}: more than one lead with a maybe`);
    guessed.add(p.id);
    if ((l.maybe.father && p.fatherId) || (l.maybe.mother && p.motherId))
      errs.push(`${p.id}: that parent is in the tree now, so take the maybe out of the lead`);
  }
  for (const a of d.artifacts) {
    if (S.has(a.id) && a.sourceId !== a.id)
      errs.push(`${a.id}: an artifact and a different source share this id`);
    if (!S.has(a.sourceId)) errs.push(`${a.id}: unknown source ${a.sourceId}`);
    if (!fs.existsSync(path.join(root, "public", a.file))) errs.push(`${a.id}: file missing ${a.file}`);
    if (!a.rights) errs.push(`${a.id}: no rights`);
    if (whole) for (const x of a.personIds) if (!P.has(x)) errs.push(`${a.id}: unknown person ${x}`);
  }
  return errs;
}
