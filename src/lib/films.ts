// Optional short films shown under Summary -> Videos.
// Add entries here (with matching public/films/<id>.mp4, .jpg, -card.jpg, and .vtt files) to enable the Videos tab.
export interface Film {
  readonly id: string;
  readonly still: string;
  readonly root: string;
  readonly title: string;
  readonly family: string;
  readonly surname: string;
  readonly duration: string;
  readonly intro: string;
  readonly stories: readonly string[];
}

export const films: readonly Film[] = [
  // Example:
  // {
  //   id: "arthur",
  //   still: "00-sample-harbor-photo",
  //   root: "linden-arthur-1936",
  //   title: "Harbor lights",
  //   family: "Art’s family",
  //   surname: "Linden",
  //   duration: "4:15",
  //   intro: "Follow the Linden family from coastal Maine shipyards to the 1950s.",
  //   stories: ["harbor-fog"],
  // },
];
