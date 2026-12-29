// On-demand bundle breakdown using Vite's programmatic build (`write: false`, does not touch dist/).
import path from "node:path";
import { gzipSync } from "node:zlib";

import { build, type Plugin } from "vite";

import { root } from "./lib.ts";

const KB = 1024;
const fmtKb = (n: number) => `${(n / KB).toFixed(1)} KB`;

const bucketOf = (id: string) => {
  const clean = id.replace(/^\0/, "").split("?")[0];
  const nm = clean.lastIndexOf("node_modules/");
  if (nm !== -1) {
    const rest = clean.slice(nm + "node_modules/".length);
    const parts = rest.split("/");
    return parts[0].startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0];
  }
  const rel = path.relative(root, clean);
  return rel.startsWith("..") ? clean : rel;
};

interface ChunkReport {
  file: string;
  initial: boolean;
  raw: number;
  gz: number;
  top: [string, number][];
}

const reports: ChunkReport[] = [];

const inspector: Plugin = {
  name: "perf-bundle-inspector",
  generateBundle(_opts, bundle) {
    const initialFiles = new Set<string>();
    const queue = Object.values(bundle)
      .filter((item) => item.type === "chunk" && item.isEntry)
      .map((item) => item.fileName);
    while (queue.length) {
      const file = queue.pop()!;
      if (initialFiles.has(file)) continue;
      initialFiles.add(file);
      const item = bundle[file];
      if (item?.type === "chunk") queue.push(...item.imports);
    }
    for (const item of Object.values(bundle)) {
      if (item.type === "chunk") {
        const buf = Buffer.from(item.code, "utf8");
        const byBucket = new Map<string, number>();
        for (const [id, mod] of Object.entries(item.modules)) {
          if (!mod.renderedLength) continue;
          const b = bucketOf(id);
          byBucket.set(b, (byBucket.get(b) ?? 0) + mod.renderedLength);
        }
        reports.push({
          file: item.fileName,
          initial: initialFiles.has(item.fileName),
          raw: buf.length,
          gz: gzipSync(buf, { level: 9 }).length,
          top: [...byBucket.entries()].toSorted((a, b) => b[1] - a[1]).slice(0, 6),
        });
      } else if (/\.(css|json)$/.test(item.fileName)) {
        const buf =
          typeof item.source === "string" ? Buffer.from(item.source, "utf8") : Buffer.from(item.source);
        reports.push({
          file: item.fileName,
          initial: item.fileName.endsWith(".css"),
          raw: buf.length,
          gz: gzipSync(buf, { level: 9 }).length,
          top: [],
        });
      }
    }
  },
};

await build({
  configFile: path.join(root, "vite.config.ts"),
  logLevel: "silent",
  plugins: [inspector],
  build: { write: false },
});

reports.sort((a, b) => b.gz - a.gz);
console.log("Bundle breakdown (sorted by gzip size):\n");
for (const r of reports) {
  const tag = r.initial ? "[initial]" : "[lazy]   ";
  console.log(`${tag} ${fmtKb(r.raw).padStart(9)} raw | ${fmtKb(r.gz).padStart(8)} gz | ${r.file}`);
  for (const [name, len] of r.top) console.log(`             ${fmtKb(len).padStart(8)}  ${name}`);
}
