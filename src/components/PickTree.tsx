// Seeing the tree as any relative, not only the few in the list of whose tree to see.
import { useEffect, useMemo } from "react";

import { PasswordBox, useUnlocked } from "@/components/FamilyPassword";
import { describe, said } from "@/lib/family-layout";
import { callName, canStart, initials, root, treeChanged } from "@/lib/fan";
import { match, namesOf, spousesOf, steps, wordsIn } from "@/lib/find";
import { byAge, tree } from "@/lib/tree";
import { navigate, redraw, toTree, useTree, useUrlState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { SearchBox } from "@/Search";
import type { Person } from "@/types";
import { Avatar, row } from "@/ui";

/** "Sam’s 2nd cousin", or "Elena’s 1st cousin" for a cousin of a parent. */
function related(p: Person) {
  const { what } = describe(p);
  return !what || /^[A-Z]\S*’s /.test(what)
    ? what
    : `${callName(root)}’s ${what[0].toLowerCase()}${what.slice(1)}`;
}
const buildCandidates = () =>
  tree.people
    .filter((p) => p !== root && canStart(p))
    .map((p) => {
      const wed = spousesOf(p);
      return {
        p,
        wed,
        words: [p, ...wed].map(namesOf),
        step: steps(p),
      };
    })
    .toSorted((a, b) => a.step - b.step || byAge(a.p, b.p));

let builtFor: string | undefined;
let cachedCandidates: ReturnType<typeof buildCandidates> = [];
function candidatesFor(key: string) {
  if (builtFor !== key) {
    builtFor = key;
    cachedCandidates = buildCandidates();
  }
  return cachedCandidates;
}

function Relatives({
  q,
  selected,
  onSelect,
  onPick,
}: {
  q: string;
  selected: number;
  onSelect: (n: number) => void;
  onPick: (p: Person) => void;
}) {
  const treeKey = useTree(() => `${root.id}:${tree.people.length}`),
    candidates = candidatesFor(treeKey),
    found = useMemo(() => {
      const typed = wordsIn(q);
      if (!typed.length) return candidates.slice(0, 40);
      // Someone who married in is found with their husband or wife, whose tree it is.
      const buckets: [typeof candidates, typeof candidates, typeof candidates] = [[], [], []];
      for (const c of candidates) {
        let best = 3;
        for (const w of c.words) {
          const s = match(typed, w);
          if (s !== undefined && s < best) {
            best = s;
            if (!best) break;
          }
        }
        if (best < 3 && buckets[best].length < 40) buckets[best].push(c);
      }
      return [...buckets[0], ...buckets[1], ...buckets[2]].slice(0, 40);
    }, [q, candidates]);
  if (!found.length)
    return <p className="py-[9px] text-foreground-secondary">Nobody in the family matches “{q}”</p>;
  return found.map(({ p, wed }, n) => (
    <button
      key={p.id}
      className={cn(row, n === selected && "bg-muted")}
      onPointerEnter={(e) => e.pointerType === "mouse" && onSelect(n)}
      onClick={() => onPick(p)}
    >
      <Avatar text={initials(p)} />
      <span className="min-w-0">
        {said(p)}
        {wed.length > 0 && <span className="text-foreground-secondary"> & {wed.map(said).join(" & ")}</span>}
        <small className="block">{related(p)}</small>
      </span>
    </button>
  ));
}
/** A search for a relative to see the tree as. It asks for the password first, since most of them are behind it. */
export function PickTree({ onClose }: { onClose: () => void }) {
  const state = useUrlState();
  if (!useUnlocked())
    return <PasswordBox why="Enter it to see the tree as anyone in the family." onClose={onClose} />;
  return (
    <SearchBox label="Find a relative" placeholder="Whose tree? Type a name" onClose={onClose}>
      {(found) => (
        <Relatives
          {...found}
          onPick={(p) => {
            onClose();
            navigate(toTree(p, state));
          }}
        />
      )}
    </SearchBox>
  );
}
const close = () => navigate({ as: undefined }, { replace: true });
/** For a link to a relative's own tree: shows it once their name has arrived, and asks for the password if it needs one. */
export function OpenTree() {
  const unlocked = useUnlocked();
  useEffect(() => {
    if (!unlocked) return;
    const t = setTimeout(() => (treeChanged() ? redraw() : close()));
    return () => clearTimeout(t);
  }, [unlocked]);
  if (unlocked) return;
  return <PasswordBox why="This link opens a relative’s own tree." onClose={close} />;
}
