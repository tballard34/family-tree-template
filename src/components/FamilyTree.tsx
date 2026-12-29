import { zoomIdentity, zoomTransform, type ZoomTransform } from "d3-zoom";
import {
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref,
} from "react";

import {
  busOver,
  CELL,
  said,
  layout,
  LINE,
  type Cell,
  type Fold,
  type Layout,
  type Line,
} from "@/lib/family-layout";
import { callName, root } from "@/lib/fan";
import { siblings } from "@/lib/households";
import { kin } from "@/lib/kin";
import { leave, leftAt } from "@/lib/left-at";
import { target } from "@/lib/reach";
import { useTree } from "@/lib/url-state";
import { clearOfPanel, cn, isPhone } from "@/lib/utils";
import { useZoom } from "@/lib/zoom";
import type { Person } from "@/types";
import { Corner, HomeButton, ZoomBar } from "@/ui";

// Brothers and sisters, first cousins and second cousins each have a color, so a kind can be picked out at a glance.
const KIND = ["text-accent", "text-cousin-1", "text-cousin-2", "text-cousin-3", "text-cousin-4"];
const EDGE = ["border-accent", "border-cousin-1", "border-cousin-2", "border-cousin-3", "border-cousin-4"];

interface Shared {
  selected?: string;
  onPerson: (id: string) => void;
  /** Opens or closes the people folded up under someone. */
  onFold: (key: string) => void;
}
function Name({
  p,
  selected,
  onPerson,
  className,
  before,
  textSize = "text-[16px]/[22px]",
  interactive = true,
}: Omit<Shared, "onFold"> & {
  p: Person;
  className?: string;
  before?: string;
  textSize?: string;
  interactive?: boolean;
}) {
  return (
    <button
      data-person={p.id}
      aria-current={p.id === selected}
      aria-label={p.name}
      className={cn(
        "max-w-full truncate rounded-md px-1 text-center font-medium aria-[current=true]:bg-accent aria-[current=true]:text-background",
        textSize,
        interactive && "hover:bg-muted hover:text-foreground active:bg-muted",
        className,
      )}
      onClick={() => onPerson(p.id)}
    >
      {before} {said(p)}
    </button>
  );
}
function Lines({ lines, small, onFold, ...shared }: Shared & { lines: Line[]; small?: boolean }) {
  return lines.map(({ person: p, deep, more, open }) => (
    <span key={p.id} className="flex h-[22px] max-w-full items-center">
      <Name
        p={p}
        before={deep ? "↳" : undefined}
        textSize={small || deep > 0 ? "text-[12.5px]/[22px] tracking-tight" : undefined}
        className={cn("min-w-0", deep > 0 && "text-foreground-secondary")}
        {...shared}
      />
      {more > 0 && (
        <button
          className="relative shrink-0 rounded-full bg-muted px-1.5 text-[11.5px]/[16px] tabular-nums after:absolute after:-inset-x-1 after:-inset-y-1.5 hover:bg-border active:bg-border"
          aria-expanded={open}
          aria-label={`${more} who come down from ${p.name}`}
          onClick={() => onFold(p.id)}
        >
          {open ? "–" : `+${more}`}
        </button>
      )}
    </span>
  ));
}
/** Brothers and sisters who have no box of their own, opened with a tap. */
function Folds({ folds, names = false, ...shared }: Shared & { folds?: Fold[]; names?: boolean }) {
  return folds?.map((f, i) => (
    <span key={f.of.id} className={cn("flex max-w-full flex-col items-center", !i && "mt-1")}>
      <button
        className="h-[23px] max-w-full truncate rounded-full px-2 text-[12.5px]/[21px] text-foreground-secondary hover:bg-muted active:bg-muted"
        aria-expanded={f.open}
        aria-label={`${callName(f.of)}’s brothers, sisters and their families`}
        onClick={() => shared.onFold(`+${f.of.id}`)}
      >
        {names ? `${callName(f.of)}’s family` : "Family"} {f.open ? "–" : `+${f.count}`}
      </button>
      <Lines lines={f.lines} small {...shared} />
    </span>
  ));
}
const Place = memo(function Place({ c, onFold, ...shared }: Shared & { c: Cell }) {
  const [p] = c.people,
    what = c.what && (
      <span
        className={cn("truncate text-[12.5px]/[16px]", KIND[c.cousin ?? -1] ?? "text-foreground-secondary")}
      >
        {c.what}
      </span>
    );
  return (
    <div
      className={cn(
        "absolute flex flex-col items-center rounded-xl px-1 text-center shadow-pill",
        c.ours ? "border-2" : "border",
        p === root ? "border-primary" : c.ours ? "border-foreground/70" : EDGE[c.cousin ?? -1],
        p === root ? "bg-primary text-primary-foreground" : "bg-surface",
        c.lines ? "pt-1" : c.folds?.length ? "pt-1.5" : "justify-center",
      )}
      style={{ left: c.x - c.w / 2, top: c.y, width: c.w, height: c.h }}
    >
      {c.lines ? (
        <>
          {what}
          <Lines lines={c.lines} onFold={onFold} {...shared} />
        </>
      ) : (
        <>
          {c.people.map((q) => (
            <Name
              key={q.id}
              p={q}
              interactive={q !== root}
              className={cn(
                // A tap anywhere in the box opens them, unless something else in it can be tapped.
                c.people.length === 1 &&
                  !c.partners?.length &&
                  !c.folds?.length &&
                  "after:absolute after:inset-0",
              )}
              {...shared}
            />
          ))}
          {!!c.partners?.length && (
            <span className="flex w-full divide-x divide-border-strong">
              {c.partners.map((q) => (
                <span key={q.id} className="flex min-w-0 flex-1 justify-center">
                  <Name
                    p={q}
                    before="&"
                    className={cn(p !== root && "text-foreground-secondary")}
                    {...shared}
                  />
                </span>
              ))}
            </span>
          )}
          {what}
          <Folds folds={c.folds} names={c.people.length > 1} onFold={onFold} {...shared} />
        </>
      )}
    </div>
  );
});
/** The lines between boxes, rebuilt only when the layout or selected person changes. */
const TreeLines = memo(function TreeLines({ map, selected }: { map: Layout; selected?: string }) {
  const rowY = new Map(map.rows.map((r) => [r.row, r.y])),
    k = selected ? kin.get(target(selected)) : undefined,
    // Someone folded up in their brother or sister's box: the line stops at that box, not at their parents.
    folded = selected
      ? map.cells.find((c) => c.folds?.some((f) => f.lines.some((l) => l.person.id === selected)))
      : undefined,
    end = k && folded ? k.up.findIndex((p) => folded.people.includes(p)) + 1 : 0,
    // From the start of the tree up to the ancestor they share, and down to whoever is open. Otherwise our own line.
    lit = k && new Set((end ? k.up.slice(0, end) : [...k.up, ...k.down]).map((p) => p.id)),
    isLit = (c: Cell) => (lit ? c.people.some((p) => lit.has(p.id)) : c.ours);
  let quiet = "",
    bold = "";
  for (const f of map.families) {
    const from = rowY.get(f.row)! + f.from,
      across = f.joined ? `M${f.x - 8},${from}h16` : "";
    quiet += across;
    if (!lit) bold += across;
    for (const { cell, dx } of f.kids) {
      const to = cell.y,
        x = cell.x + dx,
        // Nearly under them: straight down, not with a kink.
        path = `M${f.x},${from}V${to - busOver(f.lane)}H${Math.abs(x - f.x) < 14 ? f.x : x}V${to}`;
      quiet += path;
      if (isLit(cell) && (!lit || f.parents.some((p) => lit.has(p.id)))) bold += across + path;
    }
  }
  return (
    <svg
      className="pointer-events-none absolute inset-0 overflow-visible fill-none"
      width={map.width}
      height={map.height}
      aria-hidden="true"
    >
      <path d={quiet} className="stroke-border-strong stroke-2" />
      <path
        d={bold}
        className={lit ? "stroke-accent stroke-5" : "stroke-foreground/70 stroke-3"}
        strokeLinejoin="round"
      />
    </svg>
  );
});
/** The boxes and row labels on screen, culled against a quantized viewport box. */
const VisibleNodes = memo(function VisibleNodes({
  map,
  minX,
  maxX,
  minY,
  maxY,
  ...shared
}: Shared & { map: Layout; minX: number; maxX: number; minY: number; maxY: number }) {
  const sees = (x: number, w: number, y: number, h: number) =>
    x + w > minX && x - w < maxX && y + h > minY && y < maxY;
  return (
    <>
      {map.families.map(
        ({ label, x, parents, kids }) =>
          label &&
          sees(x, 160, label.y, 16) && (
            <span
              key={`${parents.map((p) => p.id).join()}-${kids[0].cell.people[0].id}`}
              className={cn(
                "absolute -translate-x-1/2 rounded-full bg-background px-1.5 text-[12.5px]/[16px] whitespace-nowrap",
                KIND[label.cousin ?? -1] ?? "text-foreground-secondary",
              )}
              style={{ left: x, top: label.y }}
            >
              {label.what}
            </span>
          ),
      )}
      {map.cells.map((c) => sees(c.x, c.w, c.y, c.h) && <Place key={c.people[0].id} c={c} {...shared} />)}
    </>
  );
});

let screenSize: [number, number] = [innerWidth, innerHeight];
const getScreen = (): [number, number] => {
  if (screenSize[0] !== innerWidth || screenSize[1] !== innerHeight) screenSize = [innerWidth, innerHeight];
  return screenSize;
};
const onResize = (f: () => void) => {
  addEventListener("resize", f);
  return () => removeEventListener("resize", f);
};
const useScreen = () => useSyncExternalStore(onResize, getScreen);
/** Room at the left for the names of the rows. A phone has none to spare, and gets them above the rows. */
const margin = () => (isPhone() ? 12 : 148);
const RowName = ({ ref, name, tight }: { ref?: Ref<HTMLSpanElement>; name: string; tight?: boolean }) => (
  <span
    ref={ref}
    className={cn(
      "pointer-events-none absolute top-0 font-serif text-foreground-secondary italic phone:rounded-md phone:bg-background/80 phone:px-1.5",
      tight
        ? "left-2 w-max text-[12px]/[16px] whitespace-nowrap"
        : "left-4 w-[116px] text-[15px]/[18px] phone:left-2 phone:w-max phone:text-[13px]/[16px]",
    )}
  >
    {name}
  </span>
);
interface View extends Shared {
  map: Layout;
  /** The button for the password is showing, under the other bars or beside them. */
  lock: boolean;
  /** Someone's panel is open. */
  panel: boolean;
}
/** Where someone is drawn, who may be inside a list. */
function spotOf(map: Layout, id: string): [number, number] | undefined {
  for (const c of map.cells) {
    if (!c.lines && [...c.people, ...(c.partners ?? [])].some((p) => p.id === id)) return [c.x, c.y];
    const names = [...(c.lines ?? []), ...(c.folds ?? []).flatMap((f) => f.lines)],
      i = names.findIndex((l) => l.person.id === id);
    if (i >= 0) return [c.x, c.y + 30 + i * LINE];
  }
  return undefined;
}
/** How far past the family the edges are, so nobody is stuck against the side of the screen. */
const ROOM = 80;
const BUCKET = 120;
const EMPTY_SET: ReadonlySet<string> = new Set();
/** To scroll or drag in any direction and to zoom, with edges that keep the family on the screen. */
function Chart({ map, lock, panel, selected, ...shared }: View) {
  const frame = useRef<HTMLDivElement>(null),
    [width, height] = useScreen(),
    phone = isPhone(),
    side = margin(),
    short = !phone && height < 500, // held sideways
    // How much of the top of the screen the bars take. Held sideways, most phones have room for the password beside them.
    top = (phone ? 212 : short ? 112 : 172) + (lock && !(short && width >= 660) ? 48 : 0),
    below = phone ? 124 : short ? 56 : 84,
    me = useMemo(() => map.cells.find((c) => c.people[0] === root)!, [map]),
    minGap = useMemo(() => Math.min(...map.rows.slice(1).map((r, i) => r.y - map.rows[i].y)), [map]),
    /** The size that shows the whole family, and one that is big enough to read. */
    whole = Math.min((width - side - 24) / map.width, (height - top - below) / map.height, 1.2),
    legible = phone ? 0.8 : short ? 0.72 : 0.85,
    read = Math.max(whole, legible),
    // Whoever it starts from can always be in the middle, even at one end of a wide tree.
    half = map.width * read > width - side - 24 ? (width - side - 24) / 2 / read : 0;
  // The edges close in around a panel, so whoever is under it can still be brought out.
  const beside = width - clearOfPanel(width, height)[0] * 2 + 12,
    taken: [number, number, number, number] = !panel
      ? [side, top, 24, below]
      : phone
        ? [side, 56, 24, height * 0.72]
        : [side, top, beside, below];
  /** With `x` in the middle and our own row at the bottom, or the whole family in the middle if it fits. Near an end of the tree, it stops there. */
  const over = (x: number, k: number) => {
    const spare = [width - side - 24 - map.width * k, height - top - below - map.height * k],
      reach = (width - side - 24) / 2 / k,
      middle = Math.max(reach, Math.min(map.width - reach, x));
    return zoomIdentity
      .translate((width + side - 24) / 2, height - below - Math.max(0, spare[1] / 2))
      .scale(k)
      .translate(spare[0] >= 0 ? -map.width / 2 : -middle, -map.height);
  };
  // The width tells how far out the tree goes, and whether it is unlocked.
  const place = `Relatives ${root.id} ${map.width}`;
  const at = useRef(zoomIdentity),
    stageRef = useRef<HTMLDivElement>(null),
    bandRefs = useRef<(HTMLDivElement | null)[]>([]),
    labelRefs = useRef<(HTMLSpanElement | null)[]>([]),
    pctRef = useRef<HTMLSpanElement>(null),
    lastPct = useRef(100);
  const [box, setBox] = useState(() => ({
    minX: Math.floor(-200 / BUCKET) * BUCKET,
    maxX: Math.ceil((width + 200) / BUCKET) * BUCKET,
    minY: Math.floor(-200 / BUCKET) * BUCKET,
    maxY: Math.ceil((height + 200) / BUCKET) * BUCKET,
  }));
  const [lost, setLost] = useState(false),
    [tight, setTight] = useState(false);
  const latestRef = useRef({ map, me, minGap, width, height, phone, side, tight });
  const applyTransform = useCallback((next: ZoomTransform) => {
    const { map, me, minGap, width, height, phone, side } = latestRef.current;
    at.current = next;
    if (stageRef.current)
      stageRef.current.style.transform = `translate(${next.x}px, ${next.y}px) scale(${next.k})`;
    for (let i = 0; i < map.rows.length; i++) {
      const el = bandRefs.current[i];
      if (el) el.style.transform = `translateY(${next.applyY(map.rows[i].y - 9)}px) scaleY(${next.k})`;
    }
    // Zoomed out, every row's name goes on one small line. Closer still, every second or third row has one.
    const between = Math.max(1e-3, minGap * next.k),
      nextTight = !phone && between < 44,
      every = Math.max(1, Math.ceil((phone ? 18 : 15) / between));
    for (let i = 0; i < map.rows.length; i++) {
      const el = labelRefs.current[i];
      if (!el) continue;
      const r = map.rows[i],
        show = (map.rows.length - 1 - i) % every === 0 && next.applyY(r.y + (nextTight ? r.h / 2 : 0)) > 72;
      el.style.display = show ? "" : "none";
      if (show) {
        el.style.transform = `translateY(${nextTight ? next.applyY(r.y + r.h / 2) - 8 : next.applyY(r.y) + (phone ? -24 : 2)}px)`;
      }
    }
    const pct = Math.round(next.k * 100);
    if (pct !== lastPct.current) {
      lastPct.current = pct;
      if (pctRef.current) pctRef.current.textContent = `${pct}%`;
    }
    setTight((was) => (was === nextTight ? was : nextTight));
    const [mx, my] = next.apply([me.x, me.y]),
      nextLost = mx < side || mx > width - 24 || my < 60 || my > height - 60;
    setLost((was) => (was === nextLost ? was : nextLost));
    const k = next.k || 1,
      minX = Math.floor((-200 - next.x) / k / BUCKET) * BUCKET,
      maxX = Math.ceil((width + 200 - next.x) / k / BUCKET) * BUCKET,
      minY = Math.floor((-200 - next.y) / k / BUCKET) * BUCKET,
      maxY = Math.ceil((height + 200 - next.y) / k / BUCKET) * BUCKET;
    setBox((was) =>
      was.minX === minX && was.maxX === maxX && was.minY === minY && was.maxY === maxY
        ? was
        : { minX, maxX, minY, maxY },
    );
  }, []);
  const { go, by, reset, rehome } = useZoom(
    // It only needs an element to listen on.
    frame,
    place,
    () => over(me.x, read),
    [whole, 2.5],
    [
      [Math.min(-ROOM, me.x - half), -ROOM],
      [Math.max(map.width + ROOM, me.x + half), map.height + ROOM],
    ],
    taken,
    { direct: true, onZoom: applyTransform },
  );
  const last = useRef({ map, root }),
    find = useRef<(id: string) => [number, number] | undefined>(null),
    clear = useRef(taken);
  useLayoutEffect(() => {
    find.current = (id) => spotOf(map, id);
    clear.current = taken;
  });
  useLayoutEffect(() => {
    latestRef.current = { map, me, minGap, width, height, phone, side, tight };
    bandRefs.current.length = map.rows.length;
    labelRefs.current.length = map.rows.length;
    applyTransform(at.current);
  }, [map, me, minGap, width, height, phone, side, tight, applyTransform]);
  useLayoutEffect(() => {
    const pct = Math.round(at.current.k * 100);
    lastPct.current = pct;
    if (pctRef.current) pctRef.current.textContent = `${pct}%`;
  }, []);
  useLayoutEffect(() => {
    const was = last.current;
    last.current = { map, root };
    // Opening a fold only makes a row taller, and everything stays where it is.
    if (was.map.width === map.width && was.root === root) return;
    const { x: tx, y: ty, k } = at.current;
    if (was.root === root && selected) {
      const spot = spotOf(map, selected);
      if (spot) {
        const old = spotOf(was.map, selected),
          [left, above, right, under] = clear.current;
        go(
          old
            ? zoomIdentity.translate(tx + (old[0] - spot[0]) * k, ty + (old[1] - spot[1]) * k).scale(k)
            : zoomIdentity
                .translate((left + innerWidth - right) / 2, (above + innerHeight - under) / 2)
                .scale(Math.max(k, 0.7))
                .translate(-spot[0], -spot[1] - 30),
        );
        return;
      }
    }
    // Whoever it starts from now is first where they were, and then moves to the middle.
    const [x, y] = spotOf(was.map, root.id) ?? [me.x, me.y];
    rehome(zoomIdentity.translate(tx + (x - me.x) * k, ty + (y - me.y) * k).scale(k));
  }, [map, me.x, me.y, selected, rehome, go]);
  const opened = useRef(false),
    back = useRef(!!leftAt(place)); // it opened where it was left, not at whoever's line is lit up
  useLayoutEffect(() => {
    const spot = selected && find.current!(selected),
      now = zoomTransform(frame.current!);
    if (!spot) {
      back.current = false;
      if (opened.current) go(now); // back inside the edges once the panel is gone
      opened.current = panel;
      return;
    }
    opened.current = true;
    if (back.current) {
      back.current = false;
      return;
    }
    const [x, y] = now.apply(spot),
      [left, above, right, under] = clear.current,
      half = (CELL / 2) * now.k,
      seen =
        x > left + half &&
        x < innerWidth - right - half &&
        y > above &&
        y < innerHeight - under - Math.min(half, 40);
    // Out from under the panel that opens over them, and big enough to read.
    go(
      seen && now.k >= 0.5
        ? now
        : zoomIdentity
            .translate((left + innerWidth - right) / 2, (above + innerHeight - under) / 2)
            .scale(Math.max(now.k, 0.7))
            .translate(-spot[0], -spot[1] - 30),
    );
  }, [selected, panel, go]);
  return (
    <>
      <div
        ref={frame}
        className="absolute inset-0 cursor-grab touch-none overflow-clip select-none active:cursor-grabbing"
        role="group"
        aria-label="Family tree"
      >
        {map.rows.map((r, i) => (
          <div
            key={r.row}
            ref={(el) => {
              bandRefs.current[i] = el;
            }}
            className="absolute inset-x-0 top-0 origin-top border-y border-border/60 bg-muted/35"
            style={{ height: r.h + 18 }}
          />
        ))}
        <div ref={stageRef} className="absolute top-0 left-0 origin-top-left" style={{ width: map.width }}>
          <TreeLines map={map} selected={selected} />
          <VisibleNodes
            map={map}
            minX={box.minX}
            maxX={box.maxX}
            minY={box.minY}
            maxY={box.maxY}
            selected={selected}
            {...shared}
          />
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-0 w-[136px] bg-background phone:hidden" />
        {map.rows.map((r, i) => (
          <RowName
            key={r.row}
            ref={(el) => {
              labelRefs.current[i] = el;
            }}
            name={r.name}
            tight={tight}
          />
        ))}
      </div>
      <Corner>
        <HomeButton label={`Back to ${callName(root)}`} lost={lost} onClick={reset} />
        <ZoomBar pctRef={pctRef} by={by} />
      </Corner>
    </>
  );
}
/** A family tree with a row for each generation. A bigger `reach` takes in more distant cousins. */
export function FamilyTree({
  reach,
  selected,
  onPerson,
  ...rest
}: Omit<View, "map" | "onFold"> & { reach: number }) {
  const now = useTree(() => siblings), // new whenever the tree is worked out again
    foldKey = `Relatives folds ${root.id}`,
    [, setFoldTick] = useState(0),
    folds = (leftAt(foldKey) as ReadonlySet<string> | undefined) ?? EMPTY_SET;
  const baseMap = useMemo(
      () => (now ? layout(reach, folds, EMPTY_SET) : layout(1, folds, EMPTY_SET)),
      [now, reach, folds],
    ),
    targetId = selected ? target(selected) : undefined,
    needPath =
      !!selected && !spotOf(baseMap, selected) && (targetId === selected || !spotOf(baseMap, targetId!)),
    down = needPath && targetId ? kin.get(targetId) : undefined,
    extraMap = useMemo(() => {
      if (!needPath) return undefined;
      const path = new Set(down?.down.slice(1).map((p) => p.id));
      if (!path.size) return undefined;
      return now ? layout(reach, folds, path) : layout(1, folds, path);
    }, [needPath, now, reach, folds, down]),
    map = extraMap ?? baseMap;
  const onFold = useCallback((key: string) => {
    const id = `Relatives folds ${root.id}`,
      next = new Set((leftAt(id) as ReadonlySet<string> | undefined) ?? EMPTY_SET);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    leave(id, next);
    setFoldTick((n) => n + 1);
  }, []);
  const onPersonRef = useRef(onPerson);
  useLayoutEffect(() => {
    onPersonRef.current = onPerson;
  });
  const handlePerson = useCallback((id: string) => onPersonRef.current(id), []);
  return (
    <Chart
      map={map} // Whoever they married, if they aren't drawn themselves.
      selected={selected && (spotOf(map, selected) ? selected : targetId)}
      onFold={onFold}
      onPerson={handlePerson}
      {...rest}
    />
  );
}
