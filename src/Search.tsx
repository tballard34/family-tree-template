import * as Dialog from "@radix-ui/react-dialog";
import { Suspense, useRef, useState, type ReactNode } from "react";

import { RowsSkeleton } from "@/components/skeletons";
import { later } from "@/lib/later";
import { IconButton } from "@/ui";

export const results = later(() => import("@/SearchResults"));
const SearchResults = results.view((m) => m.SearchResults);
/** A box to type in with what it finds underneath, chosen with the arrow keys or a tap. */
export function SearchBox({
  label,
  placeholder,
  onClose,
  children,
}: {
  label: string;
  placeholder: string;
  onClose: () => void;
  children: (found: {
    q: string;
    selected: number;
    onSelect: (n: number) => void;
    toBox: () => void;
  }) => ReactNode;
}) {
  const [q, setQ] = useState(""),
    [i, setI] = useState(0),
    [box, setBox] = useState<HTMLInputElement | null>(null),
    list = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root open onOpenChange={(on) => !on && onClose()}>
      <Dialog.Portal>
        <div className="fixed inset-0 z-20 touch-none bg-black/25 dark:bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[12dvh] left-1/2 z-20 w-[min(560px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden rounded-[18px] bg-surface shadow-panel phone:top-3 short:top-2"
        >
          <Dialog.Title className="sr-only">{label}</Dialog.Title>
          <div className="flex items-center border-b pr-3 focus-within:border-b-accent">
            <input
              ref={setBox}
              className="min-w-0 flex-1 bg-transparent py-[19px] pr-2 pl-[22px] text-[17px] outline-0 placeholder:text-foreground-secondary"
              placeholder={placeholder}
              aria-label={label}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setI(0);
              }}
              onKeyDown={(e) => {
                const found = list.current!.querySelectorAll("button");
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  const next = Math.max(0, Math.min(i + 1, found.length - 1));
                  setI(next);
                  found[next]?.scrollIntoView({ block: "nearest" });
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  const next = Math.max(i - 1, 0);
                  setI(next);
                  found[next]?.scrollIntoView({ block: "nearest" });
                }
                if (e.key === "Enter") found[i]?.click();
              }}
            />
            <IconButton
              n="x"
              label={q ? "Clear" : "Close"}
              onClick={() => {
                if (q) {
                  setQ("");
                  setI(0);
                  box?.focus();
                } else onClose();
              }}
            />
          </div>
          <div
            ref={list}
            onTouchMove={() => box?.blur()}
            className="max-h-[50dvh] overflow-auto overscroll-contain px-[18px] py-2 phone:max-h-[42dvh]"
          >
            <Suspense fallback={<RowsSkeleton />}>
              {children({ q, selected: i, onSelect: setI, toBox: () => box?.focus() })}
            </Suspense>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
/** The box itself is in the first download, so it opens at once. What it finds needs the family data. */
export const Search = ({
  onClose,
  ...open
}: {
  onClose: () => void;
  onPerson: (id: string) => void;
  onPlace: (name: string) => void;
  onArtifact: (id: string) => void;
  onStory: (id: string) => void;
}) => (
  <SearchBox label="Search" placeholder="Search people, places and stories" onClose={onClose}>
    {(found) => <SearchResults {...found} {...open} />}
  </SearchBox>
);
