import { zoomIdentity, type ZoomTransform } from "d3-zoom";
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from "react";

import {
  callName,
  eachTree,
  generations,
  initials,
  root,
  sideDepth,
  sides,
  slots,
  years,
  type Slot,
} from "@/lib/fan";
import { clearOfPanel, cn, isPhone } from "@/lib/utils";
import { useZoom } from "@/lib/zoom";
import { Corner, HomeButton, pillLabel, ZoomBar } from "@/ui";

const R0 = 74,
  RING = 112,
  rad = Math.PI / 180;
const FAN = ["fill-fan-1", "fill-fan-2", "fill-fan-3", "fill-fan-4"]; // one per grandparent
const color = (s: Slot) => (s.side < 0 ? ["fill-fan-father", "fill-fan-mother"][s.index] : FAN[s.side]);
const inner = (g: number) => R0 + (g - 1) * RING;
const half = (s: Slot) => inner(s.gen) + RING / 2;
const at = (r: number, a: number) => [r * Math.sin(a * rad), -r * Math.cos(a * rad)];
const middle = (s: Slot) => at(half(s), (s.a0 + s.a1) / 2) as [number, number];
function wedge(s: Slot) {
  const r0 = inner(s.gen),
    r1 = r0 + RING,
    big = s.a1 - s.a0 > 180 ? 1 : 0;
  const [ax, ay] = at(r0, s.a0),
    [bx, by] = at(r1, s.a0),
    [cx, cy] = at(r1, s.a1),
    [dx, dy] = at(r0, s.a1);
  return `M${ax},${ay}L${bx},${by}A${r1},${r1} 0 ${big} 1 ${cx},${cy}L${dx},${dy}A${r0},${r0} 0 ${big} 0 ${ax},${ay}Z`;
}
function place(s: Slot) {
  const a = (s.a0 + s.a1) / 2,
    r = half(s),
    [x, y] = at(r, a),
    arc = (s.a1 - s.a0) * rad * r;
  const wide = arc > 105; // room to write along the ring; otherwise write outward
  const turn = wide ? (Math.abs(a) > 95 ? a + 180 : a) : a < 0 ? a + 90 : a - 90;
  return {
    x,
    y,
    turn,
    size: Math.min(17, wide ? arc / 9 : arc / 2.6),
    room: wide ? arc : RING,
  };
}
const SLOT_BASE =
  "stroke-background stroke-[1.5] pointer-fine:group-hover:opacity-85 group-focus-visible:opacity-85 group-active:stroke-foreground";
const SLOT_EMPTY =
  "fill-raised/35 stroke-border-strong stroke-1 [stroke-dasharray:4_4] pointer-fine:group-hover:fill-raised group-focus-visible:fill-raised group-active:stroke-foreground dark:fill-raised/20";
const draw = () =>
  slots
    .filter((s) => s.gen)
    .map((s) => {
      const p = s.person,
        l = place(s),
        name = p?.name ?? s.maybe!,
        span = p ? years(p) : "Maybe",
        g = s.gen > sideDepth ? sides[s.side >> (2 - sideDepth)] : undefined;
      return {
        s,
        key: `${s.gen}-${s.index}`,
        d: wedge(s),
        l,
        label: p ? [p.name, span].filter(Boolean).join(", ") : `Maybe ${name}`,
        tipText: !p
          ? `Maybe ${name}`
          : [[p.name, span].filter(Boolean).join(", "), g && `${callName(g)}’s side`]
              .filter(Boolean)
              .join(" · "),
        name,
        span,
        size: Math.min(l.size, (l.room - 12) / (name.length * 0.47)),
        pathClass: p ? `${SLOT_BASE} ${color(s)}` : SLOT_EMPTY,
        opacity: p && s.gen > 1 ? { fillOpacity: Math.max(0.38, 1 - (s.gen - 2) * 0.05) } : undefined,
      };
    });
let rendered: ReturnType<typeof draw>;
eachTree(() => {
  rendered = draw();
});
/** Every slot of the fan. Drawn again only when a zoom step makes other names readable, never while dragging. */
const Slots = memo(function Slots({
  rendered,
  k,
  act,
  onTip,
  onHideTip,
}: {
  rendered: ReturnType<typeof draw>;
  k: number;
  act: (s: Slot) => void;
  onTip: (x: number, y: number, text: string) => void;
  onHideTip: () => void;
}) {
  const itemAt = (target: EventTarget | null) => {
    const g = (target as Element | null)?.closest<SVGGElement>("g[data-i]");
    return g ? rendered[Number(g.dataset.i)] : undefined;
  };
  return (
    <g
      onClick={(e) => {
        const item = itemAt(e.target);
        if (item) act(item.s);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const item = itemAt(e.target);
        if (!item) return;
        e.preventDefault();
        act(item.s);
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || e.buttons) return;
        const item = itemAt(e.target);
        if (item) onTip(e.clientX, e.clientY, item.tipText);
        else onHideTip();
      }}
      onPointerLeave={onHideTip}
    >
      {rendered.map(({ s, key, d, l, label, name, span, size, pathClass, opacity }, i) => {
        const shown = size * k > 4.5;
        return (
          <g
            key={key}
            data-i={i}
            className="group cursor-pointer outline-0"
            style={opacity}
            role="button"
            tabIndex={0}
            aria-label={label}
          >
            <path d={d} className={pathClass} />
            {shown && (
              <text
                transform={`translate(${l.x},${l.y}) rotate(${l.turn})`}
                fontSize={size}
                textAnchor="middle"
                className={cn(
                  "pointer-events-none fill-foreground font-serif [fill-opacity:1]",
                  s.maybe && "italic",
                )}
              >
                <tspan x="0" dy="-.1em">
                  {name}
                </tspan>
                <tspan x="0" dy="1.35em" className="fill-foreground/70 text-[0.72em]">
                  {span}
                </tspan>
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
});
const Highlights = memo(function Highlights({
  rendered,
  selected,
  maybe,
}: {
  rendered: ReturnType<typeof draw>;
  selected?: string;
  maybe?: string;
}) {
  if (!selected && !maybe) return null;
  return (
    <>
      {rendered
        .filter(({ s }) => (s.person ? s.person.id === selected : s.childId === maybe))
        .map(({ key, d }) => (
          <path
            key={`on${key}`}
            className="pointer-events-none fill-none stroke-foreground stroke-[1.5]"
            vectorEffect="non-scaling-stroke"
            d={d}
          />
        ))}
    </>
  );
});
/** The left, right, top and bottom edges of some places. */
function bounds(list: Slot[]) {
  const pts = list.flatMap((s) =>
      s.gen ? [s.a0, (s.a0 + s.a1) / 2, s.a1].map((a) => at(inner(s.gen) + RING, a)) : [[0, R0]],
    ),
    xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
}
export function TreeView({
  selected,
  onSelect,
  maybe,
  onMaybe,
  focus,
  panel,
}: {
  selected?: string;
  onSelect: (id: string) => void;
  /** The child whose maybe parents are open in the panel. */
  maybe?: string;
  onMaybe?: (childId: string) => void;
  focus: { id: string; n: number } | null;
  /** Whether a panel is open over part of the tree. */
  panel?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const stageRef = useRef<SVGGElement>(null);
  const tRef = useRef(zoomIdentity);
  const tipRef = useRef<HTMLDivElement>(null);
  const tipShown = useRef(false);
  const pctRef = useRef<HTMLSpanElement>(null);
  const lastPct = useRef(100);
  const [kStep, setKStep] = useState(1);
  const [lost, setLost] = useState(false);
  const coarse = useRef({ kStep: 1, lost: false });
  const showTip = useCallback((x: number, y: number, text: string) => {
    const el = tipRef.current;
    if (!el) return;
    el.style.transform = `translate3d(${x}px,${y}px,0)`;
    if (el.textContent !== text) el.textContent = text;
    if (!tipShown.current) {
      tipShown.current = true;
      el.classList.remove("hidden");
    }
  }, []);
  const hideTip = useCallback(() => {
    if (!tipShown.current) return;
    tipShown.current = false;
    tipRef.current?.classList.add("hidden");
  }, []);
  const onZoom = useCallback(
    (next: ZoomTransform) => {
      tRef.current = next;
      stageRef.current?.setAttribute("transform", next.toString());
      hideTip();
      const nextKStep = 1.25 ** Math.round(Math.log(next.k) / Math.log(1.25)),
        nextPct = Math.round(next.k * 100),
        nextLost = next.x < 0 || next.x > innerWidth || next.y < 0 || next.y > innerHeight;
      if (nextKStep !== coarse.current.kStep) {
        coarse.current.kStep = nextKStep;
        setKStep(nextKStep);
      }
      if (nextPct !== lastPct.current) {
        lastPct.current = nextPct;
        if (pctRef.current) pctRef.current.textContent = `${nextPct}%`;
      }
      if (nextLost !== coarse.current.lost) {
        coarse.current.lost = nextLost;
        setLost(nextLost);
      }
    },
    [hideTip],
  );
  const home = () => {
    const w = ref.current!.clientWidth,
      h = ref.current!.clientHeight;
    const [x0, x1, y0, y1] = bounds(slots),
      k = Math.min((w - 80) / (x1 - x0), (h - 170) / (y1 - y0));
    // Phones and tablets open on the closest generations, since the whole fan is too small to read. Drag for the rest.
    // Whoever it starts from is in the middle, with the bottom edge of the fan just above the zoom buttons.
    if (isPhone()) return zoomIdentity.translate(w / 2, h - 120 - w * 0.15).scale(w / 710);
    if (k < 0.2)
      return zoomIdentity
        .translate(w / 2, h * 0.72)
        .scale(Math.min(w / 960, (h * 0.72) / (inner(4) + RING / 2)));
    return zoomIdentity.translate(w / 2 - ((x0 + x1) / 2) * k, h / 2 - ((y0 + y1) / 2) * k).scale(k);
  };
  const { go, by, reset, rehome } = useZoom(
    ref,
    `Ancestors ${root.id}`,
    home,
    [0.05, 12],
    undefined,
    undefined,
    {
      direct: true,
      onZoom,
    },
  );
  useLayoutEffect(() => {
    if (pctRef.current) pctRef.current.textContent = `${lastPct.current}%`;
  }, []);
  const drawn = useRef({ root, slots });
  useLayoutEffect(() => {
    const was = drawn.current;
    drawn.current = { root, slots };
    if (was.root === root) return;
    // Someone else's tree: they glide from their place in the last one to the middle, or back out to their place.
    const prevT = tRef.current,
      old = was.slots.find((s) => s.person === root),
      now = slots.find((s) => s.person === was.root),
      [x, y] = prevT.apply(old ? middle(old) : [0, 0]),
      [dx, dy] = !old && now ? middle(now) : [0, 0],
      k = prevT.k;
    rehome(zoomIdentity.translate(x - dx * k, y - dy * k).scale(k));
  });
  const now = useRef({ slots, onSelect, maybe, onMaybe, panel });
  useLayoutEffect(() => {
    now.current = { slots, onSelect, maybe, onMaybe, panel };
  });
  useEffect(() => {
    const s =
      focus &&
      now.current.slots.find((x) =>
        focus.id === now.current.maybe ? x.maybe && x.childId === focus.id : x.person?.id === focus.id,
      );
    if (!s || !ref.current) return;
    const [x, y] = s.gen ? middle(s) : [0, 0],
      w = ref.current.clientWidth,
      h = ref.current.clientHeight;
    const k = Math.min(6, s.gen > 4 ? 90 / Math.max(8, (s.a1 - s.a0) * rad * inner(s.gen)) : 1.2),
      [cx, cy] = now.current.panel ? clearOfPanel(w, h) : [w / 2, h / 2];
    go(zoomIdentity.translate(cx - x * k, cy - y * k).scale(k));
  }, [focus, go]);
  const act = useCallback(
    (s: Slot) => (s.person ? now.current.onSelect(s.person.id) : now.current.onMaybe?.(s.childId!)),
    [],
  );
  const deferredK = useDeferredValue(kStep);
  return (
    <>
      <svg
        ref={ref}
        className="absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing"
        role="group"
        aria-label={`Fan chart of ${generations} generations`}
        onPointerDown={hideTip}
      >
        <g ref={stageRef}>
          <Slots rendered={rendered} k={deferredK} act={act} onTip={showTip} onHideTip={hideTip} />
          <Highlights rendered={rendered} selected={selected} maybe={maybe} />
          <g
            className="group cursor-pointer outline-0"
            role="button"
            tabIndex={0}
            aria-label={root.name}
            onClick={() => onSelect(root.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(root.id);
              }
            }}
          >
            <circle
              r={R0 - 8}
              vectorEffect={root.id === selected ? "non-scaling-stroke" : undefined}
              className={cn(
                "fill-surface group-focus-visible:stroke-foreground group-active:stroke-foreground pointer-fine:group-hover:stroke-foreground",
                root.id === selected ? "stroke-foreground stroke-[1.5]" : "stroke-border",
              )}
            />
            <text
              fontSize="26"
              dy="-.05em"
              textAnchor="middle"
              className="pointer-events-none fill-foreground font-serif italic"
            >
              {initials(root)}
            </text>
            <text
              fontSize="12"
              dy="1.7em"
              textAnchor="middle"
              className="pointer-events-none fill-foreground font-serif"
            >
              {root.given} {root.surname}
            </text>
          </g>
        </g>
      </svg>
      <div
        ref={tipRef}
        className="pointer-events-none fixed top-0 left-0 z-5 hidden -translate-x-1/2 -translate-y-11 rounded-[9px] bg-primary px-[11px] py-[5px] text-[13px] whitespace-nowrap text-primary-foreground"
      />
      <Corner>
        <div className={cn(pillLabel, "max-lg:hidden")}>{generations} generations</div>
        <HomeButton label={`Back to ${callName(root)}`} lost={lost} onClick={reset} />
        <ZoomBar pctRef={pctRef} by={by} />
      </Corner>
    </>
  );
}
