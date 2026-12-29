// Central settings for your family tree. Replace these sample values when swapping in your own family.
export interface FamilyConfig {
  /** Person ID at the center of the whole tree (from research/<branch>/branch.json). */
  rootId: string;
  /** Primary surname used for the root site title and default share card. */
  familySurname: string;
  /** Title shown on the root tree page and browser tab. */
  siteTitle: string;
  /** Public site origin used in meta tags. */
  siteUrl: string;
  /** Hostname where Vercel Web Analytics should run (leave empty to disable). */
  analyticsHost: string;
  /** Name shown in the family password dialog ("Don’t have it? Ask …"). */
  contactName: string;
  /**
   * Optional hint shown in the password dialog for public demos.
   * Clear this (`""`) before deploying your real family tree.
   */
  demoPasswordHint: string;
  /** Salt for PBKDF2 key derivation on the family-only encrypted bundle. Change this for your own site. */
  passwordSalt: string;
  /** Repository name used for informal family notes that don't get their own page in Artifacts → Everything. */
  familySourceRepository: string;
  /** Optional given-name display overrides for close family (e.g. { Arthur: "Art" }). */
  callNameOverrides: Record<string, string>;
  /**
   * Optional Google Form for "Know something?" and "Tell us what you know" links.
   * Leave `url` empty to hide those links until you set up your own form.
   */
  feedbackForm: {
    url: string;
    entryField: string;
  };
}

export const familyConfig: FamilyConfig = {
  rootId: "linden-sam",
  familySurname: "Linden",
  siteTitle: "The Linden Family",
  siteUrl: "https://family-tree-template.vercel.app",
  analyticsHost: "",
  contactName: "the family archivist",
  demoPasswordHint: "Sample data password: sample-family",
  passwordSalt: "family-tree-template-sample",
  familySourceRepository: "Family conversation",
  callNameOverrides: { Arthur: "Art" },
  feedbackForm: {
    url: "",
    entryField: "",
  },
};
