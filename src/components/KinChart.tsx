import { years } from "@/lib/fan";
import { type Kin } from "@/lib/kin";
import { cn } from "@/lib/utils";
import type { Person } from "@/types";

/** Every generation on both lines. */
export function KinChart({ k, onPerson }: { k: Kin; onPerson: (id: string) => void }) {
  const ours = k.up.slice(0, -1).toReversed(),
    theirs = k.down.slice(1);
  const shared = [k.down[0]];
  if (k.partner && ours[0] && [ours[0].fatherId, ours[0].motherId].includes(k.partner.id))
    shared.push(k.partner);
  const node = (q: Person, end: boolean) => (
    <button
      className={cn(
        "w-full flex-1 rounded-xl border px-2 py-2 text-center leading-snug hover:border-accent active:border-accent active:bg-muted",
        end ? "border-transparent bg-avatar font-medium" : "bg-surface",
      )}
      onClick={() => onPerson(q.id)}
    >
      {q.parentEvidence?.confidence === "probable" && (
        <small className="block text-accent">Probable link</small>
      )}
      {q.name}
      {!q.living && <small className={cn("block", end && "text-avatar-foreground")}>{years(q)}</small>}
    </button>
  );
  const line = (path: Person[]) => (
    <ol className="grid grid-rows-subgrid" style={{ gridRow: "1 / span " + path.length }}>
      {path.map((p, i) => {
        const last = i === path.length - 1;
        return (
          <li key={p.id} className="flex w-full flex-col items-center">
            <span className={cn("border-l border-accent", i === 0 && ours.length ? "h-1" : "h-3")} />
            {node(p, last)}
          </li>
        );
      })}
    </ol>
  );
  return (
    <div className="text-center">
      <small className="block">
        {ours.length ? (shared.length > 1 ? "Shared ancestors" : "Shared ancestor") : "Descended from"}
      </small>
      <div className="mx-auto mt-1 flex max-w-fit flex-wrap items-center justify-center gap-x-1 font-serif text-xl">
        {shared.map((q, i) => (
          <span key={q.id}>
            {i > 0 && " & "}
            <button
              className="rounded-lg px-2 py-1 text-center hover:underline active:bg-muted"
              onClick={() => onPerson(q.id)}
            >
              {q.name}
            </button>
          </span>
        ))}
      </div>
      {ours.length > 0 ? (
        <>
          <div className="mx-auto h-3 w-px bg-accent" />
          <div className="mx-auto h-2 w-[calc(50%+0.375rem)] rounded-t-lg border-x border-t border-accent" />
          <div className="grid grid-cols-2 gap-x-3">
            {line(ours)}
            {line(theirs)}
          </div>
        </>
      ) : (
        line(theirs)
      )}
    </div>
  );
}
