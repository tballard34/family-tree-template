import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { PanelSkeleton, ViewSkeleton } from "@/components/skeletons";
import { TreeMenu } from "@/components/TreeMenu";
import { hasCousins, root, siteTitle, waiting } from "@/lib/fan";
import { later } from "@/lib/later";
import { forget, leave, leftAt } from "@/lib/left-at";
import { useTheme } from "@/lib/theme";
import type { Item } from "@/lib/tree";
import { navigate, toTree, useTree, useUrlState, VIEWS, type View } from "@/lib/url-state";
import { cn, isPhone } from "@/lib/utils";
import type { Person } from "@/types";
import { Icon, IconButton, Panel, pill, pillLabel, Tabs } from "@/ui";
import { TreeView } from "@/views/TreeView";

// Only the fan chart is in the first download. Panels and search warm up after first paint; other views load on demand.
const panels = later(() => import("@/Side")),
  pages = later(() => import("@/views/Pages")),
  map = later(() => import("@/views/PlacesView")),
  relatives = later(() => import("@/views/RelativesView")),
  search = later(() => import("@/Search"));
const PersonPanel = panels.view((m) => m.PersonPanel),
  PlacePanel = panels.view((m) => m.PlacePanel),
  MaybePanel = panels.view((m) => m.MaybePanel),
  LeadsPanel = panels.view((m) => m.LeadsPanel),
  ArtifactPanel = panels.view((m) => m.ArtifactPanel);
const ArtifactsView = pages.view((m) => m.ArtifactsView),
  TimelineView = pages.view((m) => m.TimelineView),
  SummaryView = pages.view((m) => m.SummaryView),
  Viewer = pages.view((m) => m.Viewer);
const PlacesView = map.view((m) => m.PlacesView),
  RelativesView = relatives.view((m) => m.RelativesView),
  Search = search.view((m) => m.Search);
const OpenTree = later(() => import("@/components/PickTree")).view((m) => m.OpenTree);
const NAV_VIEWS = VIEWS.filter((v) => v !== "Relatives" || hasCousins);
/** Fetches a view that is about to be opened, if it isn't here yet. */
const prepare = (view: View) => {
  if (view === "Ancestors") return;
  const code = view === "Places" ? map : view === "Relatives" ? relatives : pages;
  code.load().catch(() => {});
  if (view === "Places") void import("@/lib/basemap").then((m) => m.loadBasemap()).catch(() => {});
};
const prepareSearch = () => {
  void search.load().catch(() => {});
  void import("@/SearchResults").catch(() => {});
};

// Deep links don't wait for fonts/idle before starting their chunk + data fetch.
{
  const parts = location.pathname.split("/"),
    initView = VIEWS.find((v) => parts.some((p) => p.toLowerCase() === v.toLowerCase())) ?? "Ancestors",
    q = new URLSearchParams(location.search);
  if (initView !== "Ancestors") prepare(initView);
  if (q.has("person") || q.has("place") || q.has("maybe") || q.has("leads") || q.has("artifact"))
    void panels.load().catch(() => {});
}

document.title = siteTitle();
const noPanel = {
  person: undefined,
  place: undefined,
  maybe: undefined,
  leads: false,
  artifact: undefined,
  full: false,
};
const closePanel = () => navigate(noPanel);
const openLeads = () => navigate({ ...noPanel, leads: true });
const openMaybe = (childId: string) => navigate({ ...noPanel, maybe: childId });
const openPlace = (place: string) =>
  navigate({ view: "Places", person: undefined, place, artifact: undefined });
/** A page as it was left: how far out Relatives went, or the story that was open. */
const reopen = (v: View) => {
  const was = leftAt(`${v} address`) as { root: Person; show?: string; family?: string } | undefined;
  if (!was) return { show: undefined, family: undefined };
  return was.root === root ? { show: was.show, family: was.family } : toTree(root, { ...was, view: v });
};
function ThemeToggle() {
  const theme = useTheme();
  return (
    <IconButton
      n={theme.dark ? "sun" : "moon"}
      label={theme.dark ? "Use light colors" : "Use dark colors"}
      onClick={theme.toggle}
    />
  );
}
function SearchControl({
  onPerson,
  onPlace,
  onArtifact,
  onStory,
}: {
  onPerson: (id: string) => void;
  onPlace: (name: string) => void;
  onArtifact: (id: string) => void;
  onStory: (id: string) => void;
}) {
  const [find, setFind] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setFind(true);
      }
      // Search and the viewer handle Escape themselves.
      if (e.key === "Escape" && !e.defaultPrevented) closePanel();
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);
  return (
    <>
      <button
        className={cn(pillLabel, "hover:bg-raised active:bg-raised")}
        aria-label="Search"
        onPointerDown={prepareSearch}
        onPointerEnter={prepareSearch}
        onFocus={prepareSearch}
        onClick={() => setFind(true)}
      >
        <Icon n="search" />
        <span className="phone:hidden short:hidden">Search</span>
        <kbd className="ml-1.5 font-sans text-xs text-foreground-secondary pointer-coarse:hidden phone:hidden">
          ⌘K
        </kbd>
      </button>
      {find && (
        <Suspense fallback={null}>
          <Search
            onClose={() => setFind(false)}
            onPerson={(id) => {
              setFind(false);
              onPerson(id);
            }}
            onPlace={(name) => {
              setFind(false);
              onPlace(name);
            }}
            onArtifact={(id) => {
              setFind(false);
              onArtifact(id);
            }}
            onStory={(id) => {
              setFind(false);
              onStory(id);
            }}
          />
        </Suspense>
      )}
    </>
  );
}
export function App() {
  const state = useUrlState(),
    { view, show: part, family, person, place, maybe, leads, artifact, full } = state;
  const [list, setList] = useState<Item[]>(), // what Previous and Next go through in the viewer
    // A link to a person also brings them into view.
    [focus, setFocus] = useState(() => {
      const id = person ?? maybe;
      return id ? { id, n: 0 } : null;
    }),
    [shownRoot, setShownRoot] = useState(root),
    viewRef = useRef(view),
    personRef = useRef(person);
  useLayoutEffect(() => {
    viewRef.current = view;
    personRef.current = person;
  });
  useTree(() => root); // a relative’s tree opens after the first download, at the same address
  if (root !== shownRoot) {
    setShownRoot(root);
    setFocus(null);
  }
  useEffect(() => {
    // Respect Data Saver; on-demand Suspense still loads each view when tapped.
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    let cancelled = false,
      idle: number | undefined,
      fallback: ReturnType<typeof setTimeout> | undefined;
    const warm = () => {
      if (cancelled) return;
      Promise.all([panels.load(), search.load()]).catch(() => {});
    };
    const schedule = () => {
      if (cancelled) return;
      if ("requestIdleCallback" in window) idle = requestIdleCallback(warm, { timeout: 2000 });
      else fallback = setTimeout(warm, 300);
    };
    // Let first-paint fonts finish before starting the background data fetch.
    const cap = setTimeout(schedule, 1500);
    void document.fonts.ready.then(() => {
      clearTimeout(cap);
      schedule();
    });
    return () => {
      cancelled = true;
      clearTimeout(cap);
      if (idle !== undefined && "cancelIdleCallback" in window) cancelIdleCallback(idle);
      if (fallback !== undefined) clearTimeout(fallback);
    };
  }, []);
  useEffect(
    () => leave(`${view} address`, { root: shownRoot, show: part, family }),
    [view, shownRoot, part, family],
  );
  const beside = view === "Artifacts" && !full && !person;
  const openArtifact = useCallback((id: string, from?: Item[]) => {
    setList(from);
    navigate(viewRef.current === "Artifacts" ? { ...noPanel, artifact: id } : { artifact: id });
  }, []);
  const openPerson = useCallback((id: string) => {
    navigate({ person: id, artifact: undefined });
  }, []);
  /** From somewhere other than the tree itself, so the round tree goes to them too. */
  const findPerson = useCallback(
    (id: string) => {
      openPerson(id);
      if (viewRef.current === "Ancestors") setFocus({ id, n: Date.now() });
    },
    [openPerson],
  );
  const show = useCallback((id: string, where: "Ancestors" | "Relatives") => {
    if (where !== viewRef.current) forget(where);
    navigate({
      view: where,
      person: isPhone() ? undefined : personRef.current,
      family: where === "Relatives" ? id : undefined,
      show: undefined,
    });
    setFocus({ id, n: Date.now() });
  }, []);
  const showMaybe = useCallback((childId: string) => {
    openMaybe(childId);
    setFocus({ id: childId, n: Date.now() });
  }, []);
  const openStory = useCallback((id: string) => {
    forget("Summary");
    navigate({ ...noPanel, view: "Summary", show: `story-${id}` });
    // The address stays the same if it was the last story opened.
    document.getElementById(`story-${id}`)?.scrollIntoView();
  }, []);
  const selected = person ?? (maybe ? undefined : focus?.id);
  return (
    <main className="fixed inset-0 overflow-clip print:static print:overflow-visible">
      <Suspense fallback={<ViewSkeleton {...state} />}>
        {view === "Ancestors" && (
          <TreeView
            selected={selected}
            onSelect={openPerson}
            maybe={person ? undefined : maybe}
            onMaybe={openMaybe}
            focus={focus}
            panel={!!person || !!maybe || leads}
          />
        )}
        {view === "Relatives" && <RelativesView onPerson={openPerson} />}
        {view === "Artifacts" && <ArtifactsView onOpen={openArtifact} />}
        {view === "Timeline" && <TimelineView onPerson={openPerson} onArtifact={openArtifact} />}
        {view === "Places" && <PlacesView selected={place} onSelect={openPlace} />}
        {view === "Summary" && <SummaryView />}
      </Suspense>
      <TreeMenu />
      <div className="absolute top-5 right-5 flex gap-2 phone:top-3 phone:right-3 short:top-2 short:right-3">
        <SearchControl
          onPerson={findPerson}
          onPlace={openPlace}
          onArtifact={openArtifact}
          onStory={openStory}
        />
        <div className={pill}>
          <IconButton n="ask" label="Still to find" onClick={openLeads} />
          <ThemeToggle />
        </div>
      </div>
      <nav
        className={cn(
          pill,
          "absolute bottom-5 left-5 phone:right-2 phone:bottom-2 phone:left-2 short:bottom-2 short:left-3",
        )}
        aria-label="Views"
      >
        <Tabs
          variant="nav"
          items={NAV_VIEWS}
          value={view}
          onPoint={prepare}
          onChange={(v) => {
            if (v === view) return;
            navigate({ ...noPanel, ...reopen(v), view: v });
            setFocus(null);
          }}
        />
      </nav>
      <Suspense
        fallback={
          <Panel label="Loading" onClose={closePanel}>
            <PanelSkeleton {...state} />
          </Panel>
        }
      >
        {person ? (
          <PersonPanel
            key={person}
            id={person}
            view={view}
            show={part}
            family={family}
            onClose={closePanel}
            onPerson={findPerson}
            onPlace={openPlace}
            onMaybe={showMaybe}
            onShow={show}
            onArtifact={openArtifact}
          />
        ) : place ? (
          <PlacePanel key={place} name={place} onClose={closePanel} onPerson={openPerson} />
        ) : maybe ? (
          <MaybePanel key={maybe} id={maybe} onClose={closePanel} onPerson={openPerson} />
        ) : leads ? (
          <LeadsPanel onClose={closePanel} onMaybe={showMaybe} />
        ) : (
          artifact &&
          beside && (
            <ArtifactPanel
              key={artifact}
              id={artifact}
              onClose={closePanel}
              onPerson={openPerson}
              onFull={() => navigate({ full: true })}
            />
          )
        )}
      </Suspense>
      <Suspense fallback={null}>
        {artifact && !beside && (
          <Viewer
            id={artifact}
            list={list}
            onClose={() => navigate(full ? { full: false } : { artifact: undefined })}
            onMove={(id) => navigate({ artifact: id }, { replace: true })}
            onPerson={openPerson}
          />
        )}
      </Suspense>
      {waiting() && (
        <Suspense fallback={null}>
          <OpenTree />
        </Suspense>
      )}
    </main>
  );
}
