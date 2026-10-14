// MapLibre style for the Estonia map: an offline navy basemap (no tile server, no glyphs) plus the
// data layers for the four views. `modePaint()` returns what changes between views, so switching a view
// is a handful of setPaintProperty calls instead of a style reload.
import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  StyleSpecification,
} from "maplibre-gl";
import {
  CLASS_RADII,
  LISTING_CLASSES,
  PRICE_STOPS,
  REGIONS,
  TONE_STYLE,
  TRANSACTION_CLASSES,
  marketTone,
  regionForCounty,
  type RegionStats,
} from "./sampleData";

export type MapMode = "piirkonnad" | "tehingud" | "pakkumised" | "heatmap";
export type MapMetric = "hinnad" | "tehingud" | "pakkumised" | "muutus" | "tootlus" | "noudlus";

/** Bump when anything in public/geo changes, so browsers drop their cached copy. */
export const GEO_VERSION = "3";
export const GEO_URL = {
  counties: `/geo/ee-counties.geojson?v=${GEO_VERSION}`,
  mesh: `/geo/ee-villages.geojson?v=${GEO_VERSION}`,
  villages: `/geo/ee-villages.json?v=${GEO_VERSION}`,
  context: `/geo/context.geojson?v=${GEO_VERSION}`,
};

export const ESTONIA_BOUNDS: [[number, number], [number, number]] = [
  [21.76, 57.51],
  [28.21, 59.69],
];
// Loose enough for a whole-Estonia view on a tall phone screen; matches FRAME in the geo build script.
export const MAX_BOUNDS: [[number, number], [number, number]] = [
  [14, 53.4],
  [37, 64.2],
];

export const COLORS = {
  sea: "#060d17",
  land: "#0a1420",
  lake: "#0d1d30",
  gold: "#f5b800",
};

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

// ── Colour helpers ───────────────────────────────────────────────
function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mix(hex: string, withHex: string, t: number): string {
  const a = hexToRgb(hex);
  const b = hexToRgb(withHex);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function priceColor(price: number): string {
  if (price <= PRICE_STOPS[0][0]) return PRICE_STOPS[0][1];
  for (let i = 1; i < PRICE_STOPS.length; i++) {
    const [p1, c1] = PRICE_STOPS[i];
    const [p0, c0] = PRICE_STOPS[i - 1];
    if (price <= p1) return mix(c0, c1, (price - p0) / (p1 - p0));
  }
  return PRICE_STOPS[PRICE_STOPS.length - 1][1];
}

const priceRamp = (input: ExpressionSpecification, lighten = 0): ExpressionSpecification =>
  ["interpolate", ["linear"], input, ...PRICE_STOPS.flatMap(([p, c]) => [p, lighten ? mix(c, "#ffffff", lighten) : c])] as ExpressionSpecification;

// ── Region metrics other than price (Piirkonnad view) ────────────
export const YIELD_CLASSES = [
  { max: 6.5, label: "< 6.5%", color: "#3f7fbf" },
  { max: 7.5, label: "6.5–7.5%", color: "#2fb67a" },
  { max: 9, label: "7.5–9%", color: "#f2c230" },
  { max: Infinity, label: "> 9%", color: "#f5862a" },
];
export const DEMAND_CLASSES = [
  { max: 1.0, label: "< 1.0x", color: "#3f7fbf" },
  { max: 1.4, label: "1.0–1.4x", color: "#2fb67a" },
  { max: 1.8, label: "1.4–1.8x", color: "#f2c230" },
  { max: Infinity, label: "> 1.8x", color: "#f5862a" },
];
const classColor = (v: number, classes: { max: number; color: string }[]) =>
  (classes.find((c) => v < c.max) ?? classes[classes.length - 1]).color;

/** Colour of a region in the Piirkonnad view for the chosen metric. */
export function regionColor(r: RegionStats, metric: MapMetric): { dot: string; fill: string; line: string } {
  if (metric === "tootlus" || metric === "noudlus") {
    const c = metric === "tootlus" ? classColor(r.rentalYield, YIELD_CLASSES) : classColor(r.demandRatio, DEMAND_CLASSES);
    return { dot: c, fill: mix(c, "#000000", 0.25), line: mix(c, "#ffffff", 0.35) };
  }
  return TONE_STYLE[marketTone(r)];
}

const COUNTY_NAMES = [
  "Harju", "Hiiu", "Ida-Viru", "Jõgeva", "Järva", "Lääne", "Lääne-Viru", "Põlva",
  "Pärnu", "Rapla", "Saare", "Tartu", "Valga", "Viljandi", "Võru",
];

/** ["match", ["get", key], "Harju", <colour>, ...] over the 15 counties. */
function countyMatch(key: "name" | "county", pick: (r: RegionStats) => string, fallback: string): ExpressionSpecification {
  const pairs = COUNTY_NAMES.flatMap((name) => {
    const r = regionForCounty(name);
    return r ? [name, pick(r)] : [];
  });
  return ["match", ["get", key], ...pairs, fallback] as unknown as ExpressionSpecification;
}

// ── Style ────────────────────────────────────────────────────────
const classStep = (key: "t" | "l"): ExpressionSpecification => {
  const classes = key === "t" ? TRANSACTION_CLASSES : LISTING_CLASSES;
  return ["step", ["get", key], CLASS_RADII[0], ...classes.slice(1).flatMap((c, i) => [c.min, CLASS_RADII[i + 1]])] as ExpressionSpecification;
};
const activityRadius = (key: "t" | "l", k: number): ExpressionSpecification => [
  "interpolate", ["exponential", 1.5], ["zoom"],
  5, ["*", classStep(key), 0.55 * k],
  7, ["*", classStep(key), 1.1 * k],
  9, ["*", classStep(key), 2 * k],
  12, ["*", classStep(key), 4 * k],
];

// Pixel radius of ~3.4 km on the ground (doubles every zoom level).
const groundRadius = (km: number): ExpressionSpecification => [
  "interpolate", ["exponential", 2], ["zoom"],
  4, (km * 1000) / 2549, 14, (km * 1000 * 1024) / 2549,
];

export function buildStyle(): StyleSpecification {
  const layers: LayerSpecification[] = [
    { id: "sea", type: "background", paint: { "background-color": COLORS.sea } },
    { id: "ctx-land", type: "fill", source: "context", filter: ["==", ["get", "k"], "land"], paint: { "fill-color": COLORS.land, "fill-antialias": true } },
    { id: "ctx-land-edge", type: "line", source: "context", filter: ["==", ["get", "k"], "land"], paint: { "line-color": "#16263a", "line-width": 0.8 } },
    {
      id: "ctx-roads", type: "line", source: "context", filter: ["==", ["get", "k"], "road"],
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": ["case", ["==", ["get", "major"], 1], "#2b3d55", "#22324a"],
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.4, 9, 1.2, 12, 2],
        "line-opacity": 0.8,
      },
    },
    // Estonia land base, tinted per view.
    { id: "ee-land", type: "fill", source: "counties", paint: { "fill-color": "#0b1826", "fill-opacity": 1 } },
    // County colour (Piirkonnad, faint in Pakkumised).
    { id: "ee-county-fill", type: "fill", source: "counties", paint: { "fill-color": "#173047", "fill-opacity": 0, "fill-opacity-transition": { duration: 300 } } },
    // Heatmap: a smooth price field from overlapping soft discs at every village.
    {
      id: "heat-field", type: "circle", source: "villages", layout: { visibility: "none" },
      paint: {
        "circle-color": priceRamp(["get", "p"]),
        "circle-radius": groundRadius(5.5),
        "circle-blur": 1,
        "circle-opacity": 0.36,
        "circle-pitch-alignment": "map",
      },
    },
    {
      id: "heat-core", type: "heatmap", source: "villages", layout: { visibility: "none" },
      paint: {
        "heatmap-weight": ["interpolate", ["linear"], ["get", "p"], 1500, 0, 2000, 0.5, 2900, 1.4],
        "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 5, 0.5, 7, 0.9, 10, 1.4],
        "heatmap-radius": ["interpolate", ["exponential", 2], ["zoom"], 5, 6, 7, 22, 9, 70, 12, 300],
        "heatmap-color": [
          "interpolate", ["linear"], ["heatmap-density"],
          0, "rgba(242,107,33,0)", 0.25, "rgba(245,150,27,0.35)", 0.6, "rgba(242,107,33,0.65)", 1, "rgba(215,25,32,0.85)",
        ],
        "heatmap-opacity": 0.75,
      },
    },
    { id: "ctx-lakes", type: "fill", source: "context", filter: ["==", ["get", "k"], "lake"], paint: { "fill-color": COLORS.lake } },
    { id: "ctx-lakes-edge", type: "line", source: "context", filter: ["==", ["get", "k"], "lake"], paint: { "line-color": "#1d3550", "line-width": 0.8 } },
    // Village mesh (real village boundaries).
    {
      id: "ee-mesh", type: "line", source: "mesh",
      layout: { "line-join": "round" },
      paint: {
        "line-color": "#4d6585",
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.35, 8, 0.7, 11, 1.1],
        "line-opacity": 0.3,
      },
    },
    // Heatmap speckles: a pin of light at each village.
    {
      id: "heat-speckle", type: "circle", source: "villages", layout: { visibility: "none" },
      paint: {
        "circle-color": priceRamp(["get", "p"], 0.35),
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 7, 1.1, 10, 2.2],
        "circle-blur": 0.6,
        "circle-opacity": ["interpolate", ["linear"], ["get", "p"], 600, 0.35, 1600, 0.75, 2600, 0.95],
      },
    },
    // Tehingud / Pakkumised: city halos + one dot per village sized by count.
    {
      id: "activity-halo", type: "heatmap", source: "villages", layout: { visibility: "none" },
      paint: {
        "heatmap-weight": ["interpolate", ["linear"], ["get", "t"], 0, 0, 40, 0.4, 400, 1.6],
        "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 9, 1.2],
        "heatmap-radius": ["interpolate", ["exponential", 2], ["zoom"], 5, 7, 7, 26, 9, 80, 12, 320],
        "heatmap-color": [
          "interpolate", ["linear"], ["heatmap-density"],
          0, "rgba(245,184,0,0)", 0.2, "rgba(245,170,0,0.2)", 0.5, "rgba(250,190,40,0.48)", 1, "rgba(255,226,140,0.8)",
        ],
        "heatmap-opacity": 0.9,
      },
    },
    {
      id: "activity-glow", type: "circle", source: "villages", layout: { visibility: "none" },
      filter: [">=", ["get", "t"], 1],
      paint: { "circle-color": "#f5a800", "circle-radius": activityRadius("t", 2.6), "circle-blur": 1, "circle-opacity": 0.4 },
    },
    {
      id: "activity-dot", type: "circle", source: "villages", layout: { visibility: "none" },
      filter: [">=", ["get", "t"], 1],
      paint: { "circle-color": "#ffc93c", "circle-radius": activityRadius("t", 1), "circle-blur": 0.35, "circle-opacity": 0.95 },
    },
    // County borders (glow + crisp line) and hover.
    {
      id: "ee-county-glow", type: "line", source: "counties",
      layout: { "line-join": "round" },
      paint: { "line-color": "#9fc2e6", "line-width": 4, "line-blur": 3, "line-opacity": 0.12 },
    },
    {
      id: "ee-county-line", type: "line", source: "counties",
      layout: { "line-join": "round" },
      paint: {
        "line-color": "#c9d7e8",
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.8, 9, 1.6],
        "line-opacity": 0.6,
      },
    },
    {
      id: "ee-county-hover", type: "line", source: "counties",
      layout: { "line-join": "round" },
      paint: {
        "line-color": "#ffffff",
        "line-width": 2,
        "line-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.75, ["boolean", ["feature-state", "selected"], false], 0.9, 0],
      },
    },
  ];

  return {
    version: 8,
    sources: {
      context: { type: "geojson", data: GEO_URL.context },
      counties: { type: "geojson", data: GEO_URL.counties },
      mesh: { type: "geojson", data: GEO_URL.mesh },
      villages: { type: "geojson", data: EMPTY },
    },
    layers,
  };
}

// ── Per-view paint ───────────────────────────────────────────────
type PaintValue = string | number | ExpressionSpecification;
export interface ModePaint {
  visible: Record<string, boolean>;
  paint: [layer: string, prop: string, value: PaintValue][];
  filter: [layer: string, filter: FilterSpecification][];
}

export function modePaint(mode: MapMode, metric: MapMetric): ModePaint {
  const countKey: "t" | "l" = mode === "pakkumised" ? "l" : "t";
  const regional = mode === "piirkonnad";
  const tinted = mode === "piirkonnad" || mode === "pakkumised";
  const fillColor = countyMatch("name", (r) => regionColor(r, metric).fill, "#173047");
  const lineColor = countyMatch("name", (r) => regionColor(r, metric).line, "#c9d7e8");
  const meshTone = countyMatch("county", (r) => regionColor(r, metric).line, "#4d6585");

  const paint: ModePaint["paint"] = [
    ["ee-land", "fill-color", mode === "heatmap" ? "#0a2233" : "#0b1826"],
    ["ee-county-fill", "fill-color", fillColor],
    ["ee-county-fill", "fill-opacity", regional ? 0.2 : mode === "pakkumised" ? 0.08 : 0],
    ["ee-mesh", "line-color", tinted ? meshTone : mode === "heatmap" ? "#04101a" : "#4d6585"],
    ["ee-mesh", "line-opacity", regional ? 0.34 : mode === "pakkumised" ? 0.26 : mode === "heatmap" ? 0.55 : 0.3],
    ["ee-county-line", "line-color", tinted ? lineColor : "#c9d7e8"],
    ["ee-county-line", "line-opacity", regional ? 0.75 : mode === "heatmap" ? 0.7 : 0.5],
    ["ee-county-glow", "line-color", tinted ? lineColor : "#9fc2e6"],
    ["ee-county-glow", "line-opacity", regional ? 0.28 : 0.12],
    ["activity-halo", "heatmap-weight", ["interpolate", ["linear"], ["get", countKey], 0, 0, 40, 0.4, 400, 1.6]],
    ["activity-glow", "circle-radius", activityRadius(countKey, 2.6)],
    ["activity-dot", "circle-radius", activityRadius(countKey, 1)],
    ["activity-dot", "circle-color", mode === "pakkumised" ? "#ffbe2e" : "#ffc93c"],
  ];
  const activity = mode === "tehingud" || mode === "pakkumised";
  return {
    visible: {
      "heat-field": mode === "heatmap",
      "heat-core": mode === "heatmap",
      "heat-speckle": mode === "heatmap",
      "activity-halo": activity,
      "activity-glow": activity,
      "activity-dot": activity,
    },
    paint,
    filter: [
      ["activity-glow", [">=", ["get", countKey], 1]],
      ["activity-dot", [">=", ["get", countKey], 1]],
    ],
  };
}

/** Region that leads the current view (gets the bar-chart badge in the design). */
export function leaderId(mode: MapMode, metric: MapMetric): string | null {
  const main = REGIONS.filter((r) => r.main);
  if (mode === "piirkonnad" && metric === "hinnad") return main.reduce((a, b) => (b.price > a.price ? b : a)).id;
  if (mode === "pakkumised") return main.reduce((a, b) => (b.listings > a.listings ? b : a)).id;
  return null;
}
