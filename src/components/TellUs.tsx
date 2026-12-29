import type { ReactNode } from "react";

import { familyConfig } from "@/family-config";
import { cn } from "@/lib/utils";

/** Opens your configured Google Form with the answer prefilled, e.g. "About Arthur Linden (1936 – 2018): ". */
export const TellUs = ({
  about,
  className,
  children,
}: {
  about: string;
  className: string;
  children: ReactNode;
}) => {
  const { url, entryField } = familyConfig.feedbackForm;
  if (!url) return null;
  const params = new URLSearchParams({ usp: "pp_url" });
  if (entryField) params.set(entryField, `${about}: `);
  return (
    <a className={className} href={`${url}?${params}`} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
};
/** The same, for the bar at the top of whatever is open, beside Share. */
export const KnowSomething = ({
  about,
  hit = "after:-inset-y-1",
  className,
}: {
  about: string;
  hit?: string;
  className?: string;
}) => (
  <TellUs
    about={`About ${about}`}
    className={cn(
      "relative flex h-9 items-center rounded-full px-3 text-accent after:absolute after:inset-x-0 hover:bg-muted",
      hit,
      className,
    )}
  >
    Know something?
  </TellUs>
);
