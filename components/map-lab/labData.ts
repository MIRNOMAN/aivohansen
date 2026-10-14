import {
  ESTONIA_CITIES,
  MARKET_STATS,
  getCityPrice,
  getPriceColor,
  getPriceLabel,
  type City,
  type PropertyType,
} from "@/lib/estoniaData";

// County seats + Narva. Jõgeva is hidden on the live map but is its county's seat.
const EXTRA_SEATS = ["Jõgeva"];

export const LAB_CITIES: City[] = ESTONIA_CITIES.filter(
  (c) =>
    !c.isDistrict &&
    !c.parentCity &&
    (c.showOnMap !== false || EXTRA_SEATS.includes(c.name)),
).sort((a, b) => b.population - a.population);

// ── Places: everything the map can show, revealed progressively as the user zooms in ──────────
// seat      the 16 county seats + Narva (always visible)
// town      every other town in the data (appears from a zoom level that depends on its size)
// district  Tallinn's 8 official districts
// hood      neighbourhoods of Tallinn, Tartu, Pärnu, Viljandi, Narva and Rakvere
export type PlaceKind = "seat" | "town" | "district" | "hood";

export interface Place {
  key: string; // unique even when names repeat (e.g. "Ülejõe" in Tartu and Pärnu)
  city: City;
  kind: PlaceKind;
  parent?: string;
  minZoom: number; // map zoom factor from which the place is drawn
}

const SEAT_NAMES = new Set(LAB_CITIES.map((c) => c.name));

function toPlace(c: City): Place {
  if (c.parentCity) {
    return {
      key: `${c.parentCity}/${c.name}`,
      city: c,
      kind: "hood",
      parent: c.parentCity,
      minZoom: c.parentCity === "Tallinn" ? 4.6 : 3.6,
    };
  }
  if (c.isDistrict) {
    return {
      key: `Tallinn/${c.name}`,
      city: c,
      kind: "district",
      parent: "Tallinn",
      minZoom: 2.4,
    };
  }
  if (SEAT_NAMES.has(c.name))
    return { key: c.name, city: c, kind: "seat", minZoom: 1 };
  const pop = c.population;
  const minZoom =
    pop >= 15000 ? 1.8 : pop >= 6000 ? 2.6 : pop >= 3000 ? 3.4 : 4.4;
  return { key: c.name, city: c, kind: "town", minZoom };
}

export const PLACES: Place[] = ESTONIA_CITIES.map(toPlace);
export const PLACE_BY_KEY = new Map(PLACES.map((p) => [p.key, p]));
export const SEAT_PLACES: Place[] = PLACES.filter(
  (p) => p.kind === "seat",
).sort((a, b) => b.city.population - a.city.population);

export function subtitleOf(p: Place): string {
  switch (p.kind) {
    case "seat":
      return `${p.city.region} maakond`;
    case "town":
      return `${p.city.region} maakond · asula`;
    case "district":
      return "Tallinna linnaosa";
    case "hood":
      return `${p.parent} · asum`;
  }
}

export const TYPE_TABS: { type: PropertyType; label: string }[] = [
  { type: "apartment", label: "Korterid" },
  { type: "house", label: "Majad" },
  { type: "rent", label: "Üür" },
  { type: "land", label: "Krundid" },
];

export const UNIT: Record<PropertyType, string> = {
  apartment: "€/m²",
  house: "€/m²",
  land: "€/m²",
  rent: "€/kuus",
};

// Representative value per colour bucket, mirroring the thresholds in getPriceColor.
export const LEGEND: Record<PropertyType, { sample: number; label: string }[]> =
  {
    apartment: [
      { sample: 500, label: "alla 900" },
      { sample: 1000, label: "900–1 300" },
      { sample: 1500, label: "1 300–1 800" },
      { sample: 2000, label: "1 800–2 500" },
      { sample: 3000, label: "üle 2 500" },
    ],
    house: [
      { sample: 500, label: "alla 900" },
      { sample: 1000, label: "900–1 300" },
      { sample: 1500, label: "1 300–1 800" },
      { sample: 2000, label: "1 800–2 500" },
      { sample: 3000, label: "üle 2 500" },
    ],
    rent: [
      { sample: 200, label: "alla 280" },
      { sample: 300, label: "280–380" },
      { sample: 400, label: "380–500" },
      { sample: 600, label: "500–700" },
      { sample: 800, label: "üle 700" },
    ],
    land: [
      { sample: 5, label: "alla 10" },
      { sample: 20, label: "10–30" },
      { sample: 50, label: "30–100" },
      { sample: 150, label: "100–300" },
      { sample: 400, label: "üle 300" },
    ],
  };

export const colorFor = (price: number, type: PropertyType) =>
  price > 0 ? getPriceColor(price, type) : "#475569";

const LEVEL_ET: Record<string, string> = {
  Premium: "Kõrge hinnatase",
  "Above Average": "Keskmisest kõrgem",
  Average: "Keskmine",
  "Below Average": "Keskmisest madalam",
  Affordable: "Soodne",
};
export const levelFor = (price: number, type: PropertyType) =>
  LEVEL_ET[getPriceLabel(price, type)] ?? "";

// Deterministic on server and client (toLocaleString can differ between the two).
export const fmtInt = (n: number) =>
  String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const fmtPrice = (price: number, type: PropertyType) =>
  price > 0 ? `€${fmtInt(price)}${type === "rent" ? "/kuus" : "/m²"}` : "–";

export const priceOf = (city: City, type: PropertyType) =>
  getCityPrice(city, type);

/** 1 = most expensive among the lab cities for this type; null when the city has no price. */
export function rankOf(
  city: City,
  type: PropertyType,
): { rank: number; of: number } | null {
  const priced = LAB_CITIES.filter((c) => priceOf(c, type) > 0).sort(
    (a, b) => priceOf(b, type) - priceOf(a, type),
  );
  const i = priced.findIndex((c) => c.name === city.name);
  return i === -1 ? null : { rank: i + 1, of: priced.length };
}

// Rough gross yield: 2-room rent ×12 over the price of a ~50 m² apartment. Indicative only.
export const TYPICAL_2ROOM_M2 = 50;
export const grossYieldPct = (city: City) =>
  city.apartmentPricePerM2 > 0
    ? ((city.rentPerMonth * 12) /
        (city.apartmentPricePerM2 * TYPICAL_2ROOM_M2)) *
      100
    : null;

export const national = (type: PropertyType) => MARKET_STATS[type];

// ── County tint ───────────────────────────────────────────────────────────────────────────────
// We only hold city-level numbers, so a county is tinted by its main city (largest city in the county).
// The page says so wherever the tint is explained; it is never presented as a county-wide figure.
export const COUNTY_CITY: Record<string, string> = {
  Harju: "Tallinn",
  Hiiu: "Kärdla",
  "Ida-Viru": "Narva",
  Jõgeva: "Jõgeva",
  Järva: "Paide",
  Lääne: "Haapsalu",
  "Lääne-Viru": "Rakvere",
  Põlva: "Põlva",
  Pärnu: "Pärnu",
  Rapla: "Rapla",
  Saare: "Kuressaare",
  Tartu: "Tartu",
  Valga: "Valga",
  Viljandi: "Viljandi",
  Võru: "Võru",
};

export function countyCity(county: string): City | undefined {
  const name = COUNTY_CITY[county];
  return name ? LAB_CITIES.find((c) => c.name === name) : undefined;
}

/** Price vs the national average for the type, in whole percent; null when there is no price. */
export function vsNationalPct(city: City, type: PropertyType): number | null {
  const p = priceOf(city, type);
  return p > 0
    ? Math.round((p / MARKET_STATS[type].avgNational - 1) * 100)
    : null;
}

// ── Place search (case- and diacritic-insensitive: "parnu" finds Pärnu) ──────────────────────
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function searchPlaces(query: string, limit = 8): Place[] {
  const q = norm(query.trim());
  if (!q) return [];
  const scored: { p: Place; score: number }[] = [];
  for (const p of PLACES) {
    const name = norm(p.city.name);
    const parent = p.parent ? norm(p.parent) : "";
    let score = -1;
    if (name.startsWith(q)) score = 0;
    else if (name.includes(q)) score = 1;
    else if (parent.startsWith(q) || norm(p.city.region).startsWith(q))
      score = 2;
    if (score < 0) continue;
    // seats first, then bigger places
    scored.push({
      p,
      score:
        score * 10 +
        (p.kind === "seat"
          ? 0
          : p.kind === "district"
            ? 3
            : p.kind === "town"
              ? 4
              : 6),
    });
  }
  return scored
    .sort(
      (a, b) => a.score - b.score || b.p.city.population - a.p.city.population,
    )
    .slice(0, limit)
    .map((s) => s.p);
}
