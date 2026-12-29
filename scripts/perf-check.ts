// Build-time performance & regression guard. Derives the initial critical path dynamically from
// dist/index.html and enforces gzipped payload budgets, CSP hash integrity, and thumbnail hygiene.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

import type { Tree } from "../src/types.ts";
import { readJson, root } from "./lib.ts";

const KB = 1024;
const BUDGET = {
  initialJsGz: 150 * KB,
  initialCssGz: 20 * KB,
  preloadedFontsRaw: 200 * KB,
  largestLazyJsGz: 150 * KB,
  maxThumbRaw: 250 * KB,
};
const FORBIDDEN_INITIAL = [/rest-[^/]+\.json$/, /PlacesView-[^/]+\.js$/];

const jsonMode = process.argv.includes("--json");
const dist = path.join(root, "dist");
const indexPath = path.join(dist, "index.html");
if (!fs.existsSync(indexPath)) {
  console.error("perf-check: dist/index.html not found (run `vite build` first)");
  process.exit(1);
}

const html = fs.readFileSync(indexPath, "utf8");
const stripSlash = (p: string) => p.replace(/^\.?\/+/, "");
const readDist = (rel: string) => fs.readFileSync(path.join(dist, stripSlash(rel)));
const gz = (buf: Buffer) => gzipSync(buf, { level: 9 }).length;
const fmtKb = (n: number) => `${(n / KB).toFixed(1)} KB`;
const fmtMb = (n: number) => `${(n / (KB * KB)).toFixed(1)} MB`;
const row = (label: string, val: string, note = "") =>
  console.log(`  ${label.padEnd(20)} ${val.padEnd(24)} ${note}`);

// Extract initial critical-path resources directly from dist/index.html so chunk names never need hardcoding.
const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]+)"`).exec(tag)?.[1];
const tags = (name: string) => html.match(new RegExp(`<${name}\\b[^>]*>`, "g")) ?? [];

const initialJsFiles = [
  ...new Set([
    ...tags("script")
      .map((t) => attr(t, "src"))
      .filter((s): s is string => !!s && !/^https?:/.test(s))
      .map(stripSlash),
    ...tags("link")
      .filter((t) => attr(t, "rel") === "modulepreload")
      .map((t) => attr(t, "href"))
      .filter((s): s is string => !!s)
      .map(stripSlash),
  ]),
];
const initialCssFiles = tags("link")
  .filter((t) => attr(t, "rel") === "stylesheet")
  .map((t) => attr(t, "href"))
  .filter((s): s is string => !!s)
  .map(stripSlash);
const preloadedFontFiles = tags("link")
  .filter((t) => attr(t, "rel") === "preload" && attr(t, "as") === "font")
  .map((t) => attr(t, "href"))
  .filter((s): s is string => !!s)
  .map(stripSlash);

const measure = (files: string[]) =>
  files.map((file) => {
    const buf = readDist(file);
    return { file, raw: buf.length, gz: gz(buf) };
  });

const initialJs = measure(initialJsFiles);
const initialCss = measure(initialCssFiles);
const preloadedFonts = measure(preloadedFontFiles);

const assetsDir = path.join(dist, "assets");
const assetFiles = fs.readdirSync(assetsDir).map((f) => `assets/${f}`);
const initialSet = new Set(initialJsFiles);
const lazyJs = measure(assetFiles.filter((f) => f.endsWith(".js") && !initialSet.has(f))).toSorted(
  (a, b) => b.gz - a.gz,
);
const allFonts = measure(assetFiles.filter((f) => f.endsWith(".woff2")));
const restFile = assetFiles.find((f) => /^assets\/rest-[^/]+\.json$/.test(f));
const restStat = restFile ? measure([restFile])[0] : null;
const fanPath = path.join(root, "src/data/fan.json");
const fanBuf = fs.existsSync(fanPath) ? fs.readFileSync(fanPath) : null;
const fanStat = fanBuf ? { raw: fanBuf.length, gz: gz(fanBuf) } : null;

const tree = readJson<Tree>(path.join(root, "src/data/rest.json"));
const missingThumbs: string[] = [];
let thumbTotal = 0,
  thumbMax = 0,
  thumbMaxFile = "";
for (const a of tree.artifacts) {
  const rel = `thumbs/${a.file.replace(/^artifacts\//, "").replace(/\.\w+$/, ".webp")}`;
  const fullPath = path.join(dist, rel);
  const st = fs.statSync(fullPath, { throwIfNoEntry: false });
  if (!st) {
    missingThumbs.push(rel);
    continue;
  }
  thumbTotal += st.size;
  if (st.size > thumbMax) {
    thumbMax = st.size;
    thumbMaxFile = rel;
  }
}

const sum = (xs: { raw: number; gz: number }[]) => ({
  raw: xs.reduce((a, x) => a + x.raw, 0),
  gz: xs.reduce((a, x) => a + x.gz, 0),
});
const initialJsSum = sum(initialJs);
const initialCssSum = sum(initialCss);
const preloadedFontsSum = sum(preloadedFonts);
const allFontsSum = sum(allFonts);
const lazyJsSum = sum(lazyJs);
const largestLazy = lazyJs[0] ?? null;

// Structural & budget checks
const failures: string[] = [];

for (const file of [...initialJsFiles, ...initialCssFiles]) {
  for (const bad of FORBIDDEN_INITIAL)
    if (bad.test(file)) failures.push(`critical-path leak: ${file} must not be loaded in dist/index.html`);
}

// Verify every inline <script> in source & built index.html has its sha256 hash whitelisted in vercel.json CSP.
const vercel = readJson<{ headers?: { headers?: { key: string; value: string }[] }[] }>(
  path.join(root, "vercel.json"),
);
const csp =
  vercel.headers
    ?.flatMap((r) => r.headers ?? [])
    .find((h) => h.key.toLowerCase() === "content-security-policy")?.value ?? "";
for (const [label, content] of [
  ["index.html", fs.readFileSync(path.join(root, "index.html"), "utf8")],
  ["dist/index.html", html],
] as const) {
  const inlineScripts = [...content.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
  for (const m of inlineScripts) {
    const hash = `sha256-${crypto.createHash("sha256").update(m[1]).digest("base64")}`;
    if (!csp.includes(`'${hash}'`))
      failures.push(`CSP hash mismatch: inline <script> in ${label} needs '${hash}' in vercel.json`);
  }
}

if (initialJsSum.gz > BUDGET.initialJsGz)
  failures.push(`initial JS ${fmtKb(initialJsSum.gz)} gz exceeds budget ${fmtKb(BUDGET.initialJsGz)} gz`);
if (initialCssSum.gz > BUDGET.initialCssGz)
  failures.push(`initial CSS ${fmtKb(initialCssSum.gz)} gz exceeds budget ${fmtKb(BUDGET.initialCssGz)} gz`);
if (preloadedFonts.length < 3)
  failures.push(`expected 3 preloaded Latin fonts in dist/index.html, found ${preloadedFonts.length}`);
if (preloadedFontsSum.raw > BUDGET.preloadedFontsRaw)
  failures.push(
    `preloaded fonts ${fmtKb(preloadedFontsSum.raw)} exceed budget ${fmtKb(BUDGET.preloadedFontsRaw)}`,
  );
if (largestLazy && largestLazy.gz > BUDGET.largestLazyJsGz)
  failures.push(
    `largest lazy chunk ${largestLazy.file} (${fmtKb(largestLazy.gz)} gz) exceeds budget ${fmtKb(BUDGET.largestLazyJsGz)} gz`,
  );
if (missingThumbs.length)
  failures.push(`${missingThumbs.length} missing thumbnails in dist/thumbs/ (e.g. ${missingThumbs[0]})`);
if (thumbMax > BUDGET.maxThumbRaw)
  failures.push(
    `thumbnail ${thumbMaxFile} (${fmtKb(thumbMax)}) exceeds sanity cap ${fmtKb(BUDGET.maxThumbRaw)}`,
  );

const report = {
  initialJs: { ...initialJsSum, budgetGz: BUDGET.initialJsGz, files: initialJs },
  initialCss: { ...initialCssSum, budgetGz: BUDGET.initialCssGz, files: initialCss },
  preloadedFonts: { ...preloadedFontsSum, budgetRaw: BUDGET.preloadedFontsRaw, files: preloadedFonts },
  allFonts: { count: allFonts.length, raw: allFontsSum.raw },
  fanJson: fanStat,
  restJson: restStat
    ? {
        ...restStat,
        people: tree.people.length,
        bytesPerPersonGz: Math.round(restStat.gz / tree.people.length),
      }
    : null,
  lazyJs: {
    ...lazyJsSum,
    count: lazyJs.length,
    largest: largestLazy,
    budgetLargestGz: BUDGET.largestLazyJsGz,
  },
  thumbs: {
    count: tree.artifacts.length - missingThumbs.length,
    totalRaw: thumbTotal,
    avgRaw: tree.artifacts.length ? Math.round(thumbTotal / tree.artifacts.length) : 0,
    maxRaw: thumbMax,
    maxFile: thumbMaxFile,
  },
  failures,
};

if (jsonMode) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("Performance budget report:");
  row(
    "Initial JS",
    `${fmtKb(initialJsSum.raw)} / ${fmtKb(initialJsSum.gz)} gz`,
    `budget <= ${fmtKb(BUDGET.initialJsGz)} gz (${initialJs.length} files)`,
  );
  row(
    "Initial CSS",
    `${fmtKb(initialCssSum.raw)} / ${fmtKb(initialCssSum.gz)} gz`,
    `budget <= ${fmtKb(BUDGET.initialCssGz)} gz`,
  );
  row(
    "Preloaded fonts",
    `${fmtKb(preloadedFontsSum.raw)} (${preloadedFonts.length} Latin)`,
    `budget <= ${fmtKb(BUDGET.preloadedFontsRaw)} (${allFonts.length} total = ${fmtKb(allFontsSum.raw)})`,
  );
  if (largestLazy)
    row(
      "Largest lazy JS",
      `${fmtKb(largestLazy.raw)} / ${fmtKb(largestLazy.gz)} gz`,
      `budget <= ${fmtKb(BUDGET.largestLazyJsGz)} gz (${path.basename(largestLazy.file)})`,
    );
  row("All lazy JS", `${fmtKb(lazyJsSum.raw)} / ${fmtKb(lazyJsSum.gz)} gz`, `${lazyJs.length} chunks`);
  if (fanStat) row("fan.json (inlined)", `${fmtKb(fanStat.raw)} / ${fmtKb(fanStat.gz)} gz`);
  if (restStat)
    row(
      "rest.json (lazy)",
      `${fmtKb(restStat.raw)} / ${fmtKb(restStat.gz)} gz`,
      `${Math.round(restStat.gz / tree.people.length)} B gz/person (${tree.people.length} people)`,
    );
  row(
    "Thumbnails",
    `${report.thumbs.count} files, ${fmtMb(thumbTotal)}`,
    `avg ${fmtKb(report.thumbs.avgRaw)}, max ${fmtKb(thumbMax)}`,
  );
  if (failures.length) {
    console.error("\nPerformance budget failures:");
    for (const f of failures) console.error(`  - ${f}`);
  }
}

if (failures.length) process.exit(1);
