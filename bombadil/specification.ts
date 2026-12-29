// What Bombadil does on the site, and what must always be true while it does.
// Each check reads a list of what is wrong, so a failure says what it saw. A failure is a claim, not a verdict:
// look at the screenshot first, then fix the site, or fix the check if the check is wrong.
import { always, eventually, now, type Cell } from "@antithesishq/bombadil";
import { actions, extract, weighted, type ActionTemplate, type State } from "@antithesishq/bombadil/browser";
import { clicks, inputs, navigation, scroll } from "@antithesishq/bombadil/browser/defaults/actions";

// Fails on any console error (security policy blocks included), failed page, exception or unhandled rejection.
export {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from "@antithesishq/bombadil/browser/defaults/properties";

const never = (wrong: Cell<string[]>) => always(() => wrong.current.length === 0);
/** For things that are briefly true while a page loads or a panel opens. */
const notForLong = (wrong: Cell<string[]>) =>
  always(
    now(() => wrong.current.length > 0).implies(
      eventually(() => wrong.current.length === 0).within(5, "seconds"),
    ),
  );

// ---------------------------------------------------------------------------------------------------------------
// Text and pictures
// ---------------------------------------------------------------------------------------------------------------

const brokenText = extract(({ document }: State) => [
  ...(/.{0,40}(\bundefined\b|\bNaN\b|\[object Object\]).{0,40}/
    .exec(document.body?.innerText ?? "")
    ?.slice(0, 1) ?? []),
  // The tree and the map are placed with numbers that can go wrong without any text showing it.
  ...Array.from(document.querySelectorAll("svg [transform], svg [d]"))
    .filter((e) => /NaN|Infinity|undefined/.test(`${e.getAttribute("transform")}${e.getAttribute("d")}`))
    .slice(0, 3)
    .map((e) => e.outerHTML.slice(0, 150)),
]);
export const noBrokenText = never(brokenText);

const brokenImages = extract(({ document }: State) =>
  Array.from(document.images)
    .filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc)
    .slice(0, 5)
    .map((i) => i.currentSrc),
);
export const noBrokenImages = notForLong(brokenImages);

const errorScreen = extract(({ document }: State) =>
  Array.from(document.querySelectorAll('[role="alert"]')).map((e) => (e.textContent ?? "").slice(0, 200)),
);
export const neverShowsTheErrorScreen = never(errorScreen);

// ---------------------------------------------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------------------------------------------

// The pages scroll inside a box, so look at every box that scrolls and not only the document.
// One thing is meant to scroll sideways: the strip of pictures on a person.
const sideways = extract(({ document, window }: State) =>
  Array.from(document.querySelectorAll("html, main *, [role=dialog], [role=dialog] *"))
    .filter((e) => e.scrollWidth > e.clientWidth + 1 && !e.closest("svg"))
    .filter((e) => e.matches("html") || /auto|scroll/.test(window.getComputedStyle(e).overflowX))
    .filter((e) => !(e.matches("aside .flex") && e.querySelector("img")))
    .map((e) => `${e.tagName} ${e.getAttribute("aria-label") ?? ""} by ${e.scrollWidth - e.clientWidth}px`),
);
export const neverScrollsSideways = never(sideways);

// The floating bars must stay on screen and clear of each other. Panels, dialogs and the open list of whose tree to see may cover them.
const covered = extract(({ document, window }: State) =>
  Array.from(
    document.querySelectorAll(
      "main > nav button, main > div > button, main > div > div > button, main > div [role=tab]",
    ),
  )
    .filter((e) => !document.querySelector("[role=dialog]") && !e.closest(".overflow-auto, aside"))
    .filter((e) => e.getClientRects().length > 0)
    .flatMap((e) => {
      const r = e.getBoundingClientRect(),
        name = e.getAttribute("aria-label") ?? e.textContent ?? "?";
      if (r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight)
        return [`${name} is off the screen`];
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !top ||
        top === document.documentElement ||
        e.contains(top) ||
        top.closest("aside, [aria-label='Whose tree']")
        ? []
        : [
            `${name} is under ${(top.getAttribute("aria-label") ?? top.textContent ?? top.tagName).slice(0, 40)}`,
          ];
    }),
);
export const barsAreNeverCovered = never(covered);
// While one person's tree fades into another's, the bare page is on top of everything and takes the taps.
// An open search or picture does that on purpose, to close when tapped outside.
const fading = extract(({ document, window }: State) =>
  !document.querySelector("[role=dialog]") &&
  document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2) === document.documentElement
    ? ["the page takes no taps"]
    : [],
);
export const fadesEnd = notForLong(fading);

// ---------------------------------------------------------------------------------------------------------------
// Screen readers
// ---------------------------------------------------------------------------------------------------------------

const unnamed = extract(({ document }: State) =>
  Array.from(document.querySelectorAll("button, a[href], [role=button], input, img, [role=dialog], aside"))
    .filter((e) => {
      if (e.matches("img")) return !e.hasAttribute("alt"); // alt="" marks a decorative picture
      const by = document.getElementById(e.getAttribute("aria-labelledby") ?? "")?.textContent ?? "",
        own = e.matches("input, aside, [role=dialog]") ? "" : (e.textContent ?? "");
      return !`${e.getAttribute("aria-label") ?? ""}${by}${own}`.trim();
    })
    .slice(0, 5)
    .map((e) => e.outerHTML.slice(0, 150)),
);
export const everythingHasAName = never(unnamed);

const repeatedIds = extract(({ document }: State) => {
  const ids = Array.from(document.querySelectorAll("[id]"), (e) => e.id);
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))].slice(0, 5);
});
export const idsAreUnique = never(repeatedIds);

const deadNotes = extract(({ document }: State) =>
  Array.from(document.querySelectorAll('a[href^="#"]'), (a) => a.getAttribute("href")!)
    .filter((h) => !document.getElementById(h.slice(1)))
    .slice(0, 5),
);
export const footnotesGoSomewhere = never(deadNotes);

// ---------------------------------------------------------------------------------------------------------------
// How this site should behave
// ---------------------------------------------------------------------------------------------------------------

/** What is on screen, in the words run.ts uses to check that a run got everywhere. */
const screen = extract(({ document, window }: State) => {
  const q = new URLSearchParams(window.location.search),
    dialog = document.querySelector("[role=dialog]"),
    panel = document.querySelector("aside:not([aria-label=Loading]) h1");
  return [
    document.querySelector('nav [aria-selected="true"]')?.textContent ?? "",
    panel ? (["person", "place", "maybe", "leads", "artifact"].find((k) => q.has(k)) ?? "") : "",
    dialog
      ? ({ Search: "search", "Family password": "password", "Find a relative": "pick" }[
          dialog.querySelector("input")?.ariaLabel ?? ""
        ] ?? "artifact")
      : "",
  ].filter(Boolean);
});
/** Links people text each other only work if the address and the screen agree. */
const addressDisagrees = extract(({ document, window }: State) => {
  const q = new URLSearchParams(window.location.search),
    views = ["relatives", "artifacts", "timeline", "places", "summary"],
    view = views.find((v) => window.location.pathname.split("/").includes(v)) ?? "ancestors",
    tab = document.querySelector('nav [aria-selected="true"]')?.textContent?.toLowerCase(),
    // In Artifacts one opens in the panel, unless it is asked to fill the screen.
    beside = view === "artifacts" && q.has("artifact") && !q.has("full") && !q.has("person"),
    wantsPanel = beside || q.has("person") || q.has("place") || q.has("maybe") || q.has("leads"),
    panel = !!document.querySelector("aside:not([aria-label=Loading]) h1"),
    viewer = !!document.querySelector("[role=dialog]:not(:has(input))");
  return [
    tab === view ? "" : `address says ${view}, tab says ${tab}`,
    wantsPanel === panel ? "" : `panel is ${panel ? "open" : "closed"} at ${window.location.search}`,
    (q.has("artifact") && !beside) === viewer
      ? ""
      : `viewer is ${viewer ? "open" : "closed"} at ${window.location.search}`,
  ].filter(Boolean);
});
export const addressMatchesTheScreen = notForLong(addressDisagrees);

const stillLoading = extract(({ document }: State) =>
  Array.from(document.querySelectorAll("[role=status]"), (e) => e.getAttribute("aria-label") ?? "loading")
    .concat(document.querySelector("main") ? [] : "blank page")
    .slice(0, 3),
);
export const alwaysFinishesLoading = notForLong(stillLoading);

/** Living people appear by name only. The data checks enforce it too; this is what a visitor would see. */
const livingDetails = extract(({ document }: State) =>
  Array.from(document.querySelectorAll("aside"))
    .filter((e) => /· Living$/.test(e.querySelector("header small")?.textContent?.trim() ?? ""))
    .flatMap((e) =>
      Array.from(e.querySelectorAll("h2"), (h) => h.textContent ?? "")
        .filter((h) => h === "Life events")
        .map((h) => `${e.getAttribute("aria-label")} shows ${h}`),
    ),
);
export const livingPeopleAreNamesOnly = never(livingDetails);

// ---------------------------------------------------------------------------------------------------------------
// Performance
// ---------------------------------------------------------------------------------------------------------------

// Counts and structure only, never milliseconds: six browsers share the computer. Memory, node and listener totals from
// `resources` are no use either. They include pages the browser hasn't thrown away yet, so they climb without a leak.
const resourceOverload = extract(({ document }: State) => {
  const n = document.querySelectorAll("*").length;
  return n > 30_000 ? [`${n} elements on the page (limit 30000)`] : [];
});
export const resourcesStayBounded = never(resourceOverload);

/** Only the full-screen artifact viewer should load full-resolution /artifacts/ images; everywhere else uses /thumbs/. */
const fullImagesOutsideViewer = extract(({ document }: State) =>
  Array.from(document.images)
    .filter((i) => !i.closest("[role=dialog]") && /\/artifacts\//.test(i.currentSrc || i.src))
    .slice(0, 3)
    .map((i) => i.currentSrc || i.src),
);
export const thumbnailsOutsideViewer = never(fullImagesOutsideViewer);

const duplicateRestFetches = extract(({ window }: State) => {
  const hits = window.performance
    .getEntriesByType("resource")
    .filter((e) => /\/assets\/rest-[^/]+\.json$/.test(e.name));
  return hits.length > 1 ? [`rest.json fetched ${hits.length} times`] : [];
});
export const restDataFetchedOnce = never(duplicateRestFetches);

// ---------------------------------------------------------------------------------------------------------------
// What it does
// ---------------------------------------------------------------------------------------------------------------

// Links to sources leave the site.
const leaves = extract(({ document }: State) =>
  Array.from(document.querySelectorAll('a[target="_blank"]'), (a) => (a.textContent ?? "").trim()),
);
const clicked = (a: ActionTemplate) =>
  typeof a === "object" && "Click" in a ? a.Click.fingerprint : undefined;
const label = (a: ActionTemplate) => {
  const f = clicked(a);
  return (f?.accessibleName ?? f?.textContent ?? "").trim();
};
const safe = clicks.filter(
  (a) =>
    !leaves.current.includes((clicked(a)?.textContent ?? "").trim()) && !leaves.current.includes(label(a)),
);
// The tree has hundreds of names and the rest of the site a few dozen buttons. Picked evenly, a run never leaves the
// tree, so each kind of thing to press gets its own share.
const isShape = (a: ActionTemplate) => clicked(a)?.tag === "g"; // a name on the tree or a dot on the map
const isPlace = (a: ActionTemplate) => /, \d+ events$/.test(label(a)); // one place, where other dots only zoom in
const isTab = (a: ActionTemplate) => clicked(a)?.role === "tab";
const isWayOut = (a: ActionTemplate) => label(a) === "Close";
const isTool = (a: ActionTemplate) => ["Search", "Still to find"].includes(label(a).replace("⌘K", "").trim());

const typing = extract(({ document }: State) => document.activeElement?.tagName === "INPUT");
const words = actions(() => [
  { TypeText: { text: { Regexp: "(sam|clara|linden|halstead|navarro|census|18[0-9]{2}|maine|zzz)" } } },
]);
const press = (code: number) => ({ PressKey: { code } });
const keys = actions(() => [press(13), press(27), press(37), press(38), press(39), press(40)]);

const chart = extract(({ document, window }: State) =>
  document.querySelector("main > svg") && !document.querySelector("[role=dialog]")
    ? { x: window.innerWidth / 4, y: window.innerHeight / 5 }
    : null,
);
const WHEEL = 400.0244140625; // 100 steps of a mouse wheel on a Mac; other amounts there are a trackpad's swipe
/** Drags the tree or the map around, and zooms it with the wheel. */
const moveChart = actions(() => {
  const c = chart.current;
  if (!c) return [];
  const drag = (x: number, y: number) => ({
    MouseDrag: { from: c, to: { x: c.x + x, y: c.y + y }, steps: 5, delayMillis: 5 },
  });
  const zoom = (y: number) => ({ Scroll: { origin: c, delta: { x: 0, y } } });
  return [drag(80, 0), drag(-60, 0), drag(0, 60), drag(0, -40), zoom(-WHEEL), zoom(WHEEL)];
});

let start: { width: number; height: number } | undefined;
const screenSize = extract(({ window }: State) => ({ width: window.innerWidth, height: window.innerHeight }));
/** Turns the phone sideways, opens its keyboard, and puts it back. */
const resize = actions(() => {
  start ??= screenSize.current;
  const { width, height } = start;
  if (screenSize.current.width !== width || screenSize.current.height !== height)
    return [{ SetViewport: { width, height } }];
  return Math.min(width, height) < 600
    ? [
        { SetViewport: { width: height, height: width } },
        { SetViewport: { width, height: Math.round(height * 0.6) } },
      ]
    : [];
});
const resized = () => !!start && screenSize.current.width !== start.width;

export const explore = weighted([
  [40, safe.filter((a) => !isShape(a) && !isTab(a) && !isWayOut(a) && !isTool(a))],
  [15, safe.filter(isShape)],
  [8, safe.filter(isPlace)],
  [25, safe.filter(isTab)],
  [15, safe.filter(isWayOut)],
  [6, safe.filter(isTool)],
  [25, words.when(typing)],
  [10, inputs],
  [8, keys],
  [25, scroll],
  [10, moveChart],
  [6, navigation],
  [2, resize],
  [10, resize.when(resized)],
]);
// Only here so every step records `screen`.
export const recordsWhereItIs = always(() => Array.isArray(screen.current));
