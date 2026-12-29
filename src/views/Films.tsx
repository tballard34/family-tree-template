import { useEffect, useRef, useState } from "react";

import { Share } from "@/components/Share";
import { KnowSomething, TellUs } from "@/components/TellUs";
import { TreeLink } from "@/components/TreeLink";
import { ancestor, callName, depth, lineTo, root, siteTitle, starts } from "@/lib/fan";
import { films } from "@/lib/films";
import { relation } from "@/lib/kin";
import { mysteries } from "@/lib/mysteries";
import { artifacts, isNear, people, thumb, tree } from "@/lib/tree";
import { navigate } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { countPlay } from "@/lib/visits";
import type { Person } from "@/types";
import { Icon } from "@/ui";

type Film = (typeof films)[number];

const action =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 text-primary-foreground";
const arrow = "grid size-11 shrink-0 place-items-center rounded-full bg-muted";

export function Videos({ show }: { show: string }) {
  const near = films.filter((f) => isNear(f.root)),
    available = near.length ? near : films;
  const film = available.find((f) => f.id === show);
  if (film)
    return <FilmPlayer key={film.id} film={film} others={available.filter((f) => f.id !== film.id)} />;
  return (
    <section className="mx-auto max-w-4xl">
      <h1 className="mb-7 text-center font-serif text-[clamp(36px,5vw,54px)]/tight tracking-[-0.02em] phone:mb-5">
        Before We Were Us
      </h1>
      <div
        className={cn(
          "grid gap-x-7 gap-y-8 phone:gap-y-6",
          available.length === 1 ? "mx-auto max-w-xl" : "grid-cols-2 phone:grid-cols-1",
        )}
      >
        {available.map((f) => (
          <TreeLink className="group block" key={f.id} to={{ show: f.id }}>
            <span className="relative block overflow-hidden rounded-xl shadow-picture">
              <img
                className="aspect-video w-full object-cover"
                src={thumb(artifacts.get(f.still)!)}
                decoding="async"
                alt=""
              />
              <span className="absolute bottom-3 left-3 grid size-11 place-items-center rounded-full bg-surface/95 shadow-pill group-hover:bg-raised">
                <svg aria-hidden="true" className="size-5 fill-foreground" viewBox="0 0 24 24">
                  <path d="M6 3 21 12 6 21Z" />
                </svg>
              </span>
              <span className="absolute right-3 bottom-3 rounded-md bg-surface/95 px-2 py-1 text-xs font-medium tabular-nums">
                {f.duration}
              </span>
            </span>
            <span className="mt-3 block text-sm font-medium text-accent">{f.family}</span>
            <span className="block font-serif text-[28px]/tight group-hover:underline">{f.title}</span>
            <span className="mt-1 block text-pretty text-foreground-secondary">{f.intro}</span>
          </TreeLink>
        ))}
      </div>
    </section>
  );
}

function FilmPlayer({ film, others }: { film: Film; others: readonly Film[] }) {
  const counted = useRef(false);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  useEffect(() => {
    document.title = `${film.title} · ${film.family}`;
    return () => {
      document.title = siteTitle();
    };
  }, [film]);

  return (
    <div className="mx-auto max-w-[min(100%,100dvh,72rem)] short:max-w-2xl">
      <video
        controls
        playsInline
        preload="metadata"
        className="mx-auto aspect-video w-full rounded-xl bg-muted shadow-panel short:max-w-[calc((100dvh-145px)*16/9)]"
        onWaiting={() => setStatus("loading")}
        onPlaying={() => setStatus("idle")}
        onCanPlay={() => setStatus("idle")}
        onError={() => setStatus("error")}
        onPlay={() => {
          if (!counted.current) countPlay(film.id);
          counted.current = true;
        }}
        aria-label={`${film.title} · ${film.family}`}
        src={`/films/${film.id}.mp4`}
        poster={`/films/${film.id}.jpg`}
      >
        <track kind="captions" srcLang="en" label="English" src={`/films/${film.id}.vtt`} />
      </video>
      {status !== "idle" && (
        <p aria-live="polite" className="mt-2 text-sm text-foreground-secondary">
          {status === "error" ? "Could not load the film. Try again in a moment." : "Loading film…"}
        </p>
      )}
      <div className="mt-5 flex items-center phone:mt-4">
        <h1 className="mr-auto font-serif text-[34px]/tight phone:text-2xl/tight">{film.title}</h1>
        <KnowSomething about={`the film “${film.title}” (${film.family})`} className="shrink-0 phone:px-2" />
        <Share className="-mr-2" />
      </div>
      <small className="mt-1 block">
        {film.family} · {film.duration}
      </small>
      <h2 className="mt-8 mb-1 font-serif text-2xl">Read the stories</h2>
      <div className="grid grid-cols-2 gap-x-7 phone:grid-cols-1">
        {film.stories.map((id) => (
          <TreeLink
            key={id}
            className="flex min-h-11 items-center justify-between border-b hover:text-accent"
            to={{ show: "story-" + id }}
          >
            {tree.chapters.find((c) => c.id === id)!.title}
            <Icon n="chev" size="size-4" className="text-foreground-secondary" />
          </TreeLink>
        ))}
      </div>
      {others.length > 0 && (
        <>
          <h2 className="mt-8 mb-1 font-serif text-2xl">More films</h2>
          <div className="grid grid-cols-3 gap-x-7 phone:grid-cols-1">
            {others.map((f) => (
              <TreeLink
                key={f.id}
                className="flex min-h-11 items-center justify-between gap-3 border-b py-2 hover:text-accent active:text-accent"
                to={{ show: f.id }}
                aria-label={`${f.title} · ${f.family} · ${f.duration}`}
              >
                <span>
                  <span className="block font-medium">{f.title}</span>
                  <small className="block">
                    {f.family} · {f.duration}
                  </small>
                </span>
                <Icon n="chev" size="size-4" className="text-foreground-secondary" />
              </TreeLink>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Who a card is about, counted from the grandparent whose side they are on: "Clara’s great-grandmother". */
function howRelated(p: Person) {
  const line = lineTo(p),
    from = line.slice(line.findLastIndex((q) => starts.some((s) => s.person === q)));
  if (from.length < 2) return p === root ? "" : `${callName(root)}’s ${relation(p).toLowerCase()}`;
  return `${callName(from[0])}’s ${ancestor(p, from.length - 1)}`;
}
const mysteryAt = (index: number, count: number, by: number) => ({
  show: `mystery-${((index + by + count) % count) + 1}`,
});
export function Mysteries({ show }: { show: string }) {
  const round = mysteries.filter((c) => depth.has(c.person)),
    count = round.length;
  const index = Math.max(
      0,
      round.findIndex((_, i) => show === `mystery-${i + 1}`),
    ),
    card = round[index];
  const swipe = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        count < 2 ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        document.querySelector("[role=dialog]")
      )
        return;
      if (e.key === "ArrowLeft") navigate(mysteryAt(index, count, -1));
      if (e.key === "ArrowRight") navigate(mysteryAt(index, count, 1));
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [index, count]);
  if (!card)
    return (
      <p className="mt-12 text-center text-foreground-secondary">No open questions on this branch yet.</p>
    );
  const art = card.art ? artifacts.get(card.art) : undefined;
  const person = people.get(card.person)!,
    related = howRelated(person);
  const turn = (by: number) => mysteryAt(index, count, by);
  return (
    <section
      className="mx-auto flex min-h-full max-w-4xl touch-pan-y flex-col text-center"
      onPointerDown={(e) => {
        if (e.pointerType === "touch" && count > 1) swipe.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const from = swipe.current;
        swipe.current = null;
        if (!from) return;
        const dx = e.clientX - from.x,
          dy = e.clientY - from.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
          navigate(mysteryAt(index, count, dx < 0 ? 1 : -1));
      }}
      onPointerCancel={() => {
        swipe.current = null;
      }}
    >
      <div className="my-auto pb-4" aria-live="polite">
        {art && (
          <TreeLink
            to={{ artifact: art.id }}
            className="mx-auto mb-5 block w-fit phone:mb-4"
            aria-label={`Open the record: ${art.title}`}
          >
            <img
              src={thumb(art)}
              alt=""
              width={art.width}
              height={art.height}
              className="h-[24dvh] w-auto rounded-md object-contain shadow-picture phone:h-[17dvh] short:h-[30dvh]"
            />
          </TreeLink>
        )}
        <h1 className="font-serif text-[clamp(30px,4vw,48px)]/tight text-balance">{card.prompt}</h1>
        <p className="mt-1 text-foreground-secondary">
          <TreeLink className="inline-flex min-h-11 items-center" to={{ person: person.id }}>
            {person.name}
            {related && `, ${related}`}
          </TreeLink>
        </p>
        <p className="mx-auto mt-1 max-w-xl text-lg text-pretty">
          {card.clue}
          {card.story && (
            <>
              {" "}
              <TreeLink
                className="relative whitespace-nowrap text-accent underline after:absolute after:inset-x-0 after:-inset-y-2.5"
                to={{ show: "story-" + card.story }}
              >
                Read the story
              </TreeLink>
            </>
          )}
        </p>
      </div>
      <div className="sticky -bottom-8 -mb-8 bg-linear-to-t from-surface from-80% to-transparent pt-5 pb-3 short:static short:mb-0 short:pt-0 short:pb-0">
        <div className="flex items-center justify-center gap-3 phone:gap-1.5">
          <TreeLink className={arrow} aria-label="Previous question" to={turn(-1)}>
            <Icon n="back" />
          </TreeLink>
          <TellUs
            className={cn(action, "whitespace-nowrap max-[350px]:px-3")}
            about={`${card.prompt} (${person.name})`}
          >
            Tell us what you know
          </TellUs>
          <TreeLink className={arrow} aria-label="Next question" to={turn(1)}>
            <Icon n="chev" />
          </TreeLink>
        </div>
        <p className="mt-1 text-sm text-foreground-secondary tabular-nums">
          {index + 1} of {round.length}
        </p>
      </div>
    </section>
  );
}
