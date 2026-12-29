// Older query-string links like /?as=ruth&view=summary&show=story-harbor-fog open as /ruth/summary/story-harbor-fog.
const q = new URLSearchParams(location.search),
  old = ["as", "view", "show"].flatMap((k) => q.get(k) || []);
if (old.length) {
  for (const k of ["as", "view", "show"]) q.delete(k);
  const path = [...location.pathname.split("/").filter((p) => !!p), ...old.map(encodeURIComponent)].join("/");
  history.replaceState(history.state, "", `/${path}${q.size ? `?${q}` : ""}`);
}
// Legacy /cousins paths redirect cleanly to /relatives.
if (location.pathname.split("/").includes("cousins"))
  history.replaceState(
    history.state,
    "",
    location.pathname.replace(/\/cousins(?=\/|$)/, "/relatives") + location.search,
  );
// A well-known relative had a page of their own, /cousins/known?cousin=…. Now they open beside the list.
if (q.has("cousin")) {
  if (!q.has("person")) q.set("person", q.get("cousin")!);
  q.delete("cousin");
  history.replaceState(history.state, "", `${location.pathname}?${q}`);
}
