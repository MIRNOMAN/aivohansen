// Builds lib/estoniaGeo.ts: pre-projected SVG paths for the map lab.
//   - Estonia's 15 counties (geoBoundaries gbOpen EST ADM1, full resolution; OpenStreetMap-derived, ODbL)
//   - Neighbouring land: Latvia, Russia, Finland (Natural Earth 1:10m, public domain)
//   - Lakes: Peipsi, Võrtsjärv etc. (Natural Earth 1:10m lakes, public domain)
// Run:  node scripts/build-estonia-geo.mjs
// Source files are cached in the OS temp dir. Swap in Maa-amet's official boundaries before launch if a
// different licence is preferred.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SOURCES = {
  counties: {
    url: "https://github.com/wmgeolab/geoBoundaries/raw/9469f09/releaseData/gbOpen/EST/ADM1/geoBoundaries-EST-ADM1.geojson",
    file: "gb-EST-ADM1-full.geojson",
  },
  municipalities: {
    url: "https://github.com/wmgeolab/geoBoundaries/raw/9469f09/releaseData/gbOpen/EST/ADM2/geoBoundaries-EST-ADM2.geojson",
    file: "gb-EST-ADM2-full.geojson",
  },
  countries: {
    url: "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson",
    file: "ne_10m_admin_0_countries.geojson",
  },
  lakes: {
    url: "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes.geojson",
    file: "ne_10m_lakes.geojson",
  },
};

// Frame (degrees): leaves room for sea labels and a little neighbouring land.
const LNG_MIN = 21.5, LNG_MAX = 28.5, LAT_MIN = 57.35, LAT_MAX = 59.95;
const W = 1000;
const NEIGHBOURS = ["Latvia", "Russia", "Finland"];

const TOL_COUNTY = 0.18;     // Douglas-Peucker tolerance in viewBox units (~0.14 km)
const TOL_CONTEXT = 0.6;     // neighbours + lakes
const MIN_AREA_COUNTY = 0.8; // drop islets smaller than this (viewBox units squared)
const MIN_AREA_LAKE = 4;

const rad = (d) => (d * Math.PI) / 180;
const X = (lng) => rad(lng);
const Y = (lat) => Math.log(Math.tan(Math.PI / 4 + rad(Math.min(lat, 85)) / 2));
const X0 = X(LNG_MIN);
const Y0 = Y(LAT_MAX);
const K = W / (X(LNG_MAX) - X0);
const H = Math.round((Y0 - Y(LAT_MIN)) * K);
const project = (lng, lat) => [(X(lng) - X0) * K, (Y0 - Y(lat)) * K];

async function load(src) {
  const file = join(tmpdir(), src.file);
  if (!existsSync(file)) {
    process.stdout.write(`downloading ${src.file} ... `);
    const res = await fetch(src.url);
    if (!res.ok) throw new Error(`${src.file}: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    console.log("ok");
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

// Douglas-Peucker, iterative.
function dp(points, tol) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maxD = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i];
      let d;
      if (len2 === 0) d = Math.hypot(px - ax, py - ay);
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      }
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx !== -1) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

const ringArea = (r) => {
  let s = 0;
  for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
  return Math.abs(s) / 2;
};

// Sutherland-Hodgman against the frame (+ margin) so huge polygons (Russia) stay small.
const MARGIN = 25;
const CLIP = { x0: -MARGIN, y0: -MARGIN, x1: W + MARGIN, y1: H + MARGIN };
function clipRect(ring) {
  const { x0, y0, x1, y1 } = CLIP;
  const edges = [
    { inside: (p) => p[0] >= x0, cut: (a, b) => { const t = (x0 - a[0]) / (b[0] - a[0]); return [x0, a[1] + t * (b[1] - a[1])]; } },
    { inside: (p) => p[0] <= x1, cut: (a, b) => { const t = (x1 - a[0]) / (b[0] - a[0]); return [x1, a[1] + t * (b[1] - a[1])]; } },
    { inside: (p) => p[1] >= y0, cut: (a, b) => { const t = (y0 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y0]; } },
    { inside: (p) => p[1] <= y1, cut: (a, b) => { const t = (y1 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y1]; } },
  ];
  let out = ring.slice(0, -1); // drop the closing duplicate
  for (const e of edges) {
    const input = out;
    out = [];
    if (!input.length) break;
    let s = input[input.length - 1];
    for (const p of input) {
      if (e.inside(p)) {
        if (!e.inside(s)) out.push(e.cut(s, p));
        out.push(p);
      } else if (e.inside(s)) out.push(e.cut(s, p));
      s = p;
    }
  }
  return out.length ? [...out, out[0]] : out;
}

const fmt = (n) => (Math.round(n * 10) / 10).toString();

function ringToPath(ring, tol, minArea, clip) {
  // Cheap reject on lon/lat bounds before projecting (neighbours are huge).
  let inFrame = false;
  for (const [lng, lat] of ring) {
    if (lng > LNG_MIN - 2 && lng < LNG_MAX + 2 && lat > LAT_MIN - 2 && lat < LAT_MAX + 2) { inFrame = true; break; }
  }
  if (!inFrame) return null;
  let pts = ring.map(([lng, lat]) => project(lng, lat));
  if (clip) pts = clipRect(pts);
  if (pts.length < 4) return null;
  const simplified = dp(pts, tol);
  if (simplified.length < 4 || ringArea(simplified) < minArea) return null;
  return "M" + simplified.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join("L") + "Z";
}

const polysOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []);
const pathsOf = (geometry, tol, minArea, clip) =>
  polysOf(geometry).flatMap((poly) => poly.map((r) => ringToPath(r, tol, minArea, clip)).filter(Boolean)).join("");

const [counties, municipalities, countries, lakes] = await Promise.all([
  load(SOURCES.counties), load(SOURCES.municipalities), load(SOURCES.countries), load(SOURCES.lakes),
]);

// Fine municipal mesh (pre-2017 boundaries, ~214 polygons): hairlines drawn faintly inside each county.
const TOL_MESH = 1.15;
const MESH_D = municipalities.features.map((f) => pathsOf(f.geometry, TOL_MESH, 3, false)).join("");

const COUNTY_PATHS = counties.features
  .map((f) => ({ name: String(f.properties.shapeName).replace(/ maakond$/i, ""), d: pathsOf(f.geometry, TOL_COUNTY, MIN_AREA_COUNTY, false) }))
  .sort((a, b) => a.name.localeCompare(b.name, "et"));

const NEIGHBOUR_PATHS = countries.features
  .filter((f) => NEIGHBOURS.includes(f.properties.NAME) || NEIGHBOURS.includes(f.properties.ADMIN))
  .map((f) => ({ name: f.properties.NAME ?? f.properties.ADMIN, d: pathsOf(f.geometry, TOL_CONTEXT, 2, true) }))
  .filter((c) => c.d);

const LAKE_PATHS = lakes.features
  .map((f) => ({ name: String(f.properties.name ?? f.properties.name_en ?? "lake"), d: pathsOf(f.geometry, TOL_CONTEXT / 2, MIN_AREA_LAKE, true) }))
  .filter((l) => l.d);

const out = `// GENERATED by scripts/build-estonia-geo.mjs. Do not edit by hand.
// Counties © OpenStreetMap contributors (ODbL), via geoBoundaries. Neighbours and lakes: Natural Earth (public domain).

export const GEO_ATTRIBUTION =
  "Maakonnapiirid: © OpenStreetMap contributors (ODbL), geoBoundaries kaudu · naabrid ja järved: Natural Earth";

export const GEO_VIEWBOX = { w: ${W}, h: ${H} } as const;

// Web-Mercator projection fitted to the frame. Same maths the generator used.
const X0 = ${X0};
const Y0 = ${Y0};
const K = ${K};

/** [lng, lat] in degrees -> [x, y] in viewBox units. */
export function projectLngLat(lng: number, lat: number): [number, number] {
  const rad = Math.PI / 180;
  return [
    (lng * rad - X0) * K,
    (Y0 - Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2))) * K,
  ];
}

export const COUNTY_PATHS: { name: string; d: string }[] = ${JSON.stringify(COUNTY_PATHS)};
export const NEIGHBOUR_PATHS: { name: string; d: string }[] = ${JSON.stringify(NEIGHBOUR_PATHS)};
/** All municipal outlines as one path, for the faint inner mesh. */
export const MESH_D = ${JSON.stringify(MESH_D)};
export const LAKE_PATHS: { name: string; d: string }[] = ${JSON.stringify(LAKE_PATHS)};
`;

writeFileSync(new URL("../lib/estoniaGeo.ts", import.meta.url), out);
console.log(`viewBox ${W}x${H} · file ${(out.length / 1024).toFixed(0)} KB`);
console.log("counties:", COUNTY_PATHS.map((c) => `${c.name}(${(c.d.length / 1024).toFixed(1)}k)`).join(" "));
console.log("mesh:", (MESH_D.length / 1024).toFixed(1) + "k chars");
console.log("neighbours:", NEIGHBOUR_PATHS.map((c) => `${c.name}(${(c.d.length / 1024).toFixed(1)}k)`).join(" "));
console.log("lakes:", LAKE_PATHS.map((l) => `${l.name}(${(l.d.length / 1024).toFixed(1)}k)`).join(" "));
