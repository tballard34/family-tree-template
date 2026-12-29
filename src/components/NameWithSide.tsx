import { sideOf } from "@/lib/kin";
import type { Person } from "@/types";

/** A name with "Clara’s side" after it. It never adds a line: where the whole side doesn’t fit, it is left out. */
export const NameWithSide = ({ p }: { p: Person }) => {
  const side = sideOf(p);
  return (
    <span className="flex min-w-0 items-baseline">
      <span className="max-w-full shrink-0">{p.name}</span>
      {side && (
        // The first item is an empty line of text. It lets a side that is too wide wrap to a second line, which is hidden.
        <small className="flex h-[1lh] min-w-0 flex-wrap overflow-hidden">
          <span>&#8203;</span>
          <span className="pl-2 whitespace-nowrap">{side}</span>
        </small>
      )}
    </span>
  );
};
