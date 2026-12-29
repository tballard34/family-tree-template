// node scripts/import-gedcom.ts <file.ged> <branch> <gedcomId>=<ourId> [...]
// Brings in the ancestors of the linked people. Everything is marked as coming from a relative's tree, not yet checked.
import fs from "node:fs";
import path from "node:path";

import type { FamilyEvent, Lead, Person, Tree } from "../src/types.ts";
import { readJson, root } from "./lib.ts";
const [file, branch, ...links] = process.argv.slice(2);
if (!file || !branch) {
  console.error("usage: import-gedcom.ts file.ged branch I12=halstead-ruth");
  process.exit(1);
}
interface Node {
  id?: string;
  tag: string;
  val: string;
  kids: Node[];
}
const top: Node[] = [];
const stack: Node[] = [];
for (const raw of fs
  .readFileSync(file, "utf8")
  .replace(/^\uFEFF/, "")
  .split(/\r?\n/)) {
  const m = raw.match(/^\s*(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?: (.*))?$/);
  if (!m) continue;
  const n: Node = { id: m[2]?.replaceAll("@", ""), tag: m[3], val: m[4] ?? "", kids: [] };
  const l = +m[1];
  (l ? stack[l - 1]?.kids : top)?.push(n);
  stack[l] = n;
  stack.length = l + 1;
}
const kid = (n: Node | undefined, t: string) => n?.kids.find((k) => k.tag === t),
  kids = (n: Node | undefined, t: string) => n?.kids.filter((k) => k.tag === t) ?? [];
const I = new Map(top.filter((n) => n.tag === "INDI").map((n) => [n.id, n])),
  F = new Map(top.filter((n) => n.tag === "FAM").map((n) => [n.id, n]));
const ref = (n?: Node) => n?.val.replaceAll("@", "");
const nameOf = (n?: Node) => {
  const v = kid(n, "NAME")?.val ?? "";
  const s = v.match(/\/([^/]*)\//)?.[1]?.trim() ?? "";
  const g = v.replace(/\/[^/]*\//, "").trim();
  return { given: g, surname: s, name: `${g} ${s}`.trim() || "Unknown" };
};
if (!links.length) {
  for (const n of I.values()) console.log(n.id, nameOf(n).name, kid(kid(n, "BIRT"), "DATE")?.val ?? "");
  process.exit(0);
}
const mon: Record<string, string> = {
  JAN: "Jan",
  FEB: "Feb",
  MAR: "Mar",
  APR: "Apr",
  MAY: "May",
  JUN: "Jun",
  JUL: "Jul",
  AUG: "Aug",
  SEP: "Sep",
  OCT: "Oct",
  NOV: "Nov",
  DEC: "Dec",
};
const date = (n?: Node): { date?: string; year?: number } => {
  const d = kid(n, "DATE")?.val;
  if (!d) return {};
  const y = d.match(/\b(\d{4})\b/)?.[1];
  return {
    date: d
      .replace(/\b[A-Z]{3}\b/g, (x) => mon[x] ?? x)
      .replace(/^(ABT|EST|CAL)\s/i, "c. ")
      .replace(/^BEF\s/i, "before ")
      .replace(/^AFT\s/i, "after "),
    ...(y ? { year: +y } : {}),
  };
};
/** "N43.21" or "W77.6" as a signed number. */
const co = (v?: string) =>
  v ? (/^[SW]/.test(v) ? -1 : 1) * parseFloat(v.replace(/^[NSEW]/, "")) : undefined;
const S = `${branch}-tree`,
  ours = new Map(links.map((l) => l.split("=") as [string, string])),
  pid = (g: string) => ours.get(g) ?? `${branch}-${g.toLowerCase()}`;
// What the family told us wins over the imported tree for people we already have.
const tree = readJson<Tree>(path.join(root, "src/data/rest.json"));
const known = new Map(tree.people.map((p) => [p.id, p]));
const people: Person[] = [],
  leads: Lead[] = [],
  seen = new Set<string>(),
  queue = [...ours.keys()],
  TYPES: Record<string, FamilyEvent["type"]> = {
    BIRT: "birth",
    BAPM: "baptism",
    CHR: "baptism",
    DEAT: "death",
    BURI: "burial",
    CENS: "census",
    RESI: "residence",
    IMMI: "immigration",
    NATU: "naturalization",
    OCCU: "occupation",
    PROB: "probate",
  };
const TITLE: Partial<Record<FamilyEvent["type"], string>> = {
  birth: "Born",
  baptism: "Baptized",
  death: "Died",
  burial: "Buried",
  census: "In the census",
  residence: "Living here",
  immigration: "Immigrated",
  naturalization: "Became a citizen",
  occupation: "Occupation",
  probate: "Estate settled",
};
while (queue.length) {
  const g = queue.shift()!;
  if (seen.has(g)) continue;
  seen.add(g);
  const n = I.get(g);
  if (!n) {
    console.error(`no person ${g}`);
    process.exit(1);
  }
  const fam = F.get(ref(kid(n, "FAMC")) ?? ""),
    fa = ref(kid(fam, "HUSB")),
    mo = ref(kid(fam, "WIFE")),
    b = date(kid(n, "BIRT")),
    d = date(kid(n, "DEAT"));
  // No death record and no birth over 100 years ago: treat as living and keep the details out.
  const living = !kid(n, "DEAT") && !kid(n, "BURI") && !(b.year && b.year < new Date().getFullYear() - 100);
  const p: Person = {
    id: pid(g),
    ...nameOf(n),
    sex: ({ M: "M", F: "F" } as const)[kid(n, "SEX")?.val ?? ""] ?? "U",
    events: [],
    sourceIds: [S],
    ...(living ? { living: true } : { birth: b.date, birthYear: b.year, death: d.date, deathYear: d.year }),
  };
  if (!living)
    for (const k of n.kids) {
      const t = TYPES[k.tag];
      if (!t) continue;
      const pl = kid(k, "PLAC"),
        map = kid(pl, "MAP");
      p.events.push({
        id: `${p.id}-${p.events.length}`,
        type: t,
        ...date(k),
        title: t === "occupation" && k.val ? k.val : (TITLE[t] ?? t),
        ...(pl?.val ? { place: pl.val } : {}),
        ...(map ? { lat: co(kid(map, "LATI")?.val), lon: co(kid(map, "LONG")?.val) } : {}),
        sourceIds: [S],
      });
    }
  for (const f of kids(n, "FAMS").map((k) => F.get(ref(k) ?? ""))) {
    const m = kid(f, "MARR");
    const o = [ref(kid(f, "HUSB")), ref(kid(f, "WIFE"))].find((x) => x && x !== g);
    if (m && o && !living)
      p.events.push({
        id: `${p.id}-${p.events.length}`,
        type: "marriage",
        ...date(m),
        title: `Marriage to ${nameOf(I.get(o)).name}`,
        ...(kid(m, "PLAC")?.val ? { place: kid(m, "PLAC")!.val } : {}),
        sourceIds: [S],
      });
  }
  for (const [k, q, lo, hi] of [
    ["fatherId", fa, 14, 80],
    ["motherId", mo, 13, 52],
  ] as const) {
    if (!q || !I.has(q)) continue;
    const qb = date(kid(I.get(q), "BIRT")).year,
      gap = b.year && qb ? b.year - qb : null;
    if (gap !== null && (gap < lo || gap > hi)) {
      leads.push({
        personId: p.id,
        claim: `Is ${nameOf(I.get(q)).name} really a parent of ${p.name}?`,
        why: `The imported tree makes the parent ${gap} years old at the birth.`,
        nextStep: "Check a birth, baptism or census record.",
      });
      continue;
    }
    p[k] = pid(q);
    queue.push(q);
  }
  if (p.fatherId || p.motherId)
    p.parentEvidence = {
      confidence: "probable",
      reasoning: "From a relative's family tree. Not yet checked against a record.",
      sourceIds: [S],
    };
  const k = known.get(p.id);
  if (k?.parentEvidence) for (const x of ["fatherId", "motherId", "parentEvidence"] as const) delete p[x];
  people.push(k ? { ...p, ...k, sourceIds: [...new Set([...k.sourceIds, S])] } : p);
}
const out = path.join(root, "research", branch);
fs.mkdirSync(out, { recursive: true });
const f = path.join(out, "branch.json");
if (fs.existsSync(f)) {
  console.error(`${f} exists; choose another branch name`);
  process.exit(1);
}
fs.writeFileSync(
  f,
  JSON.stringify(
    {
      branch,
      people,
      leads,
      artifacts: [],
      sources: [
        ...[
          ...new Set(
            people.flatMap((p) => [
              ...p.sourceIds,
              ...(p.parentEvidence?.sourceIds ?? []),
              ...p.events.flatMap((e) => e.sourceIds),
            ]),
          ),
        ]
          .filter((s) => s !== S)
          .map((s) => tree.sources.find((x) => x.id === s)),
        {
          id: S,
          title: "Relative's family tree",
          kind: "compiled tree",
          repository: "FamilySearch",
          url: "https://www.familysearch.org",
          citation: `Imported from ${path.basename(file)}.`,
          accessed: "full",
        },
      ],
    },
    null,
    1,
  ),
);
console.log(`imported ${people.length} people, ${leads.length} doubtful links set aside`);
