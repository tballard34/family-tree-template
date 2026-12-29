import "./fonts.css";
import "./index.css";
import { createRoot } from "react-dom/client";

import { App } from "@/App";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { installForeignDomGuard } from "@/lib/foreign-dom-guard";
import { countVisits } from "@/lib/visits";

// A new version was published while this page was open: its old files are gone, so load the page again.
addEventListener("vite:preloadError", () => {
  const t = Number(sessionStorage.getItem("reloaded"));
  if (Date.now() - t > 30000) {
    sessionStorage.setItem("reloaded", String(Date.now()));
    location.reload();
  }
});
installForeignDomGuard();
createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
if ("requestIdleCallback" in window) requestIdleCallback(countVisits, { timeout: 3000 });
else setTimeout(countVisits, 500);
