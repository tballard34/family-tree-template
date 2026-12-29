// The picture that comes up when a story's link is texted: its title beside its `picture`, or the fan if it has none.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { Tree } from "../src/types.ts";
import { root } from "./lib.ts";

// Without this a Mac ignores the font files below. Vercel's Linux has no fonts of its own.
process.env.PANGOCAIRO_BACKEND = "fontconfig";
const { default: sharp } = await import("sharp");

export const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const text = (words: string, size: number, color: string, italic = false) =>
  sharp({
    text: {
      text: `<span foreground="${color}">${escape(words)}</span>`,
      font: `Newsreader 16pt 16pt ${italic ? "Italic " : ""}${size}`,
      fontfile: path.join(root, `scripts/fonts/newsreader${italic ? "-italic" : ""}.ttf`),
      width: 500,
      dpi: 72,
      rgba: true,
    },
  })
    .png()
    .toBuffer({ resolveWithObject: true });

async function title(words: string) {
  for (let size = 88; ; size -= 8) {
    const t = await text(words, size, "#20211c");
    if (size <= 48 || (t.info.width <= 500 && t.info.height <= 330)) return t;
  }
}

/** Writes a picture like public/og.png with another last name on it. */
export async function familyCard(surname: string, file: string) {
  let size = 90,
    name = await text(`The ${surname}`, size, "#20211c");
  // Taller than its own letters means it took two lines.
  while (name.info.height > size && size > 40) name = await text(`The ${surname}`, (size -= 4), "#20211c");
  const rest = await text("Family Tree", 90, "#20211c");
  await sharp(path.join(root, "public/og.png"))
    .composite([
      {
        input: { create: { width: 510, height: 200, channels: 3, background: "#f8f8f3" } },
        left: 70,
        top: 180,
      },
      { input: name.data, left: 86, top: 190 + Math.round((90 - size) * 0.75) },
      { input: rest.data, left: 88, top: 280 },
    ])
    .png()
    .toFile(file);
}
/** Writes dist/stories/<id>.jpg for every story. */
export async function storyCards({ chapters, artifacts }: Pick<Tree, "chapters" | "artifacts">) {
  const out = path.join(root, "dist/stories");
  fs.mkdirSync(out, { recursive: true });
  const fan = await sharp(path.join(root, "public/og.png"))
    .extract({ left: 590, top: 125, width: 560, height: 365 })
    .png()
    .toBuffer({ resolveWithObject: true });
  const artFiles = new Map(artifacts.map((a) => [a.id, a.file]));
  let next = 0;
  async function worker() {
    while (next < chapters.length) {
      const c = chapters[next++];
      const file = c.picture ? artFiles.get(c.picture) : undefined;
      const [heading, name, picture] = await Promise.all([
        text(`${c.family} · ${c.dates.replace("-", "–")}`, 28, "#39756a", true),
        title(c.title),
        file
          ? sharp(path.join(root, "public", file))
              .rotate()
              .resize(500, 510, { fit: "inside" })
              .png()
              .toBuffer({ resolveWithObject: true })
          : fan,
      ]);
      const top = Math.round((630 - heading.info.height - 32 - name.info.height) / 2);
      await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#f8f8f3" } })
        .composite([
          { input: heading.data, left: 76, top },
          { input: name.data, left: 76, top: top + heading.info.height + 32 },
          {
            input: picture.data,
            left: Math.round(870 - picture.info.width / 2),
            top: Math.round((630 - picture.info.height) / 2),
          },
        ])
        .jpeg({ quality: 86 })
        .toFile(path.join(out, `${c.id}.jpg`));
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(chapters.length, Math.min(8, os.availableParallelism())) }, worker),
  );
}
