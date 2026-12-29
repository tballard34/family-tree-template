import { expect, test } from "vitest";

import type { Person, Source } from "../src/types.ts";
import { sharedFamily, validate } from "./lib.ts";

const source = { id: "s" } as Source;
const person = (id: string, more: Partial<Person> = {}): Person => ({
  id,
  name: id,
  given: id,
  surname: "Test",
  sex: "M",
  events: [],
  sourceIds: ["s"],
  ...more,
});
const parentEvidence: Person["parentEvidence"] = {
  confidence: "proven",
  reasoning: "Will",
  sourceIds: ["s"],
};
const check = (...people: Person[]) =>
  validate({ people, sources: [source], artifacts: [], leads: [] }, { whole: true });

test("a sound family has no problems", () => {
  expect(
    check(
      person("son", { fatherId: "dad", parentEvidence, birthYear: 1830 }),
      person("dad", { birthYear: 1800, deathYear: 1870 }),
    ),
  ).toEqual([]);
});

test("nobody can be their own ancestor", () => {
  const loop = check(
    person("a", { fatherId: "b", parentEvidence }),
    person("b", { fatherId: "c", parentEvidence }),
    person("c", { fatherId: "a", parentEvidence }),
  );
  expect(loop).toEqual([expect.stringContaining("is their own ancestor")]);
});

test("living people carry a name and nothing else", () => {
  expect(check(person("me", { living: true }))).toEqual([]);
  expect(check(person("me", { living: true, birthYear: 1990 }))).toHaveLength(1);
  expect(check(person("me", { living: true, story: "Likes boats." }))).toHaveLength(1);
});

test("facts need a source that exists", () => {
  expect(check(person("a", { sourceIds: [] }))).toEqual(["a: no sources"]);
  expect(check(person("a", { sourceIds: ["gone"] }))).toEqual(["a: unknown source gone"]);
});

test("a shared event can refer to someone in another branch, but the merged tree must have them", () => {
  const p = person("a", {
    events: [{ id: "grant", type: "land", title: "A grant", withPersonIds: ["b"], sourceIds: ["s"] }],
  });
  expect(validate({ people: [p], sources: [source], artifacts: [], leads: [] })).toEqual([]);
  expect(check(p)).toEqual(["a/grant: unknown person b"]);
  expect(check(p, person("b"))).toEqual([]);
});

test("parents need evidence, and dates that work", () => {
  const dad = person("dad", { birthYear: 1800, deathYear: 1840 }),
    born = (birthYear: number) => check(person("son", { fatherId: "dad", parentEvidence, birthYear }), dad);
  expect(check(person("son", { fatherId: "dad" }), dad)).toEqual(["son: parents without parentEvidence"]);
  expect(born(1808)).toEqual(["son: fatherId was 8 at birth"]);
  expect(born(1841)).toEqual([]); // born within a year of his father's death
  expect(born(1845)).toEqual(["son: born after fatherId died"]);
});

test("a cousin's link has the name of the family they share, not their own or one further back", () => {
  const people = [
    person("me", { surname: "Linden", fatherId: "dad" }),
    person("dad", { surname: "Linden", motherId: "gran" }),
    person("gran", { surname: "Halstead", sex: "F", fatherId: "ed", motherId: "mary" }),
    person("cousin", { surname: "Jones", motherId: "aunt" }),
    person("aunt", { surname: "Halstead", sex: "F", motherId: "mary", fatherId: "ed" }),
    person("mary", { surname: "Marlowe", sex: "F" }),
    person("ed", { surname: "Halstead", fatherId: "older" }),
    person("older", { surname: "Older" }),
    person("half", { surname: "Smith", motherId: "mary" }),
  ];
  const byId = new Map(people.map((p) => [p.id, p]));
  expect(sharedFamily(byId, "me", "cousin")).toBe("Halstead");
  expect(sharedFamily(byId, "me", "half")).toBe("Marlowe");
  expect(sharedFamily(byId, "me", "stranger")).toBeUndefined();
});
