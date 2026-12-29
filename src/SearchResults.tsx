import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";

import { PasswordBox, useUnlocked } from "@/components/FamilyPassword";
import { NameWithSide } from "@/components/NameWithSide";
import { callName, initials, root, wholeTree, years } from "@/lib/fan";
import { husbandsOf, match, namesOf, steps, wordsIn } from "@/lib/find";
import { relation } from "@/lib/kin";
import { everything, isListed, ourStories, places, tree } from "@/lib/tree";
import { useTree } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import type { Chapter, Person } from "@/types";
import { Avatar, Icon, row } from "@/ui";

interface Hit {
  key: string;
  /** 0 is best. Hits as good as each other stay in the order they were found. */
  score: number;
  icon: string;
  text: ReactNode;
  note: string;
  kind: "person" | "story" | "place" | "artifact";
  id: string;
}
type Buckets<T> = [T[], T[], T[]];
const take = <T,>(buckets: Buckets<T>, limit: number): { item: T; score: number }[] => {
  const out: { item: T; score: number }[] = [];
  for (let s = 0; s < 3 && out.length < limit; s++)
    for (const item of buckets[s]) {
      out.push({ item, score: s });
      if (out.length >= limit) break;
    }
  return out;
};
const chapterWords = new WeakMap<Chapter, { c: Chapter; title: string[]; body: string }>();
const storyEntry = (c: Chapter) => {
  let entry = chapterWords.get(c);
  if (!entry) {
    entry = {
      c,
      title: wordsIn(c.title),
      body: ` ${wordsIn(c.body.replace(/\[\^[^\]]+\]/g, " ")).join(" ")} `,
    };
    chapterWords.set(c, entry);
  }
  return entry;
};
/** Everything the search looks through, split into words once, not at every letter typed. */
const split = () => ({
  people: tree.people
    .filter((p) => isListed(p.id))
    .toSorted((a, b) => steps(a) - steps(b))
    .map((p) => ({
      p,
      own: wordsIn(p.name),
      names: [...namesOf(p), ...wordsIn(years(p))],
      events: p.events.map((e) => ({ title: e.title, words: wordsIn(e.title) })),
    })),
  stories: ourStories.map(storyEntry),
  places: places.map((p) => ({ p, words: wordsIn(p.name) })),
  items: everything.map((a) => ({ a, words: wordsIn(`${a.title} ${a.date ?? ""}`) })),
});
let topFor: unknown;
let cachedTop: Person[];
function topPeopleFor(key: unknown) {
  if (topFor !== key) {
    topFor = key;
    cachedTop = tree.people
      .filter((p) => isListed(p.id))
      .toSorted((a, b) => steps(a) - steps(b))
      .slice(0, PEOPLE);
  }
  return cachedTop;
}
let builtFor: unknown;
let cachedLists: ReturnType<typeof split>;
function listsFor(key: unknown) {
  if (builtFor !== key) {
    builtFor = key;
    cachedLists = split();
  }
  return cachedLists;
}
const PEOPLE = 20; // enough to scroll through; typing more of the name is quicker

function personHit(p: Person, own: string[], typed: string[], score: number): Hit {
  const rel = relation(p),
    husband = typed.length && match(typed, own) === undefined ? husbandsOf(p)[0] : undefined;
  return {
    key: p.id,
    score,
    icon: initials(p),
    text: <NameWithSide p={p} />,
    note: [!(husband && rel.startsWith("Married")) && rel, husband && `Married ${husband.name}`, years(p)]
      .filter(Boolean)
      .join(" · "),
    kind: "person",
    id: p.id,
  };
}

export function SearchResults({
  q,
  selected,
  onSelect,
  toBox,
  onPerson,
  onPlace,
  onArtifact,
  onStory,
}: {
  q: string;
  selected: number;
  onSelect: (n: number) => void;
  /** Goes back to where you type. */
  toBox: () => void;
  onPerson: (id: string) => void;
  onPlace: (name: string) => void;
  onArtifact: (id: string) => void;
  onStory: (id: string) => void;
}) {
  const unlocked = useUnlocked(),
    treeKey = useTree(() => everything),
    dq = useDeferredValue(q),
    [asking, setAsking] = useState(false);
  // Warm the full search index right after the initial empty-query list paints, so the first keystroke is instant.
  useEffect(() => {
    const id = setTimeout(() => listsFor(treeKey), 0);
    return () => clearTimeout(id);
  }, [treeKey]);
  const { hits, more } = useMemo(() => {
    const typed = wordsIn(dq);
    if (!typed.length)
      return {
        hits: topPeopleFor(treeKey).map((p) => personHit(p, [], typed, 0)),
        more: 0,
      };
    const lists = listsFor(treeKey);
    type PersonEntry = (typeof lists.people)[number];
    const namedBuckets: Buckets<PersonEntry> = [[], [], []],
      didBuckets: Buckets<{ p: Person; title: string }> = [[], [], []],
      storyBuckets: Buckets<(typeof lists.stories)[number]["c"]> = [[], [], []],
      placeBuckets: Buckets<(typeof lists.places)[number]["p"]> = [[], [], []],
      itemBuckets: Buckets<(typeof lists.items)[number]["a"]> = [[], [], []];
    let namedCount = 0;
    for (const entry of lists.people) {
      const score = match(typed, entry.names);
      if (score !== undefined) {
        namedCount++;
        if (namedBuckets[score].length < PEOPLE) namedBuckets[score].push(entry);
        continue;
      }
      for (const e of entry.events) {
        const eventScore = match(typed, e.words);
        if (eventScore !== undefined) {
          if (didBuckets[eventScore].length < 8) didBuckets[eventScore].push({ p: entry.p, title: e.title });
          break;
        }
      }
    }
    const phrase = ` ${typed.join(" ")} `;
    for (const { c, title, body } of lists.stories) {
      // In the story itself the words must come together, or two common ones would find most stories.
      const score = match(typed, title) ?? (body.includes(phrase) ? 1 : undefined);
      if (score !== undefined && storyBuckets[score].length < 5) storyBuckets[score].push(c);
    }
    for (const { p, words } of lists.places) {
      const score = match(typed, words);
      if (score !== undefined && placeBuckets[score].length < 5) placeBuckets[score].push(p);
    }
    for (const { a, words } of lists.items) {
      const score = match(typed, words);
      if (score !== undefined && itemBuckets[score].length < 8) itemBuckets[score].push(a);
    }
    const hits: Hit[] = [
      ...take(namedBuckets, PEOPLE).map(({ item, score }) => personHit(item.p, item.own, typed, score)),
      ...take(storyBuckets, 5).map(({ item: c, score }) => ({
        key: `story ${c.id}`,
        score,
        icon: "¶",
        text: c.title,
        note: `Story · ${c.family}`,
        kind: "story" as const,
        id: c.id,
      })),
      ...take(placeBuckets, 5).map(({ item: p, score }) => ({
        key: `place ${p.name}`,
        score,
        icon: "◎",
        text: p.name,
        note: `${p.items.length} ${p.items.length === 1 ? "event" : "events"}`,
        kind: "place" as const,
        id: p.name,
      })),
      ...take(didBuckets, 8).map(({ item: { p, title }, score }) => ({
        key: p.id,
        score: score + 1,
        icon: initials(p),
        text: <NameWithSide p={p} />,
        note: title,
        kind: "person" as const,
        id: p.id,
      })),
      ...take(itemBuckets, 8).map(({ item: a, score }) => ({
        key: `item ${a.id}`,
        score: score + 1, // there are thousands, so people come first
        icon: "▤",
        text: a.title,
        note: a.art?.kind ?? a.source!.kind,
        kind: "artifact" as const,
        id: a.id,
      })),
    ].toSorted((a, b) => a.score - b.score);
    return {
      hits,
      more: namedCount - PEOPLE,
    };
  }, [dq, treeKey]);
  const open = (h: Hit) => {
    if (h.kind === "person") onPerson(h.id);
    else if (h.kind === "story") onStory(h.id);
    else if (h.kind === "place") onPlace(h.id);
    else onArtifact(h.id);
  };
  return (
    <>
      {hits.map((h, n) => (
        <button
          key={h.key}
          className={cn(row, n === selected && "bg-muted")}
          onPointerEnter={(e) => e.pointerType === "mouse" && onSelect(n)}
          onClick={() => open(h)}
        >
          <Avatar text={h.icon} />
          <span className="min-w-0">
            {h.text}
            <small className="block">{h.note}</small>
          </span>
        </button>
      ))}
      {!hits.length && (
        <p className="py-[9px] text-foreground-secondary">
          Nothing {wholeTree ? "" : `in ${callName(root)}’s tree `}matches “{dq}”
        </p>
      )}
      {more > 0 && (
        <p className="py-[9px] text-foreground-secondary">
          {more} more {more === 1 ? "person matches" : "people match"}. Type more of the name to find them.
        </p>
      )}
      {!unlocked && (
        <button
          // In sight however long the list is: a search can't say that a name is behind the password.
          className={cn(
            "sticky -bottom-2 -mx-[18px] mt-1.5 -mb-2 flex w-[calc(100%+36px)] items-center gap-3 border-t px-[27px] py-3.5 hover:bg-muted",
            selected === hits.length ? "bg-muted" : "bg-surface",
          )}
          onPointerEnter={(e) => e.pointerType === "mouse" && onSelect(hits.length)}
          onClick={() => setAsking(true)}
        >
          <Icon n="lock" className="text-foreground-secondary" />
          <span>
            <span className="text-foreground-secondary">Not listed?</span> Unlock more relatives
          </span>
        </button>
      )}
      {asking && !unlocked && (
        <PasswordBox
          why="Some relatives’ names are only for the family to see."
          onClose={() => setAsking(false)}
          onGone={toBox}
        />
      )}
    </>
  );
}
