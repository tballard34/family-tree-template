import { Suspense, useEffect, useRef, useState } from "react";

import { TreeLink } from "@/components/TreeLink";
import { ancestor, callName, initials, root, starts, wholeTree } from "@/lib/fan";
import { later } from "@/lib/later";
import { toTree, useUrlState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import type { Person } from "@/types";
import { Avatar, Icon, pillBase, row } from "@/ui";

const picker = later(() => import("@/components/PickTree"));
const PickTree = picker.view((m) => m.PickTree);
/** The title in the corner, which opens a list of whose tree to see. */
function TreeMenuList({ onClose, onPick }: { onClose: () => void; onPick: () => void }) {
  const state = useUrlState();
  const list: { person: Person; note: string }[] = starts.map(({ person, gen }) => ({
    person,
    note: gen ? `${callName(starts[0].person)}’s ${ancestor(person, gen)}` : "The whole tree",
  }));
  if (!list.some((s) => s.person === root)) list.unshift({ person: root, note: root.name });
  return (
    <nav
      aria-label="Whose tree"
      className="absolute top-full left-0 mt-2 max-h-[calc(100dvh-140px)] w-60 overflow-auto overscroll-contain rounded-[18px] bg-surface px-[18px] pt-2 shadow-panel short:max-h-[calc(100dvh-124px)]"
    >
      <small className="block pt-2 pb-1">See the tree as</small>
      {list.map(({ person: p, note }) => (
        <TreeLink
          key={p.id}
          className={row}
          to={toTree(p, state)}
          aria-current={p === root ? "page" : undefined}
          onClick={onClose}
        >
          <Avatar text={initials(p)} />
          <span>
            {callName(p)}
            <small className="block">{note}</small>
          </span>
          {p === root && <Icon n="check" className="ml-auto text-accent" />}
        </TreeLink>
      ))}
      {/* It stays in sight on a phone, where the list is longer than the screen and goes under it. */}
      <div className="sticky bottom-0 -mx-2 mt-1.5 bg-surface px-2 pb-2">
        <button
          className={cn(row, "border bg-raised")}
          onPointerEnter={() => void picker.load().catch(() => {})}
          onClick={onPick}
        >
          <Icon n="search" className="mx-2" />
          <span>
            Someone else
            <small className="block">Search the family</small>
          </span>
        </button>
      </div>
    </nav>
  );
}
export function TreeMenu() {
  const [open, setOpen] = useState(false),
    [picking, setPicking] = useState(false),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    void picker.load().catch(() => {});
    const press = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false),
      key = (e: KeyboardEvent) => {
        if (e.key !== "Escape") return;
        e.preventDefault(); // or the panel behind it closes too
        setOpen(false);
      };
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return (
    <div
      ref={ref}
      className="absolute top-5 left-5 z-4 print:hidden phone:top-3 phone:left-3 short:top-2 short:left-3"
    >
      <button
        className={cn(
          pillBase,
          "h-11 gap-1.5 pr-3 pl-5 font-serif text-[21px] whitespace-nowrap italic hover:bg-raised phone:pl-4",
        )}
        aria-expanded={open}
        onPointerDown={() => void picker.load().catch(() => {})}
        onClick={() => setOpen(!open)}
      >
        {wholeTree ? "Family Tree" : `${callName(root)}’s tree`}
        <Icon
          n="chev"
          size="size-4"
          className={cn("transition-transform", open ? "-rotate-90" : "rotate-90")}
        />
      </button>
      {open && (
        <TreeMenuList
          onClose={() => setOpen(false)}
          onPick={() => {
            setOpen(false);
            setPicking(true);
          }}
        />
      )}
      {picking && (
        <Suspense fallback={null}>
          <PickTree onClose={() => setPicking(false)} />
        </Suspense>
      )}
    </div>
  );
}
