import { select } from "d3-selection";
import { zoom, zoomIdentity, zoomTransform, type D3ZoomEvent, type ZoomTransform } from "d3-zoom";
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

import { leave, leftAt } from "@/lib/left-at";

type ZoomEvent = D3ZoomEvent<Element, unknown>;
type Point = [number, number];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const isMac = navigator.platform.startsWith("Mac") && !navigator.maxTouchPoints; // an iPad says it is a Mac
/** Two fingers swiping on a Mac's trackpad. A pinch arrives as a wheel with Ctrl held, and a mouse wheel turns in steps. */
function isSwipe(e: WheelEvent) {
  if (!isMac || e.ctrlKey || e.metaKey || e.deltaMode) return false;
  const steps = (Math.abs(e.deltaY) * devicePixelRatio) / 4.000244140625; // one step of a mouse wheel on a Mac
  return e.deltaX !== 0 || Math.abs(steps - Math.round(steps)) > 2e-5;
}
export interface ZoomOptions {
  /** Called synchronously on every d3 zoom/pan/glide frame (and initial/resize transform). */
  onZoom?: (t: ZoomTransform) => void;
  /** When true, skips React `setT` on every frame (caller uses `onZoom` + refs for 60fps updates). */
  direct?: boolean;
  /** Enable flick momentum glide on drag end (default: true). */
  glide?: boolean;
}
export function useZoom(
  ref: RefObject<Element | null>,
  /** Opens where a drawing with the same key was left, starting with the name of the page. */
  key: string,
  home: () => ZoomTransform,
  extent: [number, number],
  /** For the map: how far it can be dragged. It also zooms faster, glides after a flick and zooms on a double tap. */
  edges?: [Point, Point],
  /** How much of each side of the screen is taken: left, top, right, bottom. The edges then stop there, and nothing goes past them. */
  taken?: [number, number, number, number],
  options?: ZoomOptions,
) {
  const [t, setT] = useState(zoomIdentity);
  // A hand often slips a little on a click, and d3 would count one pixel as a drag.
  const [z] = useState(() => zoom<Element, unknown>().scaleExtent(extent).clickDistance(8).duration(0));
  const gliding = useRef(0);
  const tweenRaf = useRef(0);
  const isMap = useRef(!!edges);
  const homeRef = useRef(home);
  const takenRef = useRef(taken);
  const onZoomRef = useRef(options?.onZoom);
  const directRef = useRef(options?.direct);
  const glideRef = useRef(options?.glide ?? true);
  const lastEdges = useRef<[Point, Point] | undefined>(undefined);
  const lastExtent = useRef<[number, number]>(extent);
  const start = useRef(zoomIdentity); // where it opened, to tell whether anything has been moved
  const goingTo = useRef<ZoomTransform>(undefined); // while on the way somewhere
  const keyRef = useRef(key);
  useLayoutEffect(() => {
    keyRef.current = key;
    homeRef.current = home;
    takenRef.current = taken;
    onZoomRef.current = options?.onZoom;
    directRef.current = options?.direct;
    glideRef.current = options?.glide ?? true;
    if (
      edges &&
      (!lastEdges.current ||
        edges[0][0] !== lastEdges.current[0][0] ||
        edges[0][1] !== lastEdges.current[0][1] ||
        edges[1][0] !== lastEdges.current[1][0] ||
        edges[1][1] !== lastEdges.current[1][1])
    ) {
      lastEdges.current = edges;
      z.translateExtent(edges);
    }
    if (extent[0] !== lastExtent.current[0] || extent[1] !== lastExtent.current[1]) {
      lastExtent.current = extent;
      z.scaleExtent(extent);
    }
  });
  /** d3 stops a drag at the edges, but goes wherever it is sent. */
  const kept = useCallback(
    (to: ZoomTransform) =>
      takenRef.current
        ? z.constrain()(to, z.extent().call(ref.current!, undefined), z.translateExtent())
        : to,
    [ref, z],
  );
  const stopMotion = useCallback(() => {
    cancelAnimationFrame(gliding.current);
    gliding.current = 0;
    cancelAnimationFrame(tweenRaf.current);
    tweenRaf.current = 0;
    goingTo.current = undefined;
  }, []);
  const tweenTo = useCallback(
    (there: ZoomTransform, durationMs: number) => {
      const element = ref.current;
      if (!element) return;
      stopMotion();
      if (calm() || durationMs <= 0) {
        select(element).call(z.transform, there);
        return;
      }
      const from = zoomTransform(element),
        t0 = performance.now();
      goingTo.current = there;
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / durationMs);
        let next = there;
        if (p < 1) {
          const e = easeOutCubic(p),
            k = from.k * (there.k / from.k) ** e,
            u = Math.abs(there.k - from.k) < 1e-9 ? e : (k - from.k) / (there.k - from.k);
          next = zoomIdentity
            .translate(from.x + (there.x - from.x) * u, from.y + (there.y - from.y) * u)
            .scale(k);
        }
        select(element).call(z.transform, next);
        if (p < 1) {
          tweenRaf.current = requestAnimationFrame(step);
        } else {
          tweenRaf.current = 0;
          if (goingTo.current === there) goingTo.current = undefined;
        }
      };
      tweenRaf.current = requestAnimationFrame(step);
    },
    [ref, z, stopMotion],
  );
  // Before the first paint, or the chart shows for a moment at full size in the corner.
  useLayoutEffect(() => {
    const element = ref.current!,
      s = select(element),
      b = z,
      size = () => [element.clientWidth, element.clientHeight];
    // d3's own way of measuring throws while the chart is hidden, which it is as the next view loads.
    b.extent(() => {
      const [left, top, right, bottom] = takenRef.current ?? [0, 0, 0, 0];
      return [
        [left, top],
        [Math.max(left + 1, element.clientWidth - right), Math.max(top + 1, element.clientHeight - bottom)],
      ];
    });
    if (isMap.current) {
      b.wheelDelta(
        (e) => -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002) * (e.ctrlKey ? 12 : 3.5),
      );
    }
    let last = zoomIdentity,
      at = 0,
      v: Point = [0, 0], // pixels per millisecond
      pinched = false;
    b.on("start", (e: ZoomEvent) => {
      if (!e.sourceEvent) return;
      stopMotion();
      [last, at, v, pinched] = [e.transform, performance.now(), [0, 0], false];
    })
      .on("zoom", (e: ZoomEvent) => {
        const next = e.transform;
        onZoomRef.current?.(next);
        if (!directRef.current) setT(next);
        if (!e.sourceEvent || !glideRef.current) return;
        const now = performance.now(),
          ms = Math.max(1, now - at),
          keep = Math.exp(-ms / 40);
        if (next.k !== last.k) {
          pinched = true;
          v = [0, 0];
        } else {
          v = [
            v[0] * keep + ((next.x - last.x) / ms) * (1 - keep),
            v[1] * keep + ((next.y - last.y) / ms) * (1 - keep),
          ];
        }
        [last, at] = [next, now];
      })
      .on("end", (e: ZoomEvent) => {
        let then = performance.now();
        // A finger that stopped before it lifted meant to stop the map there.
        if (
          !e.sourceEvent ||
          !glideRef.current ||
          pinched ||
          calm() ||
          then - at > 60 ||
          Math.hypot(...v) < 0.15
        )
          return;
        const glide = (now: number) => {
          const ms = Math.min(50, Math.max(0, now - then)),
            { k } = zoomTransform(element);
          then = now;
          v = [v[0] * Math.exp(-ms / 350), v[1] * Math.exp(-ms / 350)];
          s.call(b.translateBy, (v[0] * ms) / k, (v[1] * ms) / k);
          if (Math.hypot(...v) > 0.02) gliding.current = requestAnimationFrame(glide);
        };
        gliding.current = requestAnimationFrame(glide);
      });
    let [w, h] = size();
    start.current = kept(homeRef.current());
    const left = leftAt(keyRef.current) as { t: ZoomTransform; w: number; h: number } | undefined,
      /** The same spot in the middle of a screen that was another size. */
      resized = (was: ZoomTransform, dw: number, dh: number) =>
        kept(zoomIdentity.translate(was.x + dw / 2, was.y + dh / 2).scale(was.k));
    s.call(b).call(b.transform, left ? resized(left.t, w - left.w, h - left.h) : start.current);
    if (!isMap.current) s.on("dblclick.zoom", null);
    else {
      s.on("dblclick.zoom", (e: MouseEvent | TouchEvent) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        const pt = "changedTouches" in e ? e.changedTouches[0] : e;
        if (!pt) return;
        const rect = element.getBoundingClientRect(),
          px = pt.clientX - rect.left,
          py = pt.clientY - rect.top,
          from = zoomTransform(element),
          [k0, k1] = b.scaleExtent(),
          nextK = Math.max(k0, Math.min(k1, from.k * ("shiftKey" in e && e.shiftKey ? 0.5 : 2))),
          raw = zoomIdentity
            .translate(px, py)
            .scale(nextK)
            .translate((from.x - px) / from.k, (from.y - py) / from.k),
          there = b.constrain()(raw, b.extent().call(element, undefined), b.translateExtent());
        tweenTo(there, 250);
      });
    }
    b.filter((e: WheelEvent | MouseEvent | TouchEvent) =>
      "deltaY" in e ? !isSwipe(e) : !e.ctrlKey && !("button" in e && e.button),
    );
    s.on("wheel.swipe", (e: WheelEvent) => {
      // At the scale limit d3 lets the next pinch zoom the whole page, clipping the controls.
      if (e.ctrlKey && e.deltaY < 0) e.preventDefault();
      if (!isSwipe(e)) return;
      e.preventDefault(); // or a sideways swipe goes back a page
      stopMotion();
      const { k } = zoomTransform(element);
      s.call(b.translateBy, -e.deltaX / k, -e.deltaY / k);
    });
    // Safari on a Mac has its own events for a pinch.
    if (isMac) {
      let from = 1;
      s.on("gesturestart.pinch", (e: Event) => {
        e.preventDefault();
        stopMotion();
        from = zoomTransform(element).k;
      }).on("gesturechange.pinch", (e: Event) => {
        e.preventDefault();
        const { scale, clientX, clientY } = e as Event & {
          scale: number;
          clientX: number;
          clientY: number;
        };
        s.call(b.scaleTo, from * scale, [clientX, clientY]);
      });
    }
    // A phone's keyboard, address bar or rotation resizes the page: keep the same spot in the middle,
    // and start over only if nothing has been moved yet.
    // It waits for the page to be drawn at its new size, which `home` and `taken` are worked out from.
    let turning = 0;
    const resize = () => {
      cancelAnimationFrame(turning);
      turning = requestAnimationFrame(() => {
        turning = 0;
        if (!ref.current || !element.clientWidth || !element.clientHeight) return; // already leaving, while the next view loads
        const [w1, h1] = size(),
          dw = w1 - w,
          dh = h1 - h,
          prevStart = start.current;
        [w, h] = [w1, h1];
        start.current = kept(homeRef.current());
        if (goingTo.current) {
          const target =
            goingTo.current.toString() === prevStart.toString()
              ? start.current
              : resized(goingTo.current, dw, dh);
          tweenTo(target, 200);
          return;
        }
        stopMotion();
        const now = zoomTransform(element),
          untouched = now.toString() === prevStart.toString();
        s.call(b.transform, untouched ? start.current : resized(now, dw, dh));
      });
    };
    addEventListener("resize", resize);
    return () => {
      removeEventListener("resize", resize);
      cancelAnimationFrame(turning);
      const last = goingTo.current ?? zoomTransform(element),
        moved = last.toString() !== start.current.toString();
      stopMotion();
      leave(keyRef.current, moved ? { t: last, w, h } : undefined);
      s.on(".zoom", null).on(".swipe", null).on(".pinch", null);
    };
  }, [ref, kept, z, stopMotion, tweenTo]);
  const go = useCallback(
    (to: ZoomTransform) => {
      tweenTo(kept(to), 480);
    },
    [kept, tweenTo],
  );
  const by = useCallback(
    (k: number) => {
      const svg = ref.current!,
        from = goingTo.current ?? zoomTransform(svg),
        [k0, k1] = z.scaleExtent(),
        nextK = Math.max(k0, Math.min(k1, from.k * k)),
        cx = svg.clientWidth / 2,
        cy = svg.clientHeight / 2,
        raw = zoomIdentity
          .translate(cx, cy)
          .scale(nextK)
          .translate((from.x - cx) / from.k, (from.y - cy) / from.k),
        there = isMap.current
          ? z.constrain()(raw, z.extent().call(svg, undefined), z.translateExtent())
          : kept(raw);
      tweenTo(there, 180);
    },
    [ref, kept, z, tweenTo],
  );
  const reset = useCallback(() => go(homeRef.current()), [go]);
  /** For when the drawing itself changes: goes to its new home, starting `from` somewhere if given. */
  const rehome = useCallback(
    (from?: ZoomTransform) => {
      if (from) select(ref.current!).call(z.transform, from);
      start.current = kept(homeRef.current());
      go(start.current);
    },
    [ref, go, kept, z],
  );
  const untouched = useCallback(
    () => zoomTransform(ref.current!).toString() === start.current.toString(),
    [ref],
  );
  return { t, go, by, reset, rehome, untouched };
}
