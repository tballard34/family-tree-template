import { familyConfig } from "@/family-config";

// Vercel counts visits: which pages, roughly where from and on what device, with no cookies. Only on the configured live host.
export function countVisits() {
  if (!familyConfig.analyticsHost || location.hostname !== familyConfig.analyticsHost) return;
  const script = document.createElement("script");
  script.src = "/_vercel/insights/script.js";
  document.head.append(script);
}
/** The free plan counts only page views, so playing a film counts as one, of a page called /played/<id>. */
export function countPlay(film: string) {
  const { va } = window as { va?: (what: string, value: unknown) => void };
  va?.("beforeSend", (e: object) => ({ ...e, url: `${location.origin}/played/${film}` }));
  va?.("pageview", {});
  va?.("beforeSend", (e: object) => e);
}
