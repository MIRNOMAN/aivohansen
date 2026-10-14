// Apartment price change per county, from official transaction statistics.
//
// Source:  Maa- ja Ruumiamet (Land and Spatial Board), price statistics database
//          https://www.maaamet.ee/kinnisvara/htraru/  ·  report "Transactions with residential apartments" (T13)
// Query:   all 15 counties, calendar year 2024 and calendar year 2025, "TOTAL" row (all apartment sizes), cut percentage 0
// Fetched: 2026-10-02. The tool states the figures are informative and may change when data is corrected.
//
// median = median price per m² in €, n = number of apartment transactions behind it.
// Refresh by re-running the same two queries and replacing the table below.

export const GROWTH_SOURCE = "Maa- ja Ruumiamet, tehingute andmebaas (korterite ostu-müügitehingud)";
export const GROWTH_PERIOD_LABEL = "2025 vs 2024";

interface CountyApartments {
  n24: number;
  n25: number;
  med24: number;
  med25: number;
}

const COUNTY_APARTMENTS: Record<string, CountyApartments> = {
  Harju: { n24: 11122, n25: 11974, med24: 2756.49, med25: 2794.48 },
  Hiiu: { n24: 61, n25: 49, med24: 680.63, med25: 902.32 },
  "Ida-Viru": { n24: 2411, n25: 2161, med24: 296.44, med25: 289.13 },
  Jõgeva: { n24: 247, n25: 305, med24: 426.29, med25: 389.83 },
  Järva: { n24: 403, n25: 398, med24: 526.32, med25: 621.55 },
  Lääne: { n24: 290, n25: 251, med24: 1062.31, med25: 1117.73 },
  "Lääne-Viru": { n24: 796, n25: 778, med24: 489.08, med25: 471.22 },
  Põlva: { n24: 179, n25: 230, med24: 528.11, med25: 496.74 },
  Pärnu: { n24: 1088, n25: 1165, med24: 1613.24, med25: 1734.69 },
  Rapla: { n24: 282, n25: 301, med24: 783.0, med25: 932.04 },
  Saare: { n24: 177, n25: 201, med24: 1212.65, med25: 1438.52 },
  Tartu: { n24: 2681, n25: 2875, med24: 2303.34, med25: 2323.46 },
  Valga: { n24: 298, n25: 295, med24: 319.98, med25: 374.81 },
  Viljandi: { n24: 432, n25: 482, med24: 814.68, med25: 830.69 },
  Võru: { n24: 348, n25: 316, med24: 715.83, med25: 737.75 },
};

// City data uses a few region names that are not the county name.
const COUNTY_OF_REGION: Record<string, string> = { Tallinn: "Harju", Hiiumaa: "Hiiu" };
export const countyOfRegion = (region: string) => COUNTY_OF_REGION[region] ?? region;

// Colour rule: below 0 % the price fell (red); up to GROWTH_HOT_PCT is ordinary growth (green);
// at or above it prices grew unusually fast (gold). The national housing price index rose about 3–5 % a year,
// so 10 % is roughly double that.
export const GROWTH_HOT_PCT = 10;
export type GrowthLevel = "falling" | "normal" | "hot";

export const GROWTH_COLOR: Record<GrowthLevel, string> = { falling: "#ef4444", normal: "#22c55e", hot: "#facc15" };
export const GROWTH_LABEL: Record<GrowthLevel, string> = {
  falling: "Hinnad langevad",
  normal: "Tavaline kasv",
  hot: "Kiire kasv",
};
export const GROWTH_LEGEND: { level: GrowthLevel; label: string }[] = [
  { level: "falling", label: "langeb (alla 0%)" },
  { level: "normal", label: `tavaline kasv (0–${GROWTH_HOT_PCT}%)` },
  { level: "hot", label: `kiire kasv (üle ${GROWTH_HOT_PCT}%)` },
];

// Fewer transactions than this in either year and the median can swing a lot from year to year.
export const THIN_SAMPLE = 100;

export interface Growth {
  pct: number; // year-over-year change of the median €/m², percent
  level: GrowthLevel;
  med24: number;
  med25: number;
  n24: number;
  n25: number;
  thin: boolean;
}

export function growthOfCounty(county: string): Growth | null {
  const c = COUNTY_APARTMENTS[county];
  if (!c) return null;
  const pct = (c.med25 / c.med24 - 1) * 100;
  const level: GrowthLevel = pct < 0 ? "falling" : pct < GROWTH_HOT_PCT ? "normal" : "hot";
  return { pct, level, med24: c.med24, med25: c.med25, n24: c.n24, n25: c.n25, thin: Math.min(c.n24, c.n25) < THIN_SAMPLE };
}

/** Growth of the county a region name (as used in the city data) belongs to. */
export const growthOfRegion = (region: string) => growthOfCounty(countyOfRegion(region));

// Estonian number style: decimal comma, real minus sign.
export const fmtPct = (pct: number) => {
  const v = Math.abs(pct).toFixed(1).replace(".", ",");
  return `${pct < 0 ? "−" : "+"}${v}%`;
};
