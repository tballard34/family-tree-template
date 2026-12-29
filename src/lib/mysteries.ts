// Open family questions shown under Summary -> Mysteries.
// Questions are numbered within each tree; append new ones so shared links keep pointing to the same card.
// Replace these fictional sample questions (or set `mysteries = []` to hide the Mysteries tab).
export interface Mystery {
  readonly person: string;
  readonly prompt: string;
  readonly clue: string;
  readonly art?: string;
  readonly story?: string;
}

export const mysteries: readonly Mystery[] = [
  {
    person: "linden-thomas-1871",
    prompt: "Which wharf did Thomas build his last schooner on?",
    clue: "[Sample question] The 1912 harbor ledger names Thomas Linden as master shipwright, but lists only “Portland waterfront.” Does anyone have a postcard or shipyard bill naming the wharf?",
    art: "00-sample-harbor-ledger",
    story: "harbor-fog",
  },
  {
    person: "lindholm-astrid-1908",
    prompt: "What was painted on Astrid’s steamer trunk?",
    clue: "[Sample question] The 1926 Boston passenger manifest lists Astrid arriving from Gothenburg with one wooden trunk. Relatives remember initials painted on the lid—were they A.L. or her father’s initials?",
    art: "00-sample-manifest",
    story: "harbor-fog",
  },
  {
    person: "navarro-rafael-1877",
    prompt: "Where did Rafael’s tinwork lantern hang?",
    clue: "[Sample question] Family notes say Rafael made a pierced-tin lantern for a plaza doorway in Santa Fe around 1908. Does an old family snapshot show which building it hung beside?",
    art: "00-sample-tinwork-clipping",
    story: "plaza-lanterns",
  },
  {
    person: "marlowe-george-1879",
    prompt: "Which ore boat did George engineer in 1905?",
    clue: "[Sample question] A Duluth newspaper paragraph mentions George Marlowe wintering in harbor after a storm on Lake Superior, without naming his vessel. Does a pocket logbook survive?",
    art: "00-sample-harbor-map",
    story: "lake-superior-winter",
  },
];
