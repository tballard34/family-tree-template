// Makes src/assets/map.json, the coastlines, borders and water behind the family's places.
// Run by hand (`just map-data`) when the map itself should change. Adding family places doesn't need it.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { geoBounds } from "d3-geo";
import type { Feature, FeatureCollection, Geometry } from "geojson";

import { readJson, root } from "./lib.ts";

const tmp = path.join(root, "tmp/map");
const at = (file: string) => path.join(tmp, file);
fs.mkdirSync(tmp, { recursive: true });
async function download(url: string, file: string) {
  if (fs.existsSync(at(file))) return;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} for ${url}`);
  fs.writeFileSync(at(file), Buffer.from(await r.arrayBuffer()));
}
const layers = {
  countries: "ne_10m_admin_0_countries",
  regions: "ne_10m_admin_1_states_provinces",
  lakes: "ne_10m_lakes",
  rivers: "ne_10m_rivers_lake_centerlines",
};
for (const name of Object.values(layers))
  await download(
    `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/${name}.geojson`,
    `${name}.json`,
  );

/** Countries that get fine coastlines and state/province borders. Edit for your family and run `just map-data`. */
const FAMILY = new Set(["USA", "CAN", "GBR", "IRL", "FRA", "DEU", "SWE", "ESP"]);
/** How closely to follow the coast, in meters. Most of it is for the ragged north, where fewer people lived. */
const detail = (p: Region) => {
  if (p.adm0_a3 === "GBR" || p.adm0_a3 === "IRL") return 150;
  if (/^(Alaska|Hawaii)$/.test(p.name_en)) return 5000;
  if (p.adm0_a3 === "CAN") return /^(Ontario|New Brunswick|Nova Scotia)$/.test(p.name_en) ? 1200 : 5000;
  return p.adm0_a3 === "USA" ? 700 : 1200;
};
/** Water worth its download: major lakes and rivers everywhere, plus smaller ones in the highlighted regions. */
const nearHome = (f: Feature<Geometry | null>) => {
  const [[x0, y0], [x1, y1]] = geoBounds(f);
  return (
    (x1 > -100 && x0 < -66 && y1 > 25 && y0 < 48) || // eastern United States and Ontario
    (x1 > -11 && x0 < 9 && y1 > 43 && y0 < 59) || // Britain, Ireland and Western Europe
    (x1 > 11 && x0 < 19 && y1 > 57 && y0 < 61) // southern Sweden
  );
};
/** Natural Earth has England's councils as they are now. These put them back in the counties people were born in. */
const COUNTY: Partial<Record<string, string>> = {
  "North Somerset": "Somerset",
  "Bath and North East Somerset": "Somerset",
  "South Gloucestershire": "Gloucestershire",
  Bristol: "Gloucestershire",
  "North Lincolnshire": "Lincolnshire",
  "North East Lincolnshire": "Lincolnshire",
  "East Riding of Yorkshire": "East Yorkshire",
  "Kingston upon Hull": "East Yorkshire",
  "Redcar and Cleveland": "North Yorkshire",
  Middlesbrough: "North Yorkshire",
  City: "Greater London",
  "Bas-Rhin": "Alsace",
  "Haute-Rhin": "Alsace",
  Moselle: "Lorraine",
  "Meurthe-et-Moselle": "Lorraine",
  Meuse: "Lorraine",
  Vosges: "Lorraine",
  "Grand Est": "Champagne",
  Normandie: "Normandy",
  Bretagne: "Brittany",
  Corse: "Corsica",
};
type Country = { ADM0_A3: string; NAME: string };
type Region = Record<"adm0_a3" | "admin" | "geonunit" | "name" | "name_en" | "region" | "region_sub", string>;
type Water = { scalerank: number };
const read = <P>(name: string) =>
  readJson<FeatureCollection<Geometry | null, P>>(at(`${name}.json`)).features;
function regionName(p: Region) {
  if (p.geonunit === "England") return COUNTY[p.name] ?? p.region_sub;
  if (p.adm0_a3 === "GBR") return p.geonunit;
  if (p.adm0_a3 === "FRA") return COUNTY[p.name] ?? COUNTY[p.region] ?? p.region;
  return p.name_en || p.name;
}
const land = [
  ...read<Country>(layers.countries)
    .filter((f) => !FAMILY.has(f.properties.ADM0_A3) && f.properties.ADM0_A3 !== "ATA")
    .map((f) => ({ ...f, properties: { country: f.properties.NAME, region: "", detail: 8000 } })),
  ...read<Region>(layers.regions)
    .filter((f) => FAMILY.has(f.properties.adm0_a3))
    .map((f) => {
      const p = f.properties;
      return {
        ...f,
        properties: {
          country: p.adm0_a3 === "GBR" ? p.geonunit : p.adm0_a3 === "USA" ? "United States" : p.admin,
          region: regionName(p),
          detail: detail(p),
        },
      };
    }),
];
const write = (name: string, features: unknown[]) =>
  fs.writeFileSync(at(`${name}.geojson`), JSON.stringify({ type: "FeatureCollection", features }));
write("land", land);
write(
  "lakes",
  read<Water>(layers.lakes)
    .filter((f) => f.properties.scalerank <= (nearHome(f) ? 5 : 1))
    .map((f) => ({ ...f, properties: {} })),
);
write(
  "rivers",
  read<Water>(layers.rivers)
    .filter((f) => f.geometry && f.properties.scalerank <= (nearHome(f) ? 7 : 2))
    .map((f) => ({ ...f, properties: {} })),
);

const mapshaper = (...args: string[]) =>
  execFileSync("pnpm", ["dlx", "mapshaper@0.8.31", ...args], { cwd: tmp, stdio: "inherit" });
// All three share one set of rounded points, so the lines meet.
mapshaper(
  ..."-i land.geojson snap -dissolve country,region copy-fields=detail -simplify variable".split(" "),
  "interval=detail",
  ..."keep-shapes -filter-islands min-area=4km2 -clean -rename-layers regions -o regions.json format=topojson quantization=300000 force".split(
    " ",
  ),
);
mapshaper(
  ..."-i lakes.geojson rivers.geojson combine-files -simplify interval=900 keep-shapes -o water.json format=topojson quantization=300000 force".split(
    " ",
  ),
);

const out = path.join(root, "src/assets/map.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(
  out,
  JSON.stringify({
    regions: readJson(at("regions.json")),
    water: readJson(at("water.json")),
  }),
);
console.log(`src/assets/map.json: ${Math.round(fs.statSync(out).size / 1024)} KB`);
