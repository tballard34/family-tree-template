import * as Dialog from "@radix-ui/react-dialog";
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { ArtifactDetails, kindOf, Thumb } from "@/components/ArtifactDetails";
import { NameWithSide } from "@/components/NameWithSide";
import { Share } from "@/components/Share";
import { KnowSomething } from "@/components/TellUs";
import { familyConfig } from "@/family-config";
import { callName, initials, root, sides, wholeTree } from "@/lib/fan";
import { films } from "@/lib/films";
import { clearPreloadedImages, preloadImage } from "@/lib/image-preload";
import { useKept } from "@/lib/left-at";
import { mysteries } from "@/lib/mysteries";
import { useRoom } from "@/lib/room";
import {
  allEvents,
  everything,
  full,
  gallery,
  groups,
  items,
  ourStories,
  people,
  sources,
  thumb,
  itemFor,
  type DatedEvent,
  type Item,
} from "@/lib/tree";
import { hrefTo, inMysteries, inVideos, navigate, useTree, useUrlState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { Avatar, Chips, EmptyNote, FilterInput, Icon, IconButton, Page, row, Tabs } from "@/ui";
import { Mysteries, Videos } from "@/views/Films";

const GROUP_CAP = 120;
/** Stands in for a picture when we only have a source's words. */
const Paper = ({ i, large }: { i: Item; large?: boolean }) => (
  <div
    className={cn(
      "bg-surface text-left text-foreground",
      large
        ? "max-h-full max-w-[560px] overflow-auto rounded p-[clamp(22px,5vw,48px)] phone:mx-7"
        : cn("h-[170px] w-full overflow-hidden rounded-md p-3.5 shadow-picture", current),
    )}
  >
    <small>{i.source!.repository}</small>
    <p
      className={cn(
        "font-serif italic",
        large ? "mt-3.5 text-[clamp(18px,2.4vw,24px)]/[1.42]" : "mt-1.5 text-sm/[1.42]",
      )}
    >
      {i.source!.excerpt ?? i.title}
    </p>
  </div>
);
const BESIDE = "pr-[calc(min(440px,60vw)+6px)] phone:pr-0",
  CARDS = {
    Gallery: { wide: "[--card:220px]", room: `${BESIDE} [--card:150px] phone:[--card:220px]` },
    Everything: { wide: "[--card:150px]", room: `${BESIDE} [--card:118px] phone:[--card:150px]` },
  };
const current =
  "group-aria-[current=true]:outline-2 group-aria-[current=true]:-outline-offset-2 outline-accent";
export function ArtifactsView({ onOpen }: { onOpen: (id: string, list: Item[]) => void }) {
  const { artifact, person } = useUrlState(),
    // A link to something that isn't in the gallery opens the list that has it.
    [mode, setMode] = useKept<keyof typeof CARDS>("Artifacts mode", () =>
      artifact && !gallery.some((i) => i.id === artifact) ? "Everything" : "Gallery",
    ),
    [group, setGroup] = useKept("Artifacts group", () => "All"),
    [q, setQ] = useKept("Artifacts words", () => ""),
    deferredQ = useDeferredValue(q),
    all = useTree(() => everything);
  const indexed = useMemo(
    () =>
      mode !== "Everything"
        ? []
        : all.map((i) => ({
            item: i,
            text: `${i.title} ${i.source?.citation ?? ""} ${i.source?.excerpt ?? ""} ${i.personIds.map((p) => people.get(p)?.name).join(" ")}`.toLowerCase(),
          })),
    [all, mode],
  );
  const { found, counts } = useMemo(() => {
    if (mode !== "Everything") return { found: all, counts: new Map<string, number>() };
    const needle = deferredQ.trim().toLowerCase(),
      hits = needle ? indexed.filter((x) => x.text.includes(needle)).map((x) => x.item) : all,
      byGroup = new Map<string, number>();
    for (const i of hits) byGroup.set(i.group, (byGroup.get(i.group) ?? 0) + 1);
    return { found: hits, counts: byGroup };
  }, [deferredQ, indexed, all, mode]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const list = useMemo(
    () => (mode !== "Everything" ? [] : group === "All" ? found : found.filter((i) => i.group === group)),
    [found, group, mode],
  );
  const grouped = useMemo(() => {
    const by = new Map<string, Item[]>();
    for (const i of list) {
      let arr = by.get(i.group);
      if (!arr) by.set(i.group, (arr = []));
      arr.push(i);
    }
    return groups.map((g) => [g, by.get(g) ?? []] as const).filter(([, arr]) => arr.length > 0);
  }, [list]);
  const { wide, room } = CARDS[mode],
    open = !!artifact || !!person,
    ref = useRoom(open, artifact, wide, room);
  return (
    <Page
      tab={`Artifacts ${mode}`}
      tabs={<Tabs variant="bar" items={["Gallery", "Everything"] as const} value={mode} onChange={setMode} />}
    >
      <div ref={ref} className={open ? room : wide}>
        {mode === "Gallery" ? (
          <div className="mx-auto grid max-w-[1300px] grid-cols-[repeat(auto-fill,minmax(min(100%,max(var(--card),(100%-10rem)/5)),1fr))] items-center gap-x-10 gap-y-14">
            {gallery.map((i) => (
              <button
                key={i.id}
                data-id={i.id}
                aria-current={i.id === artifact}
                className="group text-center [contain-intrinsic-size:auto_280px] [content-visibility:auto]"
                onClick={() => onOpen(i.id, gallery)}
              >
                <img
                  className={cn(
                    "mx-auto mb-3 bg-muted shadow-picture transition-transform duration-200 pointer-fine:group-hover:-translate-y-[3px]",
                    current,
                  )}
                  src={thumb(i.art!)}
                  width={i.art!.width}
                  height={i.art!.height}
                  // Up to 340px high. Given as a width, it keeps the picture's place until it loads.
                  style={{ width: Math.min(520, i.art!.width, (340 * i.art!.width) / i.art!.height) }}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <span>{i.title}</span>
                <small className="block">{i.date}</small>
              </button>
            ))}
          </div>
        ) : (
          <div className="mx-auto max-w-[1300px]">
            <div data-moves>
              <FilterInput
                mb="mb-3.5"
                className="mx-auto max-w-[420px]"
                placeholder="Find a name, place or word"
                value={q}
                onChange={setQ}
              />
              <Chips
                items={["All", ...groups].map((g) => ({
                  id: g,
                  label: g,
                  count: g === "All" ? found.length : (counts.get(g) ?? 0),
                }))}
                value={group}
                onChange={setGroup}
              />
            </div>
            {grouped.map(([g, l]) => {
              const showAll =
                  !!deferredQ ||
                  expanded.has(g) ||
                  l.length <= GROUP_CAP ||
                  (!!artifact && l.some((x) => x.id === artifact)),
                visible = showAll ? l : l.slice(0, GROUP_CAP);
              return (
                <section key={g}>
                  <h2 className="mt-11 mb-[18px] font-serif text-2xl">{g}</h2>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(max(var(--card),(100%-7.5rem)/7),1fr))] gap-x-5 gap-y-7 phone:gap-x-3.5 phone:gap-y-6">
                    {visible.map((i) => (
                      <button
                        key={i.id}
                        data-id={i.id}
                        aria-current={i.id === artifact}
                        className="group flex flex-col justify-start [contain-intrinsic-size:auto_230px] [content-visibility:auto] hover:opacity-85"
                        onClick={() => onOpen(i.id, list)}
                      >
                        {i.art ? (
                          <img
                            className={cn(
                              "h-[170px] w-full rounded-md bg-muted object-cover object-top shadow-picture",
                              current,
                            )}
                            src={thumb(i.art)}
                            width={i.art.width}
                            height={i.art.height}
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          <Paper i={i} />
                        )}
                        <span className="mt-[9px] leading-[1.35]">{i.title}</span>
                        {i.date && <small>{i.date}</small>}
                      </button>
                    ))}
                  </div>
                  {!showAll && (
                    <div className="mt-7 flex justify-center">
                      <button
                        className="rounded-full bg-muted px-5 py-2.5 text-sm font-medium hover:bg-raised active:bg-raised"
                        onClick={() => setExpanded((was) => new Set([...was, g]))}
                      >
                        Show all {l.length} in {g.toLowerCase()}
                      </button>
                    </div>
                  )}
                </section>
              );
            })}
            {!list.length && <EmptyNote>Nothing matches “{deferredQ}”</EmptyNote>}
          </div>
        )}
      </div>
    </Page>
  );
}
interface ViewerProps {
  id: string;
  /** What Previous and Next go through. Without it, or when it doesn't hold this item, the gallery does. */
  list?: Item[];
  onClose: () => void;
  onMove: (id: string) => void;
  onPerson: (id: string) => void;
}
/** Always dark, whatever the page is, so the picture stands out. */
export function Viewer(props: ViewerProps) {
  useEffect(() => clearPreloadedImages, []);
  const item = items.get(props.id),
    has = (l?: Item[]) => l?.some((x) => x.id === props.id),
    list = [props.list, gallery].find(has) ?? (item ? [item] : []);
  return (
    <Dialog.Root open onOpenChange={(open) => !open && props.onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          // Focus the viewer itself; focusing a button inside would scroll the text down to it.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          className="dark fixed inset-0 z-10 grid grid-cols-[1fr_min(380px,45vw)] bg-background text-foreground outline-0 print:hidden phone:grid-cols-1 phone:grid-rows-[1fr_42dvh]"
        >
          {item ? (
            <Artifact key={item.id} {...props} item={item} list={list} />
          ) : (
            <Dialog.Title className="col-span-full row-span-full self-center px-6 text-center font-serif text-[26px]">
              This picture isn’t in the tree any more
            </Dialog.Title>
          )}
          {item && (
            <div className="absolute top-3.5 right-14 z-2 flex short:top-1.5">
              <KnowSomething about={`“${item.title}”`} hit="after:-inset-y-1.5" />
              <Share hit="after:-inset-x-1 after:-inset-y-1.5" />
            </div>
          )}
          <Dialog.Close
            className="absolute top-3.5 right-4 z-2 grid size-9 place-items-center rounded-full after:absolute after:-inset-1 hover:bg-muted active:bg-muted short:top-1.5"
            aria-label="Close"
          >
            <Icon n="x" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
interface GestureState {
  startX: number;
  startY: number;
  startView: { s: number; x: number; y: number };
  moved: boolean;
  wasPinch: boolean;
  inStage: boolean;
  pinch?: { dist: number; midX: number; midY: number; view: { s: number; x: number; y: number } };
}
function Artifact({ id, item, list, onMove, onPerson }: ViewerProps & { item: Item; list: Item[] }) {
  const a = item.art,
    [hi, setHi] = useState<number | null>(null),
    [loaded, setLoaded] = useState(!a),
    [zoomed, setZoomed] = useState(false),
    stageRef = useRef<HTMLDivElement>(null),
    imgRef = useRef<HTMLImageElement>(null),
    pointers = useRef(new Map<number, { x: number; y: number }>()),
    view = useRef({ s: 1, x: 0, y: 0 }),
    gesture = useRef<GestureState | null>(null),
    lastTap = useRef<{ t: number; x: number; y: number } | null>(null),
    lastPointerType = useRef(""),
    h = hi === null ? null : a?.highlights?.[hi];
  const zoom = h ? Math.min(6, 0.7 / Math.max(h.w, h.h)) : 1,
    i = list.findIndex((x) => x.id === id),
    step = (d: number) => list[(i + d + list.length) % list.length],
    next = step(1).art,
    previous = step(-1).art;
  const clampView = (s: number, x: number, y: number) => {
    const ns = Number.isFinite(s) ? Math.min(4, Math.max(1, s)) : 1,
      w = stageRef.current?.clientWidth ?? 0,
      ht = stageRef.current?.clientHeight ?? 0,
      mx = Math.max(0, ((ns - 1) * w) / 2),
      my = Math.max(0, ((ns - 1) * ht) / 2);
    return {
      s: ns,
      x: ns <= 1 || !Number.isFinite(x) ? 0 : Math.min(mx, Math.max(-mx, x)),
      y: ns <= 1 || !Number.isFinite(y) ? 0 : Math.min(my, Math.max(-my, y)),
    };
  };
  const applyView = (s: number, x: number, y: number, animate: boolean) => {
    const nextView = clampView(s, x, y);
    view.current = nextView;
    setZoomed(nextView.s > 1);
    const img = imgRef.current;
    if (!img) return;
    img.style.transition = animate ? "" : "none";
    img.style.transform =
      nextView.s === 1 && nextView.x === 0 && nextView.y === 0
        ? ""
        : `translate3d(${nextView.x}px, ${nextView.y}px, 0) scale(${nextView.s})`;
  };
  const toggleZoomAt = (clientX?: number, clientY?: number) => {
    if (hi !== null || view.current.s > 1) {
      if (hi !== null) setHi(null);
      applyView(1, 0, 0, true);
      return;
    }
    const rect = stageRef.current?.getBoundingClientRect(),
      cx = rect && clientX !== undefined ? clientX - (rect.left + rect.width / 2) : 0,
      cy = rect && clientY !== undefined ? clientY - (rect.top + rect.height / 2) : 0,
      s = 2.5;
    applyView(s, -(s - 1) * cx, -(s - 1) * cy, true);
  };
  useLayoutEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    img.style.transition = "";
    if (h) {
      img.style.transform = `scale(${zoom}) translate(${(0.5 - h.x - h.w / 2) * 100}%, ${(0.5 - h.y - h.h / 2) * 100}%)`;
    } else {
      const { s, x, y } = view.current;
      img.style.transform = s === 1 && x === 0 && y === 0 ? "" : `translate3d(${x}px, ${y}px, 0) scale(${s})`;
    }
  }, [h, zoom]);
  useEffect(() => {
    if (!loaded) return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    for (const x of [next, previous]) if (x) preloadImage(full(x));
  }, [loaded, next, previous]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (list.length < 2 || e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowLeft") onMove(list[(i - 1 + list.length) % list.length].id);
      if (e.key === "ArrowRight") onMove(list[(i + 1) % list.length].id);
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [i, list, onMove]);
  const endPointer = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 1 && g) {
      const [rem] = [...pointers.current.values()];
      gesture.current = {
        startX: rem.x,
        startY: rem.y,
        startView: { ...view.current },
        moved: true,
        wasPinch: true,
        inStage: g.inStage,
      };
      return;
    }
    gesture.current = null;
    if (imgRef.current) imgRef.current.style.transition = "";
    if (cancelled || !g || g.wasPinch) return;
    const dx = e.clientX - g.startX,
      dy = e.clientY - g.startY;
    if (
      e.pointerType === "touch" &&
      view.current.s === 1 &&
      hi === null &&
      list.length > 1 &&
      Math.abs(dx) > 50 &&
      Math.abs(dx) > Math.abs(dy) * 1.5
    ) {
      lastTap.current = null;
      onMove(step(dx < 0 ? 1 : -1).id);
      return;
    }
    if (a && g.inStage && e.pointerType === "touch" && !g.moved) {
      const now = Date.now(),
        prev = lastTap.current;
      if (prev && now - prev.t < 300 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 30) {
        lastTap.current = null;
        toggleZoomAt(e.clientX, e.clientY);
      } else {
        lastTap.current = { t: now, x: e.clientX, y: e.clientY };
      }
    }
  };
  return (
    <>
      <div className="absolute top-[22px] left-6 z-1 tabular-nums max-[350px]:left-4 max-[350px]:text-xs short:top-3.5">
        {i + 1} / {list.length}
      </div>
      <figure
        className="relative flex min-h-0 min-w-0 flex-col px-[60px] pt-16 pb-6 phone:px-3.5 phone:pt-14 phone:pb-3 short:px-12 short:pt-12 short:pb-3"
        onPointerDown={(e) => {
          if ((e.target as Element).closest("button")) return;
          lastPointerType.current = e.pointerType;
          if (e.pointerType === "mouse" && e.button !== 0) return;
          const stageHit = !!a && !!stageRef.current?.contains(e.target as Node);
          if (!stageHit && e.pointerType !== "touch") return;
          if (stageHit) {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
          }
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 1) {
            gesture.current = {
              startX: e.clientX,
              startY: e.clientY,
              startView: { ...view.current },
              moved: false,
              wasPinch: false,
              inStage: stageHit,
            };
          } else if (pointers.current.size === 2 && (stageHit || gesture.current?.inStage)) {
            const [p1, p2] = [...pointers.current.values()],
              rect = stageRef.current?.getBoundingClientRect(),
              cx = rect ? rect.left + rect.width / 2 : 0,
              cy = rect ? rect.top + rect.height / 2 : 0;
            if (hi !== null) setHi(null);
            gesture.current = {
              startX: e.clientX,
              startY: e.clientY,
              startView: { ...view.current },
              moved: true,
              wasPinch: true,
              inStage: true,
              pinch: {
                dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
                midX: (p1.x + p2.x) / 2 - cx,
                midY: (p1.y + p2.y) / 2 - cy,
                view: { ...view.current },
              },
            };
          }
        }}
        onPointerMove={(e) => {
          if (!pointers.current.has(e.pointerId)) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const g = gesture.current;
          if (!g) return;
          if (pointers.current.size === 2 && g.pinch && a) {
            const [p1, p2] = [...pointers.current.values()],
              dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            if (g.pinch.dist > 1) {
              const rect = stageRef.current?.getBoundingClientRect(),
                cx = rect ? rect.left + rect.width / 2 : 0,
                cy = rect ? rect.top + rect.height / 2 : 0,
                midX = (p1.x + p2.x) / 2 - cx,
                midY = (p1.y + p2.y) / 2 - cy,
                s1 = Math.min(4, Math.max(1, g.pinch.view.s * (dist / g.pinch.dist))),
                scaleRatio = s1 / g.pinch.view.s;
              applyView(
                s1,
                midX - scaleRatio * (g.pinch.midX - g.pinch.view.x),
                midY - scaleRatio * (g.pinch.midY - g.pinch.view.y),
                false,
              );
            }
            return;
          }
          if (pointers.current.size === 1 && !g.wasPinch) {
            const dx = e.clientX - g.startX,
              dy = e.clientY - g.startY;
            if (Math.hypot(dx, dy) > 8) g.moved = true;
            if (a && hi === null && g.startView.s > 1 && g.inStage)
              applyView(g.startView.s, g.startView.x + dx, g.startView.y + dy, false);
          }
        }}
        onPointerUp={(e) => endPointer(e, false)}
        onPointerCancel={(e) => endPointer(e, true)}
      >
        <div
          ref={stageRef}
          className={cn("relative grid min-h-0 flex-1 place-items-center overflow-hidden", a && "touch-none")}
          onDoubleClick={
            a
              ? (e) => {
                  if ((e.target as Element).closest("button") || lastPointerType.current === "touch") return;
                  toggleZoomAt(e.clientX, e.clientY);
                }
              : undefined
          }
        >
          {a ? (
            <>
              {!loaded && (
                <>
                  <img
                    className="col-start-1 row-start-1 size-full object-contain"
                    src={thumb(a)}
                    width={a.width}
                    height={a.height}
                    alt=""
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-surface/85 px-2.5 py-1 text-xs text-foreground-secondary"
                  >
                    Loading full image…
                  </span>
                </>
              )}
              <img
                ref={imgRef}
                draggable={false}
                className={cn(
                  "col-start-1 row-start-1 max-h-full min-h-0 w-auto max-w-full transition-transform duration-300 select-none",
                  zoomed && "cursor-grab active:cursor-grabbing",
                  !loaded && "opacity-0",
                )}
                src={full(a)}
                width={a.width}
                height={a.height}
                alt={a.description}
                fetchPriority="high"
                decoding="async"
                onLoad={() => setLoaded(true)}
                onError={() => setLoaded(true)}
              />
              <div className="absolute right-2 bottom-2 z-1 rounded-full bg-background/75">
                <IconButton
                  n={zoomed || hi !== null ? "minus" : "plus"}
                  label={zoomed || hi !== null ? "Reset zoom" : "Zoom in"}
                  onClick={() => toggleZoomAt()}
                />
              </div>
            </>
          ) : (
            <Paper i={item} large />
          )}
        </div>
        <figcaption className="pt-4 text-center phone:pt-2 short:pt-2">
          {/* Small screens have the title once, beside or below the picture. */}
          <em className="block font-serif text-[21px]/[1.4] phone:hidden short:hidden">{item.title}</em>
          <small>
            {a
              ? [a.date, a.rights].filter(Boolean).join(" · ")
              : "We have the words, not a picture of the page"}
          </small>
        </figcaption>
        {list.length > 1 && (
          <>
            <div className="absolute top-1/2 left-3.5 rounded-full bg-background/75 phone:left-0.5">
              <IconButton n="back" label="Previous" onClick={() => onMove(step(-1).id)} />
            </div>
            <div className="absolute top-1/2 right-3.5 rounded-full bg-background/75 phone:right-0.5">
              <IconButton n="chev" label="Next" onClick={() => onMove(step(1).id)} />
            </div>
          </>
        )}
      </figure>
      <div className="mt-[60px] mr-3.5 mb-3.5 overflow-auto overscroll-contain rounded-2xl bg-surface p-6 phone:mx-2.5 phone:mt-0 phone:mb-2.5 short:mt-12 short:mr-2.5 short:mb-2.5 short:p-4">
        <small>{kindOf(item)}</small>
        <Dialog.Title className="mt-1.5 mb-3 font-serif text-[26px]/[1.2]">{item.title}</Dialog.Title>
        <ArtifactDetails item={item} onPerson={onPerson}>
          {a?.highlights?.map((x, n) => (
            <button
              key={n}
              className={cn(row, "first-of-type:mt-3 aria-pressed:bg-muted")}
              aria-pressed={hi === n}
              onClick={() => {
                const nextHi = hi === n ? null : n;
                setHi(nextHi);
                if (nextHi !== null) applyView(1, 0, 0, true);
              }}
            >
              <Icon n="target" />
              {x.label}
            </button>
          ))}
        </ArtifactDetails>
      </div>
    </>
  );
}

/** What shows an event: its own picture, or the page it comes from. */
function shows({ person, event }: DatedEvent) {
  const own = event.artifactIds?.map((id) => items.get(id)).find((i) => !!i),
    from = event.sourceIds.map((id) => itemFor(sources.get(id)!, person.id)).filter((i) => !!i);
  const words = from.filter((i) => !i.art);
  return (
    own ??
    from.find((i) => i.art && i.personIds.includes(person.id)) ?? // not a picture of someone else's page
    words.find((i) => i.source!.excerpt?.includes(String(event.year))) ??
    words[0]
  );
}
const TIMELINE_STEP = 150,
  TIMELINE_INITIAL = 100,
  ERAS = [
    { id: "Before 1700", test: (y: number) => y < 1700 },
    { id: "1700s", test: (y: number) => y >= 1700 && y < 1800 },
    { id: "1800s", test: (y: number) => y >= 1800 && y < 1900 },
    { id: "1900s–now", test: (y: number) => y >= 1900 },
  ] as const;
export function TimelineView({
  onPerson,
  onArtifact,
}: {
  onPerson: (id: string) => void;
  onArtifact: (id: string) => void;
}) {
  const all = useTree(() => allEvents),
    [era, setEra] = useKept("Timeline era", () => "All"),
    [shown, setShown] = useState(TIMELINE_INITIAL);
  const list = useMemo(
    () =>
      all
        .filter((i) => i.event.year && i.event.story)
        .toSorted((a, b) => a.event.year! - b.event.year!)
        .map((it) => ({ ...it, item: shows(it) })),
    [all],
  );
  const eras = useMemo(() => {
    const counts = ERAS.map((e) => ({
      id: e.id,
      label: e.id,
      count: list.filter((it) => e.test(it.event.year!)).length,
    })).filter((e) => e.count > 0);
    return [{ id: "All", label: "All", count: list.length }, ...counts];
  }, [list]);
  const activeEra = eras.some((e) => e.id === era) ? era : "All";
  const filtered = useMemo(() => {
    const match = ERAS.find((e) => e.id === activeEra);
    return match ? list.filter((it) => match.test(it.event.year!)) : list;
  }, [list, activeEra]);
  const visible = filtered.slice(0, shown),
    remaining = filtered.length - visible.length;
  return (
    <Page tab="Timeline">
      {eras.length > 2 && (
        <div className="mx-auto mb-10 max-w-[900px]">
          <Chips
            items={eras}
            value={activeEra}
            onChange={(next) => {
              setEra(next);
              setShown(TIMELINE_INITIAL);
            }}
          />
        </div>
      )}
      <ol className="mx-auto max-w-[900px]">
        {visible.map(({ person, event, item }, i) => (
          <li
            key={`${person.id}${event.id}`}
            className="relative grid grid-cols-[110px_170px_minmax(0,1fr)] gap-x-11 pb-[52px] [contain-intrinsic-size:auto_140px] [content-visibility:auto] before:absolute before:inset-y-0 before:left-[131px] before:w-px before:bg-border after:absolute after:top-[15px] after:left-32 after:size-[7px] after:rounded-full after:bg-foreground-secondary phone:grid-cols-[58px_minmax(0,1fr)] phone:gap-x-[30px] phone:before:left-[72px] phone:after:top-[11px] phone:after:left-[69px] short:grid-cols-[110px_110px_minmax(0,1fr)]"
          >
            <div className="text-right font-serif text-[30px]/[1.2] font-light text-foreground/80 phone:text-[21px]">
              {visible[i - 1]?.event.year === event.year ? "" : event.year}
            </div>
            {item && (
              <button
                // A phone has no room beside the words, so only a real picture goes above them.
                className={cn("mt-2 self-start hover:opacity-85 phone:mb-3", !item.art && "phone:hidden")}
                aria-label={`Open ${item.title}`}
                onClick={() => onArtifact(item.id)}
              >
                <Thumb
                  {...item}
                  className={cn("w-full phone:w-[200px]", item.art ? "h-auto max-h-44" : "h-24")}
                />
              </button>
            )}
            <div className="col-start-3 phone:col-start-2">
              <h2 className="font-serif text-2xl/[1.4]">{event.title}</h2>
              <small>{[event.date, event.place].filter(Boolean).join(" · ")}</small>
              <p className="mt-2 mb-3 max-w-[52ch] text-foreground/85">{event.story}</p>
              <button
                className="relative mt-2 flex items-center gap-2 after:absolute after:inset-x-0 after:-inset-y-2 hover:underline"
                onClick={() => onPerson(person.id)}
              >
                <Avatar text={initials(person)} size="size-[26px] text-[11px]" />
                <NameWithSide p={person} />
              </button>
            </div>
          </li>
        ))}
      </ol>
      {remaining > 0 && (
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {remaining > TIMELINE_STEP && (
            <button
              className="rounded-full bg-muted px-5 py-2.5 text-sm font-medium hover:bg-raised active:bg-raised"
              onClick={() => setShown((n) => n + TIMELINE_STEP)}
            >
              Show {TIMELINE_STEP} more
            </button>
          )}
          <button
            className="rounded-full bg-muted px-5 py-2.5 text-sm font-medium hover:bg-raised active:bg-raised"
            onClick={() => setShown(filtered.length)}
          >
            Show all {remaining} remaining
          </button>
        </div>
      )}
    </Page>
  );
}
export function SummaryView() {
  const { show } = useUrlState();
  const hasVideos = films.length > 0,
    hasMysteries = mysteries.length > 0,
    items = [
      "Stories",
      ...(hasVideos ? (["Videos"] as const) : []),
      ...(hasMysteries ? (["Mysteries"] as const) : []),
    ] as const;
  const tab =
    hasVideos && inVideos(show) ? "Videos" : hasMysteries && inMysteries(show) ? "Mysteries" : "Stories";
  return (
    <Page
      tab={`Summary ${show ?? ""}`}
      startAt={show}
      pad={tab !== "Stories" ? "px-6 pt-[110px] pb-8 phone:pt-[132px] short:pt-[76px] short:pb-6" : undefined}
      className={cn(
        "bg-surface",
        // The border keeps what scrolls clear of the bar at the bottom.
        tab !== "Stories" && "border-b-80 border-surface print:border-0 phone:border-b-64 short:border-b-64",
      )}
      tabs={
        items.length > 1 ? (
          <Tabs
            variant="bar"
            items={items}
            value={tab}
            onChange={(t) =>
              navigate({ show: { Stories: undefined, Videos: "videos", Mysteries: "mystery-1" }[t] })
            }
          />
        ) : undefined
      }
    >
      {tab === "Videos" ? (
        <Videos show={show!} />
      ) : tab === "Mysteries" ? (
        <Mysteries show={show!} />
      ) : (
        <Stories />
      )}
    </Page>
  );
}

function Stories() {
  const who = useTree(() => root),
    stories = useTree(() => ourStories),
    [tocOpen, setTocOpen] = useState(false),
    [side, setSide] = useState("All");
  const { chapters, notes } = useMemo(() => {
    const noteList: string[] = [],
      noteIndex = new Map<string, number>(),
      seenFirst = new Set<number>();
    const ref = (id: string) => {
      let n = noteIndex.get(id);
      if (n === undefined) {
        noteList.push(id);
        n = noteList.length;
        noteIndex.set(id, n);
      }
      const first = !seenFirst.has(n);
      if (first) seenFirst.add(n);
      return { n, first };
    };
    const parsed = stories.map((c) => ({
      ...c,
      paras: c.body.split(/\n\n+/).map((p) =>
        p.split(/(\[\^[^\]]+\])/).map((x) => {
          const m = x.match(/^\[\^(.+)\]$/);
          return m ? ref(m[1]) : x;
        }),
      ),
    }));
    return { chapters: parsed, notes: noteList };
  }, [stories]);
  const sideChips = useMemo(() => {
    if (!wholeTree) return [];
    const perSide = sides
      .filter((s) => !!s)
      .map((s) => ({
        id: s.id,
        label: callName(s),
        count: chapters.filter((c) => c.grandparentIds.includes(s.id)).length,
      }))
      .filter((s) => s.count > 0);
    return [{ id: "All", label: "All", count: chapters.length }, ...perSide];
  }, [chapters]);
  const activeSide = wholeTree && sideChips.some((s) => s.id === side) ? side : "All";
  const tocChapters =
    activeSide === "All" ? chapters : chapters.filter((c) => c.grandparentIds.includes(activeSide));
  const scrollMargin = "scroll-mt-[76px] phone:scroll-mt-[122px] short:scroll-mt-[60px]";
  return (
    <article className="mx-auto max-w-[600px] font-serif text-[19px]/[1.6]">
      <h1 className="text-center text-[clamp(38px,6vw,58px)]/[1.1] tracking-[-0.02em]">
        {wholeTree ? familyConfig.siteTitle : `${callName(who)}’s Family`}
      </h1>
      <hr className="mx-auto my-9 w-10 border-border-strong" />
      <div className={cn("flex justify-center font-sans text-sm print:hidden", tocOpen ? "mb-4" : "mb-10")}>
        <button
          aria-expanded={tocOpen}
          className="inline-flex items-center gap-1.5 rounded-full bg-muted px-4 py-2 font-medium hover:bg-raised active:bg-raised"
          onClick={() => setTocOpen((o) => !o)}
        >
          Contents · {chapters.length} stories
          <Icon
            n="chev"
            size="size-4"
            className={cn("transition-transform duration-200", tocOpen && "rotate-90")}
          />
        </button>
      </div>
      {tocOpen && (
        <div className="mb-10 rounded-2xl bg-muted/60 p-4 font-sans text-sm print:hidden">
          {wholeTree && sideChips.length > 2 && (
            <div className="mb-3">
              <Chips items={sideChips} value={activeSide} onChange={setSide} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-1 phone:grid-cols-1">
            {tocChapters.map((c) => (
              <button
                key={c.id}
                className="flex flex-col rounded-xl px-3 py-2 text-left hover:bg-surface active:bg-surface"
                onClick={() => {
                  setTocOpen(false);
                  document.getElementById(`story-${c.id}`)?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <span className="font-serif text-base/[1.3]">{c.title}</span>
                <small>
                  {c.family} · {c.dates.replace("-", "–")}
                </small>
              </button>
            ))}
          </div>
        </div>
      )}
      {chapters.map((c) => (
        <section
          key={c.id}
          id={`story-${c.id}`}
          className={cn(
            "mb-[72px] [contain-intrinsic-size:auto_500px] [content-visibility:auto]",
            scrollMargin,
          )}
        >
          <div className="mb-[18px] flex flex-wrap items-center justify-center gap-x-1 text-base text-accent">
            <p className="italic">
              {c.family} · {c.dates.replace("-", "–")}
            </p>
            <Share
              label="Share"
              path={hrefTo({ show: "story-" + c.id })}
              className="-my-1.5 px-2.5 font-sans text-sm print:hidden"
            />
          </div>
          <h2 className="mt-1 mb-7 text-center text-[30px]/[1.2]">{c.title}</h2>
          {c.paras.map((p, i) => (
            <p key={i} className="mb-[18px]">
              {p.map((x, j) =>
                typeof x === "string" ? (
                  x
                ) : (
                  <sup
                    key={j}
                    id={x.first ? `ref-${x.n}` : undefined}
                    className={cn("ml-0.5 text-xs leading-none", scrollMargin)}
                  >
                    <a
                      className="relative px-1 text-accent after:absolute after:-inset-2"
                      href={`#note-${x.n}`}
                      aria-label={`Note ${x.n}`}
                    >
                      {x.n}
                    </a>
                  </sup>
                ),
              )}
            </p>
          ))}
        </section>
      ))}
      <section className="border-t pt-7 text-[15px]">
        <h2 className="mt-1 mb-7 text-center text-[22px]/[1.2]">Notes</h2>
        <ol className="list-decimal pl-[22px]">
          {notes.map((id, i) => {
            const s = sources.get(id)!;
            return (
              <li key={id} id={`note-${i + 1}`} className={cn("mb-2", scrollMargin)}>
                {s.url ? (
                  <a className="underline" href={s.url} target="_blank" rel="noreferrer">
                    {s.citation}
                  </a>
                ) : (
                  s.citation
                )}
                {s.accessed === "search excerpt" && " Read as a search excerpt only."}
                <a
                  className="ml-1.5 text-accent no-underline hover:underline"
                  href={`#ref-${i + 1}`}
                  aria-label={`Back to note ${i + 1}`}
                >
                  ↩
                </a>
              </li>
            );
          })}
        </ol>
      </section>
    </article>
  );
}
