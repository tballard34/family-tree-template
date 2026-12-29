import type { ReactNode } from "react";

import { hrefTo, navigate, type UrlState } from "@/lib/url-state";

/** Goes to someone else's tree on the same page of the site. A real link, so it can be copied or opened in a new tab. */
export const TreeLink = ({
  to,
  onClick,
  children,
  ...rest
}: {
  to: Partial<UrlState>;
  className?: string;
  "aria-current"?: "page";
  "aria-label"?: string;
  onClick?: () => void;
  children: ReactNode;
}) => (
  <a
    {...rest}
    href={hrefTo(to)}
    onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      onClick?.();
      navigate(to);
    }}
  >
    {children}
  </a>
);
