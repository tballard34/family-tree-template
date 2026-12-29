import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { familyConfig } from "../src/family-config.ts";
import { ROUNDS, SALT, tidy } from "../src/lib/family-lock.ts";
import { mysteries } from "../src/lib/mysteries.ts";
import { treeCode } from "../src/lib/tree-code.ts";
import type { Branch, Person, Tree } from "../src/types.ts";
import { root, readJson, sharedFamily, validate } from "./lib.ts";
const t: Tree = {
  rootId: familyConfig.rootId,
  people: [],
  sources: [],
  artifacts: [],
  leads: [],
  chapters: [],
};
for (const b of fs.readdirSync(path.join(root, "research")).toSorted()) {
  const f = path.join(root, "research", b, "branch.json");
  if (!fs.existsSync(f)) continue;
  const d = readJson<Branch>(f);
  t.people.push(...d.people);
  t.sources.push(...d.sources);
  t.artifacts.push(...d.artifacts);
  t.leads.push(...d.leads);
}
// A later branch replaces the stub another branch left for the same person, source or artifact.
const latest = <T extends { id: string }>(list: T[]) => [...new Map(list.map((x) => [x.id, x])).values()];
t.people = latest(t.people);
t.sources = latest(t.sources);
t.artifacts = latest(t.artifacts);
// Marriages go both ways, even when the two people are in different branches.
const byId = new Map(t.people.map((p) => [p.id, p]));
for (const p of t.people)
  for (const q of p.spouseIds ?? []) {
    const o = byId.get(q);
    if (o && !(o.spouseIds ??= []).includes(p.id)) o.spouseIds.push(p.id);
  }
const c = path.join(root, "research/chapters.json");
if (fs.existsSync(c)) t.chapters = readJson(c);
const e = validate(t, { whole: true });
for (const ch of t.chapters) {
  if (!ch.grandparentIds) e.push(`chapter ${ch.id}: no grandparentIds, so nobody's own tree would show it`);
  for (const id of ch.grandparentIds ?? [])
    if (!byId.has(id)) e.push(`chapter ${ch.id}: unknown person ${id}`);
  if (ch.picture && !t.artifacts.some((a) => a.id === ch.picture))
    e.push(`chapter ${ch.id}: unknown picture ${ch.picture}`);
}
// Family-only people stay off the public site, and so must any mention of them.
const familyOnly = t.people.filter((p) => p.familyOnly);
t.people = t.people.filter((p) => !p.familyOnly);
// The research index needs the evidence and empty fields the smaller site download omits.
const researchSnapshot = process.argv.includes("--research") ? JSON.stringify(t) : undefined;
for (const p of t.people) {
  if (p.parentEvidence?.confidence === "proven") {
    for (const id of p.parentEvidence.sourceIds) if (!p.sourceIds.includes(id)) p.sourceIds.push(id);
    delete p.parentEvidence;
  }
  if (!p.events.length) Reflect.deleteProperty(p, "events");
  if (!p.spouseIds?.length) delete p.spouseIds;
}
for (const s of t.sources) {
  Reflect.deleteProperty(s, "repo");
  if (s.accessed === "full") delete s.accessed;
  if (!s.url) Reflect.deleteProperty(s, "url");
}
for (const a of t.artifacts) {
  Reflect.deleteProperty(a, "about");
  Reflect.deleteProperty(a, "card");
}
for (const l of t.leads) delete l.url;
const shown = JSON.stringify(t);
const publicText = `${shown}\n${JSON.stringify(mysteries)}`;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const forbidden = new Map<string, string>();
for (const p of familyOnly)
  // Someone whose last name we don't know is only checked by id so common first names don't collide.
  for (const x of p.surname ? [`"${p.id}"`, p.name] : [`"${p.id}"`]) forbidden.set(x, p.id);
if (forbidden.size) {
  const leaked = new RegExp(
    [...forbidden.keys()]
      .toSorted((a, b) => b.length - a.length)
      .map(escapeRegex)
      .join("|"),
    "g",
  );
  const seen = new Set<string>();
  for (const m of publicText.matchAll(leaked)) {
    if (seen.has(m[0])) continue;
    seen.add(m[0]);
    e.push(`${forbidden.get(m[0])}: family only, but ${m[0]} is still in the public data`);
  }
}
const writeIfChanged = (file: string, content: string) => {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === content) return;
  fs.writeFileSync(file, content);
};
// The site loads in two steps: fan.json (names and parents of direct ancestors) draws the tree at once, rest.json follows.
const P = new Map(t.people.map((p) => [p.id, p])),
  fan = new Map<string, Partial<Person>>();
(function up(id?: string) {
  const p = id ? P.get(id) : undefined;
  if (!p || fan.has(p.id)) return;
  fan.set(
    p.id,
    Object.fromEntries(
      (
        [
          "id",
          "name",
          "given",
          "surname",
          "sex",
          "living",
          "birth",
          "birthYear",
          "death",
          "deathYear",
          "fatherId",
          "motherId",
        ] as const
      )
        .filter((k) => p[k] !== undefined)
        .map((k) => [k, p[k]]),
    ),
  );
  up(p.fatherId);
  up(p.motherId);
})(t.rootId);
for (const { person, art, story } of mysteries) {
  if (!fan.has(person) || fan.get(person)?.living)
    e.push(`mystery: ${person} must be a deceased public ancestor`);
  if (art && !t.artifacts.some((a) => a.id === art)) e.push(`mystery for ${person}: unknown picture ${art}`);
  if (story && !t.chapters.some((ch) => ch.id === story))
    e.push(`mystery for ${person}: unknown story ${story}`);
}
if (e.length) {
  console.error(e.join("\n"));
  process.exit(1);
}
fs.mkdirSync(path.join(root, "src/data"), { recursive: true });
writeIfChanged(
  path.join(root, "src/data/fan.json"),
  JSON.stringify({
    rootId: t.rootId,
    people: [...fan.values()],
    maybes: Object.fromEntries(
      t.leads
        .filter((l) => l.maybe && fan.has(l.personId!))
        .map((l) => [l.personId, { father: l.maybe!.father, mother: l.maybe!.mother }]),
    ),
    cousins: t.people.filter(
      (p) => !fan.has(p.id) && [p.fatherId, p.motherId].some((id) => id && fan.has(id)),
    ).length,
  }),
);
writeIfChanged(path.join(root, "src/data/rest.json"), shown);
if (researchSnapshot) writeIfChanged(path.join(root, "research/notes/base-tree.json"), researchSnapshot);
// Which family's name a texted link to a relative's own tree shows. Only scripts/build.ts reads it.
writeIfChanged(
  path.join(root, "src/data/tree-families.json"),
  JSON.stringify(
    Object.fromEntries(
      familyOnly
        .filter((p) => p.fatherId || p.motherId)
        .map((p) => [treeCode(p.id), sharedFamily(byId, t.rootId, p.id)]),
    ),
  ),
);
// Family-only people go in a file of their own that only the family's password opens. src/lib/family.ts reads it.
const password = tidy(fs.readFileSync(path.join(root, "research/family-password.txt"), "utf8")),
  key = crypto.pbkdf2Sync(password, SALT, ROUNDS, 32, "sha256"),
  familyJson = JSON.stringify(familyOnly),
  familyPath = path.join(root, "src/data/family.json");
let familyUnchanged = false;
if (fs.existsSync(familyPath)) {
  try {
    const { iv, locked } = readJson<{ iv: string; locked: string }>(familyPath),
      buf = Buffer.from(locked, "base64"),
      open = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
    open.setAuthTag(buf.subarray(-16));
    familyUnchanged =
      Buffer.concat([open.update(buf.subarray(0, -16)), open.final()]).toString("utf8") === familyJson;
  } catch {
    // Password changed or file corrupt: re-encrypt below.
  }
}
if (!familyUnchanged) {
  const iv = crypto.randomBytes(12),
    lock = crypto.createCipheriv("aes-256-gcm", key, iv);
  fs.writeFileSync(
    familyPath,
    JSON.stringify({
      iv: iv.toString("base64"),
      locked: Buffer.concat([lock.update(familyJson), lock.final(), lock.getAuthTag()]).toString("base64"),
    }),
  );
}
console.log(
  `merged ${t.people.length} people and ${familyOnly.length} for family only, ${t.sources.length} sources, ${t.artifacts.length} artifacts`,
);
