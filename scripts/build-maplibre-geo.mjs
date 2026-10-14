// Builds the static geodata the MapLibre map loads at runtime (public/geo/*):
//   ee-counties.geojson   15 counties (geoBoundaries gbOpen EST ADM1; OpenStreetMap-derived, ODbL)
//   ee-villages.geojson   village mesh, one MultiLineString per county (geoBoundaries gbOpen EST ADM3, ODbL)
//   ee-villages.json      village centroids + names, compact: [[name, lng, lat, countyIndex], ...]
//   context.geojson       neighbouring land, lakes and main roads (Natural Earth 1:10m, public domain)
//
// Run:  node scripts/build-maplibre-geo.mjs
// Source files are cached in the OS temp dir (override with GEO_CACHE=<dir>).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "geo");
const CACHE = process.env.GEO_CACHE || tmpdir();

const GB = "https://github.com/wmgeolab/geoBoundaries/raw/9469f09/releaseData/gbOpen/EST";
const NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson";
const SOURCES = {
  counties: { url: `${GB}/ADM1/geoBoundaries-EST-ADM1.geojson`, file: "gb-EST-ADM1-full.geojson" },
  villages: { url: `${GB}/ADM3/geoBoundaries-EST-ADM3.topojson`, file: "gb-EST-ADM3.topojson" },
  countries: { url: `${NE}/ne_10m_admin_0_countries.geojson`, file: "ne_10m_admin_0_countries.geojson" },
  lakes: { url: `${NE}/ne_10m_lakes.geojson`, file: "ne_10m_lakes.geojson" },
  roads: { url: `${NE}/ne_10m_roads.geojson`, file: "ne_10m_roads.geojson" },
};

// Context frame (degrees). Wide enough for any pan the map allows (MAX_BOUNDS in mapStyle.ts).
const FRAME = { w: 13.5, e: 37.5, s: 53.0, n: 64.5 };
// Roads only near Estonia: further out they are sub-pixel at the zooms where that land is visible.
const ROAD_FRAME = { w: 19.5, e: 31.5, s: 56.3, n: 60.9 };
const NEIGHBOURS = ["Finland", "Latvia", "Russia", "Sweden", "Lithuania", "Belarus", "Poland", "Denmark", "Germany", "Norway"];

// Douglas-Peucker tolerances in degrees of latitude (1e-4 ≈ 11 m).
const TOL_COUNTY = 5e-4;
const TOL_MESH = 1e-3;
const TOL_CONTEXT = 1.5e-3;
const PRECISION = 1e4; // 4 decimals

async function load(src) {
  const file = join(CACHE, src.file);
  if (!existsSync(file)) {
    process.stdout.write(`downloading ${src.file} ... `);
    const res = await fetch(src.url);
    if (!res.ok) throw new Error(`${src.file}: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    console.log("ok");
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

// ── geometry helpers ─────────────────────────────────────────────
const KX = Math.cos((58.6 * Math.PI) / 180); // shrink longitude so tolerances are roughly isotropic

function dp(points, tol) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = points[a][0] * KX, ay = points[a][1];
    const bx = points[b][0] * KX, by = points[b][1];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maxD = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] * KX, py = points[i][1];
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

const round = (p) => [Math.round(p[0] * PRECISION) / PRECISION, Math.round(p[1] * PRECISION) / PRECISION];
function dedupe(points) {
  const out = [];
  for (const p of points) {
    const q = round(p);
    const last = out[out.length - 1];
    if (!last || last[0] !== q[0] || last[1] !== q[1]) out.push(q);
  }
  return out;
}

const ringArea = (r) => {
  let s = 0;
  for (let i = 0; i < r.length - 1; i++) s += r[i][0] * KX * r[i + 1][1] - r[i + 1][0] * KX * r[i][1];
  return Math.abs(s) / 2;
};

function simplifyRing(ring, tol, minArea) {
  const r = dedupe(dp(ring, tol));
  if (r.length < 4 || ringArea(r) < minArea) return null;
  return r;
}

// Sutherland-Hodgman against the frame.
function clipRing(ring) {
  const { w, e, s, n } = FRAME;
  const edges = [
    [(p) => p[0] >= w, (a, b) => [w, a[1] + ((w - a[0]) / (b[0] - a[0])) * (b[1] - a[1])]],
    [(p) => p[0] <= e, (a, b) => [e, a[1] + ((e - a[0]) / (b[0] - a[0])) * (b[1] - a[1])]],
    [(p) => p[1] >= s, (a, b) => [a[0] + ((s - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), s]],
    [(p) => p[1] <= n, (a, b) => [a[0] + ((n - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), n]],
  ];
  let out = ring.slice(0, -1);
  for (const [inside, cut] of edges) {
    const input = out;
    out = [];
    if (!input.length) break;
    let prev = input[input.length - 1];
    for (const p of input) {
      if (inside(p)) {
        if (!inside(prev)) out.push(cut(prev, p));
        out.push(p);
      } else if (inside(prev)) out.push(cut(prev, p));
      prev = p;
    }
  }
  return out.length ? [...out, out[0]] : out;
}

// Liang-Barsky style: split a polyline into the pieces inside the frame.
function clipLine(line, frame) {
  const inside = (p) => p[0] >= frame.w && p[0] <= frame.e && p[1] >= frame.s && p[1] <= frame.n;
  const parts = [];
  let cur = [];
  for (const p of line) {
    if (inside(p)) cur.push(p);
    else if (cur.length) { cur.push(p); parts.push(cur); cur = []; }
  }
  if (cur.length > 1) parts.push(cur);
  return parts.filter((l) => l.length > 1);
}

const polysOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []);
const bboxOf = (rings) => {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const r of rings) for (const [x, y] of r) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return [w, s, e, n];
};
const bboxHitsFrame = ([w, s, e, n], frame = FRAME) => e >= frame.w && w <= frame.e && n >= frame.s && s <= frame.n;
// Far from Estonia, land can be much coarser.
const nearEstonia = (ring) => bboxHitsFrame(bboxOf([ring]), ROAD_FRAME);

function pointInRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const pointInPolys = (p, polys) =>
  polys.some((poly) => pointInRing(p, poly[0]) && !poly.slice(1).some((hole) => pointInRing(p, hole)));

// Polylabel-lite: the area centroid if it is inside, else the interior grid point furthest from the edge.
function labelPoint(rings) {
  const outer = rings[0];
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < outer.length - 1; i++) {
    const [x0, y0] = outer[i], [x1, y1] = outer[i + 1];
    const f = x0 * y1 - x1 * y0;
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  }
  if (a !== 0) {
    const c = [cx / (3 * a), cy / (3 * a)];
    if (pointInPolys(c, [rings])) return c;
  }
  const [w, s, e, n] = bboxOf([outer]);
  let best = outer[0], bestD = -1;
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    const p = [w + ((e - w) * i) / 12, s + ((n - s) * j) / 12];
    if (!pointInPolys(p, [rings])) continue;
    let d = Infinity;
    for (const [x, y] of outer) d = Math.min(d, Math.hypot((x - p[0]) * KX, y - p[1]));
    if (d > bestD) { bestD = d; best = p; }
  }
  return best;
}

const write = (name, data) => {
  const json = JSON.stringify(data);
  writeFileSync(join(OUT, name), json);
  console.log(`${name.padEnd(22)} ${(json.length / 1024).toFixed(0).padStart(5)} kB`);
};

// ── build ────────────────────────────────────────────────────────
mkdirSync(OUT, { recursive: true });
const [counties, villagesTopo, countries, lakes, roads] = await Promise.all([
  load(SOURCES.counties), load(SOURCES.villages), load(SOURCES.countries), load(SOURCES.lakes), load(SOURCES.roads),
]);

// 1. Counties. "Harju maakond" -> "Harju"; ids are stable indices (sorted by name) for feature-state.
const countyFeatures = counties.features
  .map((f) => ({ name: f.properties.shapeName.replace(/ maakond$/, ""), geometry: f.geometry }))
  .sort((a, b) => a.name.localeCompare(b.name, "et"));
const countyPolysFull = countyFeatures.map((c) => polysOf(c.geometry));
write("ee-counties.geojson", {
  type: "FeatureCollection",
  features: countyFeatures.map((c, i) => {
    const polys = polysOf(c.geometry)
      .map((poly) => poly.map((r) => simplifyRing(r, TOL_COUNTY, 2e-6)).filter(Boolean))
      .filter((poly) => poly.length && poly[0]);
    return {
      type: "Feature",
      id: i,
      properties: { name: c.name },
      geometry: { type: "MultiPolygon", coordinates: polys },
    };
  }),
});

// 2. Villages: decode the TopoJSON, assign each village to a county, keep arcs shared by two
//    villages of the same county (county borders and the coast are drawn from the county layer).
const { scale, translate } = villagesTopo.transform;
const arcs = villagesTopo.arcs.map((arc) => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => {
    x += dx; y += dy;
    return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
  });
});
const arcRing = (indices) => {
  const pts = [];
  for (const i of indices) {
    const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
    pts.push(...(pts.length ? a.slice(1) : a));
  }
  return pts;
};

const countyBoxes = countyPolysFull.map((polys) => bboxOf(polys.map((p) => p[0])));
function countyOf(points) {
  const votes = new Map();
  for (const p of points) {
    for (let i = 0; i < countyPolysFull.length; i++) {
      const [w, s, e, n] = countyBoxes[i];
      if (p[0] < w || p[0] > e || p[1] < s || p[1] > n) continue;
      if (pointInPolys(p, countyPolysFull[i])) { votes.set(i, (votes.get(i) || 0) + 1); break; }
    }
  }
  let best = -1, bestV = 0;
  for (const [i, v] of votes) if (v > bestV) { best = i; bestV = v; }
  return best;
}

const objectName = Object.keys(villagesTopo.objects)[0];
const villages = [];
const arcOwners = new Map(); // arc index -> [county, county?]
for (const g of villagesTopo.objects[objectName].geometries) {
  const polys = g.type === "Polygon" ? [g.arcs] : g.type === "MultiPolygon" ? g.arcs : [];
  if (!polys.length) continue;
  // Largest part decides the label point.
  const rings = polys.map((poly) => poly.map(arcRing));
  rings.sort((a, b) => ringArea(b[0]) - ringArea(a[0]));
  const lp = labelPoint(rings[0]);
  const outer = rings[0][0];
  const step = Math.max(1, Math.floor(outer.length / 6));
  const county = countyOf([lp, ...outer.filter((_, i) => i % step === 0).slice(0, 6)]);
  if (county < 0) continue;
  villages.push([g.properties.shapeName, Math.round(lp[0] * PRECISION) / PRECISION, Math.round(lp[1] * PRECISION) / PRECISION, county]);
  for (const poly of polys) for (const ring of poly) for (const i of ring) {
    const k = i < 0 ? ~i : i;
    const owners = arcOwners.get(k) || [];
    owners.push(county);
    arcOwners.set(k, owners);
  }
}

const meshByCounty = countyFeatures.map(() => []);
for (const [k, owners] of arcOwners) {
  if (owners.length !== 2 || owners[0] !== owners[1]) continue;
  const line = dedupe(dp(arcs[k], TOL_MESH));
  if (line.length > 1) meshByCounty[owners[0]].push(line);
}
write("ee-villages.geojson", {
  type: "FeatureCollection",
  features: meshByCounty.map((lines, i) => ({
    type: "Feature",
    properties: { county: countyFeatures[i].name },
    geometry: { type: "MultiLineString", coordinates: lines },
  })),
});
write("ee-villages.json", { counties: countyFeatures.map((c) => c.name), villages });

// 3. Context: neighbouring land, lakes, main roads.
const context = [];
for (const f of countries.features) {
  if (!NEIGHBOURS.includes(f.properties.ADMIN)) continue;
  for (const poly of polysOf(f.geometry)) {
    if (!bboxHitsFrame(bboxOf([poly[0]]))) continue;
    const tol = nearEstonia(poly[0]) ? TOL_CONTEXT : TOL_CONTEXT * 4;
    const rings = poly.map((r) => clipRing(r)).map((r) => (r.length > 3 ? simplifyRing(r, tol, 2e-5) : null));
    if (!rings[0]) continue;
    context.push({ type: "Feature", properties: { k: "land" }, geometry: { type: "Polygon", coordinates: rings.filter(Boolean) } });
  }
}
for (const f of lakes.features) {
  for (const poly of polysOf(f.geometry)) {
    // Lakes near Estonia only (Peipsi, Pihkva, Võrtsjärv, ...); the Finnish lake district would triple the file.
    if (!nearEstonia(poly[0])) continue;
    const rings = poly.map((r) => clipRing(r)).map((r) => (r.length > 3 ? simplifyRing(r, TOL_CONTEXT / 2, 2e-6) : null));
    if (!rings[0]) continue;
    context.push({ type: "Feature", properties: { k: "lake" }, geometry: { type: "Polygon", coordinates: rings.filter(Boolean) } });
  }
}
for (const f of roads.features) {
  const lines = f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [];
  const major = /Major|Beltway|Ferry/.test(f.properties.type) ? 1 : 0;
  for (const line of lines) {
    if (!bboxHitsFrame(bboxOf([line]), ROAD_FRAME)) continue;
    for (const part of clipLine(line, ROAD_FRAME)) {
      const l = dedupe(dp(part, TOL_CONTEXT));
      if (l.length > 1) context.push({ type: "Feature", properties: { k: "road", major }, geometry: { type: "LineString", coordinates: l } });
    }
  }
}
write("context.geojson", { type: "FeatureCollection", features: context });

console.log(`villages: ${villages.length}, counties: ${countyFeatures.length}`);
