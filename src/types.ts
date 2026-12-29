// Shared data contract. research/<branch>/branch.json and public/data/tree.json both use these shapes.
import type { GeometryCollection, Topology } from "topojson-specification";

type Confidence = "proven" | "probable" | "possible";

export interface FamilyEvent {
  id: string;
  type:
    | "birth"
    | "baptism"
    | "marriage"
    | "death"
    | "burial"
    | "census"
    | "residence"
    | "immigration"
    | "naturalization"
    | "military"
    | "occupation"
    | "land"
    | "probate"
    | "education"
    | "other";
  date?: string; // display form: "3 Jul 1862", "c. 1790", "1850"
  year?: number; // for sorting
  title: string;
  story?: string; // 1-3 plain sentences, only what the sources say
  place?: string; // as a reader would write it
  lat?: number;
  lon?: number;
  approximateLocation?: boolean;
  sourceIds: string[]; // at least one
  artifactIds?: string[];
  withPersonIds?: string[];
}

export interface Person {
  id: string; // "linden-arthur-1936"
  name: string; // birth name
  given: string;
  surname: string;
  sex: "M" | "F" | "U";
  living?: boolean; // true => no dates, places, events or story
  familyOnly?: boolean; // true => name only, and seen only with the family password
  order?: number; // family-only people have no dates: below 0 is older than a brother or sister who isn't one, above 0 is younger
  birth?: string;
  birthYear?: number;
  death?: string;
  deathYear?: number;
  fatherId?: string;
  motherId?: string;
  // How sure we are that the parents above are right, and why.
  parentEvidence?: { confidence: Confidence; reasoning: string; sourceIds: string[] };
  spouseIds?: string[];
  story?: string;
  known?: string; // what a stranger may know them for, "Hanged at Salem in 1692"
  famous?: boolean; // a name most people have heard
  portrait?: string; // artifact id of a picture of just them
  portraitY?: number; // vertical focus in percent when a tall portrait fills a wide frame
  events: FamilyEvent[];
  sourceIds: string[];
  notes?: string; // conflicts, open questions
}

export interface Source {
  id: string;
  title: string;
  kind:
    | "original record"
    | "record index"
    | "newspaper"
    | "obituary"
    | "published book"
    | "compiled tree"
    | "other";
  repository: string;
  url: string;
  citation: string;
  accessed?: "full" | "search excerpt"; // did we read the page or only a search engine's extract?
  excerpt?: string; // the words that carry the claim
}

export interface Artifact {
  id: string;
  title: string;
  kind:
    | "census"
    | "newspaper"
    | "photo"
    | "vital record"
    | "military"
    | "land"
    | "book page"
    | "map"
    | "letter"
    | "other";
  date?: string;
  year?: number;
  file: string; // "artifacts/<branch>/<name>.jpg" under public/
  width: number;
  height: number;
  description: string;
  personIds: string[];
  sourceId: string;
  rights: string; // "Public domain (US federal record)"
  about: "person" | "context"; // context = place or period, does not name the person
  tier?: "everything"; // paperwork: listed under Everything, kept out of the Gallery
  highlights?: { label: string; x: number; y: number; w: number; h: number }[]; // fractions 0-1 of the image
  transcript?: string;
  transcriptOriginal?: string; // if translated
  language?: string;
}

export interface Lead {
  claim: string;
  why: string;
  nextStep: string;
  url?: string;
  personId?: string;
  // When the lead names someone who may be this person's missing parent. The tree shows them as a maybe.
  maybe?: { father?: string; mother?: string; because: string };
}

export interface Branch {
  branch: string;
  people: Person[];
  sources: Source[];
  artifacts: Artifact[];
  leads: Lead[];
}

export interface Chapter {
  id: string;
  grandparentIds: string[]; // which of the root person's grandparents it comes through; empty if it is about everyone
  family: string;
  dates: string;
  title: string;
  body: string;
  picture?: string; // artifact id, shown when the story's link is texted; only one that shows what the story is about
} // body: markdown paragraphs, [^sourceId] footnotes
export interface Tree {
  rootId: string;
  people: Person[];
  sources: Source[];
  artifacts: Artifact[];
  leads: Lead[];
  chapters: Chapter[];
}

/** The map behind the family's places, made by scripts/map-data.ts. */
export interface MapData {
  regions: Topology<{ regions: GeometryCollection<{ country: string }> }>;
  water: Topology<{ lakes: GeometryCollection; rivers: GeometryCollection }>;
}
