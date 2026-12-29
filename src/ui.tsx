import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { Share } from "@/components/Share";
import { KnowSomething } from "@/components/TellUs";
import { root } from "@/lib/fan";
import { leave, leftAt } from "@/lib/left-at";
import { cn, isPhone } from "@/lib/utils";

const paths: Record<string, string> = {
  search: "M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16Zm10 2-4.3-4.3",
  x: "M6 6l12 12M18 6 6 18",
  check: "m5 12.5 4.5 4.5L19 7.5",
  minus: "M5 12h14",
  plus: "M12 5v14M5 12h14",
  chev: "m9 6 6 6-6 6",
  back: "m15 6-6 6 6 6",
  doc: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  tree: "M12 14v6M12 14 6 8M12 14l6-6M6 8V4M18 8V4",
  ask: "M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.7M12 17h.01M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Z",
  out: "M7 17 17 7M9 7h8v8",
  pin: "M12 21c4-4.6 6.5-8 6.5-11a6.5 6.5 0 0 0-13 0c0 3 2.5 6.4 6.5 11ZM12 12.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z",
  target: "M12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10ZM12 3v4M12 17v4M3 12h4M17 12h4",
  share: "M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z",
  sun: "M12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z",
};
export const Icon = ({
  n,
  size = "size-[18px]",
  className,
}: {
  n: string;
  size?: string;
  className?: string;
}) => (
  <svg
    className={cn(size, "shrink-0 fill-none stroke-current stroke-[1.6]", className)}
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d={paths[n]} />
  </svg>
);
export const IconButton = ({ n, label, onClick }: { n: string; label: string; onClick: () => void }) => (
  <button
    className="relative grid size-9 place-items-center rounded-full after:absolute after:-inset-1 hover:bg-muted active:bg-muted"
    aria-label={label}
    onClick={onClick}
  >
    <Icon n={n} />
  </button>
);
/** The floating bars and buttons. */
export const pillBase =
  "flex items-center rounded-full bg-surface/95 shadow-pill backdrop-blur-xs phone:backdrop-blur-none print:hidden";
export const pill = `${pillBase} p-1`;
export const pillLabel = `${pillBase} h-11 gap-2 px-4`;
export const Corner = ({ children }: { children: ReactNode }) => (
  <div className="absolute right-5 bottom-5 flex gap-2 print:hidden phone:right-3 phone:bottom-[68px] short:right-3 short:bottom-2">
    {children}
  </div>
);
export const ZoomBar = ({
  k,
  pctRef,
  by,
}: {
  k?: number;
  pctRef?: RefObject<HTMLSpanElement | null>;
  by: (k: number) => void;
}) => (
  <div className={pill}>
    <IconButton n="minus" label="Zoom out" onClick={() => by(1 / 1.5)} />
    {(k !== undefined || pctRef !== undefined) && (
      <span ref={pctRef} className="min-w-[46px] text-center tabular-nums short:hidden">
        {Math.round((k ?? 1) * 100)}%
      </span>
    )}
    <IconButton n="plus" label="Zoom in" onClick={() => by(1.5)} />
  </div>
);
/** Goes back to where a chart or the map opens. It says so in words once `lost`, when that is off the screen. */
export const HomeButton = ({
  n = "target",
  label,
  lost,
  onClick,
}: {
  n?: string;
  label: string;
  lost?: boolean;
  onClick: () => void;
}) =>
  lost ? (
    <button
      // On a tablet or a phone held sideways there is no room for it beside the tabs, so it goes above the zoom buttons.
      className={cn(
        pillLabel,
        "whitespace-nowrap hover:bg-raised max-lg:absolute max-lg:right-0 max-lg:bottom-full max-lg:mb-2 phone:static phone:mb-0",
      )}
      onClick={onClick}
    >
      <Icon n={n} />
      {label}
    </button>
  ) : (
    <div className={pill}>
      <IconButton n={n} label={label} onClick={onClick} />
    </div>
  );
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  onPoint,
  variant = "boxed",
}: {
  items: readonly T[];
  value: T;
  onChange: (t: T) => void;
  /** A mouse, finger or keyboard focus has reached a tab, so it may be opened next. */
  onPoint?: (t: T) => void;
  /** `boxed` sits in a panel; `bar` and `nav` sit in a floating pill, and `nav` squeezes to fit a phone. */
  variant?: "boxed" | "bar" | "nav";
}) {
  const boxed = variant === "boxed";
  return (
    <div
      className={cn("flex", boxed && "rounded-full bg-muted p-[3px]", variant === "nav" && "phone:w-full")}
      role="tablist"
    >
      {items.map((i) => (
        <button
          key={i}
          role="tab"
          aria-selected={i === value}
          className={cn(
            "rounded-full py-[7px] text-center whitespace-nowrap",
            boxed
              ? "px-1 aria-selected:bg-raised aria-selected:shadow-tab pointer-coarse:py-2"
              : "px-3.5 aria-selected:bg-muted",
            variant === "nav"
              ? "flex-auto phone:px-px phone:py-[9px] phone:text-xs phone:max-[350px]:text-[11px] short:px-1.5 short:text-xs"
              : "flex-1",
          )}
          onPointerDown={() => onPoint?.(i)}
          onPointerEnter={() => onPoint?.(i)}
          onFocus={() => onPoint?.(i)}
          onClick={() => onChange(i)}
        >
          {i}
        </button>
      ))}
    </div>
  );
}
/** A scrolling page with its own tabs floating at the top. */
export const Page = ({
  tabs,
  tab,
  startAt,
  children,
  pad,
  className,
}: {
  tabs?: ReactNode;
  /** The page and its open tab. A tab starts at the top, and so does each person's tree, but coming back from another page doesn't. */
  tab: string;
  /** The id of the part to open at, for a link to one story. */
  startAt?: string;
  children: ReactNode;
  pad?: string;
  className?: string;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const now = `${tab} ${root.id}`,
    shown = useRef(now),
    opensAt = useRef(startAt);
  useLayoutEffect(() => {
    if (shown.current === now) return;
    shown.current = now;
    ref.current?.scrollTo(0, 0);
    if (startAt) document.getElementById(startAt)?.scrollIntoView();
  }, [now, startAt]);
  useLayoutEffect(() => {
    const page = ref.current!,
      left = leftAt(shown.current) as { i: number; top: number } | undefined,
      parts = () => [...page.querySelectorAll("li, section, h2, p, [data-id]")];
    const save = () => {
      if (!page.clientHeight) return; // already hidden
      const list = parts();
      let lo = 0,
        hi = list.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (list[mid].getBoundingClientRect().top > 0) hi = mid;
        else lo = mid + 1;
      }
      let i = lo < list.length ? lo : -1;
      // Centered grid rows can vary slightly in top; check a few earlier siblings so we pick the first visible one.
      for (let j = Math.max(0, lo - 8); j < lo; j++) {
        if (list[j].getBoundingClientRect().top > 0) {
          i = j;
          break;
        }
      }
      leave(shown.current, i < 0 ? undefined : { i, top: list[i].getBoundingClientRect().top });
    };
    if (!left && !opensAt.current) return save;
    // By what was at the top, since what is off the screen only has a guessed height until it has been on it.
    const settle = () => {
      const part = left && parts()[left.i];
      if (!left && opensAt.current) document.getElementById(opensAt.current)?.scrollIntoView();
      if (part) page.scrollTop += part.getBoundingClientRect().top - left.top;
    };
    settle();
    const again = requestAnimationFrame(settle),
      // The fonts can arrive after that and wrap the text differently. Once someone has moved, the page is theirs.
      moves = ["wheel", "touchstart", "pointerdown", "keydown"],
      stop = () => {
        document.fonts.removeEventListener("loadingdone", settle);
        for (const m of moves) removeEventListener(m, stop);
      };
    document.fonts.addEventListener("loadingdone", settle);
    for (const m of moves) addEventListener(m, stop, { passive: true });
    return () => {
      cancelAnimationFrame(again);
      stop();
      save();
    };
  }, []);
  return (
    <div
      ref={ref}
      className={cn(
        "absolute inset-0 overflow-auto print:static print:overflow-visible print:p-0",
        pad ?? cn("px-6 pt-[110px] pb-[120px] short:pt-[76px] short:pb-20", tabs && "phone:pt-[132px]"),
        className,
      )}
    >
      {tabs && (
        <div className={cn(pill, "fixed top-5 left-1/2 z-1 -translate-x-1/2 phone:top-[66px] short:top-2")}>
          {tabs}
        </div>
      )}
      {children}
    </div>
  );
};
export const Chips = <T extends string>({
  items,
  value,
  onChange,
}: {
  items: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
}) => (
  <div className="flex flex-wrap justify-center gap-2">
    {items.map((c) => (
      <button
        key={c.id}
        className="group rounded-full bg-muted px-[13px] py-1.5 aria-pressed:bg-primary aria-pressed:text-primary-foreground pointer-coarse:py-2"
        aria-pressed={c.id === value}
        onClick={() => onChange(c.id)}
      >
        {c.label}
        {c.count !== undefined && (
          <small className="ml-1 group-aria-pressed:text-primary-foreground/75">{c.count}</small>
        )}
      </button>
    ))}
  </div>
);
export const FilterInput = ({
  value,
  onChange,
  placeholder,
  mb = "mb-2.5",
  className,
}: {
  value: string;
  onChange: (q: string) => void;
  placeholder: string;
  mb?: string;
  className?: string;
}) => (
  <input
    className={cn(
      mb,
      "block w-full rounded-[10px] bg-muted px-3.5 py-[11px] placeholder:text-foreground-secondary pointer-coarse:text-base phone:text-base",
      className,
    )}
    placeholder={placeholder}
    aria-label="Filter"
    value={value}
    onChange={(e) => onChange(e.target.value)}
  />
);
/** Someone's initials, or their picture when there is one. */
export const Avatar = ({
  text,
  src,
  size = "size-[34px] text-sm",
  className,
}: {
  text: string;
  src?: string;
  size?: string;
  className?: string;
}) => {
  const look = cn(size, "shrink-0 rounded-full bg-avatar text-avatar-foreground", className);
  return src ? (
    <img className={cn(look, "object-cover object-top")} src={src} alt="" decoding="async" />
  ) : (
    <span className={cn("grid place-items-center font-serif italic", look)}>{text}</span>
  );
};
/** A full-width line in a list that opens something. */
export const row =
  "-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-xl px-2 py-[9px] hover:bg-muted";
export const EmptyNote = ({ children }: { children: ReactNode }) => (
  <p className="mt-12 text-center text-foreground-secondary">{children}</p>
);
export function Panel({
  label,
  about,
  onClose,
  children,
}: {
  label: string;
  /** What a relative who knows something would be telling us about. Without it, we don't ask. */
  about?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const drag = useRef<{
    id: number;
    startY: number;
    lastY: number;
    lastT: number;
    vy: number;
    dy: number;
  } | null>(null);
  const settleTimer = useRef(0);
  // Going from one person to the next only changes what is in it.
  const [opening] = useState(() => !document.querySelector("aside"));
  useLayoutEffect(() => {
    const panel = ref.current!;
    panel.focus({ preventScroll: true });
    panel.scrollTo(0, 0);
    // A trackpad pinch can move the visible part of the page past the side panel’s close button.
    const viewport = window.visualViewport;
    if (!viewport) return;
    const fit = () => {
      const { scale, offsetTop, offsetLeft, width, height } = viewport;
      if (scale <= 1 || isPhone()) {
        panel.style.margin = "";
        return;
      }
      // When the panel is wider than the screen, let the reader pan across it.
      const right = width >= panel.offsetWidth + 20 ? innerWidth - offsetLeft - width : 0;
      panel.style.margin = `${offsetTop}px ${right}px ${innerHeight - offsetTop - height}px 0`;
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, []);
  useEffect(() => () => clearTimeout(settleTimer.current), []);
  const onBarPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "touch" || !isPhone()) return;
    if ((e.target as Element).closest("button, a")) return;
    clearTimeout(settleTimer.current);
    settleTimer.current = 0;
    drag.current = {
      id: e.pointerId,
      startY: e.clientY,
      lastY: e.clientY,
      lastT: e.timeStamp,
      vy: 0,
      dy: 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (ref.current) ref.current.style.transition = "none";
  };
  const onBarPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = Math.max(0, e.clientY - d.startY),
      dt = Math.max(1, e.timeStamp - d.lastT);
    d.vy = (e.clientY - d.lastY) / dt;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    d.dy = dy;
    const aside = ref.current;
    if (!aside) return;
    aside.style.transition = "none";
    aside.style.transform = dy > 0 ? `translateY(${dy}px)` : "";
  };
  const onBarPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    const aside = ref.current;
    if (!aside) return;
    if (d.dy > 90 || (d.dy > 30 && d.vy > 0.5)) {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        aside.style.transition = "";
        aside.style.transform = "";
        onClose();
        return;
      }
      aside.style.transition = "transform 160ms ease-out";
      aside.style.transform = "translateY(100%)";
      settleTimer.current = window.setTimeout(() => {
        settleTimer.current = 0;
        onClose();
      }, 160);
      return;
    }
    if (d.dy > 0) {
      aside.style.transition = "transform 0.2s ease-out";
      aside.style.transform = "";
      settleTimer.current = window.setTimeout(() => {
        settleTimer.current = 0;
        if (ref.current) ref.current.style.transition = "";
      }, 200);
    } else {
      aside.style.transition = "";
      aside.style.transform = "";
    }
  };
  return (
    <aside
      className={cn(
        "absolute top-2.5 right-2.5 bottom-2.5 z-3 w-[min(440px,60vw)] overflow-auto overscroll-contain rounded-[22px] bg-surface px-6 pb-8 shadow-panel focus:outline-0 print:hidden phone:top-auto phone:right-2 phone:bottom-2 phone:left-2 phone:h-[72dvh] phone:w-auto",
        opening && "animate-panel phone:animate-sheet",
      )}
      ref={ref}
      tabIndex={-1}
      aria-label={label}
    >
      <div
        className="sticky top-0 z-1 -mx-6 bg-linear-to-b from-surface from-75% to-transparent px-6 pt-3.5 pb-1 phone:touch-none phone:pt-2.5"
        onPointerDown={onBarPointerDown}
        onPointerMove={onBarPointerMove}
        onPointerUp={onBarPointerEnd}
        onPointerCancel={onBarPointerEnd}
      >
        <div
          className="mx-auto mb-1.5 hidden h-1 w-9 rounded-full bg-border-strong/80 phone:block"
          aria-hidden="true"
        />
        <div className="-mr-2.5 flex justify-end">
          {about && <KnowSomething about={about} />}
          <Share />
          <IconButton n="x" label="Close" onClick={onClose} />
        </div>
      </div>
      {children}
    </aside>
  );
}
export const PanelTitle = ({ children }: { children: ReactNode }) => (
  <h1 className="font-serif text-[28px]/[1.15] text-balance">{children}</h1>
);
