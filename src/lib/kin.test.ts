import { expect, test, vi } from "vitest";

// A small made-up family: me, up to a great-grandfather, and the people beside that line.
// id, sex, father, mother, husband or wife
const { list } = vi.hoisted(() => {
  const rows: [string, "M" | "F", string?, string?, string?][] = [
    ["me", "M", "dad", "mom"],
    ["dad", "M", "grandpa", "grandma"],
    ["mom", "F", undefined, undefined, "dad"],
    ["grandpa", "M", "great", undefined, "grandma"],
    ["grandma", "F"],
    ["great", "M"],
    ["sister", "F", "dad", "mom"],
    ["aunt", "F", "grandpa", "grandma", "auntsHusband"],
    ["auntsHusband", "M", undefined, undefined, "aunt"],
    ["halfUncle", "M", "grandpa", "secondWife"],
    ["secondWife", "F"],
    ["cousin", "F", "auntsHusband", "aunt"],
    ["cousinsSon", "M", undefined, "cousin"],
    ["greatUncle", "M", "great"],
    ["dadsCousin", "F", "greatUncle"],
    ["secondCousin", "M", undefined, "dadsCousin"],
  ];
  return {
    list: rows.map(([id, sex, fatherId, motherId, spouse]) => ({
      id,
      name: id,
      given: id,
      surname: "Test",
      sex,
      fatherId,
      motherId,
      spouseIds: spouse ? [spouse] : [],
      events: [],
      sourceIds: [],
    })),
  };
});
vi.mock("@/data/fan.json", () => ({ default: { rootId: "me", people: list, maybes: {}, cousins: 1 } }));
vi.mock("@/lib/tree", async () => {
  const { people } = await import("@/lib/fan");
  return {
    people,
    tree: { people: [...people.values()] },
    childrenOf: (id: string) => [...people.values()].filter((p) => p.fatherId === id || p.motherId === id),
  };
});
vi.stubGlobal("location", { pathname: "/" });
const { people } = await import("@/lib/fan");
const { relation, sideOf, sideRelation } = await import("@/lib/kin");

test.each([
  ["me", "Start of the tree"],
  ["mom", "Mother"],
  ["grandpa", "Grandfather"],
  ["great", "Great-grandfather"],
  ["sister", "Sister"],
  ["aunt", "Aunt"],
  ["auntsHusband", "Married me’s aunt"],
  ["halfUncle", "Half-uncle"],
  ["cousin", "1st cousin"],
  ["cousinsSon", "1st cousin, once removed"],
  ["greatUncle", "Great-uncle"],
  ["dadsCousin", "1st cousin, once removed"],
  ["secondCousin", "2nd cousin"],
])("%s is my %s", (id, expected) => {
  expect(relation(people.get(id)!)).toBe(expected);
});

test.each([
  ["dad", undefined],
  ["grandma", undefined],
  ["sister", undefined],
  ["great", "grandpa’s side"],
  ["secondCousin", "grandpa’s side"],
  ["cousin", "grandpa and grandma’s side"],
  ["auntsHusband", "grandpa and grandma’s side"],
  ["halfUncle", "grandpa’s side"],
])("%s is on %s", (id, expected) => {
  expect(sideOf(people.get(id)!)).toBe(expected);
});

test("a probable link above the shared grandparent only affects more distant cousins", () => {
  const grandpa = people.get("grandpa")!;
  grandpa.parentEvidence = { confidence: "probable", reasoning: "Family account", sourceIds: [] };
  try {
    expect(relation(people.get("cousin")!)).toBe("1st cousin");
    expect(relation(people.get("secondCousin")!)).toBe("Likely 2nd cousin");
    expect(relation(people.get("great")!)).toBe("Likely great-grandfather");
    expect(relation(grandpa)).toBe("Grandfather");
  } finally {
    delete grandpa.parentEvidence;
  }
});

test("a grandparent’s relationship only counts probable links along their own route", () => {
  const dad = people.get("dad")!,
    aunt = people.get("dadsCousin")!,
    cousin = people.get("secondCousin")!;
  dad.parentEvidence = { confidence: "probable", reasoning: "Family account", sourceIds: [] };
  try {
    expect(relation(cousin)).toBe("Likely 2nd cousin");
    expect(sideRelation(cousin)).toBe("grandpa’s great-nephew");
    aunt.parentEvidence = dad.parentEvidence;
    expect(sideRelation(cousin)).toBe("grandpa’s likely great-nephew");
  } finally {
    delete dad.parentEvidence;
    delete aunt.parentEvidence;
  }
});

// The same family from grandma's side of the table: her children and the people she married into.
test.each([
  ["grandma", "Start of the tree"],
  ["grandpa", "Husband"],
  ["dad", "Son"],
  ["me", "Grandson"],
  ["mom", "Married grandma’s son"],
  ["auntsHusband", "Married grandma’s daughter"],
  ["cousinsSon", "Great-grandson"],
  ["great", "Related by marriage"],
])("in grandma’s tree, %s is her %s", async (id, expected) => {
  vi.resetModules();
  vi.stubGlobal("location", { pathname: "/grandma" });
  const fan = await import("@/lib/fan"),
    kin = await import("@/lib/kin");
  expect(kin.relation(fan.people.get(id)!)).toBe(expected);
});
