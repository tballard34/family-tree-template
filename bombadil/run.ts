// Explores the built site at several screen sizes at once and writes what it found to tmp/bombadil/summary.md.
//   just bombadil                         every size, 45 seconds each
//   just bombadil --time 3m 390x664       one size, for longer
//   just bombadil --url https://…         a site that is already running, such as a preview
//   just bombadil --show 390x664          in a window, to watch it
// Exits with 1 when a check failed, or when the run broke or explored too little to mean anything.
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

import { build, preview } from "vite";

const here = import.meta.dirname,
  root = path.resolve(here, ".."),
  out = path.join(root, "tmp/bombadil"),
  bombadil = path.join(here, "node_modules/.bin/bombadil");
// Small phone, phone, phone sideways, tablet, laptop, desktop.
const SIZES = ["320x568", "390x664", "844x390", "768x1024", "1280x720", "1920x1080"];
/** What a run of every size must reach at least once. The spec's `screen` says which of these is showing. */
const SCREENS =
  "Ancestors Relatives Artifacts Timeline Places Summary person place maybe leads artifact search".split(" ");
const PORT = 5197;

interface Step {
  timestamp: number;
  action: unknown;
  state: { url: string };
  snapshots: { name: string | null; value: unknown }[];
  violations: { name: string; violation: unknown }[];
}
interface Result {
  size: string;
  steps: number;
  reached: Set<string>;
  /** Failing check → what it saw, and on how many steps. */
  failures: Map<string, { first: number; seen: Map<string, number> }>;
  /** Why this run says nothing about the site, if it doesn't. */
  broken?: string;
}

const { values: options, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: {
    time: { type: "string", default: "45s" },
    url: { type: "string" },
    show: { type: "boolean", default: false },
  },
});
const stop = (message: string): never => {
  console.error(message);
  process.exit(1);
};
const sizes = positionals.length ? [...new Set(positionals)] : SIZES;
for (const s of sizes)
  if (!/^\d{3,4}x\d{3,4}$/.test(s)) stop(`"${s}" isn't a screen size. Write it as 390x664.`);
const [, amount, unit] =
  /^(\d+)(s|m)$/.exec(options.time) ?? stop(`"${options.time}" isn't a time. Use 45s or 3m.`);
const seconds = Number(amount) * (unit === "m" ? 60 : 1);
if (seconds < 5) stop("Give it at least 5 seconds.");
const traceOf = (size: string) => path.join(out, size, "trace.bin");

const running = new Set<ChildProcess>();
// Bombadil starts Chrome, so end the whole group and leave no browsers behind.
const kill = (p: ChildProcess) => {
  try {
    process.kill(-p.pid!, "SIGKILL");
  } catch {
    // Already gone.
  }
};
const killAll = () => running.forEach(kill);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    killAll();
    process.exit(130);
  });
process.on("exit", killAll);

/** Runs Bombadil, returning its exit code, or undefined when it had to be stopped. */
function run(args: string[], log: string, limit: number): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    const file = fs.openSync(log, "w"),
      p = spawn(bombadil, args, { cwd: here, detached: true, stdio: ["ignore", file, file] });
    running.add(p);
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      kill(p);
    }, limit * 1000);
    p.on("error", reject);
    p.on("exit", (code) => {
      clearTimeout(timer);
      running.delete(p);
      fs.closeSync(file);
      resolve(late ? undefined : (code ?? undefined));
    });
  });
}

async function readSteps(size: string): Promise<Step[]> {
  const file = path.join(out, size, "steps.jsonl");
  await run(
    ["trace", traceOf(size), "--json", "--screenshots", path.join(out, size, "screenshots")],
    file,
    60,
  );
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.startsWith("{"))
    .map((l) => (JSON.parse(l) as { metadata?: Step }).metadata)
    .filter((s): s is Step => !!s?.state); // the last line can be an action the time limit cut off
}
const short = (v: unknown) => {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.replace(/\s+/g, " ").slice(0, 300);
};
/** The values a failing check looked at, from wherever they sit in the violation. */
function evidence(node: unknown, found: string[] = []): string[] {
  if (Array.isArray(node)) for (const n of node) evidence(n, found);
  else if (node && typeof node === "object") {
    if ("name" in node && "value" in node) {
      for (const v of Array.isArray(node.value) ? node.value : [node.value])
        // Console entries carry the time, which would make every repeat look new.
        found.push(short(v && typeof v === "object" ? { ...v, timestamp: undefined } : v));
    } else for (const n of Object.values(node)) evidence(n, found);
  }
  return found;
}

async function explore(size: string, origin: string): Promise<Result> {
  const dir = path.join(out, size),
    [width, height] = size.split("x"),
    log = path.join(dir, "log.txt"),
    result: Result = { size, steps: 0, reached: new Set(), failures: new Map() };
  fs.mkdirSync(dir, { recursive: true });
  const code = await run(
    ["browser", "test", origin, "specification.ts", "--width", width, "--height", height]
      .concat("--time-limit", options.time, "--output-path", traceOf(size))
      .concat(options.show ? [] : "--headless"),
    log,
    seconds + 60,
  );
  const steps = fs.existsSync(traceOf(size)) ? await readSteps(size) : [];
  result.steps = steps.length;
  for (const [i, step] of steps.entries()) {
    for (const s of (step.snapshots.find((x) => x.name === "screen")?.value ?? []) as string[])
      result.reached.add(s);
    for (const { name, violation } of step.violations) {
      const f = result.failures.get(name) ?? { first: i, seen: new Map<string, number>() };
      for (const e of new Set(evidence(violation))) f.seen.set(e, (f.seen.get(e) ?? 0) + 1);
      result.failures.set(name, f);
    }
  }
  // 0 is clean and 2 is a failed check. Anything else means Bombadil or Chrome gave up.
  if (code === undefined) result.broken = `still running ${seconds + 60}s in, so it was stopped`;
  else if (code !== 0 && code !== 2) result.broken = `Bombadil ended with code ${code}`;
  else if (code === 2 && !result.failures.size)
    result.broken = "a check failed but the trace doesn't say which";
  // A healthy run takes 5 to 20 steps a second.
  else if (steps.length < seconds) result.broken = `only ${steps.length} steps in ${seconds}s`;
  return result;
}

function summarize(results: Result[]) {
  const lines = [
    "# Bombadil",
    "",
    "| Size | Steps | Failed checks | Not reached |",
    "| --- | --- | --- | --- |",
  ];
  for (const r of results)
    lines.push(
      `| ${r.size} | ${r.steps} | ${[...r.failures.keys()].join(", ") || "none"} | ${SCREENS.filter((s) => !r.reached.has(s)).join(", ") || "nothing"} |`,
    );
  const problems: string[] = [];
  for (const r of results)
    if (r.broken) problems.push(`${r.size}: ${r.broken}. See tmp/bombadil/${r.size}/log.txt.`);
  const missed = SCREENS.filter((s) => !results.some((r) => r.reached.has(s)));
  if (missed.length && sizes === SIZES)
    problems.push(`Never opened at any size: ${missed.join(", ")}. Run it for longer, or fix the spec.`);
  if (problems.length) lines.push("", "## The run itself", "", ...problems.map((p) => `- ${p}`));
  for (const name of new Set(results.flatMap((r) => [...r.failures.keys()]))) {
    lines.push("", `## ${name}`, "");
    for (const r of results) {
      const f = r.failures.get(name);
      if (!f) continue;
      const shot = fs
        .readdirSync(path.join(out, r.size, "screenshots"))
        .find((x) => Number.parseInt(x, 10) === f.first);
      lines.push(`- ${r.size}, first at step ${f.first} (tmp/bombadil/${r.size}/screenshots/${shot})`);
      for (const [e, n] of [...f.seen].toSorted((a, b) => b[1] - a[1]).slice(0, 5))
        lines.push(`  - ${n}× ${e}`);
    }
  }
  fs.writeFileSync(path.join(out, "summary.md"), `${lines.join("\n")}\n`);
  console.log(`\n${lines.join("\n")}\n\nSaved to tmp/bombadil/summary.md`);
  return problems.length > 0 || results.some((r) => r.failures.size > 0);
}

let origin = options.url;
if (origin) {
  const ok = await fetch(origin).then(
    (r) => r.ok,
    () => false,
  );
  if (!ok) stop(`Nothing answers at ${origin}.`);
} else {
  // Test what gets published, not the dev server. Files that don't exist answer 404, as on Vercel.
  await build({ root, logLevel: "error" });
  // The live site's security policy, so anything it blocks shows up here too.
  const { headers } = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8")) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const everywhere =
    headers.find((h) => h.source === "/(.*)") ?? stop("vercel.json has no headers for /(.*).");
  await preview({
    root,
    appType: "mpa",
    plugins: [
      {
        name: "pages",
        configurePreviewServer: ({ middlewares }) => {
          middlewares.use((req, _, next) => {
            if (!req.url?.split("?")[0].includes(".")) req.url = "/index.html";
            next();
          });
        },
      },
    ],
    logLevel: "error",
    preview: {
      port: PORT,
      strictPort: true,
      headers: Object.fromEntries(everywhere.headers.map((h) => [h.key, h.value])),
    },
  }).catch((e: Error) => stop(`${e.message}. Is another Bombadil run still going?`));
  origin = `http://localhost:${PORT}`;
}

fs.rmSync(out, { recursive: true, force: true });
// Too many browsers at once slow each other down until the results mean little.
const atOnce = Math.max(1, Math.min(sizes.length, Math.floor(os.availableParallelism() / 2)));
console.log(`${sizes.length} screen sizes, ${options.time} each, ${atOnce} at a time`);
const queue = [...sizes],
  results: Result[] = [];
await Promise.all(
  Array.from({ length: atOnce }, async () => {
    for (let size = queue.shift(); size; size = queue.shift()) {
      const r = await explore(size, origin);
      results.push(r);
      console.log(
        `${r.broken ? "BROKE " : r.failures.size ? "FAILED" : "ok    "} ${r.size}, ${r.steps} steps`,
      );
    }
  }),
);
results.sort((a, b) => sizes.indexOf(a.size) - sizes.indexOf(b.size));
process.exit(summarize(results) ? 1 : 0);
