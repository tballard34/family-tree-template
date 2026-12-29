import type { ReactNode } from "react";

import { NameWithSide } from "@/components/NameWithSide";
import { initials } from "@/lib/fan";
import { people, thumb, type Item } from "@/lib/tree";
import { cn } from "@/lib/utils";
import { Avatar, Icon, row } from "@/ui";

/** What it is in a list: its picture, or the first words of the page. */
export const Thumb = ({ art, source, className }: Item & { className?: string }) =>
  art ? (
    <img
      className={cn("rounded-md bg-muted object-cover object-top shadow-picture", className)}
      src={thumb(art)}
      width={art.width}
      height={art.height}
      alt=""
      loading="lazy"
      decoding="async"
    />
  ) : (
    <span
      className={cn(
        "block overflow-hidden rounded-md bg-raised p-2 text-left font-serif text-[9px]/[1.35] text-foreground-secondary italic shadow-picture",
        className,
      )}
      aria-hidden="true"
    >
      {source!.excerpt ?? source!.citation}
    </span>
  );

export const SideTitle = ({ children }: { children: string }) => (
  <h3 className="mt-[26px] mb-1.5 text-xs text-foreground-secondary">{children}</h3>
);

/** "census · 1850". Sources of no particular kind don't say so. */
export const kindOf = ({ art, source }: Item) =>
  [art?.kind ?? source!.kind, art?.date].filter((x) => x && x !== "other").join(" · ");

/** What an artifact is, where it came from and who is in it. */
export function ArtifactDetails({
  item,
  onPerson,
  children,
}: {
  item: Item;
  onPerson: (id: string) => void;
  children?: ReactNode;
}) {
  const a = item.art,
    s = item.source;
  return (
    <>
      {a && <p>{a.description}</p>}
      {children}
      {a?.transcript && (
        <>
          <SideTitle>What it says</SideTitle>
          <p className="whitespace-pre-wrap">{a.transcript}</p>
        </>
      )}
      {s && (
        <>
          <SideTitle>Source</SideTitle>
          <p>{s.citation}</p>
          {s.accessed === "search excerpt" && (
            <p>
              <small>Read as a search excerpt only.</small>
            </p>
          )}
          {s.url && (
            <a className={row} href={s.url} target="_blank" rel="noreferrer">
              <Icon n="out" />
              Open the original
            </a>
          )}
        </>
      )}
      {item.personIds.length > 0 && <SideTitle>Linked people</SideTitle>}
      {item.personIds
        .map((p) => people.get(p))
        .filter((p) => !!p)
        .map((p) => (
          <button key={p.id} className={row} onClick={() => onPerson(p.id)}>
            <Avatar text={initials(p)} />
            <NameWithSide p={p} />
          </button>
        ))}
    </>
  );
}
