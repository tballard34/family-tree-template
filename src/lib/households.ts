// Brothers and sisters all the way back, each with the children and grandchildren who come down from them.
import { eachTree, people, root } from "@/lib/fan";
import { kin } from "@/lib/kin";
import { byAge } from "@/lib/tree";
import type { Person } from "@/types";

export interface Relative {
  person: Person;
  next: Relative[];
}
/** The brothers and sisters of someone on our line, by their id and with them included, oldest first. */
export let siblings: Map<string, Relative[]>;
/** Children and grandchildren of whoever the tree starts from. */
export let descendants: Relative[];
eachTree(() => {
  siblings = new Map();
  descendants = [];
  const all = new Map<string, Relative>(
      [...kin.keys()].map((id) => [id, { person: people.get(id)!, next: [] }]),
    ),
    list = [...kin.values()].toSorted((a, b) => byAge(a.person, b.person));
  for (const { person, up, down } of list) {
    const r = all.get(person.id)!;
    if (down.length > 2) all.get(down[down.length - 2].id)?.next.push(r);
    else if (up.length < 2) descendants.push(r);
    else {
      const ours = up[up.length - 2];
      let group = siblings.get(ours.id);
      if (!group) siblings.set(ours.id, (group = [{ person: ours, next: [] }]));
      group.push(r);
    }
  }
  for (const group of siblings.values()) group.sort((a, b) => byAge(a.person, b.person));
  if (!siblings.has(root.id)) siblings.set(root.id, [{ person: root, next: [] }]);
});
