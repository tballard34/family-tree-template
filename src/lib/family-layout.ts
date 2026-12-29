// Where everyone goes in the family tree in Relatives: a row for each generation, brothers and sisters side by side, and
// lines down from parents to children. So everyone on the same row as the start of the tree is a brother, sister or cousin.
import { callName, depth, generations, nth, people, root } from "@/lib/fan";
import { descendants, siblings, type Relative } from "@/lib/households";
import { kin } from "@/lib/kin";
import type { Person } from "@/types";

/** The narrowest box with room for the words under a name. */
export const CELL = 116;
const COUPLE = 184, // both of a couple in one box, further back
  GAP = 12, // between brothers and sisters
  APART = 34, // between one family and the next
  PAIR = 14, // between a husband and wife
  LANE = 9; // between lines that would run over each other
/** The height of a name. */
export const LINE = 22;
/** From this row back a couple is one box. */
const FAR = 4;

/** A name in a list. `more` is how many come down from them, who show when it is `open`. */
export interface Line {
  person: Person;
  deep: number;
  more: number;
  open: boolean;
}
/** The brothers and sisters of someone on our line, folded up in their box. */
export interface Fold {
  of: Person;
  count: number;
  open: boolean;
  lines: Line[];
}
/** Someone, a couple, or a list of brothers and sisters who have nobody under them. `x` is the middle and `row` is generations back. */
export interface Cell {
  people: Person[];
  /** Who they married: two if they had children with both, side by side over those children. */
  partners?: Person[];
  lines?: Line[];
  folds?: Fold[];
  x: number;
  /** The top, which is the same for the whole row. */
  y: number;
  row: number;
  w: number;
  h: number;
  /** What they are to the start of the tree. */
  what: string;
  /** How far the cousins are, 1 for a first cousin, or 0 for a brother or sister. */
  cousin?: number;
  ours: boolean;
}
/** Where a line comes down to: a cell, and how far from its middle. */
interface Kid {
  cell: Cell;
  dx: number;
}
/** Lines from parents to all their children. */
interface Family {
  parents: Person[];
  x: number;
  row: number;
  /** Where the line starts, from the top of the row: under one box, or half way down between two. */
  from: number;
  /** The parents are in two boxes, to be joined. */
  joined: boolean;
  /** What the children are, when the boxes don't say. */
  label?: Pick<Cell, "what" | "cousin"> & { y: number };
  kids: Kid[];
  lane: number;
}
export interface Layout {
  cells: Cell[];
  families: Family[];
  rows: { row: number; y: number; h: number; name: string }[];
  width: number;
  height: number;
}
/** Cells placed together, and how far left and right they reach in each row. */
interface Block {
  cells: Cell[];
  families: Family[];
  reach: Map<number, [number, number]>;
}

/** The first name the family uses. */
const firstName = (p: Person) =>
  (depth.get(p.id) ?? 9) < 3 ? callName(p) : p.familyOnly ? p.given : p.name.split(/,? /)[0];
/** What comes after it: every name in the tree is written in full, the same way. */
const lastName = (p: Person) =>
  [p.surname, / (Jr\.|Sr\.|II|III|IV)$/.exec(p.name)?.[1]].filter(Boolean).join(" ");
export const said = (p: Person) => `${firstName(p)} ${lastName(p)}`.trim();
const FONT = '500 16px "Inter Variable", system-ui, sans-serif';
const pen = document.createElement("canvas").getContext("2d")!;
pen.font = FONT;
const widths = new Map<string, number>();
if (typeof document !== "undefined")
  void document.fonts.ready.then(() => {
    pen.font = FONT;
    widths.clear();
  });
const widthOf = (n: string) => {
  let w = widths.get(n);
  if (w === undefined) {
    w = Math.ceil(pen.measureText(n).width) + 26;
    widths.set(n, w);
  }
  return w;
};
/** Wide enough for the longest of these names. */
const fit = (names: string[], least = 0) => {
  let max = least;
  for (const n of names) {
    const w = widthOf(n);
    if (w > max) max = w;
  }
  return max;
};

const tall = (r: Relative): number => (r.next.length ? 1 + Math.max(...r.next.map(tall)) : 0);
const great = (n: number, w: string) =>
  n < 1 ? w : n === 1 ? `Great-${w.toLowerCase()}` : `${nth(n)} great-${w.toLowerCase()}`;
const siblingsOf = (p: Person) => siblings.get(p.id) ?? [{ person: p, next: [] }];
const partnersOf = (p: Person) => (p.spouseIds ?? []).flatMap((id) => people.get(id) ?? []);
/** In a word or two, without "removed": a cousin of a parent is "Elena’s 1st cousin". */
export function describe(p: Person): Pick<Cell, "what" | "cousin"> {
  const k = kin.get(p.id),
    d = depth.get(p.id),
    by = (m: string, f: string, u: string) => (p.sex === "M" ? m : p.sex === "F" ? f : u);
  if (d !== undefined)
    return {
      what:
        ["", by("Father", "Mother", "Parent")][d] ??
        great(d - 2, by("Grandfather", "Grandmother", "Grandparent")),
    };
  if (!k) return { what: "" };
  const g = k.up.length - 1,
    n = k.down.length - 1;
  if (g === 0)
    return {
      what: great(
        n - 2,
        n === 1 ? by("Son", "Daughter", "Child") : by("Grandson", "Granddaughter", "Grandchild"),
      ),
    };
  if (g === n)
    return n === 1
      ? { what: by("Brother", "Sister", "Brother or sister"), cousin: 0 }
      : { what: `${nth(n - 1)} cousin`, cousin: n - 1 };
  if (n === 1) return { what: great(g - 2, by("Uncle", "Aunt", "Aunt or uncle")) };
  if (n < g) return { what: `${callName(k.up[g - n])}’s ${nth(n - 1)} cousin` };
  if (g === 1) return { what: great(n - 2, by("Nephew", "Niece", "Niece or nephew")) };
  return { what: `${nth(g - 1)} cousin’s ${n === g + 1 ? "child" : "grandchild"}` };
}
/** The same for brothers and sisters together. */
function describeAll(list: Person[]): Pick<Cell, "what" | "cousin"> {
  if (list.length === 1) return describe(list[0]);
  const { what, cousin } = describe({ ...list[0], sex: "U" });
  return {
    cousin,
    what: what.endsWith("cousin")
      ? `${what}s`
      : what.replace(/child$/i, (w) => `${w}ren`).replace(/(\w+) or (\w+)$/, "$1s, $2s"),
  };
}
/** The brothers and sisters of someone on our line, for the line down to all of them: "Elena’s siblings". */
function besides(p: Person, kids: Kid[]): Pick<Cell, "what" | "cousin"> {
  const n = kids.flatMap((k) => (k.cell.people.includes(p) ? [] : k.cell.people)).length,
    what = `sibling${n > 1 ? "s" : ""}`;
  if (!n) return { what: "" };
  return p === root ? { what: what.replace("s", "S"), cousin: 0 } : { what: `${callName(p)}’s ${what}` };
}
/** `told` is when the line above says what they are. */
const cell = (p: Person, row: number, told = false, partners: Person[] = []): Cell => {
  // Further back the name of the row says what they are.
  const says = !told && p !== root && row < 3 ? describe(p) : { what: "", cousin: describe(p).cousin };
  return {
    people: [p],
    partners,
    x: 0,
    y: 0,
    row,
    w: Math.max(
      fit([said(p)], says.what ? CELL : 0),
      partners.length * fit(partners.map((q) => `& ${said(q)}`)),
    ),
    h: 14 + LINE + (partners.length ? LINE : 0) + (says.what ? 16 : 0),
    ...says,
    ours: depth.has(p.id),
  };
};
const block = (c: Cell): Block => ({
  cells: [c],
  families: [],
  reach: new Map([[c.row, [c.x - c.w / 2, c.x + c.w / 2]]]),
});
const childOf = (q: Person) => (k: Relative) => k.person.fatherId === q.id || k.person.motherId === q.id;
/**
 * The tree going back `reach` steps: 1 stops at the parents, 2 has the first cousins, 3 the second. `open` are the folds
 * to show, and in the others only the people in `path` show, on the way down to someone.
 */
export function layout(reach: number, open: ReadonlySet<string>, path: ReadonlySet<string>): Layout {
  const counts = new Map<Relative, number>();
  const countOf = (list: Relative[]): number => {
    let n = 0;
    for (const r of list) {
      let sub = counts.get(r);
      if (sub === undefined) {
        sub = countOf(r.next);
        counts.set(r, sub);
      }
      n += 1 + sub;
    }
    return n;
  };
  const inFold = (key: string, list: Relative[]) =>
    open.has(key) ? list : list.filter((r) => path.has(r.person.id));
  const linesOf = (list: Relative[], deep = 0): Line[] =>
    list.flatMap((r) => {
      const more = countOf(r.next),
        few = more < 3, // not worth folding up
        { id } = r.person;
      return [
        { person: r.person, deep, more: few ? 0 : more, open: open.has(id) },
        ...linesOf(few ? r.next : inFold(id, r.next), deep + 1),
      ];
    });
  /** Someone on our line, or both of a couple far enough back, with brothers and sisters who have no place of their own. */
  const line = (pair: Person[], row: number, others: Relative[][]): Cell => {
    const folds = pair.flatMap((of, n): Fold[] => {
        const key = `+${of.id}`;
        if (!others[n].length) return [];
        return [
          { of, count: countOf(others[n]), open: open.has(key), lines: linesOf(inFold(key, others[n])) },
        ];
      }),
      more = folds.reduce((h, f) => h + 23 + f.lines.length * LINE, folds.length && 4);
    if (row < FAR) {
      const c = cell(pair[0], row);
      return { ...c, folds, h: c.h + more };
    }
    return {
      people: pair,
      folds,
      x: 0,
      y: 0,
      row,
      w: fit(pair.map(said), COUPLE),
      h: 14 + pair.length * LINE + more,
      what: "",
      ours: true,
    };
  };
  const list = (relatives: Relative[], row: number, told = false): Cell => {
    const all = relatives.map((r) => r.person),
      { what, cousin } = describeAll(all),
      lines = linesOf(relatives);
    return {
      people: all,
      lines,
      x: 0,
      y: 0,
      row,
      w: fit(
        relatives.map((r) => said(r.person) + (r.next.length > 0 ? " +99" : "")),
        CELL,
      ),
      h: (told ? 8 : 24) + lines.length * LINE + 6,
      what: told ? "" : what,
      cousin,
      ours: false,
    };
  };
  /** Brothers and sisters as blocks: those with a family of their own first, then the others in one list. */
  const brood = (kids: Relative[], row: number, told = false): Block[] => {
    const busy = kids.filter((r) => r.next.length || partnersOf(r.person).length),
      rest = kids.filter((r) => !busy.includes(r));
    // One alone keeps their place by age.
    if (rest.length < 2) return kids.map((r) => down(r, row, told));
    return [...busy.map((r) => down(r, row, told)), block(list(rest, row, told))];
  };
  /** Someone with everyone who comes down from them. */
  const down = (r: Relative, row: number, told = false): Block => {
    const wed = partnersOf(r.person),
      twice = wed
        .filter((q) => r.next.some(childOf(q)))
        .toSorted((a, b) => r.next.findIndex(childOf(a)) - r.next.findIndex(childOf(b)))
        .slice(0, 2);
    if (twice.length < 2) {
      const top = cell(r.person, row, told, twice.length ? twice : wed.slice(0, 1));
      if (!r.next.length) return block(top);
      const { all, kids } = inRow(brood(r.next, row - 1, true));
      top.x = middle(kids);
      join(all, block(top));
      return first(all, top, [
        family([r.person], top.x, top.h, row, kids, describeAll(r.next.map((k) => k.person))),
      ]);
    }
    // Married twice: one box, with a line down from each marriage to the children they had together.
    const [left, right] = [r.next.filter(childOf(twice[0])), r.next.filter((k) => !childOf(twice[0])(k))],
      sets = [left, right].map((kids) => brood(kids, row - 1, true)),
      under = sets.map(heads),
      { all, kids } = inRow(sets.flat()),
      me = cell(r.person, row, told, twice);
    me.x = middle(kids);
    join(all, block(me));
    const families = twice.map((q, n) =>
      family(
        [r.person, q],
        me.x + ((n ? 1 : -1) * me.w) / 4,
        me.h,
        row,
        under[n],
        describeAll([left, right][n].map((k) => k.person)),
      ),
    );
    return first(all, me, families);
  };
  const all: Block = { cells: [], families: [], reach: new Map() },
    group = new Map<Person, Kid[]>(); // someone on our line and their brothers and sisters
  // The start of the tree, with brothers and sisters in the order they were born.
  const start = siblingsOf(root).map((r) =>
    down(r.person === root ? { person: root, next: descendants } : r, 0, true),
  );
  group.set(root, heads(start));
  for (const b of start) beside(all, b, 1, GAP);

  let row = [root];
  for (let g = 1; g <= Math.min(reach, generations - 1); g++) {
    // Each couple on our line goes over the middle of all their children.
    const couples = row
      .flatMap((child) => {
        const parents = [child.fatherId, child.motherId]
          .flatMap((id) => (id && people.get(id)) || [])
          .filter((p) => depth.get(p.id) === g); // on our line twice: only the nearer place
        return parents.length ? [{ child, parents, want: middle(group.get(child)!) }] : [];
      })
      .toSorted((a, b) => a.want - b.want);
    const next: Person[] = [],
      outer: { person: Person; blocks: Block[]; side: -1 | 1 }[] = [];
    const units = couples.map(({ child, parents, want }, i) => {
      const left = i < couples.length / 2,
        others = parents.map((p) => siblingsOf(p).filter((r) => r.person !== p)),
        /** Those who get a place of their own in the rows: everyone close, and further back whoever leads down to our parents' generation or ours. */
        placed = others.map((l) =>
          g < 3
            ? l.some((r) => r.next.length || partnersOf(r.person).length)
              ? l
              : []
            : g < 6
              ? l.filter((r) => g - tall(r) < 2)
              : [],
        );
      // Whoever has nieces and nephews to show goes on the outside, where there is room under them.
      const flip =
          g > 1 &&
          g < FAR &&
          parents.length > 1 &&
          (left ? placed[1].length && !placed[0].length : placed[0].length && !placed[1].length),
        turn = <T>(l: T[]) => (flip ? l.toReversed() : l),
        pair = turn(parents),
        // The last row back has only our own line in it.
        out = turn(placed).map((l) => (g < reach ? l : [])),
        rest = (g < reach ? turn(others) : pair.map(() => [])).map((l, n) =>
          l.filter((r) => !out[n].includes(r)),
        ),
        cells = g < FAR ? pair.map((p, n) => line([p], g, [g > 2 ? rest[n] : []])) : [line(pair, g, rest)],
        wide = Math.max(...cells.map((c) => c.w)),
        lists = rest.map((l, n) => {
          if (!l.length || g !== 2 || n !== (left ? 1 : 0)) return;
          return l.length > 1 ? list(l, g, true) : cell(l[0].person, g, true);
        });
      for (const c of cells) c.w = wide; // so the line between them is in the middle
      for (const [n, p] of pair.entries()) {
        const c = cells[n] ?? cells[0],
          l = lists[n];
        group.set(p, [
          { cell: c, dx: cells.length < pair.length ? (n ? 1 : -1) * (COUPLE / 4) : 0 },
          ...(l ? [{ cell: l, dx: 0 }] : []),
        ]);
        next.push(p);
        const away = g < 3 && !l && !out[n].length ? rest[n] : out[n];
        if (away.length)
          outer.push({ person: p, blocks: brood(away, g, true), side: (g === 1 ? n === 0 : left) ? -1 : 1 });
      }
      const inside = [lists[0], ...cells, lists[1]].filter((c) => !!c),
        w = inside.reduce((s, c) => s + c.w, (inside.length - 1) * GAP + (cells.length > 1 ? PAIR - GAP : 0)),
        // The couple is what should be over the children, not the lists beside them.
        [before, after] = lists.map((l) => (l ? l.w + GAP : 0)),
        lean = ((after ?? 0) - (before ?? 0)) / 2;
      return { child, parents: pair, cells, inside, w, want: want + lean };
    });
    const at = settle(units, APART);
    for (const [i, u] of units.entries()) {
      let x = at[i] - u.w / 2;
      for (const c of u.inside) {
        c.x = x + c.w / 2;
        x += c.w + (c === u.cells[0] && u.cells.length > 1 ? PAIR : GAP);
        join(all, block(c));
      }
      const joined = u.cells.length > 1;
      all.families.push(
        family(
          u.parents,
          middle(u.cells.map((c) => ({ cell: c, dx: 0 }))),
          joined ? Math.min(...u.cells.map((c) => c.h)) / 2 : u.cells[0].h,
          g,
          group.get(u.child)!,
          besides(u.child, group.get(u.child)!),
          joined,
        ),
      );
    }
    for (const { person, blocks, side } of outer) {
      // Lines are drawn to everyone in the group, and the ones above are drawn later.
      group.get(person)!.push(...heads(blocks));
      for (const b of side < 0 ? blocks.toReversed() : blocks) beside(all, b, side, APART / 2);
    }
    row = next;
  }

  const left = Math.min(...[...all.reach.values()].map((r) => r[0])),
    right = Math.max(...[...all.reach.values()].map((r) => r[1]));
  shift(all, -left);
  return { ...all, ...stack(all), width: right - left };
}
/** Brothers and sisters put side by side. */
function inRow(blocks: Block[], gap?: number) {
  const kids = heads(blocks),
    [all, ...more] = blocks;
  for (const b of more) beside(all, b, 1, gap ?? (b.cells.length > 1 ? APART / 2 : GAP));
  return { all, kids };
}
/** The first cell of each block, which is whoever is at the top of it. */
const heads = (blocks: Block[]): Kid[] => blocks.map((b) => ({ cell: b.cells[0], dx: 0 }));
const middle = (kids: Kid[]) => {
  const xs = kids.map((k) => k.cell.x + k.dx);
  return (Math.min(...xs) + Math.max(...xs)) / 2;
};
const family = (
  parents: Person[],
  x: number,
  from: number,
  row: number,
  kids: Kid[],
  label?: Pick<Cell, "what" | "cousin">,
  joined = false,
): Family => ({
  parents,
  x,
  from,
  row,
  kids,
  joined,
  lane: 0,
  label: label?.what ? { ...label, y: 0 } : undefined,
});
/** Puts whoever is at the top of a block first. */
function first(b: Block, top: Cell, families: Family[]): Block {
  b.cells = [top, ...b.cells.filter((c) => c !== top)];
  b.families.push(...families);
  return b;
}
function shift(b: Block, by: number) {
  for (const c of b.cells) c.x += by;
  for (const f of b.families) f.x += by;
  for (const r of b.reach.values()) {
    r[0] += by;
    r[1] += by;
  }
}
function join(a: Block, b: Block) {
  a.cells.push(...b.cells);
  a.families.push(...b.families);
  for (const [row, [l, r]] of b.reach) {
    const was = a.reach.get(row);
    a.reach.set(row, was ? [Math.min(was[0], l), Math.max(was[1], r)] : [l, r]);
  }
}
/** Puts `b` against the left or right side of `a`, as close as every row they share allows. */
function beside(a: Block, b: Block, side: -1 | 1, gap: number) {
  let by = -Infinity;
  for (const [row, [l, r]] of b.reach) {
    const at = a.reach.get(row);
    if (at) by = Math.max(by, side > 0 ? at[1] + gap - l : r + gap - at[0]);
  }
  shift(b, by === -Infinity ? 0 : by * side);
  join(a, b);
}
/** Moves things in a row apart just enough not to touch, staying as near as they can to where they want to be. */
function settle(items: { want: number; w: number }[], gap: number): number[] {
  const groups: { at: number; n: number; w: number; items: number[] }[] = [];
  for (const [i, { want, w }] of items.entries()) {
    let g = { at: want - w / 2, n: 1, w, items: [i] };
    for (let last = groups.at(-1); last && last.at + last.w + gap > g.at; last = groups.at(-1)) {
      groups.pop();
      const n = last.n + g.n;
      last.items.push(...g.items);
      g = {
        at: (last.at * last.n + (g.at - last.w - gap) * g.n) / n,
        n,
        w: last.w + gap + g.w,
        items: last.items,
      };
    }
    groups.push(g);
  }
  const at: number[] = [];
  for (const g of groups) {
    let x = g.at;
    for (const i of g.items) {
      at[i] = x + items[i].w / 2;
      x += items[i].w + gap;
    }
  }
  return at;
}
const rowName = (row: number) =>
  ["Parents", "Grandparents", "Great-grandparents", "Great-great-grandparents"][row - 1] ??
  (row > 0
    ? `${nth(row - 2)} great-grandparents`
    : row === 0
      ? `${callName(root)}’s generation`
      : row === -1
        ? "Children"
        : row === -2
          ? "Grandchildren"
          : "Great-grandchildren");
/** Puts the rows under each other, with room between for the lines, which run at different heights where they would cross over each other. */
function stack({ cells, families, reach }: Block): Pick<Layout, "rows" | "height"> {
  const byRowCells = new Map<number, Cell[]>(),
    byRowFamilies = new Map<number, Family[]>();
  for (const c of cells) {
    let list = byRowCells.get(c.row);
    if (!list) byRowCells.set(c.row, (list = []));
    list.push(c);
  }
  for (const f of families) {
    let list = byRowFamilies.get(f.row);
    if (!list) byRowFamilies.set(f.row, (list = []));
    list.push(f);
  }
  const rows: Layout["rows"] = [];
  let y = 0;
  for (const row of [...reach.keys()].toSorted((a, b) => b - a)) {
    const here = byRowCells.get(row) ?? [],
      fams = byRowFamilies.get(row) ?? [],
      h = Math.max(...here.map((c) => c.h)),
      taken: [number, number][][] = [];
    for (const c of here) c.y = y;
    let labels = false;
    for (const f of fams) {
      let l = f.x,
        r = f.x;
      for (const k of f.kids) {
        const x = k.cell.x + k.dx;
        if (x < l) l = x;
        if (x > r) r = x;
      }
      while (taken[f.lane]?.some(([a, b]) => a < r + 6 && b > l - 6)) f.lane++;
      (taken[f.lane] ??= []).push([l, r]);
      if (f.label) labels = true;
    }
    for (const f of fams) if (f.label) f.label.y = y + h + 6;
    rows.push({ row, y, h, name: rowName(row) });
    y += h + 30 + (labels ? 20 : 0) + Math.max(1, taken.length) * LANE;
  }
  return { rows, height: y - 30 - LANE };
}
/** How high above a row its lines run across. */
export const busOver = (lane: number) => 16 + lane * LANE;
