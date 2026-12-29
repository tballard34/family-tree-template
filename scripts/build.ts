// Runs the full production build: data first, then thumbs/lint/typecheck in parallel, then vite build and perf-check.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

import { familyConfig } from "../src/family-config.ts";
import { films } from "../src/lib/films.ts";
import type { Tree } from "../src/types.ts";
import { readJson, root } from "./lib.ts";
import { escape, familyCard, storyCards } from "./story-cards.ts";

const bin = (name: string) => path.join(root, "node_modules/.bin", name);
const fmt = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${Math.round(ms)}ms`);

interface Step {
  name: string;
  cmd: string;
  args: string[];
  quiet?: boolean;
}

function runStep(step: Step) {
  const start = performance.now();
  return new Promise<{ name: string; ms: number; code: number; output: string }>((resolve) => {
    const child = spawn(step.cmd, step.args, {
      cwd: root,
      stdio: step.quiet ? ["ignore", "pipe", "pipe"] : "inherit",
    });
    let output = "";
    if (step.quiet) {
      child.stdout?.on("data", (d) => (output += d));
      child.stderr?.on("data", (d) => (output += d));
    }
    child.on("close", (code) =>
      resolve({ name: step.name, ms: performance.now() - start, code: code ?? 1, output }),
    );
  });
}

const totalStart = performance.now();
const timings: { name: string; ms: number }[] = [];

const runSerial = async (step: Step) => {
  const res = await runStep(step);
  timings.push({ name: res.name, ms: res.ms });
  if (res.code !== 0) {
    if (res.output) process.stderr.write(res.output);
    process.exit(res.code);
  }
};

await runSerial({ name: "data", cmd: process.execPath, args: ["scripts/merge.ts"] });

const parallel = await Promise.all(
  (
    [
      { name: "thumbs", cmd: process.execPath, args: ["scripts/thumbs.ts"], quiet: true },
      { name: "lint", cmd: bin("oxlint"), args: [], quiet: true },
      { name: "typecheck", cmd: bin("tsc"), args: ["--noEmit"], quiet: true },
    ] satisfies Step[]
  ).map(runStep),
);
for (const res of parallel) {
  timings.push({ name: res.name, ms: res.ms });
  if (res.output.trim()) (res.code ? process.stderr : process.stdout).write(res.output);
}
const failed = parallel.find((r) => r.code !== 0);
if (failed) process.exit(failed.code);

await runSerial({ name: "vite", cmd: bin("vite"), args: ["build"] });

const tree = readJson<Tree>(path.join(root, "src/data/rest.json"));
const [perfRes, cardsMs] = await Promise.all([
  runStep({ name: "perf", cmd: process.execPath, args: ["scripts/perf-check.ts"] }),
  (async () => {
    const start = performance.now();
    await storyCards(tree);
    return performance.now() - start;
  })(),
]);
timings.push({ name: perfRes.name, ms: perfRes.ms }, { name: "story cards", ms: cardsMs });
if (perfRes.code !== 0) process.exit(perfRes.code);

// Messages shows a link's title and picture from the HTML alone, so each surname gets its own copy of the page.
// vercel.json picks the copy from the path. Stories (and optional films) have their own copies too.
// So does each relative's own tree, with the name of the family they share with the starting person.
const page = fs.readFileSync(path.join(root, "dist/index.html"), "utf8");
const treeFamilies = Object.entries(
    readJson<Record<string, string>>(path.join(root, "src/data/tree-families.json")),
  ),
  byId = new Map(tree.people.map((p) => [p.id, p])),
  start = byId.get(tree.rootId),
  parentsOf = (p?: (typeof tree.people)[number]) =>
    [p?.fatherId, p?.motherId]
      .map((id) => (id ? byId.get(id) : undefined))
      .filter((x): x is NonNullable<typeof x> => !!x),
  closeRelatives = [start, ...parentsOf(start), ...parentsOf(start).flatMap(parentsOf)].filter(
    (p): p is NonNullable<typeof p> => !!p,
  ),
  rootTitle = familyConfig.siteTitle,
  rootTitlePattern = new RegExp(`${rootTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( Tree)?`, "g"),
  familyPages = new Map([[familyConfig.familySurname, page]]);
for (const surname of new Set([
  ...closeRelatives.map((p) => p.surname).filter(Boolean),
  ...treeFamilies.map(([, s]) => s),
])) {
  if (familyPages.has(surname)) continue;
  const file = surname.toLowerCase().replace(/[^a-z]/g, ""),
    picture = path.join(root, `dist/og-${file}.png`),
    copy = page
      .replaceAll(rootTitle, () => `The ${escape(surname)} Family`)
      .replace("/og.png", `/og-${file}.png`);
  if (!fs.existsSync(picture)) await familyCard(surname, picture);
  fs.writeFileSync(path.join(root, `dist/${file}.html`), copy);
  familyPages.set(surname, copy);
}
for (const [code, surname] of treeFamilies)
  fs.writeFileSync(path.join(root, `dist/${code}.html`), familyPages.get(surname)!);

const linkPage = (file: string, title: string, about: string, picture: string, alt: string) =>
  fs.writeFileSync(
    path.join(root, `dist/${file}.html`),
    page
      .replace(`A fan-shaped family tree beside the words ${rootTitle}`, () => escape(alt))
      .replaceAll(rootTitlePattern, () => escape(title))
      .replaceAll("Explore the family tree: ancestors, cousins, photos, records and stories.", () =>
        escape(about),
      )
      .replace("/og.png", `/${picture}.jpg`),
  );
if (films.length > 0) {
  const filmFamilies = [...new Set(films.map((f) => f.surname))].join(", ");
  linkPage(
    "films",
    "Before We Were Us · Family films",
    `Watch short films about the ${filmFamilies} families.`,
    "films/cover",
    "Before We Were Us, a collection of short family films",
  );
  for (const f of films) {
    const title = `${f.title} · ${f.surname} family film`;
    linkPage(`film-${f.id}`, title, f.intro, `films/${f.id}-card`, title);
  }
}

for (const c of tree.chapters) {
  const opening = c.body.split("\n\n")[0].replace(/\[\^[^\]]+\]/g, "");
  linkPage(
    `story-${c.id}`,
    c.title,
    opening.length > 200 ? `${opening.slice(0, 200).replace(/\W*\s\S*$/, "")}…` : opening,
    `stories/${c.id}`,
    `The title of the story, ${c.title}, beside a picture`,
  );
}

const summary = timings.map((t) => `${t.name} ${fmt(t.ms)}`).join(", ");
console.log(`build timings: ${summary} (total ${fmt(performance.now() - totalStart)})`);
