import { useLayoutEffect, useRef } from "react";

import { isPhone } from "@/lib/utils";

const MOVE = { duration: 520, easing: "cubic-bezier(0.4, 0, 0.2, 1)" };
const inViewRect = (r: DOMRect) => r.bottom > 120 && r.top < innerHeight - 80;
/**
 * Makes room for the open panel, by changing the list's class from `wide` to `room`. On a phone it covers the list instead.
 * Cards are marked `data-id`; headings, and the controls in anything marked `data-moves`, slide along with them.
 * What was opened stays where it is on screen.
 */
export function useRoom(open: boolean, opened: string | undefined, wide: string, room: string) {
  const ref = useRef<HTMLDivElement>(null),
    last = useRef<string>(undefined);
  const was = useRef<boolean>(undefined);
  useLayoutEffect(() => {
    if (opened) last.current = opened;
  }, [opened]);
  useLayoutEffect(() => {
    const el = ref.current!,
      page = el.offsetParent!,
      cards = [...el.querySelectorAll<HTMLElement>("[data-id]")],
      titles = [...el.querySelectorAll<HTMLElement>("h2, [data-moves] :is(input, button)")],
      first = was.current === undefined;
    if (was.current === open) return;
    was.current = open;
    const card = cards.find((c) => c.dataset.id === last.current);
    if (first) {
      card?.scrollIntoView({ block: "center" });
      return;
    }
    if (!open) card?.focus({ preventScroll: true });
    if (isPhone()) return;
    const animateAside = () => {
      const aside = document.querySelector("aside");
      if (!aside) return;
      for (const a of aside.getAnimations()) a.cancel();
      aside.animate(
        [{ transform: "translateX(calc(100% + 10px))", opacity: 1 }, { transform: "none" }],
        MOVE,
      );
    };
    const settle = () => {
      for (const c of [...cards, ...titles]) for (const move of c.getAnimations()) move.cancel();
    };
    const shape = el.className,
      where = (list: HTMLElement[] = cards) => list.map((c) => c.getBoundingClientRect());
    if (cards.length > 300) {
      el.className = open ? wide : room;
      let stay: HTMLElement | undefined,
        stayBeforeTop = 0;
      const cardRect = card?.getBoundingClientRect();
      if (card && cardRect && inViewRect(cardRect)) {
        stay = card;
        stayBeforeTop = cardRect.top;
      } else {
        for (const c of cards) {
          const r = c.getBoundingClientRect();
          if (inViewRect(r)) {
            stay = c;
            stayBeforeTop = r.top;
            break;
          }
        }
      }
      el.className = shape;
      if (stay) page.scrollTop += stay.getBoundingClientRect().top - stayBeforeTop;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) animateAside();
      return;
    }
    // One that is still moving would be measured where it is on its way to, not where it belongs.
    settle();
    el.className = open ? wide : room;
    const before = where(),
      titlesBefore = where(titles),
      picture = (n: number) => cards[n].querySelector("img")?.getBoundingClientRect().height,
      picturesBefore = before.map((b, n) => (b.bottom > 0 && b.top < innerHeight ? picture(n) : undefined));
    el.className = shape;
    const inView = (c?: HTMLElement) => {
        const r = c && before[cards.indexOf(c)];
        return !!r && inViewRect(r);
      },
      stay = inView(card) ? card : cards.find(inView),
      i = stay ? cards.indexOf(stay) : -1;
    if (i >= 0) page.scrollTop += cards[i].getBoundingClientRect().top - before[i].top;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Batch all post-scroll DOM reads before any .animate() writes so reads and writes never interleave.
    const titlesAfter = where(titles),
      after = where(),
      picturesAfter = after.map((now, n) => {
        const then = before[n];
        if ((now.bottom < 0 || now.top > innerHeight) && (then.bottom < 0 || then.top > innerHeight))
          return undefined;
        return picturesBefore[n] ? picture(n) : undefined;
      }),
      columns = (at: DOMRect[]) => new Set(at.map((r) => Math.round(r.left))).size,
      slide = columns(before) === columns(after);
    // The panel comes in as the list makes room for it, not on top of it.
    animateAside();
    for (const [n, now] of titlesAfter.entries()) {
      const then = titlesBefore[n];
      titles[n].animate(
        [
          { transform: `translate(${then.left - now.left}px, ${then.top - now.top}px)` },
          { transform: "none" },
        ],
        MOVE,
      );
    }
    for (const [n, now] of after.entries()) {
      const then = before[n];
      if ((now.bottom < 0 || now.top > innerHeight) && (then.bottom < 0 || then.top > innerHeight)) continue;
      // Sized by its picture, which would jump if it were stretched along with the words under it.
      const tall =
        picturesBefore[n] && picturesAfter[n]
          ? picturesBefore[n] / picturesAfter[n]
          : then.height / now.height;
      // Where fewer fit side by side the cards change rows, and fade in there instead of flying across each other.
      if (slide || cards[n] !== stay)
        cards[n].animate(
          slide
            ? [
                {
                  transformOrigin: "0 0",
                  transform: `translate(${then.left - now.left}px, ${then.top - now.top}px) scale(${then.width / now.width}, ${tall})`,
                },
                { transformOrigin: "0 0", transform: "none" },
              ]
            : [{ opacity: 0 }, { opacity: 1 }],
          MOVE,
        );
    }
    // Turning a phone sideways changes where they were going.
    addEventListener("resize", settle);
    return () => removeEventListener("resize", settle);
  }, [open, wide, room]);
  return ref;
}
