import fs from "node:fs";
import path from "node:path";

import type { Branch } from "../src/types.ts";
import { root, readJson, validate } from "./lib.ts";
const branch = process.argv[2];
if (!branch) {
  console.error("usage: just check-branch <branch>");
  process.exit(1);
}
const research = path.join(root, "research");
const d = readJson<Branch>(path.join(research, branch, "branch.json"));
// Cousins and direct ancestors often cite the same records. Keep local duplicates visible to validate.
const sources = [...d.sources];
const have = new Set(d.sources.map((s) => s.id));
const artifacts = [...d.artifacts];
const referenced = new Set(d.people.flatMap((p) => p.events.flatMap((e) => e.artifactIds ?? [])));
for (const a of d.artifacts) referenced.delete(a.id);
for (const other of fs.readdirSync(research)) {
  const file = path.join(research, other, "branch.json");
  if (other === branch || !fs.existsSync(file)) continue;
  const sibling = readJson<Branch>(file);
  for (const artifact of sibling.artifacts) {
    if (referenced.delete(artifact.id)) artifacts.push(artifact);
  }
  for (const source of sibling.sources) {
    if (have.has(source.id)) continue;
    sources.push(source);
    have.add(source.id);
  }
}
const e = validate({ ...d, sources, artifacts });
console.log(
  e.join("\n") ||
    `ok: ${d.people.length} people, ${d.sources.length} sources, ${d.artifacts.length} artifacts, ${d.leads.length} leads`,
);
process.exit(e.length ? 1 : 0);
