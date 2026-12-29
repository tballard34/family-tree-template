import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";
import { Icon } from "@/ui";

/** Opens the phone's own share menu, or copies the link where there isn't one. Shares what is on screen unless given a `path`. */
export function Share({
  label,
  path,
  hit = "after:-inset-1",
  className,
}: {
  label?: string;
  path?: string;
  hit?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(t);
  }, [copied]);
  const share = async () => {
    const url = new URL(path ?? location.href, location.origin).href;
    try {
      if ("share" in navigator) await navigator.share({ url });
      else {
        await (navigator as Navigator).clipboard.writeText(url);
        setCopied(true);
      }
    } catch {} // closed without sharing
  };
  return (
    <button
      className={cn(
        "relative flex h-9 min-w-9 items-center justify-center gap-2 rounded-full after:absolute hover:bg-muted active:bg-muted",
        hit,
        className,
      )}
      aria-label={label ? undefined : "Share"}
      onClick={() => void share()}
    >
      <Icon n={copied ? "check" : "share"} />
      <span aria-live="polite" className={cn("empty:absolute", !label && copied && "pr-3 text-sm")}>
        {copied ? "Link copied" : label}
      </span>
    </button>
  );
}
