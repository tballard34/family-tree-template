import type { ZoomTransform } from "d3-zoom";
import { feature, merge, mesh } from "topojson-client";

import url from "@/assets/map.json?url";
import { fetchJson } from "@/lib/later";
import type { MapData } from "@/types";

const RAD = Math.PI / 180;
const MAX_LAT = 85.05112878;
export function proj([lon, lat]: [number, number]): [number, number] {
  const phi = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * RAD;
  return [lon * RAD * 1000, -Math.log(Math.tan(Math.PI / 4 + phi / 2)) * 1000];
}

export type Box = [x0: number, y0: number, x1: number, y1: number];
interface Piece {
  path: Path2D;
  box: Box;
}
function grow(box: Box, x: number, y: number) {
  if (x < box[0]) box[0] = x;
  if (y < box[1]) box[1] = y;
  if (x > box[2]) box[2] = x;
  if (y > box[3]) box[3] = y;
}
/** Skips points closer together than `gap` (via squared distance `gap2`), keeping polygon closures and line endpoints seamless. */
function traceSeq(path: Path2D, box: Box, coords: GeoJSON.Position[], gap2: number, close: boolean) {
  if (!coords.length) return;
  let [x0, y0] = proj([coords[0][0], coords[0][1]]);
  path.moveTo(x0, y0);
  grow(box, x0, y0);
  const last = coords.length - 1;
  for (let i = 1; i <= last; i++) {
    const [x, y] = proj([coords[i][0], coords[i][1]]);
    if ((close || i < last) && gap2 && (x - x0) * (x - x0) + (y - y0) * (y - y0) < gap2) continue;
    path.lineTo(x, y);
    x0 = x;
    y0 = y;
    grow(box, x, y);
  }
  if (close) path.closePath();
}
function tracePolygon(rings: GeoJSON.Position[][], gap2: number): Piece {
  const path = new Path2D(),
    box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const ring of rings) traceSeq(path, box, ring, gap2, true);
  return { path, box };
}
function traceLine(coords: GeoJSON.Position[], gap2: number): Piece {
  const path = new Path2D(),
    box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  traceSeq(path, box, coords, gap2, false);
  return { path, box };
}
/** Splits lines into short lengths so only the ones on screen are drawn. */
function chunkLines(all: GeoJSON.Position[][]): GeoJSON.Position[][] {
  const out: GeoJSON.Position[][] = [];
  for (const line of all) {
    for (let i = 0; i < line.length - 1; i += 150) out.push(line.slice(i, i + 151));
  }
  return out;
}
const polygonsOf = (g: GeoJSON.Geometry) =>
  g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
const linesOf = (g: GeoJSON.Geometry) =>
  g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];

/** Each amount of detail: the zoom it is good up to, and the gap that hides at that zoom. */
const DETAIL = [
  { upTo: 1.5, gap: 3 },
  { upTo: Infinity, gap: 0 },
];

interface Shapes {
  land: Piece[];
  coast: Piece[];
  states: Piece[];
  borders: Piece[];
  lakes: Piece[];
  rivers: Piece[];
}

const schedule = (fn: (deadline?: IdleDeadline) => void) => {
  if (typeof requestIdleCallback === "function") requestIdleCallback(fn);
  else setTimeout(() => fn(), 16);
};
const countryOf = (g: unknown) => (g as { properties: { country: string } }).properties.country;
const sameCountry = (a: unknown, b: unknown) => countryOf(a) === countryOf(b);
function prepare({ regions, water }: MapData) {
  const all = regions.objects.regions,
    land = polygonsOf(merge(regions, all.geometries as never)),
    coast = chunkLines(mesh(regions, all, (a, b) => a === b).coordinates),
    states = chunkLines(mesh(regions, all, (a, b) => a !== b && sameCountry(a, b)).coordinates),
    borders = chunkLines(mesh(regions, all, (a, b) => !sameCountry(a, b)).coordinates),
    lakes = feature(water, water.objects.lakes).features.flatMap((f) => polygonsOf(f.geometry)),
    rivers = chunkLines(feature(water, water.objects.rivers).features.flatMap((f) => linesOf(f.geometry)));
  const made = new Map<number, Shapes>();
  const gap2 = 3 * 3;
  made.set(3, {
    land: land.map((rings) => tracePolygon(rings, gap2)),
    coast: coast.map((coords) => traceLine(coords, gap2)),
    states: states.map((coords) => traceLine(coords, gap2)),
    borders: borders.map((coords) => traceLine(coords, gap2)),
    lakes: lakes.map((rings) => tracePolygon(rings, gap2)),
    rivers: rivers.map((coords) => traceLine(coords, gap2)),
  });

  const full: Shapes = { land: [], coast: [], states: [], borders: [], lakes: [], rivers: [] };
  const jobs: Array<
    | { target: Piece[]; items: GeoJSON.Position[][][]; area: true }
    | { target: Piece[]; items: GeoJSON.Position[][]; area: false }
  > = [
    { target: full.land, items: land, area: true },
    { target: full.coast, items: coast, area: false },
    { target: full.states, items: states, area: false },
    { target: full.borders, items: borders, area: false },
    { target: full.lakes, items: lakes, area: true },
    { target: full.rivers, items: rivers, area: false },
  ];
  const listeners = new Set<() => void>();
  let jobIdx = 0,
    itemIdx = 0;
  const step = (deadline?: IdleDeadline) => {
    const t0 = performance.now();
    while (jobIdx < jobs.length) {
      const job = jobs[jobIdx];
      while (itemIdx < job.items.length) {
        job.target.push(job.area ? tracePolygon(job.items[itemIdx], 0) : traceLine(job.items[itemIdx], 0));
        itemIdx++;
        if (performance.now() - t0 >= 4 || (deadline && deadline.timeRemaining() <= 1)) {
          schedule(step);
          return;
        }
      }
      jobIdx++;
      itemIdx = 0;
    }
    made.set(0, full);
    for (const cb of listeners) cb();
    listeners.clear();
  };
  schedule(step);

  /** The shapes for zoom `k`, falling back to coarse detail while full detail builds. */
  const shapesAt = (k: number) => made.get(DETAIL.find((d) => k <= d.upTo)!.gap) ?? made.get(3)!;
  const onReady = (cb: () => void) => {
    if (made.has(0)) return () => {};
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  };
  return { shapesAt, onReady };
}
export type Basemap = ReturnType<typeof prepare>;
let ready: Promise<Basemap> | undefined;
export const loadBasemap = () => (ready ??= fetchJson<MapData>(url).then(prepare));

const LOOKS = ["--map-sea", "--map-land", "--map-river", "--map-line", "--map-line-strong"] as const;
type Palette = Record<(typeof LOOKS)[number], string>;
const palettes = new Map<boolean, Palette>();
/** The colors from index.css, read once for light and once for dark. */
function palette(dark: boolean) {
  let colors = palettes.get(dark);
  if (!colors) {
    const css = getComputedStyle(document.documentElement);
    colors = Object.fromEntries(LOOKS.map((name) => [name, css.getPropertyValue(name)])) as Palette;
    palettes.set(dark, colors);
  }
  return colors;
}
export function draw(canvas: HTMLCanvasElement, map: Basemap, t: ZoomTransform, dark: boolean) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio, 2),
    colors = palette(dark);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const c = canvas.getContext("2d")!,
    { land, coast, states, borders, lakes, rivers } = map.shapesAt(t.k),
    [x0, y0] = t.invert([0, 0]),
    [x1, y1] = t.invert([w, h]);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  c.save();
  c.translate(t.x, t.y);
  c.scale(t.k, t.k);
  c.lineJoin = "round";
  const inView = (box: Box) => box[0] < x1 && box[2] > x0 && box[1] < y1 && box[3] > y0;
  const fill = (all: Piece[], look: keyof Palette) => {
    c.fillStyle = colors[look];
    for (const { path, box } of all) if (inView(box)) c.fill(path);
  };
  const line = (all: Piece[], look: keyof Palette, px: number) => {
    c.strokeStyle = colors[look];
    c.lineWidth = px / t.k;
    for (const { path, box } of all) if (inView(box)) c.stroke(path);
  };
  fill(land, "--map-land");
  if (t.k > 1.2) line(rivers, "--map-river", Math.min(1.6, 0.8 + t.k / 40));
  line(states, "--map-line", 1);
  line(borders, "--map-line-strong", 1.25);
  line(coast, "--map-line-strong", 1);
  c.fillStyle = colors["--map-sea"];
  c.strokeStyle = colors["--map-line-strong"];
  c.lineWidth = 0.75 / t.k;
  for (const { path, box } of lakes) {
    if (!inView(box)) continue;
    c.fill(path);
    c.stroke(path);
  }
  c.restore();
}
