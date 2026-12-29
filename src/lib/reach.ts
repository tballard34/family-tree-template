import { depth, people } from "@/lib/fan";
import { kin } from "@/lib/kin";
import type { UrlState } from "@/lib/url-state";

/** How far out the family tree in Relatives goes, by its address: one generation further back each time. */
export const REACH = {
  family: "Family",
  "first-cousins": "1st cousins",
  "second-cousins": "2nd",
  "third-cousins": "3rd",
  "fourth-cousins": "4th",
  "fifth-cousins": "5th",
  everyone: "Everyone",
} as const;
export type Reach = keyof typeof REACH;
export const reaches = Object.keys(REACH) as Reach[];
export const steps = (r: Reach) => (r === "everyone" ? Infinity : reaches.indexOf(r) + 1);
/** The relative to show for whoever we were asked for: them, or who they married. */
export const target = (id: string) =>
  kin.has(id) ? id : (people.get(id)?.spouseIds?.find((s) => kin.has(s)) ?? id);
/** The smallest tree someone is in. */
const nearest = (id: string): Reach => {
  const at = target(id),
    g = depth.get(at) ?? (kin.get(at)?.up.length ?? Infinity) - 1;
  return reaches[Math.min(Math.max(g, 1), reaches.length) - 1];
};
/** The family tree that is open, if one is. Someone asked for by link opens the smallest one they are in. */
export const reachOf = ({ view, family, show }: UrlState): Reach | undefined =>
  view !== "Relatives" ? undefined : family ? nearest(family) : reaches.find((r) => r === show);
/** Whether the family tree that is open has someone in it. */
export const onScreen = (id: string, state: UrlState) => {
  const reach = reachOf(state);
  return !!reach && steps(reach) >= steps(nearest(id));
};
