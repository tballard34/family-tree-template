import { ancestor, callName, root, sideDepth } from "@/lib/fan";
import { probableLinks, sideRelation, type Kin } from "@/lib/kin";
import { cn } from "@/lib/utils";
import type { Person } from "@/types";

const first = (q: Person) => (q === root ? callName(q) : (q.given || q.name).split(" ")[0]);
/** Says it from the brother and sister where the two lines part. */
function inWords(k: Kin, uncertain: Person[]) {
  const ours = k.up[k.up.length - 2],
    theirs = k.down[1],
    p = k.person,
    likely = (line: Person[]) => (line.some((q) => uncertain.includes(q)) ? "likely " : ""),
    sexes = ours.sex + theirs.sex,
    pair = `${likely([ours, theirs])}${k.half ? "half-" : ""}${sexes === "MM" ? "brothers" : sexes === "FF" ? "sisters" : sexes.includes("U") ? "siblings" : "brother and sister"}`,
    g = k.up.length - 2,
    side = g > sideDepth ? ` on ${callName(k.up[sideDepth])}’s side` : "",
    are = ours.living && theirs.living ? "are" : "were",
    us = g && `${callName(root)}’s ${likely(k.up.slice(0, g))}${ancestor(ours, g)}${side}`;
  if (theirs === p)
    return us
      ? `${p.name} and ${ours.name} ${are} ${pair}. ${first(ours)} is ${us}.`
      : `${p.name} and ${callName(root)} ${are} ${pair}.`;
  const them = `${first(theirs)} is ${p.name}’s ${likely(k.down.slice(2))}${ancestor(theirs, k.down.length - 2)}`;
  return `${ours === root ? callName(ours) : ours.name} and ${theirs.name} ${are} ${pair}. ${us ? `${first(ours)} is ${us}, and ${them}` : them}.`;
}
const W = 640,
  H = 330,
  TOP = 84;
/** How someone beside our line is related: in words, then as two lines from the ancestor we share with a dot for each generation. */
export function HowRelated({
  k,
  onPerson,
  className,
}: {
  k: Kin;
  onPerson: (id: string) => void;
  className?: string;
}) {
  const steps = Math.max(k.up.length, k.down.length) - 1,
    turn = (i: number) => ((i / steps) * Math.PI) / 2,
    x = (i: number, by: number) => W / 2 + by * (W / 2 - 40) * Math.sin(turn(i)),
    y = (i: number) => TOP + (H - TOP - 50) * (1 - Math.cos(turn(i))),
    shared = k.down[0],
    ours = k.up.toReversed(),
    // The grandparent this side is named after, unless they are at the top or next to an end.
    named = ours.length - 1 - sideDepth,
    side = sideRelation(shared),
    uncertain = probableLinks(k),
    likely = uncertain.length;
  return (
    <div className={className}>
      <p className="text-[15px]/[1.5]">{inWords(k, uncertain)}</p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-4 block w-full overflow-visible"
        role="group"
        aria-label="How they are related"
      >
        {[ours, k.down].map((path, j) => (
          <polyline
            key={j}
            points={path.map((_, i) => `${x(i, j ? 1 : -1)},${y(i)}`).join(" ")}
            className={cn("fill-none stroke-4", j ? "stroke-border-strong" : "stroke-accent")}
          />
        ))}
        {[ours, k.down].flatMap((path, j) =>
          path.slice(j).map((p, n) => {
            const i = n + j,
              end = !i || i === path.length - 1;
            return (
              <g
                key={p.id}
                className="group cursor-pointer outline-0"
                role="button"
                tabIndex={0}
                aria-label={p.name}
                onClick={() => onPerson(p.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onPerson(p.id);
                  }
                }}
              >
                <circle cx={x(i, j ? 1 : -1)} cy={y(i)} r={36} className="fill-transparent" />
                <circle
                  cx={x(i, j ? 1 : -1)}
                  cy={y(i)}
                  r={end || (!j && i === named) ? 13 : 8}
                  className={cn(
                    "stroke-surface stroke-3 group-focus-visible:stroke-foreground group-focus-visible:stroke-4",
                    !i ? "fill-primary" : j ? "fill-foreground-secondary" : "fill-accent",
                  )}
                />
              </g>
            );
          }),
        )}
        <g className="pointer-events-none fill-foreground font-serif" fontSize={26}>
          <text x={W / 2} y={side ? 28 : 56} textAnchor="middle">
            {shared.name}
          </text>
          {named > 0 && (
            <text x={x(named, -1) + 24} y={y(named) + 14}>
              {callName(ours[named])}
            </text>
          )}
          <text x={0} y={y(ours.length - 1) + 42}>
            {callName(root)}
          </text>
          <text
            x={Math.min(x(k.down.length - 1, 1), W - k.person.name.length * 6.3)}
            y={y(k.down.length - 1) + 42}
            textAnchor="middle"
          >
            {k.person.name}
          </text>
        </g>
        <g fontSize={22} textAnchor="middle" className="pointer-events-none">
          {side && (
            <text x={W / 2} y={58} className="fill-accent">
              {side}
            </text>
          )}
          {/* A brother or sister is one step down, where a long name would reach this. */}
          <text x={W / 2} y={steps === 1 ? H - 76 : H - 8} className="fill-foreground-secondary">
            {k.up.length - 1} {k.up.length === 2 ? "step" : "steps"} up, {k.down.length - 1} down
          </text>
        </g>
      </svg>
      {likely > 0 && (
        <small className="mt-3 block text-center">
          {likely === 1 ? "One parent link is" : `${likely} parent links are`} probable.
        </small>
      )}
    </div>
  );
}
