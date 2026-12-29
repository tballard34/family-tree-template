import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { ArtifactDetails, kindOf, SideTitle, Thumb } from "@/components/ArtifactDetails";
import { UnlockFamily, useUnlocked } from "@/components/FamilyPassword";
import { HowRelated } from "@/components/HowRelated";
import { KinChart } from "@/components/KinChart";
import { NameWithSide } from "@/components/NameWithSide";
import { TreeLink } from "@/components/TreeLink";
import {
  callName,
  depth,
  initials,
  lineTo,
  hasCousins,
  maybeNames,
  maybes,
  maybeWhose,
  siteTitle,
  years,
} from "@/lib/fan";
import { sideRelation, kin, relation, sideOf, siblingsOf } from "@/lib/kin";
import { onScreen } from "@/lib/reach";
import {
  artifacts,
  artifactsByPerson,
  artifactsOf,
  childrenOf,
  eventsInOrder,
  isListed,
  itemFor,
  items,
  leadsByPerson,
  people,
  placesByName,
  sources,
  thumb,
  tree,
  type Item,
} from "@/lib/tree";
import { useTree, type View } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import type { Artifact, Lead, Person } from "@/types";
import { Avatar, FilterInput, Icon, Panel, PanelTitle, row, Tabs } from "@/ui";

const EMPTY_ARTIFACTS: Artifact[] = [];
const EMPTY_LEADS: Lead[] = [];

const get = (id?: string) => (id ? people.get(id) : undefined);
const H2 = ({ children }: { children: ReactNode }) => (
  <h2 className="mt-7 mb-2.5 font-serif text-[21px]">{children}</h2>
);
const Lede = ({ children }: { children: ReactNode }) => <p className="mt-5 text-[15px]/[1.6]">{children}</p>;
const Note = ({ children }: { children: ReactNode }) => (
  <p className="mt-2.5 rounded-xl bg-muted px-3.5 py-3">{children}</p>
);
/** A source or picture under an event. Without `onClick` it is only a label. */
const Cite = ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => {
  const look =
      "flex items-center gap-1.5 py-0.5 text-left text-xs text-foreground-secondary pointer-coarse:min-h-11 pointer-coarse:py-2",
    body = (
      <>
        <Icon n="doc" size="size-3.5" />
        {children}
      </>
    );
  return onClick ? (
    <button
      className={`${look} hover:text-foreground hover:underline active:text-foreground`}
      onClick={onClick}
    >
      {body}
    </button>
  ) : (
    <span className={look}>{body}</span>
  );
};
const LeadCard = ({ lead: l }: { lead: Lead }) => (
  <div className="border-b py-[18px]">
    <h3 className="font-semibold">{l.claim}</h3>
    <p className="mt-1">{l.why}</p>
    <p className="mt-1">
      <b>Next:</b> {l.nextStep}
    </p>
  </div>
);
/** For a link to something that has since been renamed or removed. */
const Missing = ({ what, onClose }: { what: string; onClose: () => void }) => (
  <Panel label="Not found" onClose={onClose}>
    <PanelTitle>Not found</PanelTitle>
    <Lede>This link points to {what} that isn’t in the tree any more. Try searching for the name.</Lede>
  </Panel>
);

const small =
  "rounded-full bg-muted px-2.5 py-1 text-[13px] hover:bg-raised active:bg-raised pointer-coarse:px-3 pointer-coarse:py-2";
const artifactRow = "flex w-full items-center gap-4 border-b py-3.5 last:border-0",
  thumbSize = "h-[76px] w-[88px] shrink-0";
const PersonRow = ({
  p,
  note,
  withSide,
  onPerson,
}: {
  p: Person;
  note?: string;
  /** For lists that mix families. On a person’s own page the top already says it. */
  withSide?: boolean;
  onPerson: (id: string) => void;
}) => (
  <button className={row} onClick={() => onPerson(p.id)}>
    <Avatar text={initials(p)} />
    <span className="min-w-0">
      {withSide ? <NameWithSide p={p} /> : p.name}
      {note && <small className="block">{note}</small>}
    </span>
    <Icon n="chev" className="ml-auto text-foreground-secondary" />
  </button>
);
/** Someone who may be a missing parent, or a couple. */
const MaybeRow = ({ names, note, onClick }: { names: string; note: string; onClick: () => void }) => (
  <button className={row} onClick={onClick}>
    <Avatar text="?" />
    <span className="min-w-0">
      {names}
      <small className="block">{note}</small>
    </span>
    <Icon n="chev" className="ml-auto text-foreground-secondary" />
  </button>
);
interface PersonPanelProps {
  id: string;
  view: View;
  show?: string;
  family?: string;
  onClose: () => void;
  onPerson: (id: string) => void;
  onPlace: (name: string) => void;
  onMaybe: (childId: string) => void;
  onShow: (id: string, where: "Ancestors" | "Relatives") => void;
  onArtifact: (id: string, list?: Item[]) => void;
}
export function PersonPanel(props: PersonPanelProps) {
  const p = useTree(() => people.get(props.id)),
    open = useUnlocked();
  if (p) return <PersonDetails p={p} {...props} />;
  if (open) return <Missing what="someone" onClose={props.onClose} />;
  return (
    <Panel label="Not on the open site" onClose={props.onClose}>
      <PanelTitle>Not on the open site</PanelTitle>
      <Lede>This link is to someone only family can see, or who isn’t in the tree any more.</Lede>
      <div className="mt-5 flex justify-center">
        <UnlockFamily />
      </div>
    </Panel>
  );
}
const PersonDetails = memo(function PersonDetails({
  p,
  id,
  view,
  show,
  family,
  onClose,
  onPerson,
  onPlace,
  onMaybe,
  onShow,
  onArtifact,
}: PersonPanelProps & { p: Person }) {
  const k = kin.get(id),
    side = sideRelation(p) ?? sideOf(p),
    brothers = siblingsOf(p),
    face = p.portrait ? artifacts.get(p.portrait) : undefined;
  const title = siteTitle();
  const [tab, setTab] = useState<"Story" | "Family" | "Artifacts" | "Notes">("Story");
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.title = `${p.name} · ${title}`;
    return () => {
      document.title = siteTitle();
    };
  }, [p.name, title]);
  const pics = artifactsByPerson.get(p.id) ?? EMPTY_ARTIFACTS,
    kids = useMemo(() => childrenOf(p.id), [p.id]),
    events = useMemo(() => eventsInOrder(p), [p]),
    leads = leadsByPerson.get(p.id) ?? EMPTY_LEADS,
    descends = k?.up.length === 1, // from the person whose tree this is
    line = descends ? k.down : lineTo(p),
    shows = (["Ancestors", "Relatives"] as const).filter((where) =>
      where === "Ancestors"
        ? depth.has(id) && view !== where
        : hasCousins && !onScreen(id, { view, show, family }),
    );
  const { list, told } = useMemo(() => artifactsOf(p), [p]);
  return (
    <Panel
      label={p.name}
      about={p.living || p.familyOnly ? p.name : `${p.name} (${years(p)})`}
      onClose={onClose}
    >
      {p.known && face && (
        <img
          className="mb-4 h-64 w-full rounded-2xl bg-avatar object-cover object-[center_15%] phone:h-52 short:h-40"
          style={p.portraitY == null ? undefined : { objectPosition: `center ${p.portraitY}%` }}
          src={thumb(face)}
          width={face.width}
          height={face.height}
          alt=""
          decoding="async"
        />
      )}
      <header className="mb-[22px] flex items-center gap-[18px]">
        {!(p.known && face) && (
          <Avatar text={initials(p)} src={face && thumb(face)} size="size-[78px] text-[28px]" />
        )}
        <div>
          <PanelTitle>{p.name}</PanelTitle>
          <small>{[relation(p), years(p)].filter(Boolean).join(" · ")}</small>
          {side && <small className="mt-[3px] block text-accent">{side}</small>}
          {!isListed(id) ? (
            <TreeLink className={cn(small, "mt-2 inline-block")} to={{ as: undefined }}>
              See in the whole tree
            </TreeLink>
          ) : (
            shows.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <small>Show in</small>
                {shows.map((where) => (
                  <button
                    key={where}
                    className={small}
                    aria-label={`Show in ${where}`}
                    onClick={() => onShow(id, where)}
                  >
                    {where === view ? "Family tree" : where}
                  </button>
                ))}
              </div>
            )
          )}
        </div>
      </header>
      {p.known && (
        <p className="-mt-2.5 mb-[18px] font-serif text-[17px]/[1.4] text-accent italic">{p.known}</p>
      )}
      <div ref={tabs} className="scroll-mt-16">
        <Tabs items={["Story", "Family", "Artifacts", "Notes"] as const} value={tab} onChange={setTab} />
      </div>
      {tab === "Story" && (
        <>
          {(p.story || !k || descends) && (
            <Lede>
              {p.story ??
                (p.living || p.familyOnly
                  ? "Close relatives are shown by name only."
                  : "No story written yet.")}
            </Lede>
          )}
          {k && !descends && (
            <>
              <H2>How they’re related</H2>
              <HowRelated k={k} onPerson={onPerson} />
              <button
                className={cn(small, "mx-auto mt-3 flex items-center gap-1")}
                onClick={() => {
                  setTab("Family");
                  requestAnimationFrame(() => {
                    tabs.current?.scrollIntoView({ block: "start" });
                    tabs.current
                      ?.querySelector<HTMLElement>('[aria-selected="true"]')
                      ?.focus({ preventScroll: true });
                  });
                }}
              >
                See every generation <Icon n="chev" size="size-3.5" />
              </button>
            </>
          )}
          {pics.length > 0 && (
            <>
              <H2>Pictures</H2>
              <div className="flex gap-2 overflow-auto overscroll-x-contain">
                {pics.map((a) => (
                  <button
                    key={a.id}
                    className="shrink-0"
                    aria-label={a.title}
                    onClick={() =>
                      onArtifact(
                        a.id,
                        pics.map((x) => items.get(x.id)!),
                      )
                    }
                  >
                    <img
                      className="h-[110px] w-auto rounded-lg bg-muted"
                      src={thumb(a)}
                      width={a.width}
                      height={a.height}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                  </button>
                ))}
              </div>
            </>
          )}
          {!p.living && !p.familyOnly && events.length > 0 && (
            <>
              <H2>Life events</H2>
              <ol className="ml-1 border-l">
                {events.map((e) => (
                  <li
                    key={e.id}
                    className="relative pb-[22px] pl-5 before:absolute before:top-1.5 before:-left-[4.5px] before:size-[7px] before:rounded-full before:border before:border-foreground-secondary before:bg-surface"
                  >
                    <small>
                      {e.date}
                      {e.date && e.place && " · "}
                      {e.place &&
                        (placesByName.has(e.place) ? (
                          <button
                            className="inline text-left hover:text-foreground hover:underline"
                            onClick={() => onPlace(e.place!)}
                          >
                            {e.place}
                          </button>
                        ) : (
                          e.place
                        ))}
                    </small>
                    <h3 className="font-semibold">{e.title}</h3>
                    {e.story && <p className="mt-0.5 mb-1">{e.story}</p>}
                    {e.sourceIds
                      .map((s) => sources.get(s))
                      .filter((s) => !!s)
                      .map((s) => {
                        const i = itemFor(s, p.id);
                        return (
                          <Cite key={s.id} onClick={i && (() => onArtifact(i.id))}>
                            {s.title}
                          </Cite>
                        );
                      })}
                    {e.artifactIds
                      ?.map((a) => artifacts.get(a))
                      .filter((a) => !!a)
                      .map((a) => (
                        <Cite key={a.id} onClick={() => onArtifact(a.id)}>
                          {a.title}
                        </Cite>
                      ))}
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
      {tab === "Family" && (
        <>
          {line.length > 2 && (
            <>
              <H2>How they’re related</H2>
              <p className="leading-[1.9]">
                {line.map((q, i) => (
                  <span key={q.id}>
                    {i > 0 && " → "}
                    <button
                      className="rounded px-0.5 text-accent hover:underline active:bg-muted pointer-coarse:py-1"
                      onClick={() => onPerson(q.id)}
                    >
                      {i < 3 ? callName(q) : q.given || q.name}
                    </button>
                  </span>
                ))}
              </p>
            </>
          )}
          {k && !descends && (
            <>
              <H2>Every generation between us</H2>
              <KinChart k={k} onPerson={onPerson} />
            </>
          )}
          <H2>Parents</H2>
          {[get(p.fatherId), get(p.motherId)].map((q, i) => {
            const maybe = maybes.get(id)?.[i ? "mother" : "father"];
            return q ? (
              <PersonRow key={q.id} p={q} note={relation(q)} onPerson={onPerson} />
            ) : maybe ? (
              <MaybeRow
                key={i}
                names={maybe}
                note={`Maybe ${i ? "mother" : "father"}`}
                onClick={() => onMaybe(id)}
              />
            ) : (
              <p key={i} className="py-[9px] text-foreground-secondary">
                {i ? "Mother" : "Father"} not found yet
              </p>
            );
          })}
          {p.parentEvidence?.confidence === "probable" && (
            <Note>
              <b>Likely.</b> {p.parentEvidence.reasoning}
            </Note>
          )}
          {p.spouseIds?.length ? (
            <>
              <H2>Married</H2>
              {p.spouseIds
                .map(get)
                .filter((q) => !!q)
                .map((q) => (
                  <PersonRow key={q.id} p={q} note={years(q)} onPerson={onPerson} />
                ))}
            </>
          ) : null}
          {brothers.length > 0 && (
            <>
              <H2>Brothers and sisters</H2>
              {brothers.map((q) => (
                <PersonRow key={q.id} p={q} note={years(q)} onPerson={onPerson} />
              ))}
            </>
          )}
          {kids.length > 0 && (
            <>
              <H2>Children in this tree</H2>
              {kids.map((q) => (
                <PersonRow key={q.id} p={q} note={years(q)} onPerson={onPerson} />
              ))}
            </>
          )}
        </>
      )}
      {tab === "Artifacts" && (
        <div className="mt-3">
          {list.map((i) => (
            <button key={i.id} className={artifactRow} onClick={() => onArtifact(i.id, list)}>
              <Thumb {...i} className={thumbSize} />
              <span className="min-w-0">
                <span className="line-clamp-2 font-semibold">{i.title}</span>
                <small className="line-clamp-2">
                  {[!i.art && i.year, kindOf(i), i.source?.repository].filter(Boolean).join(" · ")}
                </small>
              </span>
              <Icon n="chev" className="ml-auto text-foreground-secondary" />
            </button>
          ))}
          {told.map((s) => (
            <div key={s.id} className="border-b py-3.5 last:border-0">
              <span className="block font-semibold">{s.title}</span>
              <small className="block">{s.citation}</small>
            </div>
          ))}
          {!list.length && !told.length && <Lede>Nothing yet.</Lede>}
        </div>
      )}
      {tab === "Notes" && (
        <>
          {p.notes && <Lede>{p.notes}</Lede>}
          {leads.map((l) => (
            <LeadCard key={l.claim} lead={l} />
          ))}
          {!p.notes && !leads.length && <Lede>Nothing noted.</Lede>}
        </>
      )}
    </Panel>
  );
});
export function ArtifactPanel({
  id,
  onClose,
  onPerson,
  onFull,
}: {
  id: string;
  onClose: () => void;
  onPerson: (id: string) => void;
  onFull: () => void;
}) {
  const item = items.get(id);
  if (!item) return <Missing what="something" onClose={onClose} />;
  const a = item.art;
  return (
    <Panel label={item.title} about={`“${item.title}”`} onClose={onClose}>
      {a && (
        <button
          className="mb-4 block w-full cursor-zoom-in"
          aria-label={`${item.title}, full screen`}
          onClick={onFull}
        >
          <img
            className="mx-auto max-h-[52dvh] w-auto rounded-lg bg-muted"
            src={thumb(a)}
            width={a.width}
            height={a.height}
            alt={a.description}
            decoding="async"
          />
        </button>
      )}
      <PanelTitle>{item.title}</PanelTitle>
      <small className="mt-1 mb-3 block">{[kindOf(item), a?.rights].filter(Boolean).join(" · ")}</small>
      {!a && item.source?.excerpt && (
        <>
          <SideTitle>What it says</SideTitle>
          <blockquote className="font-serif text-lg/[1.45] italic">{item.source.excerpt}</blockquote>
        </>
      )}
      <ArtifactDetails item={item} onPerson={onPerson} />
    </Panel>
  );
}
export function PlacePanel({
  name,
  onClose,
  onPerson,
}: {
  name: string;
  onClose: () => void;
  onPerson: (id: string) => void;
}) {
  const [q, setQ] = useState(""),
    dq = useDeferredValue(q),
    place = useTree(() => placesByName.get(name));
  const stats = useMemo(() => {
    if (!place) return null;
    const ys = place.items.map((i) => i.event.year).filter((y) => y !== undefined);
    return {
      range: ys.length ? `${Math.min(...ys)} – ${Math.max(...ys)} · ` : "",
      n: new Set(place.items.flatMap((i) => (i.partner ? [i.person, i.partner] : [i.person]))).size,
      approx: place.items.some((i) => i.event.approximateLocation),
    };
  }, [place]);
  if (!place || !stats) return <Missing what="a place" onClose={onClose} />;
  const needle = dq.toLowerCase(),
    list = needle
      ? place.items.filter((i) =>
          `${i.person.name} ${i.partner?.name ?? ""} ${i.event.title} ${i.event.date ?? ""}`
            .toLowerCase()
            .includes(needle),
        )
      : place.items;
  return (
    <Panel label={place.name} about={place.name} onClose={onClose}>
      <header className="mb-[18px]">
        <PanelTitle>{place.name}</PanelTitle>
        <small>
          {stats.range}
          {stats.n} {stats.n === 1 ? "person" : "people"} · {place.items.length} events
          {stats.approx ? " · Location approximate" : ""}
        </small>
      </header>
      <FilterInput placeholder="Filter by name, year or event" value={q} onChange={setQ} />
      {list.map(({ person, partner, event }) =>
        partner ? (
          <div key={person.id + event.id} className="py-2">
            <small className="mb-1 block">
              {event.date} · {event.title}
            </small>
            {[person, partner].map((p) => (
              <PersonRow key={p.id} p={p} withSide onPerson={onPerson} />
            ))}
          </div>
        ) : (
          <PersonRow
            key={person.id + event.id}
            p={person}
            withSide
            note={[event.date, event.title].filter(Boolean).join(" · ")}
            onPerson={onPerson}
          />
        ),
      )}
    </Panel>
  );
}
export function MaybePanel({
  id,
  onClose,
  onPerson,
}: {
  id: string;
  onClose: () => void;
  onPerson: (id: string) => void;
}) {
  const child = people.get(id),
    maybe = tree.leads.find((l) => l.personId === id && l.maybe)?.maybe;
  if (!child || !maybe) return <Missing what="a guess" onClose={onClose} />;
  return (
    <Panel
      label={maybeNames(maybe)}
      about={`${maybeNames(maybe)} (${maybeWhose(maybe, child)})`}
      onClose={onClose}
    >
      <PanelTitle>{maybeNames(maybe)}</PanelTitle>
      <small>{maybeWhose(maybe, child)}</small>
      <Lede>{maybe.because}</Lede>
      <H2>Child in this tree</H2>
      <PersonRow p={child} note={`${relation(child)} · ${years(child)}`} onPerson={onPerson} />
    </Panel>
  );
}
export function LeadsPanel({ onClose, onMaybe }: { onClose: () => void; onMaybe: (id: string) => void }) {
  const closest = [...maybes]
    .filter(([id]) => depth.has(id))
    .toSorted(([a], [b]) => depth.get(a)! - depth.get(b)!);
  return (
    <Panel label="Still to find" about="someone still to find" onClose={onClose}>
      <header className="mb-[18px]">
        <PanelTitle>Still to find</PanelTitle>
        <small>People who may belong in the tree</small>
      </header>
      {closest.map(([id, m]) => (
        <MaybeRow
          key={id}
          names={maybeNames(m)}
          note={maybeWhose(m, people.get(id)!)}
          onClick={() => onMaybe(id)}
        />
      ))}
    </Panel>
  );
}
