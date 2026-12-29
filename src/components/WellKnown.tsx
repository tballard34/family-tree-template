import { useMemo } from "react";

import { asName, callName, initials, sides, years } from "@/lib/fan";
import { relation, sideOf, sidesOf, wellKnown } from "@/lib/kin";
import { useRoom } from "@/lib/room";
import { artifacts, thumb } from "@/lib/tree";
import { navigate, useTree, useUrlState } from "@/lib/url-state";
import type { Person } from "@/types";
import { Avatar, Chips, Icon } from "@/ui";

const portrait = (p: Person) => {
  const a = p.portrait && artifacts.get(p.portrait);
  return a ? thumb(a) : undefined;
};
const WIDE = "[--card:205px]",
  ROOM = "pr-[calc(min(440px,60vw)+6px)] [--card:144px] phone:pr-0";

export function WellKnown({ onPerson }: { onPerson: (id: string) => void }) {
  const { person, show } = useUrlState(),
    wk = useTree(() => wellKnown),
    ref = useRoom(!!person, person, WIDE, ROOM);
  const filters = useMemo(() => {
    const list = wk.toSorted(
      (a, b) =>
        Number(!!b.person.famous) - Number(!!a.person.famous) ||
        Number(!!b.person.portrait) - Number(!!a.person.portrait) ||
        a.person.surname.localeCompare(b.person.surname),
    );
    const bySide = sides
      .filter((s) => !!s)
      .map((s) => ({
        id: `side-${asName(s) ?? "start"}`,
        label: callName(s),
        items: list.filter((k) => sidesOf(k.person).includes(s)),
      }));
    return [{ id: "", label: "All", items: list }, ...bySide.filter((s) => s.items.length)];
  }, [wk]);
  const active = filters.find((s) => s.id === show) ?? filters[0],
    groups = [
      { title: "Names you may know", items: active.items.filter(({ person: p }) => !!p.famous) },
      { title: "Worth knowing", items: active.items.filter(({ person: p }) => !p.famous) },
    ].filter((g) => g.items.length > 0);
  return (
    <div ref={ref} className={person ? ROOM : WIDE}>
      <div className="mx-auto max-w-[1160px]">
        {filters.length > 2 && (
          <div
            data-moves
            role="group"
            aria-label="Side of the family"
            className="mb-5 text-sm phone:mb-4 phone:text-[13px] short:mb-3 phone:[&_button]:px-2 phone:max-[370px]:[&_button]:px-1 phone:max-[370px]:[&>div]:gap-1"
          >
            <Chips
              items={filters.map(({ id, label, items }) => ({ id, label, count: items.length }))}
              value={active.id}
              onChange={(id) => navigate({ show: id || undefined, person: undefined })}
            />
          </div>
        )}
        {groups.map(({ title, items: group }) => (
          <section key={title} className="mb-10">
            <h2 className="mb-4 font-serif text-[28px]/[1.2] phone:mb-3 phone:text-2xl">{title}</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(var(--card),(100%-4rem)/5)),1fr))] gap-4 phone:grid-cols-2 phone:gap-3 short:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] short:gap-3">
              {group.map(({ person: p }) => {
                const photo = portrait(p);
                return (
                  <button
                    key={p.id}
                    data-id={p.id}
                    className="group @container flex max-w-[280px] flex-col overflow-hidden rounded-2xl bg-surface text-left shadow-pill [contain-intrinsic-size:auto_320px] [content-visibility:auto] active:bg-raised aria-[current=true]:ring-2 aria-[current=true]:ring-accent pointer-fine:hover:bg-raised pointer-fine:hover:ring-1 pointer-fine:hover:ring-accent"
                    aria-current={p.id === person}
                    onClick={() => onPerson(p.id)}
                  >
                    {photo ? (
                      <img
                        src={photo}
                        style={p.portraitY == null ? undefined : { objectPosition: `center ${p.portraitY}%` }}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="aspect-5/4 w-full bg-muted object-cover object-[center_12%] short:aspect-3/2"
                      />
                    ) : (
                      <Avatar
                        text={initials(p)}
                        size="size-12 text-xl phone:size-10 phone:text-lg"
                        className="mt-4 ml-4 phone:mt-3 phone:ml-3"
                      />
                    )}
                    <span className="flex w-full flex-1 flex-col p-4 @max-[190px]:p-3 short:p-2.5">
                      <span className="font-serif text-[22px]/[1.1] text-balance @max-[190px]:text-lg/[1.1] pointer-fine:group-hover:text-accent short:text-lg/[1.1]">
                        {p.name}
                      </span>
                      <span className="mt-1.5 mb-3 text-sm/[1.35] text-accent phone:text-[13px]/[1.35]">
                        {p.known}
                      </span>
                      <small className="mt-auto flex items-center justify-between gap-1">
                        <span>
                          <span className="block text-balance text-foreground">{relation(p)}</span>
                          {sideOf(p) ?? years(p)}
                        </span>
                        <Icon n="chev" size="size-3.5" />
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
