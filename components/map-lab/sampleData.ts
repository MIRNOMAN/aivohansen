// SAMPLE DATA (näidisandmed). Nothing in this file is a real price, transaction or listing.
// City names and coordinates are real; every number is invented for layout and colour work.
// Swap this module for real data later: the map only depends on the exported types and functions.

export const SAMPLE_DATA_LABEL = "Näidisandmed";

export type MarketTone = "kuum" | "tugev" | "moodukas" | "stabiilne" | "langus";

export interface RegionStats {
  id: string;
  name: string;
  /** County short name as used in public/geo/ee-counties.geojson ("Harju", "Ida-Viru", ...). */
  county: string;
  countyLabel: string;
  lng: number;
  lat: number;
  /** Main regions are always labelled; towns appear from `minZoom`. */
  main: boolean;
  minZoom?: number;
  /** Rough market size, used to spread county totals over villages (sample data only). */
  reach: number;
  price: number; // €/m²
  priceChange: number; // % over 12 months
  transactions: number; // count, 12 months
  transactionsChange: number; // %
  listings: number; // active listings
  listingsChange: number; // %
  rentalYield: number; // % gross
  demandRatio: number; // buyers per listing, index
}

export const REGIONS: RegionStats[] = [
  { id: "tallinn", name: "Tallinn", county: "Harju", countyLabel: "Harju maakond", lng: 24.7536, lat: 59.437, main: true, reach: 30,
    price: 2847, priceChange: 7.4, transactions: 4821, transactionsChange: 12.8, listings: 3240, listingsChange: -8.2, rentalYield: 5.8, demandRatio: 1.49 },
  { id: "tartu", name: "Tartu", county: "Tartu", countyLabel: "Tartu maakond", lng: 26.729, lat: 58.3776, main: true, reach: 24,
    price: 2390, priceChange: 5.1, transactions: 2361, transactionsChange: 8.6, listings: 1540, listingsChange: -7.6, rentalYield: 6.2, demandRatio: 1.53 },
  { id: "parnu", name: "Pärnu", county: "Pärnu", countyLabel: "Pärnu maakond", lng: 24.4972, lat: 58.3858, main: true, reach: 22,
    price: 2058, priceChange: 6.8, transactions: 1842, transactionsChange: 9.4, listings: 1182, listingsChange: -6.9, rentalYield: 6.5, demandRatio: 1.56 },
  { id: "saaremaa", name: "Saaremaa", county: "Saare", countyLabel: "Saare maakond", lng: 22.4853, lat: 58.2583, main: true, reach: 26,
    price: 1585, priceChange: 6.1, transactions: 612, transactionsChange: 6.3, listings: 724, listingsChange: 5.6, rentalYield: 6.9, demandRatio: 0.85 },
  { id: "haapsalu", name: "Haapsalu", county: "Lääne", countyLabel: "Lääne maakond", lng: 23.5433, lat: 58.9434, main: true, reach: 16,
    price: 1343, priceChange: 5.2, transactions: 286, transactionsChange: 5.7, listings: 312, listingsChange: 9.4, rentalYield: 7.1, demandRatio: 0.92 },
  { id: "rakvere", name: "Rakvere", county: "Lääne-Viru", countyLabel: "Lääne-Viru maakond", lng: 26.3555, lat: 59.3465, main: true, reach: 14,
    price: 1234, priceChange: 3.1, transactions: 418, transactionsChange: 6.1, listings: 418, listingsChange: 12.5, rentalYield: 7.6, demandRatio: 1.0 },
  { id: "viljandi", name: "Viljandi", county: "Viljandi", countyLabel: "Viljandi maakond", lng: 25.5953, lat: 58.3638, main: true, reach: 14,
    price: 1268, priceChange: 3.6, transactions: 684, transactionsChange: 7.1, listings: 342, listingsChange: 4.1, rentalYield: 7.5, demandRatio: 2.0 },
  { id: "rapla", name: "Rapla", county: "Rapla", countyLabel: "Rapla maakond", lng: 24.7938, lat: 58.9984, main: true, reach: 14,
    price: 1105, priceChange: 4.1, transactions: 354, transactionsChange: 4.9, listings: 286, listingsChange: 7.2, rentalYield: 7.8, demandRatio: 1.24 },
  { id: "hiiumaa", name: "Hiiumaa", county: "Hiiu", countyLabel: "Hiiu maakond", lng: 22.7486, lat: 58.9958, main: true, reach: 18,
    price: 1105, priceChange: 4.3, transactions: 192, transactionsChange: 3.2, listings: 206, listingsChange: 11.8, rentalYield: 7.4, demandRatio: 0.93 },
  { id: "valga", name: "Valga", county: "Valga", countyLabel: "Valga maakond", lng: 26.0466, lat: 57.7781, main: true, reach: 12,
    price: 1328, priceChange: 2.4, transactions: 396, transactionsChange: 4.8, listings: 208, listingsChange: 9.7, rentalYield: 8.1, demandRatio: 1.9 },
  { id: "voru", name: "Võru", county: "Võru", countyLabel: "Võru maakond", lng: 27.0154, lat: 57.8339, main: true, reach: 13,
    price: 933, priceChange: 1.7, transactions: 412, transactionsChange: 3.5, listings: 314, listingsChange: 6.3, rentalYield: 8.5, demandRatio: 1.31 },
  { id: "jogeva", name: "Jõgeva", county: "Jõgeva", countyLabel: "Jõgeva maakond", lng: 26.3939, lat: 58.7461, main: true, reach: 12,
    price: 510, priceChange: -1.9, transactions: 298, transactionsChange: 2.1, listings: 194, listingsChange: 6.1, rentalYield: 9.2, demandRatio: 1.54 },
  { id: "narva", name: "Narva", county: "Ida-Viru", countyLabel: "Ida-Viru maakond", lng: 28.1903, lat: 59.3772, main: true, reach: 18,
    price: 451, priceChange: -2.8, transactions: 312, transactionsChange: -8.4, listings: 286, listingsChange: -15.3, rentalYield: 10.4, demandRatio: 1.09 },
  // Towns: labelled once the map is zoomed in.
  { id: "paide", name: "Paide", county: "Järva", countyLabel: "Järva maakond", lng: 25.5572, lat: 58.8856, main: false, minZoom: 7.6, reach: 12,
    price: 845, priceChange: 0.6, transactions: 180, transactionsChange: 1.4, listings: 145, listingsChange: 3.2, rentalYield: 7.9, demandRatio: 1.24 },
  { id: "polva", name: "Põlva", county: "Põlva", countyLabel: "Põlva maakond", lng: 27.0697, lat: 58.0603, main: false, minZoom: 7.6, reach: 11,
    price: 945, priceChange: 3.8, transactions: 165, transactionsChange: 2.6, listings: 120, listingsChange: 4.4, rentalYield: 8.2, demandRatio: 1.37 },
  { id: "johvi", name: "Jõhvi", county: "Ida-Viru", countyLabel: "Ida-Viru maakond", lng: 27.4091, lat: 59.3592, main: false, minZoom: 7.6, reach: 9,
    price: 612, priceChange: -1.2, transactions: 240, transactionsChange: -3.1, listings: 210, listingsChange: -6.4, rentalYield: 9.8, demandRatio: 1.14 },
  { id: "keila", name: "Keila", county: "Harju", countyLabel: "Harju maakond", lng: 24.4131, lat: 59.3036, main: false, minZoom: 8.2, reach: 7,
    price: 2105, priceChange: 6.2, transactions: 402, transactionsChange: 9.9, listings: 188, listingsChange: -4.1, rentalYield: 6.0, demandRatio: 1.46 },
  { id: "elva", name: "Elva", county: "Tartu", countyLabel: "Tartu maakond", lng: 26.4158, lat: 58.2225, main: false, minZoom: 8.2, reach: 7,
    price: 1490, priceChange: 4.6, transactions: 151, transactionsChange: 5.2, listings: 96, listingsChange: 2.3, rentalYield: 6.8, demandRatio: 1.28 },
  { id: "kardla", name: "Kärdla", county: "Hiiu", countyLabel: "Hiiu maakond", lng: 22.7456, lat: 58.9978, main: false, minZoom: 9.5, reach: 5,
    price: 1220, priceChange: 4.0, transactions: 74, transactionsChange: 2.8, listings: 61, listingsChange: 8.9, rentalYield: 7.2, demandRatio: 0.98 },
  { id: "sillamae", name: "Sillamäe", county: "Ida-Viru", countyLabel: "Ida-Viru maakond", lng: 27.7631, lat: 59.3997, main: false, minZoom: 8.2, reach: 7,
    price: 540, priceChange: -0.8, transactions: 132, transactionsChange: -2.2, listings: 118, listingsChange: -4.9, rentalYield: 10.1, demandRatio: 1.02 },
];

/** County -> the region whose numbers stand for the whole county (county fills, tones, totals). */
export const COUNTY_REGION: Record<string, string> = {
  Harju: "tallinn", Tartu: "tartu", "Pärnu": "parnu", Saare: "saaremaa", "Lääne": "haapsalu",
  "Lääne-Viru": "rakvere", Viljandi: "viljandi", Rapla: "rapla", Hiiu: "hiiumaa", Valga: "valga",
  "Võru": "voru", "Jõgeva": "jogeva", "Ida-Viru": "narva", "Järva": "paide", "Põlva": "polva",
};

export const regionById = (id: string) => REGIONS.find((r) => r.id === id);
export const regionForCounty = (county: string) => regionById(COUNTY_REGION[county] ?? "");

// ── Market tone (Piirkonnad view) ────────────────────────────────
// Falling prices -> langus; flat -> stabiilne; under 5 %/yr -> mõõdukas kasv;
// 5 %+ -> tugev kasv, or kuum turg when demand also outruns supply (index ≥ 1.55).
export function marketTone(r: Pick<RegionStats, "priceChange" | "demandRatio">): MarketTone {
  if (r.priceChange < 0) return "langus";
  if (r.priceChange < 1) return "stabiilne";
  if (r.priceChange < 5) return "moodukas";
  return r.demandRatio >= 1.55 ? "kuum" : "tugev";
}

export const TONE_STYLE: Record<MarketTone, { label: string; dot: string; fill: string; line: string }> = {
  kuum: { label: "Kuum turg", dot: "#f5a524", fill: "#d9861a", line: "#f7b955" },
  tugev: { label: "Tugev kasv", dot: "#f7c934", fill: "#c9a018", line: "#f2d36b" },
  moodukas: { label: "Mõõdukas kasv", dot: "#5ee59a", fill: "#2f8f62", line: "#8ee8b8" },
  stabiilne: { label: "Stabiilne", dot: "#7aa7d6", fill: "#1d3a5a", line: "#6e8fb3" },
  langus: { label: "Langus", dot: "#ff6b6b", fill: "#b23a48", line: "#ff8c8c" },
};

// ── Price scale (Heatmap view + legend) ──────────────────────────
// Colour stops sit on the legend's class breaks (800 / 1,200 / 1,800 / 2,500), so map and legend agree.
export const PRICE_STOPS: [number, string][] = [
  [450, "#0b3c5d"],
  [800, "#127069"],
  [1000, "#1a9a7a"],
  [1200, "#78b33a"],
  [1500, "#f4c20d"],
  [1800, "#f5961b"],
  [2150, "#f26b21"],
  [2500, "#e23e1f"],
  [2900, "#d71920"],
];
export const PRICE_LEGEND = ["< 800", "800–1,200", "1,200–1,800", "1,800–2,500", "> 2,500"];
/** Price breaks drawn at equal widths in the legend bar (one fifth per class). */
export const PRICE_LEGEND_BREAKS = [450, 800, 1200, 1800, 2500, 2900];

// ── Count classes (Tehingud / Pakkumised dot legends) ────────────
export const TRANSACTION_CLASSES = [
  { min: 1, label: "1–5" }, { min: 6, label: "6–20" }, { min: 21, label: "21–50" },
  { min: 51, label: "51–200" }, { min: 201, label: "201–500" }, { min: 501, label: "> 500" },
];
export const LISTING_CLASSES = [
  { min: 1, label: "1–10" }, { min: 11, label: "11–50" }, { min: 51, label: "51–200" },
  { min: 201, label: "201–500" }, { min: 501, label: "501–1,000" }, { min: 1001, label: "> 1,000" },
];
/** Dot radius (px at the default zoom) for class index 0..5, shared by map and legend. */
export const CLASS_RADII = [1.3, 2, 2.8, 3.8, 5, 6.5];

// ── Village-level sample values ──────────────────────────────────
// Real village centroids (public/geo/ee-villages.json) get invented prices and counts:
// a rural floor per county, lifted near towns, with deterministic per-village noise. Village counts add up
// (give or take rounding) to the county figures above, so chips and dots tell the same story.

export interface VillageSample {
  name: string;
  county: string;
  lng: number;
  lat: number;
  price: number;
  transactions: number;
  listings: number;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000; // 0..1
}

const KM_PER_DEG_LAT = 111.2;
const KM_PER_DEG_LNG = 111.2 * Math.cos((58.6 * Math.PI) / 180);
const distKm = (aLng: number, aLat: number, bLng: number, bLat: number) =>
  Math.hypot((aLng - bLng) * KM_PER_DEG_LNG, (aLat - bLat) * KM_PER_DEG_LAT);

export function buildVillageSamples(data: { counties: string[]; villages: [string, number, number, number][] }): VillageSample[] {
  const base = data.villages.map(([name, lng, lat, ci]) => {
    const county = data.counties[ci];
    const home = regionForCounty(county);
    const homePrice = home?.price ?? 900;
    const noise = hash(name + lng);
    // Pull from every labelled place: price rises towards towns, activity concentrates there.
    let lift = 0;
    let activity = 0.06 + 0.1 * noise;
    for (const r of REGIONS) {
      const d = distKm(lng, lat, r.lng, r.lat);
      const g = Math.exp(-((d / r.reach) ** 2));
      lift = Math.max(lift, g * r.price);
      activity += g * (r.main ? 3 : 1.4) * (r.transactions / 600);
    }
    const rural = homePrice * (0.6 + 0.22 * noise);
    const price = Math.round(Math.max(rural, lift * (0.9 + 0.2 * noise)));
    return { name, county, lng, lat, price, activity, noise };
  });

  // Distribute county totals over its villages in proportion to activity.
  const totals = new Map<string, number>();
  for (const v of base) totals.set(v.county, (totals.get(v.county) ?? 0) + v.activity);
  return base.map((v) => {
    const r = regionForCounty(v.county);
    const share = v.activity / (totals.get(v.county) || 1);
    return {
      name: v.name,
      county: v.county,
      lng: v.lng,
      lat: v.lat,
      price: v.price,
      transactions: Math.round((r?.transactions ?? 0) * share),
      listings: Math.round((r?.listings ?? 0) * share),
    };
  });
}

// ── Formatting (matches the design: "€2,847/m²", "+7.4%") ────────
const intFmt = new Intl.NumberFormat("en-US");
export const fmtInt = (n: number) => intFmt.format(Math.round(n));
export const fmtPrice = (n: number) => `€${fmtInt(n)}/m²`;
export const fmtPct = (n: number) => `${n > 0 ? "+" : n < 0 ? "-" : ""}${Math.abs(n).toFixed(1)}%`;
