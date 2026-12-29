// Small copies of every artifact picture for the gallery, timeline and panels. Only new or changed pictures are redone.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { Tree } from "../src/types.ts";
import { readJson, root } from "./lib.ts";

const pub = path.join(root, "public");
const files = readJson<Tree>(path.join(root, "src/data/rest.json")).artifacts.map((a) => a.file);
const todo: { src: string; out: string }[] = [];
for (const f of files) {
  const src = path.join(pub, f);
  const out = path.join(pub, "thumbs", f.replace(/^artifacts\//, "").replace(/\.\w+$/, ".webp"));
  const outStat = fs.statSync(out, { throwIfNoEntry: false });
  if (outStat && outStat.mtimeMs >= fs.statSync(src).mtimeMs) continue;
  todo.push({ src, out });
}
if (todo.length) {
  for (const dir of new Set(todo.map((t) => path.dirname(t.out)))) fs.mkdirSync(dir, { recursive: true });
  const { default: sharp } = await import("sharp");
  let next = 0;
  async function worker() {
    while (next < todo.length) {
      const { src, out } = todo[next++];
      await sharp(src)
        .rotate()
        .resize(520, 760, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 72, effort: 5 })
        .toFile(out);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(todo.length, Math.max(4, os.availableParallelism())) }, worker),
  );
}
console.log("thumbnails made:", todo.length);
