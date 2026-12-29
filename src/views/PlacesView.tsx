import { zoomIdentity, type ZoomTransform } from "d3-zoom";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { draw, loadBasemap, proj, type Basemap, type Box } from "@/lib/basemap";
import { useTheme } from "@/lib/theme";
import { places, type Place } from "@/lib/tree";
import { useTree } from "@/lib/url-state";
import { clearOfPanel, cn, isPhone } from "@/lib/utils";
import { useZoom } from "@/lib/zoom";
import { Corner, HomeButton, ZoomBar } from "@/ui";

/** Where a name goes, from the middle of its dot. */
type Spot = [number, number];
interface Dot {
  p: Place;
  xy: [number, number];
}
interface Group {
  p: Place;
  xy: [number, number];
  all: Dot[];
  n: number;
  r: number;
  name: string;
  at?: Spot;
}
/** The whole world, without the empty ends of the Arctic and Antarctic. */
const WORLD: [[number, number], [number, number]] = [
  [-3300, -2700],
  [3300, 1700],
];
const stepOf = (k: number) => (k >= 150 ? 150 : 1.25 ** Math.round(Math.log(k) / Math.log(1.25)));

function paintPins(
  canvas: HTMLCanvasElement | null,
  map: Basemap | undefined,
  groups: Group[],
  pinRefs: Map<string, SVGGElement>,
  t: ZoomTransform,
  dark: boolean,
) {
  if (map && canvas) draw(canvas, map, t, dark);
  for (const g of groups) {
    const el = pinRefs.get(g.p.name);
    if (!el) continue;
    const [x, y] = t.apply(g.xy);
    el.setAttribute("transform", `translate(${x},${y})`);
  }
}

const Pins = memo(function Pins({
  groups,
  selected,
  onOpen,
  setPinRef,
}: {
  groups: Group[];
  selected?: string;
  onOpen: (g: Group) => void;
  setPinRef: (name: string, el: SVGGElement | null) => void;
}) {
  return groups.map((g) => {
    const { p, xy, all, n, r, name, at } = g;
    return (
      <g
        key={p.name}
        ref={(el) => setPinRef(p.name, el)}
        className="group cursor-pointer outline-0"
        transform={`translate(${xy[0]},${xy[1]})`}
        role="button"
        tabIndex={0}
        aria-label={
          all.length > 1
            ? `${p.name} and ${all.length - 1} more places, ${n} events. Zoom in`
            : `${p.name}, ${n} events`
        }
        onClick={() => onOpen(g)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          onOpen(g);
        }}
      >
        <circle r={Math.max(22, r)} className="fill-transparent" />
        <circle
          r={r}
          className={cn(
            "stroke-surface stroke-3 group-focus-visible:fill-map-dot-active group-active:fill-map-dot-active pointer-fine:group-hover:fill-map-dot-active",
            p.name === selected ? "fill-map-dot-active" : "fill-map-dot",
          )}
        />
        <text dy=".35em" textAnchor="middle" className="fill-map-dot-foreground text-xs font-medium">
          {n}
        </text>
        {at && (
          <text
            x={at[0]}
            y={at[1]}
            textAnchor="middle"
            paintOrder="stroke"
            className="fill-foreground stroke-map-land stroke-4 text-xs font-medium"
          >
            {name}
          </text>
        )}
      </g>
    );
  });
});

export function PlacesView({ selected, onSelect }: { selected?: string; onSelect: (name: string) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [map, setMap] = useState<Basemap>();
  useEffect(() => {
    let here = true;
    loadBasemap()
      .then((m) => here && setMap(m))
      .catch(() => {}); // the family's places still work without the map behind them
    return () => {
      here = false;
    };
  }, []);
  const { dark } = useTheme();
  const shown = useTree(() => places);
  const dots = useMemo<Dot[]>(
    () =>
      shown
        .map((p) => ({ p, xy: proj([p.lon, p.lat]) }))
        .toSorted((a, b) => b.p.items.length - a.p.items.length),
    [shown],
  );
  const homeFit = useMemo(() => {
    if (!dots.length) return undefined;
    const near = dots.filter((d) => d.p.lon < -30 && d.p.lat > 15),
      fit = near.length ? near : dots,
      xs = fit.map((d) => d.xy[0]),
      ys = fit.map((d) => d.xy[1]);
    return {
      fit,
      box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as Box,
    };
  }, [dots]);
  const [kStep, setKStep] = useState(1);
  const [lost, setLost] = useState(false);
  const tRef = useRef(zoomIdentity);
  const mapRef = useRef(map);
  const darkRef = useRef(dark);
  const pinRefs = useRef<Map<string, SVGGElement>>(new Map());
  const groupsRef = useRef<Group[]>([]);
  const homeFitRef = useRef(homeFit);
  const selectedRef = useRef(selected);
  const onSelectRef = useRef(onSelect);
  // Distances between map points depend only on zoom, never pan, so cluster and place labels only on zoom steps.
  const groups = useMemo(() => {
    const out: Group[] = [];
    for (const d of dots) {
      const [dx, dy] = d.xy,
        g =
          kStep < 150 &&
          d.p.name !== selected &&
          out.find((o) => o.p.name !== selected && Math.hypot(o.xy[0] - dx, o.xy[1] - dy) * kStep < 40);
      if (g) g.all.push(d);
      else out.push({ p: d.p, xy: d.xy, all: [d], n: 0, r: 0, name: "" });
    }
    out.sort((a, b) => +(a.p.name === selected) - +(b.p.name === selected)); // the chosen place is drawn on top
    for (const g of out) {
      g.n = g.all.reduce((c, d) => c + d.p.items.length, 0);
      g.r = 11 + Math.min(12, Math.sqrt(g.n) * 1.5);
      g.name = g.p.name.split(",")[0] + (g.all.length > 1 ? ` +${g.all.length - 1}` : "");
    }
    const taken = out.map(({ xy: [x, y], r }): Box => {
      const [sx, sy] = [x * kStep, y * kStep];
      return [sx - r, sy - r, sx + r, sy + r];
    });
    // Under its dot, or over or beside it when something is in the way. The chosen place gets its name first.
    for (const g of out.toSorted((a, b) => +(b.p.name === selected) - +(a.p.name === selected))) {
      const [sx, sy] = [g.xy[0] * kStep, g.xy[1] * kStep],
        half = g.name.length * 3.5 + 3,
        boxAt = ([dx, dy]: Spot): Box => [sx + dx - half, sy + dy - 11, sx + dx + half, sy + dy + 4],
        spots: Spot[] = [
          ...(g.p.name === selected && isPhone()
            ? ([
                [0, -g.r - 7],
                [0, g.r + 15],
              ] as Spot[])
            : ([
                [0, g.r + 15],
                [0, -g.r - 7],
              ] as Spot[])),
          [g.r + half + 2, 4],
          [-g.r - half - 2, 4],
        ];
      g.at = spots.find((spot) => {
        const [x0, y0, x1, y1] = boxAt(spot);
        return !taken.some((o) => x0 < o[2] && x1 > o[0] && y0 < o[3] && y1 > o[1]);
      });
      if (g.p.name === selected) g.at ??= spots[0];
      if (g.at) taken.push(boxAt(g.at));
    }
    return out;
  }, [dots, selected, kStep]);
  useLayoutEffect(() => {
    mapRef.current = map;
    darkRef.current = dark;
    groupsRef.current = groups;
    homeFitRef.current = homeFit;
    selectedRef.current = selected;
    onSelectRef.current = onSelect;
  });
  const onZoom = useCallback((next: ZoomTransform) => {
    tRef.current = next;
    paintPins(canvas.current, mapRef.current, groupsRef.current, pinRefs.current, next, darkRef.current);
    const nextStep = stepOf(next.k);
    setKStep((prev) => (prev === nextStep ? prev : nextStep));
    const svg = ref.current,
      fit = homeFitRef.current?.fit;
    if (svg && fit?.length) {
      const w = svg.clientWidth,
        h = svg.clientHeight;
      const nextLost =
        w > 0 &&
        h > 0 &&
        !fit.some((d) => {
          const [x, y] = next.apply(d.xy);
          return x >= 0 && x <= w && y >= 0 && y <= h;
        });
      setLost((prev) => (prev === nextLost ? prev : nextLost));
    }
  }, []);
  const home = () => {
    const w = ref.current!.clientWidth,
      h = ref.current!.clientHeight;
    if (!homeFit) return zoomIdentity.translate(w / 2, h / 2).scale(0.2);
    const [x0, y0, x1, y1] = homeFit.box;
    const k = Math.min(60, (w * 0.8) / Math.max(x1 - x0, 1), (h * 0.45) / Math.max(y1 - y0, 1));
    return zoomIdentity.translate(w / 2 - ((x0 + x1) / 2) * k, h / 2 - ((y0 + y1) / 2) * k).scale(k);
  };
  const { go, by, reset, rehome, untouched } = useZoom(ref, "Places", home, [0.2, 200], WORLD, undefined, {
    direct: true,
    onZoom,
  });
  const drawn = useRef(dots);
  useEffect(() => {
    if (drawn.current === dots) return;
    drawn.current = dots;
    if (untouched()) rehome(); // someone else's tree: go to their places, unless the map was moved
  }, [dots, rehome, untouched]);
  useEffect(() => {
    // bring a chosen place out from under the panel
    const d = dots.find((x) => x.p.name === selected),
      w = ref.current!.clientWidth,
      h = ref.current!.clientHeight;
    if (!d) return;
    const k = Math.max(tRef.current.k, 40),
      [x, y] = clearOfPanel(w, h);
    go(zoomIdentity.translate(x - d.xy[0] * k, y - d.xy[1] * k).scale(k));
  }, [selected, dots, go]);
  useLayoutEffect(() => {
    paintPins(canvas.current, map, groups, pinRefs.current, tRef.current, dark);
  }, [map, dark, groups]);
  useEffect(() => {
    if (!map) return;
    return map.onReady(() =>
      paintPins(canvas.current, map, groupsRef.current, pinRefs.current, tRef.current, darkRef.current),
    );
  }, [map]);
  const setPinRef = useCallback((name: string, el: SVGGElement | null) => {
    if (el) pinRefs.current.set(name, el);
    else pinRefs.current.delete(name);
  }, []);
  const open = useCallback(
    (g: Group) => {
      if (g.all.length === 1) return onSelectRef.current(g.p.name);
      const xs = g.all.map((d) => d.xy[0]),
        ys = g.all.map((d) => d.xy[1]),
        x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys),
        w = ref.current!.clientWidth,
        h = ref.current!.clientHeight;
      const k = Math.min(
          150,
          Math.max(
            tRef.current.k * 2,
            Math.min((w * 0.6) / Math.max(x1 - x0, 0.01), (h * 0.5) / Math.max(y1 - y0, 0.01)),
          ),
        ),
        [cx, cy] = selectedRef.current ? clearOfPanel(w, h) : [w / 2, h / 2];
      go(zoomIdentity.translate(cx - ((x0 + x1) / 2) * k, cy - ((y0 + y1) / 2) * k).scale(k));
    },
    [go],
  );
  return (
    <>
      <canvas ref={canvas} className="absolute inset-0 size-full bg-map-sea" aria-hidden="true" />
      <svg
        ref={ref}
        className="absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing"
        role="group"
        aria-label="Map of places in the family's history"
      >
        <Pins groups={groups} selected={selected} onOpen={open} setPinRef={setPinRef} />
      </svg>
      <div className="pointer-events-none absolute bottom-3 left-1/2 hidden -translate-x-1/2 text-[10px] text-foreground-secondary lg:block phone:bottom-[60px] phone:block short:hidden">
        Natural Earth
      </div>
      <Corner>
        <HomeButton n="pin" label="Back to places" lost={lost} onClick={reset} />
        <ZoomBar by={by} />
      </Corner>
    </>
  );
}
