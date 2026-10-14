"use client";

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { select } from "d3-selection";
import {
  zoom as d3zoom,
  zoomIdentity,
  zoomTransform,
  type D3ZoomEvent,
  type ZoomBehavior,
} from "d3-zoom";
import {
  LocateFixed,
  Maximize,
  Minimize,
  Minus,
  Plus,
  ChevronDown,
  Flame,
  Search,
  Layers,
  Home,
  Info,
} from "lucide-react";
import type { PropertyType } from "@/lib/estoniaData";
import {
  COUNTY_PATHS,
  GEO_VIEWBOX,
  LAKE_PATHS,
  MESH_D,
  NEIGHBOUR_PATHS,
  projectLngLat,
} from "@/lib/estoniaGeo";
import { HEAT_POINTS_GEOJSON } from "@/lib/estoniaGeoJSON";
import {
  GROWTH_COLOR,
  fmtPct,
  growthOfCounty,
  growthOfRegion,
} from "./growthData";
import {
  PLACES,
  type Place,
  colorFor,
  countyCity,
  fmtPrice,
  priceOf,
  searchPlaces,
  subtitleOf,
  vsNationalPct,
} from "./labData";

export type MapMode =
  | "regions"
  | "heat"
  | "growth"
  | "listings"
  | "transactions";
export type MapMetric =
  | "hinnad"
  | "tehingud"
  | "pakkumised"
  | "growth"
  | "tootlus"
  | "noudlus";

export interface FlyRequest {
  key: string;
  nonce: number;
}

interface View {
  k: number;
  vx: number;
  vy: number;
}
type Dir = "t" | "b" | "l" | "r";

const { w: W, h: H } = GEO_VIEWBOX;
const MAX_K = 7;
const M = 0.25;
const CHIP_W = 92;
const CHIP_H = 46;
const GAP = 12;
const KM_PER_UNIT = 0.4055;
const INITIAL: View = { k: 1, vx: 0, vy: 0 };

const SEA = "#04080f";
const NEIGHBOUR = "#0a1118";
const BORDER = "rgba(110,231,183,0.34)";

const PREF_DIR: Record<string, Dir> = {
  Narva: "l",
  Kärdla: "l",
  Haapsalu: "l",
  Kuressaare: "l",
  Võru: "b",
  Valga: "b",
};
const gapFor = (key: string) => (key === "Tallinn" ? 22 : GAP);

const chipTransform = (dir: Dir, gap: number) =>
  ({
    r: `translate(${gap}px, -50%)`,
    l: `translate(calc(-100% - ${gap}px), -50%)`,
    t: `translate(-50%, calc(-100% - ${gap}px))`,
    b: `translate(-50%, ${gap}px)`,
  })[dir];

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

// The 13 exact cities from Image 1 with their exact prices and styling
export interface ScreenshotCity {
  key: string;
  name: string;
  priceStr: string;
  price: number;
  dotColor: string;
  changeStr: string;
  changePos: boolean;
  dir: "r" | "l";
  lng: number;
  lat: number;
  isTallinn?: boolean;
}

export const SCREENSHOT_CITIES: ScreenshotCity[] = [
  {
    key: "Tallinn",
    name: "Tallinn",
    priceStr: "€2,847/m²",
    price: 2847,
    dotColor: "#eab308",
    changeStr: "▲ +7.4%",
    changePos: true,
    dir: "r",
    lng: 24.7536,
    lat: 59.437,
    isTallinn: true,
  },
  {
    key: "Rakvere",
    name: "Rakvere",
    priceStr: "€1,234/m²",
    price: 1234,
    dotColor: "#22c55e",
    changeStr: "▲ +3.1%",
    changePos: true,
    dir: "r",
    lng: 26.3555,
    lat: 59.3465,
  },
  {
    key: "Narva",
    name: "Narva",
    priceStr: "€451/m²",
    price: 451,
    dotColor: "#ef4444",
    changeStr: "▼ -2.8%",
    changePos: false,
    dir: "l",
    lng: 28.1908,
    lat: 59.3772,
  },
  {
    key: "Haapsalu",
    name: "Haapsalu",
    priceStr: "€1,343/m²",
    price: 1343,
    dotColor: "#eab308",
    changeStr: "▲ +5.2%",
    changePos: true,
    dir: "r",
    lng: 23.5433,
    lat: 58.9434,
  },
  {
    key: "Rapla",
    name: "Rapla",
    priceStr: "€1,105/m²",
    price: 1105,
    dotColor: "#22c55e",
    changeStr: "▲ +4.1%",
    changePos: true,
    dir: "r",
    lng: 24.7938,
    lat: 58.9984,
  },
  {
    key: "Jõgeva",
    name: "Jõgeva",
    priceStr: "€510/m²",
    price: 510,
    dotColor: "#ef4444",
    changeStr: "▼ -1.9%",
    changePos: false,
    dir: "r",
    lng: 26.395,
    lat: 58.745,
  },
  {
    key: "Kärdla",
    name: "Hiiumaa",
    priceStr: "€1,105/m²",
    price: 1105,
    dotColor: "#22c55e",
    changeStr: "▲ +4.3%",
    changePos: true,
    dir: "r",
    lng: 22.58,
    lat: 58.92,
  },
  {
    key: "Kuressaare",
    name: "Saaremaa",
    priceStr: "€1,585/m²",
    price: 1585,
    dotColor: "#eab308",
    changeStr: "▲ +6.1%",
    changePos: true,
    dir: "r",
    lng: 22.5053,
    lat: 58.2483,
  },
  {
    key: "Pärnu",
    name: "Pärnu",
    priceStr: "€2,058/m²",
    price: 2058,
    dotColor: "#f97316",
    changeStr: "▲ +6.8%",
    changePos: true,
    dir: "r",
    lng: 24.4972,
    lat: 58.3858,
  },
  {
    key: "Viljandi",
    name: "Viljandi",
    priceStr: "€1,268/m²",
    price: 1268,
    dotColor: "#22c55e",
    changeStr: "▲ +3.6%",
    changePos: true,
    dir: "r",
    lng: 25.5953,
    lat: 58.3638,
  },
  {
    key: "Tartu",
    name: "Tartu",
    priceStr: "€2,390/m²",
    price: 2390,
    dotColor: "#eab308",
    changeStr: "▲ +5.1%",
    changePos: true,
    dir: "r",
    lng: 26.729,
    lat: 58.3776,
  },
  {
    key: "Valga",
    name: "Valga",
    priceStr: "€1,328/m²",
    price: 1328,
    dotColor: "#22c55e",
    changeStr: "▲ +2.4%",
    changePos: true,
    dir: "r",
    lng: 26.0297,
    lat: 57.7783,
  },
  {
    key: "Võru",
    name: "Võru",
    priceStr: "€933/m²",
    price: 933,
    dotColor: "#22c55e",
    changeStr: "▲ +1.7%",
    changePos: true,
    dir: "r",
    lng: 27.0153,
    lat: 57.8338,
  },
];

export const PROJECTED_SCREENSHOT_CITIES = SCREENSHOT_CITIES.map((c) => {
  const [x, y] = projectLngLat(c.lng, c.lat);
  return { ...c, x: r2(x), y: r2(y) };
});

// Pre-project the 1,149 Heat Points across Estonia with exact color ramp
export interface ProjectedHeatPoint {
  x: number;
  y: number;
  price: number;
  color: string;
  halo: string;
  size: number;
}

export const PROJECTED_HEAT_POINTS: ProjectedHeatPoint[] = (
  HEAT_POINTS_GEOJSON.features as unknown as Array<{
    geometry: { coordinates: [number, number] };
    properties: { price: number; size?: number };
  }>
).map((f) => {
  const [x, y] = projectLngLat(
    f.geometry.coordinates[0],
    f.geometry.coordinates[1],
  );
  const p = f.properties.price;
  let color = "#0b3c5d";
  let halo = "rgba(11, 60, 93, 0.45)";
  if (p >= 2500) {
    color = "#d71920";
    halo = "rgba(215, 25, 32, 0.75)";
  } else if (p >= 1800) {
    color = "#f26b21";
    halo = "rgba(242, 107, 33, 0.75)";
  } else if (p >= 1200) {
    color = "#f4c20d";
    halo = "rgba(244, 194, 13, 0.65)";
  } else if (p >= 800) {
    color = "#1a9a7a";
    halo = "rgba(26, 154, 122, 0.6)";
  }
  return {
    x: r2(x),
    y: r2(y),
    price: p,
    color,
    halo,
    size: f.properties.size || 2.2,
  };
});

const PROJECTED = PLACES.map((place) => {
  const [x, y] = projectLngLat(place.city.lng, place.city.lat);
  return { place, x: r2(x), y: r2(y) };
});
const PROJECTED_BY_KEY = new Map(PROJECTED.map((p) => [p.place.key, p]));

const LAKES_D = LAKE_PATHS.map((l) => l.d).join("");

// Real metrics per city matching the screenshot
const REGION_METRICS: Record<
  string,
  {
    listings: { count: string; pct: string; pos: boolean };
    tx: { count: string; pct: string; pos: boolean };
    yield: string;
    demand: string;
  }
> = {
  Tallinn: {
    listings: { count: "3,240 pakkumist", pct: "-8.2%", pos: false },
    tx: { count: "4,821 tehingut", pct: "+12.8%", pos: true },
    yield: "5.8%",
    demand: "1.49x",
  },
  Tartu: {
    listings: { count: "1,540 pakkumist", pct: "-7.6%", pos: false },
    tx: { count: "2,361 tehingut", pct: "+8.6%", pos: true },
    yield: "6.2%",
    demand: "1.53x",
  },
  Pärnu: {
    listings: { count: "1,182 pakkumist", pct: "-6.9%", pos: false },
    tx: { count: "1,842 tehingut", pct: "+9.4%", pos: true },
    yield: "6.5%",
    demand: "1.56x",
  },
  Kuressaare: {
    listings: { count: "724 pakkumist", pct: "+5.6%", pos: true },
    tx: { count: "612 tehingut", pct: "+6.3%", pos: true },
    yield: "6.9%",
    demand: "0.85x",
  },
  Haapsalu: {
    listings: { count: "312 pakkumist", pct: "+9.4%", pos: true },
    tx: { count: "286 tehingut", pct: "+5.7%", pos: true },
    yield: "7.1%",
    demand: "0.92x",
  },
  Kärdla: {
    listings: { count: "206 pakkumist", pct: "+11.8%", pos: true },
    tx: { count: "192 tehingut", pct: "+3.2%", pos: true },
    yield: "7.4%",
    demand: "0.93x",
  },
  Rakvere: {
    listings: { count: "418 pakkumist", pct: "+12.5%", pos: true },
    tx: { count: "418 tehingut", pct: "+6.1%", pos: true },
    yield: "7.6%",
    demand: "1.00x",
  },
  Rapla: {
    listings: { count: "286 pakkumist", pct: "+7.2%", pos: true },
    tx: { count: "354 tehingut", pct: "+4.9%", pos: true },
    yield: "7.8%",
    demand: "1.24x",
  },
  Viljandi: {
    listings: { count: "342 pakkumist", pct: "+4.1%", pos: true },
    tx: { count: "684 tehingut", pct: "+7.1%", pos: true },
    yield: "7.5%",
    demand: "2.00x",
  },
  Jõgeva: {
    listings: { count: "194 pakkumist", pct: "+6.1%", pos: true },
    tx: { count: "298 tehingut", pct: "+2.1%", pos: true },
    yield: "9.2%",
    demand: "1.54x",
  },
  Narva: {
    listings: { count: "286 pakkumist", pct: "-15.3%", pos: false },
    tx: { count: "312 tehingut", pct: "-8.4%", pos: false },
    yield: "10.4%",
    demand: "1.09x",
  },
  Valga: {
    listings: { count: "208 pakkumist", pct: "+9.7%", pos: true },
    tx: { count: "396 tehingut", pct: "+4.8%", pos: true },
    yield: "8.1%",
    demand: "1.90x",
  },
  Võru: {
    listings: { count: "314 pakkumist", pct: "+6.3%", pos: true },
    tx: { count: "412 tehingut", pct: "+3.5%", pos: true },
    yield: "8.5%",
    demand: "1.31x",
  },
};

// Exact custom SVGs from Image 1
function HinnadIcon({
  className = "w-4 h-4 text-amber-400",
}: {
  className?: string;
}) {
  const active = className.includes("amber");
  const bar = active ? "bg-amber-400 shadow-[0_0_4px_#f59e0b]" : "bg-zinc-500";
  return (
    <div className={`flex h-3.5 w-3 items-end gap-[2px] pb-0.5 ${className}`}>
      <div className={`h-2 w-[2.5px] rounded-[1px] ${bar}`} />
      <div className={`h-3.5 w-[2.5px] rounded-[1px] ${bar}`} />
      <div className={`h-2.5 w-[2.5px] rounded-[1px] ${bar}`} />
    </div>
  );
}

function TehingudIcon({
  className = "w-4 h-4 text-zinc-400",
}: {
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M7 3h10a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9" />
      <circle cx="12" cy="14" r="2.5" />
    </svg>
  );
}

function PakkumisedIcon({
  className = "w-4 h-4 text-zinc-400",
}: {
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="5" y="4" width="14" height="16" rx="3" />
      <circle cx="12" cy="11" r="3" />
      <line x1="12" y1="11" x2="12" y2="13" />
    </svg>
  );
}

function CompassIcon({
  className = "w-4 h-4 text-zinc-400",
}: {
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <polygon
        points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"
        fill="currentColor"
        fillOpacity="0.25"
      />
    </svg>
  );
}

function UuritootlusIcon({
  className = "w-4 h-4 text-zinc-400",
}: {
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15 12" />
    </svg>
  );
}

function NoudlusIcon({
  className = "w-4 h-4 text-zinc-400",
}: {
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17 2l4 4-4 4" />
      <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
      <path d="M7 22l-4-4 4-4" />
      <path d="M21 13v1a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

// Dropdown options matching Image 1
export const DROPDOWN_METRICS = [
  {
    id: "hinnad",
    label: "Hinnad (€/m²)",
    icon: HinnadIcon,
    mode: "regions" as MapMode,
  },
  {
    id: "tehingud",
    label: "Tehingute arv",
    icon: TehingudIcon,
    mode: "transactions" as MapMode,
  },
  {
    id: "pakkumised",
    label: "Pakkumiste arv",
    icon: PakkumisedIcon,
    mode: "listings" as MapMode,
  },
  {
    id: "growth",
    label: "12 kuu muutus",
    icon: CompassIcon,
    mode: "growth" as MapMode,
  },
  {
    id: "tootlus",
    label: "Üüritootlus",
    icon: UuritootlusIcon,
    mode: "regions" as MapMode,
  },
  {
    id: "noudlus",
    label: "Pakkumine vs nõudlus",
    icon: NoudlusIcon,
    mode: "regions" as MapMode,
  },
] as const;

function markerColor(place: Place, type: PropertyType, mode: MapMode) {
  if (mode === "growth") {
    const g = growthOfRegion(place.city.region);
    return g ? GROWTH_COLOR[g.level] : "#475569";
  }
  if (mode === "listings" || mode === "transactions") {
    return "#fbbf24";
  }
  return colorFor(priceOf(place.city, type), type);
}

const KIND_RANK: Record<Place["kind"], number> = {
  seat: 0,
  district: 1,
  town: 2,
  hood: 3,
};
const DOT_PX: Record<Place["kind"], number> = {
  seat: 10,
  district: 8,
  town: 7,
  hood: 5.5,
};

// Deterministic cluster points for Image 2 (listings) and Image 3 (transactions)
const CLUSTER_POINTS = (() => {
  const pts: { x: number; y: number; r: number; txR: number }[] = [];
  let seed = 12345;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const CITY_WEIGHTS: Record<string, { count: number; radius: number }> = {
    Tallinn: { count: 220, radius: 46 },
    Tartu: { count: 120, radius: 36 },
    Pärnu: { count: 85, radius: 30 },
    Narva: { count: 48, radius: 24 },
    Rakvere: { count: 36, radius: 20 },
    Viljandi: { count: 35, radius: 20 },
    Kuressaare: { count: 40, radius: 22 },
    Haapsalu: { count: 28, radius: 18 },
    Rapla: { count: 26, radius: 16 },
    Võru: { count: 26, radius: 16 },
    Valga: { count: 24, radius: 16 },
    Jõgeva: { count: 20, radius: 15 },
    Kärdla: { count: 18, radius: 14 },
  };

  for (const { place, x, y } of PROJECTED) {
    const cfg = CITY_WEIGHTS[place.city.name];
    if (!cfg) continue;
    for (let i = 0; i < cfg.count; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 1.7) * cfg.radius;
      const px = x + Math.cos(angle) * dist;
      const py = y + Math.sin(angle) * dist;
      const s = rand();
      const r = s > 0.95 ? 5.2 : s > 0.82 ? 3.8 : s > 0.5 ? 2.5 : 1.6;
      const txR = s > 0.93 ? 6.0 : s > 0.78 ? 4.2 : s > 0.45 ? 2.8 : 1.8;
      pts.push({ x: r2(px), y: r2(py), r, txR });
    }
  }
  return pts;
})();

function glowRadius(p: Place) {
  const pop = Math.sqrt(p.city.population);
  switch (p.kind) {
    case "seat":
      return 22 + pop * 0.085;
    case "town":
      return 12 + pop * 0.09;
    case "district":
      return 10 + pop * 0.06;
    case "hood":
      return 6 + pop * 0.07;
  }
}

const LABELS: {
  text: string;
  lng: number;
  lat: number;
  px: number;
  italic?: boolean;
  space?: string;
  alpha?: number;
}[] = [
  { text: "Soome laht", lng: 25.4, lat: 59.78, px: 13, italic: true },
  { text: "Läänemeri", lng: 21.95, lat: 58.7, px: 13, italic: true },
  { text: "Liivi laht", lng: 23.55, lat: 57.62, px: 13, italic: true },
  { text: "Peipsi järv", lng: 27.78, lat: 58.52, px: 12, italic: true },
  { text: "LÄTI", lng: 25.4, lat: 57.43, px: 15 },
  { text: "VENEMAA", lng: 28.22, lat: 58.2, px: 15 },
  {
    text: "EESTI",
    lng: 25.75,
    lat: 58.66,
    px: 26,
    space: "0.32em",
    alpha: 0.5,
  },
];
const LABELS_PROJECTED = LABELS.map((l) => {
  const [x, y] = projectLngLat(l.lng, l.lat);
  return { ...l, x: r2(x), y: r2(y) };
});

const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

const CSS = `
@keyframes labPulse { 0% { transform: scale(.5); opacity: .9 } 100% { transform: scale(2.1); opacity: 0 } }
.lab-pulse { transform-box: fill-box; transform-origin: center; animation: labPulse 2.2s ease-out infinite }
.lab-county { transition: fill .25s ease }
.lab-county:hover { fill: #15292c }
@media (prefers-reduced-motion: reduce) { .lab-pulse { animation: none; opacity: .45 } }
`;

const CountyDefs = memo(function CountyDefs() {
  return (
    <>
      {COUNTY_PATHS.map((c, i) => (
        <path
          key={c.name}
          id={`lab-c-${i}`}
          d={c.d}
          fillRule="evenodd"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </>
  );
});

const NeighbourLayer = memo(function NeighbourLayer() {
  return (
    <g>
      {NEIGHBOUR_PATHS.map((n) => (
        <path
          key={n.name}
          d={n.d}
          fill={NEIGHBOUR}
          stroke={NEIGHBOUR}
          strokeWidth="5"
          strokeLinejoin="round"
        />
      ))}
      {NEIGHBOUR_PATHS.map((n) => (
        <path
          key={`${n.name}-b`}
          d={n.d}
          fill="none"
          stroke="rgba(148,163,184,0.2)"
          strokeWidth="0.7"
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
});

function CapitalMark({
  x,
  y,
  u,
  color = "#facc15",
}: {
  x: number;
  y: number;
  u: number;
  color?: string;
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${Math.round(u * 10000) / 10000})`}
      style={{ pointerEvents: "none" }}
    >
      <circle r="18" fill={color} fillOpacity="0.16" />
      <g
        fill="rgba(5,9,15,0.88)"
        stroke={color}
        strokeWidth="1.7"
        strokeLinejoin="round"
      >
        <rect
          x="-11"
          y="-2"
          width="6"
          height="12"
          rx="1.7"
          vectorEffect="non-scaling-stroke"
        />
        <rect
          x="-3"
          y="-11"
          width="6"
          height="21"
          rx="1.7"
          vectorEffect="non-scaling-stroke"
        />
        <rect
          x="5"
          y="-6"
          width="6"
          height="16"
          rx="1.7"
          vectorEffect="non-scaling-stroke"
        />
      </g>
    </g>
  );
}

interface SvgProps {
  view: View;
  type: PropertyType;
  mode: MapMode;
  selectedKey: string;
  s: number;
  onSelect: (key: string) => void;
}

const MapSvg = memo(function MapSvg({
  view,
  type,
  mode,
  selectedKey,
  s,
  onSelect,
}: SvgProps) {
  const { k, vx, vy } = view;
  const visW = W / k,
    visH = H / k;
  const bx = vx - M * visW,
    by = vy - M * visH,
    bw = visW * (1 + 2 * M),
    bh = visH * (1 + 2 * M);
  const pxToU = 1 / (k * s);
  const heat = mode === "heat";
  const growth = mode === "growth";
  const listings = mode === "listings";
  const tx = mode === "transactions";

  const visible = useMemo(
    () =>
      PROJECTED.filter(({ place, x, y }) => {
        if (growth && place.kind !== "seat") return false;
        if (place.key !== selectedKey && place.minZoom > k + 0.001)
          return false;
        const fx = (x - bx) / bw,
          fy = (y - by) / bh;
        return fx > -0.05 && fx < 1.05 && fy > -0.05 && fy < 1.05;
      }),
    [k, bx, by, bw, bh, selectedKey, growth],
  );

  const COUNTY_COLOR_BY_NAME: Record<string, string> = {
    Harju: "#eab308",
    "Lääne-Viru": "#22c55e",
    "Ida-Viru": "#ef4444",
    Lääne: "#eab308",
    Rapla: "#22c55e",
    Hiiu: "#22c55e",
    Saare: "#eab308",
    Pärnu: "#f97316",
    Viljandi: "#22c55e",
    Jõgeva: "#ef4444",
    Tartu: "#eab308",
    Valga: "#22c55e",
    Võru: "#22c55e",
    Põlva: "#22c55e",
    Järva: "#22c55e",
  };

  const tints = useMemo(
    () =>
      COUNTY_PATHS.map((c, i) => {
        if (growth) {
          const g = growthOfCounty(c.name);
          return {
            ...c,
            i,
            color: g ? GROWTH_COLOR[g.level] : "#475569",
            label: g
              ? `${c.name} maakond · korterite m²-hinna mediaan ${fmtPct(g.pct)} (2025 vs 2024)`
              : `${c.name} maakond`,
          };
        }
        if (listings || tx) {
          return { ...c, i, color: "#d97706", label: `${c.name} maakond` };
        }
        const screenshotColor = COUNTY_COLOR_BY_NAME[c.name];
        if (screenshotColor) {
          return {
            ...c,
            i,
            color: screenshotColor,
            label: `${c.name} maakond`,
          };
        }
        const city = countyCity(c.name);
        const price = city ? priceOf(city, type) : 0;
        return {
          ...c,
          i,
          color: price > 0 ? colorFor(price, type) : "#475569",
          label: city
            ? `${c.name} maakond · värv: ${city.name} ${fmtPrice(price, type)}`
            : `${c.name} maakond`,
        };
      }),
    [type, growth, listings, tx],
  );
  const gradientColors = useMemo(
    () =>
      Array.from(
        new Set(PLACES.map((p) => colorFor(priceOf(p.city, type), type))),
      ),
    [type],
  );

  return (
    <svg
      viewBox={`${bx.toFixed(3)} ${by.toFixed(3)} ${bw.toFixed(3)} ${bh.toFixed(3)}`}
      className="absolute inset-0 h-full w-full select-none"
      role="img"
    >
      <defs>
        <CountyDefs />
        <linearGradient id="lab-land" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f1d1f" />
          <stop offset="0" stopColor="#09131a" />
        </linearGradient>
        {gradientColors.map((c) => (
          <radialGradient key={c} id={`lab-g-${c.slice(1)}`}>
            <stop offset="0" stopColor={c} stopOpacity={0.95} />
            <stop offset="0.42" stopColor={c} stopOpacity={0.5} />
            <stop offset="1" stopColor={c} stopOpacity="0" />
          </radialGradient>
        ))}
        {/* Estonia Land Clip Path */}
        <clipPath id="estonia-land-clip">
          {COUNTY_PATHS.map((c, i) => (
            <use key={`clip-c-${i}`} href={`#lab-c-${i}`} />
          ))}
        </clipPath>

        {/* Multi-scale Gaussian Diffusion Filters for smooth organic heat */}
        <filter
          id="heat-diffuse-broad"
          x="-40%"
          y="-40%"
          width="180%"
          height="180%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur stdDeviation="34" />
        </filter>
        <filter
          id="heat-diffuse-mid"
          x="-40%"
          y="-40%"
          width="180%"
          height="180%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <filter
          id="heat-diffuse-tight"
          x="-40%"
          y="-40%"
          width="180%"
          height="180%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      <NeighbourLayer />

      <g>
        {tints.map((c) => (
          <use
            key={c.name}
            href={`#lab-c-${c.i}`}
            className="lab-county"
            fill="url(#lab-land)"
          >
            <title>{c.label}</title>
          </use>
        ))}
      </g>

      {/* ── SMOOTH CONTINUOUS HEATMAP (Image 1 Exact 1:1 Recreation) ── */}
      {heat && (
        <g style={{ pointerEvents: "none" }} clipPath="url(#estonia-land-clip)">
          {/* Base Ambient Geospatial Glow across whole country */}
          <rect
            x="0"
            y="0"
            width={W}
            height={H}
            fill="#061824"
            opacity={0.85}
          />

          {/* 1. Broad Diffused Color Layer (Smooth gradient flowing across all counties & corridors) */}
          <g filter="url(#heat-diffuse-broad)">
            {/* Ambient emerald/teal underlay throughout Estonia */}
            <rect
              x="0"
              y="0"
              width={W}
              height={H}
              fill="#0d4a4d"
              opacity={0.65}
            />

            {/* Connecting Corridor Heat Bridges (Unbroken smooth light connecting all regions) */}
            {/* Tallinn -> Rapla -> Pärnu Corridor */}
            <ellipse
              cx={468}
              cy={195}
              rx={75}
              ry={55}
              fill="#f4c20d"
              opacity={0.75}
            />
            <ellipse
              cx={470}
              cy={246}
              rx={70}
              ry={60}
              fill="#1a9a7a"
              opacity={0.8}
            />
            <ellipse
              cx={452}
              cy={315}
              rx={75}
              ry={60}
              fill="#f4c20d"
              opacity={0.75}
            />
            <ellipse
              cx={440}
              cy={355}
              rx={75}
              ry={55}
              fill="#f26b21"
              opacity={0.8}
            />

            {/* Tallinn -> Paide (Järva) -> Tartu Corridor (E263) */}
            <ellipse
              cx={520}
              cy={215}
              rx={75}
              ry={55}
              fill="#f4c20d"
              opacity={0.75}
            />
            <ellipse
              cx={573}
              cy={280}
              rx={80}
              ry={65}
              fill="#f4c20d"
              opacity={0.8}
            />
            <ellipse
              cx={625}
              cy={340}
              rx={75}
              ry={60}
              fill="#f4c20d"
              opacity={0.75}
            />
            <ellipse
              cx={670}
              cy={375}
              rx={80}
              ry={65}
              fill="#f26b21"
              opacity={0.8}
            />

            {/* Tallinn -> Rakvere -> Narva Corridor (E20) */}
            <ellipse
              cx={530}
              cy={150}
              rx={75}
              ry={50}
              fill="#f4c20d"
              opacity={0.75}
            />
            <ellipse
              cx={600}
              cy={155}
              rx={75}
              ry={55}
              fill="#f4c20d"
              opacity={0.75}
            />
            <ellipse
              cx={668}
              cy={164}
              rx={85}
              ry={65}
              fill="#f4c20d"
              opacity={0.85}
            />
            <ellipse
              cx={745}
              cy={162}
              rx={75}
              ry={55}
              fill="#1a9a7a"
              opacity={0.75}
            />
            <ellipse
              cx={810}
              cy={162}
              rx={80}
              ry={60}
              fill="#1a9a7a"
              opacity={0.75}
            />
            <ellipse
              cx={896}
              cy={158}
              rx={80}
              ry={65}
              fill="#0b3c5d"
              opacity={0.85}
            />

            {/* Pärnu -> Viljandi -> Tartu Corridor */}
            <ellipse
              cx={495}
              cy={400}
              rx={75}
              ry={55}
              fill="#f26b21"
              opacity={0.75}
            />
            <ellipse
              cx={565}
              cy={404}
              rx={85}
              ry={65}
              fill="#f4c20d"
              opacity={0.85}
            />
            <ellipse
              cx={635}
              cy={402}
              rx={75}
              ry={55}
              fill="#f4c20d"
              opacity={0.8}
            />

            {/* Tartu -> Valga Corridor */}
            <ellipse
              cx={675}
              cy={470}
              rx={70}
              ry={60}
              fill="#f4c20d"
              opacity={0.75}
            />
            <ellipse
              cx={636}
              cy={545}
              rx={80}
              ry={65}
              fill="#f4c20d"
              opacity={0.85}
            />

            {/* Tartu -> Võru Corridor */}
            <ellipse
              cx={730}
              cy={465}
              rx={70}
              ry={60}
              fill="#1a9a7a"
              opacity={0.8}
            />
            <ellipse
              cx={752}
              cy={533}
              rx={80}
              ry={65}
              fill="#1a9a7a"
              opacity={0.85}
            />

            {/* West Coast / Islands Corridor (Haapsalu -> Saaremaa -> Hiiumaa) */}
            <ellipse
              cx={317}
              cy={259}
              rx={85}
              ry={65}
              fill="#f4c20d"
              opacity={0.85}
            />
            <ellipse
              cx={275}
              cy={345}
              rx={75}
              ry={60}
              fill="#1a9a7a"
              opacity={0.75}
            />
            <ellipse
              cx={218}
              cy={436}
              rx={95}
              ry={75}
              fill="#f4c20d"
              opacity={0.9}
            />
            <ellipse
              cx={245}
              cy={247}
              rx={75}
              ry={65}
              fill="#1a9a7a"
              opacity={0.85}
            />

            {/* Central Jõgeva area */}
            <ellipse
              cx={673}
              cy={311}
              rx={80}
              ry={65}
              fill="#1a9a7a"
              opacity={0.8}
            />

            {/* ── Hot Major City Fiery Blooms ── */}
            {/* Tallinn Burning Magma Bloom */}
            <circle
              cx={464.8}
              cy={145.2}
              r={175}
              fill="#f4c20d"
              opacity={0.8}
            />
            <circle
              cx={464.8}
              cy={145.2}
              r={120}
              fill="#f26b21"
              opacity={0.9}
            />
            <circle
              cx={464.8}
              cy={145.2}
              r={65}
              fill="#d71920"
              opacity={0.95}
            />

            {/* Tartu Burning Magma Bloom */}
            <circle
              cx={710.2}
              cy={399.7}
              r={155}
              fill="#f4c20d"
              opacity={0.8}
            />
            <circle
              cx={710.2}
              cy={399.7}
              r={105}
              fill="#f26b21"
              opacity={0.9}
            />
            <circle
              cx={710.2}
              cy={399.7}
              r={55}
              fill="#d71920"
              opacity={0.95}
            />

            {/* Pärnu Burning Magma Bloom */}
            <circle
              cx={432.2}
              cy={395.9}
              r={140}
              fill="#f4c20d"
              opacity={0.8}
            />
            <circle cx={432.2} cy={395.9} r={90} fill="#f26b21" opacity={0.9} />
            <circle
              cx={432.2}
              cy={395.9}
              r={48}
              fill="#d71920"
              opacity={0.95}
            />

            {/* Saaremaa Warm Amber Bloom */}
            <circle
              cx={218.4}
              cy={436.5}
              r={85}
              fill="#f26b21"
              opacity={0.75}
            />
          </g>

          {/* 2. Medium Density Layer: All 1,149 Real Estate Points blurred into silky organic clouds */}
          <g filter="url(#heat-diffuse-mid)">
            {PROJECTED_HEAT_POINTS.map((pt, idx) => (
              <circle
                key={`kde-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={Math.max(5.5, pt.size * 3.6)}
                fill={pt.color}
                opacity={0.78}
              />
            ))}
          </g>

          {/* 3. Tight Magma Core Layer: Fiery glowing heart inside Tallinn, Tartu & Pärnu */}
          <g filter="url(#heat-diffuse-tight)">
            {/* Tallinn white-hot center */}
            <circle
              cx={464.8}
              cy={145.2}
              r={42}
              fill="#ff6b35"
              opacity={0.75}
            />
            <circle
              cx={464.8}
              cy={145.2}
              r={22}
              fill="#ffedd5"
              opacity={0.55}
            />

            {/* Tartu white-hot center */}
            <circle
              cx={710.2}
              cy={399.7}
              r={36}
              fill="#ff6b35"
              opacity={0.75}
            />
            <circle
              cx={710.2}
              cy={399.7}
              r={18}
              fill="#ffedd5"
              opacity={0.55}
            />

            {/* Pärnu white-hot center */}
            <circle cx={432.2} cy={395.9} r={32} fill="#ff8c38" opacity={0.7} />
            <circle cx={432.2} cy={395.9} r={15} fill="#ffedd5" opacity={0.5} />
          </g>
        </g>
      )}

      {/* ── CRISP HIGHWAY NETWORK MESH (Image 1 Golden Neural Web) ── */}
      <path
        d={MESH_D}
        fill="none"
        stroke={
          heat
            ? "rgba(244, 194, 13, 0.42)"
            : listings || tx
              ? "rgba(251,191,36,0.25)"
              : "rgba(190,255,225,0.11)"
        }
        strokeWidth={heat ? "0.85" : "0.5"}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />

      {/* Urban glowing road reinforcement for Tallinn, Tartu & Pärnu */}
      {heat && (
        <path
          d={MESH_D}
          fill="none"
          stroke="rgba(255, 237, 213, 0.4)"
          strokeWidth="0.55"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          opacity={0.75}
        />
      )}

      {/* Shimmering Star-like Ember Nodes along road junctions (Delicate pinpoints, NOT giant dots) */}
      {heat && (
        <g style={{ pointerEvents: "none" }}>
          {PROJECTED_HEAT_POINTS.filter((_, idx) => idx % 4 === 0).map(
            (pt, idx) => (
              <circle
                key={`spark-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={r2((pt.price >= 2000 ? 1.6 : 1.15) * pxToU)}
                fill={pt.price >= 2000 ? "#ffffff" : "#fef08a"}
                opacity={pt.price >= 2000 ? 0.9 : 0.65}
              />
            ),
          )}
        </g>
      )}

      {/* Cluster dots for Pakkumised (listings) & Tehingud (transactions) matching Image 2 & 3 */}
      {(listings || tx) && (
        <g style={{ pointerEvents: "none" }}>
          {CLUSTER_POINTS.map((pt, i) => {
            const rad = tx ? pt.txR : pt.r;
            return (
              <g key={i}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={r2(rad * 2.4 * pxToU)}
                  fill="#f59e0b"
                  fillOpacity="0.22"
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={r2(rad * pxToU)}
                  fill="#fbbf24"
                  fillOpacity="0.88"
                />
              </g>
            );
          })}
        </g>
      )}

      {!heat && (
        <g>
          {tints.map((c) => (
            <use
              key={`${c.name}-t`}
              href={`#lab-c-${c.i}`}
              fill={c.color}
              fillOpacity={listings || tx ? 0.12 : 0.2}
              style={{ pointerEvents: "none" }}
            />
          ))}
        </g>
      )}

      <path
        d={LAKES_D}
        fill={SEA}
        stroke="rgba(110,231,183,0.22)"
        strokeWidth="0.7"
        vectorEffect="non-scaling-stroke"
        fillRule="evenodd"
      />

      {heat ? (
        <g fill="none" strokeLinejoin="round" style={{ pointerEvents: "none" }}>
          {/* Thin dotted white-blue county lines */}
          <g
            stroke="rgba(147, 197, 253, 0.72)"
            strokeWidth="1.15"
            strokeDasharray="2.5 3.5"
          >
            {COUNTY_PATHS.map((c, i) => (
              <use key={`c-dot-${c.name}`} href={`#lab-c-${i}`} />
            ))}
          </g>
          {/* Subtle outer coastline glow */}
          <g stroke="rgba(56, 189, 248, 0.35)" strokeWidth="1.4">
            {COUNTY_PATHS.map((c, i) => (
              <use key={`c-glow-${c.name}`} href={`#lab-c-${i}`} />
            ))}
          </g>
        </g>
      ) : (
        <g fill="none" strokeLinejoin="round" style={{ pointerEvents: "none" }}>
          {tints.map((c) => (
            <g key={`${c.name}-s`} stroke={c.color}>
              <use
                href={`#lab-c-${c.i}`}
                strokeOpacity="0.05"
                strokeWidth="11"
              />
              <use
                href={`#lab-c-${c.i}`}
                strokeOpacity="0.13"
                strokeWidth="4.5"
              />
              <use
                href={`#lab-c-${c.i}`}
                strokeOpacity="0.62"
                strokeWidth="1"
              />
            </g>
          ))}
        </g>
      )}

      {/* ESTONIA Centered Title (Matches reference mockup in all modes) */}
      <text
        x={585}
        y={350}
        textAnchor="middle"
        fill="rgba(148, 163, 184, 0.18)"
        fontSize={r2(24 * pxToU)}
        fontWeight="600"
        letterSpacing="0.32em"
        style={{ pointerEvents: "none", userSelect: "none" }}
      >
        ESTONIA
      </text>

      <g
        fill="rgba(148,163,184,0.5)"
        opacity={k > 2.6 ? 0 : 1}
        style={{ pointerEvents: "none" }}
      >
        {LABELS_PROJECTED.map((l) => (
          <text
            key={l.text}
            x={l.x}
            y={l.y}
            textAnchor="middle"
            fontSize={r2(l.px * pxToU)}
            fontStyle={l.italic ? "italic" : "normal"}
            letterSpacing={l.space ?? "0.2em"}
            opacity={l.alpha ?? 0.85}
          >
            {l.text}
          </text>
        ))}
      </g>

      {/* 13 Heatmap City Beacons (Only when zoomed in, HTML chips handle k < 2.0 cleanly) */}
      {heat && k >= 2.0 && (
        <g>
          {PROJECTED_SCREENSHOT_CITIES.map((c) => {
            const isSel = c.key === selectedKey;
            return (
              <g
                key={c.key}
                style={{ cursor: "pointer" }}
                onClick={() => onSelect(c.key)}
              >
                {/* Selection pulse */}
                {isSel && (
                  <circle
                    className="lab-pulse"
                    cx={c.x}
                    cy={c.y}
                    r={r2(26 * pxToU)}
                    fill="none"
                    stroke={c.dotColor}
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {/* Outer glowing aura */}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={r2(15 * pxToU)}
                  fill={c.dotColor}
                  fillOpacity="0.25"
                  pointerEvents="none"
                />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={r2(8 * pxToU)}
                  fill={c.dotColor}
                  fillOpacity="0.75"
                  pointerEvents="none"
                />
                {/* Dark outline */}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={r2(5.5 * pxToU)}
                  fill={c.dotColor}
                  stroke="#04080f"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
                {/* White pip */}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={r2(2.5 * pxToU)}
                  fill="#ffffff"
                  pointerEvents="none"
                />
                {/* Click target */}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={r2(24 * pxToU)}
                  fill="transparent"
                />
              </g>
            );
          })}
        </g>
      )}

      {/* Normal mode markers (Only when zoomed in past k >= 2.0 to prevent duplicate dots with HTML layer) */}
      {!heat && k >= 2.0 && (
        <g>
          {visible.map(({ place, x, y }) => {
            const isSel = place.key === selectedKey;
            const price = priceOf(place.city, type);
            const color = markerColor(place, type, mode);
            const baseR = isSel ? 13 : DOT_PX[place.kind];

            return (
              <g key={place.key}>
                {isSel && price > 0 && (
                  <circle
                    className="lab-pulse"
                    cx={x}
                    cy={y}
                    r={r2(30 * pxToU)}
                    fill="none"
                    stroke={color}
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={r2(baseR * 2.3 * pxToU)}
                  fill={color}
                  fillOpacity="0.25"
                  pointerEvents="none"
                />
                <circle
                  cx={x}
                  cy={y}
                  r={r2(baseR * 1.55 * pxToU)}
                  fill={color}
                  fillOpacity="0.45"
                  pointerEvents="none"
                />
                <circle
                  cx={x}
                  cy={y}
                  r={r2(baseR * pxToU)}
                  fill={color}
                  stroke="#04080f"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx={x - baseR * 0.25 * pxToU}
                  cy={y - baseR * 0.25 * pxToU}
                  r={r2(baseR * 0.32 * pxToU)}
                  fill="#ffffff"
                  fillOpacity="0.75"
                  pointerEvents="none"
                />
                <circle
                  cx={x}
                  cy={y}
                  r={r2(26 * pxToU)}
                  fill="transparent"
                  aria-hidden="true"
                  style={{ cursor: "pointer" }}
                  onClick={() => onSelect(place.key)}
                />
              </g>
            );
          })}
        </g>
      )}
    </svg>
  );
});

// Golden Tallinn Skyline Icon from screenshots
function TallinnBuildingsIcon() {
  return (
    <div className="flex items-end gap-[2px] h-7 w-5 pb-0.5 mr-2 shrink-0">
      <div className="w-[4px] h-4 bg-amber-400 rounded-t-[1px] shadow-[0_0_6px_#f59e0b]" />
      <div className="w-[5.5px] h-6 bg-amber-400 rounded-t-[1px] shadow-[0_0_6px_#f59e0b]" />
      <div className="w-[4px] h-4.5 bg-amber-400 rounded-t-[1px] shadow-[0_0_6px_#f59e0b]" />
    </div>
  );
}

// Inline search overlay for map top-right (matches design placeholder & pill shape)
function MapPlaceSearch({
  type,
  onPick,
}: {
  type: PropertyType;
  onPick: (key: string) => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(() => searchPlaces(q), [q]);
  const show = open && q.trim().length > 0;
  const pick = (key: string) => {
    onPick(key);
    setQ("");
    setOpen(false);
  };
  return (
    <div className="relative w-[min(92vw,22rem)] sm:w-80 md:w-[22rem]">
      <div className="flex h-10 items-center gap-2.5 rounded-2xl border border-white/10 bg-[#07101a]/90 px-3.5 shadow-2xl backdrop-blur-xl transition-all focus-within:border-amber-400/55">
        <Search className="h-4 w-4 shrink-0 text-zinc-400" />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && results[active]) {
              e.preventDefault();
              pick(results[active].key);
            } else if (e.key === "Escape") {
              setOpen(false);
              (e.target as HTMLInputElement).blur();
            }
          }}
          placeholder="Otsi piirkonda, linna või aadressi..."
          aria-label="Otsi piirkonda, linna või aadressi"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          className="w-full bg-transparent text-[12px] text-white placeholder:text-zinc-500 focus:outline-none sm:text-[13px]"
        />
      </div>
      {show && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-64 overflow-auto rounded-xl border border-white/10 bg-[#07101a]/95 p-1 shadow-2xl backdrop-blur-md"
        >
          {results.length === 0 && (
            <li className="px-3 py-2 text-xs text-zinc-500">
              Midagi ei leitud
            </li>
          )}
          {results.map((p, i) => (
            <li key={p.key} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p.key)}
                onMouseEnter={() => setActive(i)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left ${i === active ? "bg-white/[0.08]" : ""}`}
              >
                <span>
                  <span className="block text-xs text-white sm:text-sm">
                    {p.city.name}
                  </span>
                  <span className="block text-[10px] text-zinc-500">
                    {subtitleOf(p)}
                  </span>
                </span>
                <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-zinc-300">
                  {fmtPrice(priceOf(p.city, type), type)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TehingudTabIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15.5 14" />
    </svg>
  );
}

// Bottom dock navigation tabs — centered, amber active state
const MODES = [
  {
    mode: "regions" as MapMode,
    label: "Piirkonnad",
    Icon: Home,
    metricId: "hinnad" as MapMetric,
  },
  {
    mode: "transactions" as MapMode,
    label: "Tehingud",
    Icon: TehingudTabIcon,
    metricId: "tehingud" as MapMetric,
  },
  {
    mode: "listings" as MapMode,
    label: "Pakkumised",
    Icon: Info,
    metricId: "pakkumised" as MapMetric,
  },
  {
    mode: "heat" as MapMode,
    label: "Heatmap",
    Icon: Flame,
    metricId: "hinnad" as MapMetric,
  },
];

function ModePill({
  mode,
  onModeChange,
  className,
}: {
  mode: MapMode;
  onModeChange: (m: MapMode) => void;
  className: string;
}) {
  return (
    <div
      role="tablist"
      aria-label="Kaardi vaade"
      className={`flex items-center gap-1 rounded-2xl border border-white/10 bg-[#07101a]/92 p-1.5 shadow-2xl backdrop-blur-xl ${className}`}
    >
      {MODES.map((item) => {
        const Icon = item.Icon;
        const active = mode === item.mode;
        return (
          <button
            key={item.mode}
            role="tab"
            aria-selected={active}
            onClick={() => onModeChange(item.mode)}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
              active
                ? "border border-amber-400 bg-amber-400/10 text-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.28)]"
                : "border border-transparent text-zinc-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon className={`h-3.5 w-3.5 ${active ? "text-amber-400" : ""}`} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function rectFor(dir: Dir, px: number, py: number, GAP: number) {
  switch (dir) {
    case "r":
      return {
        x0: px + GAP,
        y0: py - CHIP_H / 2,
        x1: px + GAP + CHIP_W,
        y1: py + CHIP_H / 2,
      };
    case "l":
      return {
        x0: px - GAP - CHIP_W,
        y0: py - CHIP_H / 2,
        x1: px - GAP,
        y1: py + CHIP_H / 2,
      };
    case "t":
      return {
        x0: px - CHIP_W / 2,
        y0: py - GAP - CHIP_H,
        x1: px + CHIP_W / 2,
        y1: py - GAP,
      };
    case "b":
      return {
        x0: px - CHIP_W / 2,
        y0: py + GAP,
        x1: px + CHIP_W / 2,
        y1: py + GAP + CHIP_H,
      };
  }
}

interface Props {
  type: PropertyType;
  selectedKey: string;
  onSelect: (key: string) => void;
  mode: MapMode;
  onModeChange: (m: MapMode) => void;
  fly: FlyRequest | null;
}

export default function GlowMap({
  type,
  selectedKey,
  onSelect,
  mode,
  onModeChange,
  fly,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const kRef = useRef(1);
  const animRef = useRef(0);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [metric, setMetric] = useState<MapMetric>("hinnad");

  useEffect(() => {
    if (mode === "heat") setMetric("hinnad");
    else if (mode === "regions")
      setMetric((prev) =>
        prev === "tehingud" || prev === "pakkumised" ? "hinnad" : prev,
      );
    else if (mode === "transactions") setMetric("tehingud");
    else if (mode === "listings") setMetric("pakkumised");
    else if (mode === "growth") setMetric("growth");
  }, [mode]);

  const [view, setView] = useState<View>(INITIAL);
  const [settled, setSettled] = useState<View>(INITIAL);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hint, setHint] = useState(false);
  const [isFs, setIsFs] = useState(false);

  const s = size.w > 0 ? size.w / W : 0.9;
  const cw = size.w || W * 0.9;
  const ch = size.h || H * 0.9;
  const { k, vx, vy } = view;
  const moving = view !== settled;

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (el) setSize({ w: el.clientWidth, h: el.clientHeight });
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let raf = 0;
    let pending: { k: number; x: number; y: number } | null = null;

    const flush = () => {
      raf = 0;
      if (!pending) return;
      const { k: kk, x, y } = pending;
      pending = null;
      const sNow = el.clientWidth / W;
      setView({ k: kk, vx: -x / (kk * sNow), vy: -y / (kk * sNow) });
    };

    const z = d3zoom<HTMLDivElement, unknown>()
      .scaleExtent([1, MAX_K])
      .extent([
        [0, 0],
        [el.clientWidth, el.clientHeight],
      ])
      .translateExtent([
        [0, 0],
        [el.clientWidth, el.clientHeight],
      ])
      .filter((event: Event) => {
        const e = event as WheelEvent & TouchEvent;
        if (event.type === "wheel") return e.ctrlKey || e.metaKey;
        if (event.type.startsWith("touch"))
          return (e.touches?.length ?? 0) >= 2 || kRef.current > 1.01;
        return !(event as MouseEvent).button;
      })
      .on("zoom", (e: D3ZoomEvent<HTMLDivElement, unknown>) => {
        kRef.current = e.transform.k;
        pending = { k: e.transform.k, x: e.transform.x, y: e.transform.y };
        if (!raf) raf = requestAnimationFrame(flush);
      });

    select(el).call(z);
    zoomRef.current = z;

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = el.clientHeight;
      setSize({ w, h });
      z.extent([
        [0, 0],
        [w, h],
      ]).translateExtent([
        [0, 0],
        [w, h],
      ]);
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(animRef.current);
      select(el).on(".zoom", null);
      zoomRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (view === settled) return;
    const t = setTimeout(() => setSettled(view), 160);
    return () => clearTimeout(t);
  }, [view, settled]);

  const animateTo = useCallback(
    (targetK: number, cx: number, cy: number, ms = 520) => {
      const el = containerRef.current;
      const z = zoomRef.current;
      if (!el || !z) return;
      const sNow = el.clientWidth / W;
      const t0 = zoomTransform(el);
      const k1 = Math.min(MAX_K, Math.max(1, targetK));
      const c0x = (el.clientWidth / 2 - t0.x) / (t0.k * sNow);
      const c0y = (el.clientHeight / 2 - t0.y) / (t0.k * sNow);
      const start = performance.now();
      const reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      cancelAnimationFrame(animRef.current);
      const step = (now: number) => {
        const u = reduce ? 1 : Math.min(1, (now - start) / ms);
        const e = 1 - Math.pow(1 - u, 3);
        const kk = t0.k * Math.pow(k1 / t0.k, e);
        const x = c0x + (cx - c0x) * e;
        const y = c0y + (cy - c0y) * e;
        select(el).call(
          z.transform,
          zoomIdentity
            .translate(
              el.clientWidth / 2 - kk * sNow * x,
              el.clientHeight / 2 - kk * sNow * y,
            )
            .scale(kk),
        );
        if (u < 1) animRef.current = requestAnimationFrame(step);
      };
      animRef.current = requestAnimationFrame(step);
    },
    [],
  );

  const zoomBy = useCallback(
    (factor: number) => {
      const el = containerRef.current;
      if (!el) return;
      const sNow = el.clientWidth / W;
      const t = zoomTransform(el);
      animateTo(
        t.k * factor,
        (el.clientWidth / 2 - t.x) / (t.k * sNow),
        (el.clientHeight / 2 - t.y) / (t.k * sNow),
        320,
      );
    },
    [animateTo],
  );

  useEffect(() => {
    if (!fly) return;
    const p = PROJECTED_BY_KEY.get(fly.key);
    if (!p) return;
    animateTo(
      p.place.kind === "seat" ? 2.6 : Math.max(3, p.place.minZoom + 0.8),
      p.x,
      p.y,
    );
  }, [fly?.nonce, animateTo, fly]);

  useEffect(() => {
    const onChange = () =>
      setIsFs(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrapRef.current?.requestFullscreen?.();
  };

  const onWheelHint = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) return;
    setHint(true);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(false), 1300);
  };

  const chips = useMemo(() => {
    const items = PROJECTED.filter(({ place, x, y }) => {
      if (mode === "growth" && place.kind !== "seat") return false;
      if (place.key !== selectedKey && place.minZoom > k + 0.001) return false;
      const fx = ((x - vx) * k) / W,
        fy = ((y - vy) * k) / H;
      return fx > -0.02 && fx < 1.02 && fy > -0.03 && fy < 1.03;
    });
    items.sort((a, b) => {
      if (a.place.key === selectedKey) return -1;
      if (b.place.key === selectedKey) return 1;
      return (
        KIND_RANK[a.place.kind] - KIND_RANK[b.place.kind] ||
        b.place.city.population - a.place.city.population
      );
    });

    const taken: { x0: number; y0: number; x1: number; y1: number }[] = items
      .filter((it) => it.place.key === "Tallinn")
      .map((it) => {
        const px = (it.x - vx) * k * s;
        const py = (it.y - vy) * k * s;
        return { x0: px - 13, y0: py - 13, x1: px + 13, y1: py + 13 };
      });
    const out: { it: (typeof items)[number]; dir: Dir }[] = [];
    for (const it of items) {
      const isSel = it.place.key === selectedKey;
      const px = (it.x - vx) * k * s;
      const py = (it.y - vy) * k * s;
      const pref =
        it.place.kind === "seat" && k < 1.8
          ? (PREF_DIR[it.place.city.name] ?? "r")
          : "r";
      const order = Array.from(new Set<Dir>([pref, "r", "l", "t", "b"]));
      let chosen: Dir | null = null;
      for (const d of order) {
        const b = rectFor(d, px, py, gapFor(it.place.key));
        const fits = b.x0 >= 2 && b.x1 <= cw - 2 && b.y0 >= 2 && b.y1 <= ch - 2;
        const free = !taken.some(
          (t) =>
            b.x0 - 3 < t.x1 &&
            b.x1 + 3 > t.x0 &&
            b.y0 - 3 < t.y1 &&
            b.y1 + 3 > t.y0,
        );
        if (fits && free) {
          chosen = d;
          break;
        }
      }
      if (!chosen) {
        if (!isSel) continue;
        chosen = pref;
      }
      taken.push(rectFor(chosen, px, py, gapFor(it.place.key)));
      out.push({ it, dir: chosen });
    }
    return out;
  }, [selectedKey, mode, k, vx, vy, s, cw, ch]);

  const scale = useMemo(() => {
    const pxPerKm = (s * k) / KM_PER_UNIT;
    const nice = [1, 2, 5, 10, 20, 25, 50, 100, 200];
    let km = nice[0];
    for (const n of nice) if (n * pxPerKm <= 150) km = n;
    return { km, px: Math.round(km * pxPerKm) };
  }, [s, k]);

  const r = k / settled.k;
  const tx = s * k * (settled.vx - vx);
  const ty = s * k * (settled.vy - vy);
  const originPct = ((M / (1 + 2 * M)) * 100).toFixed(4);

  const handleMetricSelect = (opt: (typeof DROPDOWN_METRICS)[number]) => {
    setMetric(opt.id as MapMetric);
    if (opt.id === "hinnad") onModeChange(mode === "heat" ? "heat" : "regions");
    else if (opt.id === "tehingud") onModeChange("transactions");
    else if (opt.id === "pakkumised") onModeChange("listings");
    else if (opt.id === "growth") onModeChange("growth");
    else onModeChange(opt.mode);
  };

  const showHeatChips = mode === "heat";
  const showChangeOnChip = mode !== "heat";

  return (
    <div
      ref={wrapRef}
      className={
        isFs
          ? "fixed inset-0 z-[9999] bg-[#04080f]"
          : "relative h-full w-full overflow-hidden bg-[#04080f]"
      }
    >
      <div
        className="relative h-full w-full overflow-hidden"
        style={{
          backgroundColor: SEA,
          backgroundImage:
            "radial-gradient(rgba(148,163,184,0.13) 1px, transparent 1.3px)",
          backgroundSize: "16px 16px",
        }}
      >
        <style>{CSS}</style>

        {/* ── TOP-LEFT METRIC MENU (always-visible list, amber active) ── */}
        <div
          ref={dropdownRef}
          className="absolute left-4 top-4 z-50 sm:left-5 sm:top-5"
        >
          <div className="flex w-[210px] flex-col gap-0.5 rounded-2xl border border-white/10 bg-[#080d16]/92 p-1.5 shadow-[0_12px_45px_rgba(0,0,0,0.85)] backdrop-blur-2xl sm:w-[228px]">
            {DROPDOWN_METRICS.map((opt) => {
              const ItemIcon = opt.icon;
              const isActive = metric === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleMetricSelect(opt)}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left transition-all ${
                    isActive
                      ? "border border-amber-400/90 bg-[#0e1626]/95 text-white shadow-[0_0_14px_rgba(251,191,36,0.2)]"
                      : "border border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <ItemIcon
                      className={`h-3.5 w-3.5 ${isActive ? "text-amber-400" : "text-zinc-500"}`}
                    />
                    <span
                      className={`text-[12px] font-medium tracking-wide sm:text-[13px] ${
                        isActive ? "font-semibold text-white" : ""
                      }`}
                    >
                      {opt.label}
                    </span>
                  </span>
                  {isActive && (
                    <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── MAP CANVAS / STAGE ── */}
        <div
          ref={containerRef}
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
          style={{ touchAction: k > 1.01 ? "none" : "pan-y" }}
          onWheel={onWheelHint}
        >
          <div
            className="pointer-events-none absolute"
            style={{
              left: `${-M * 100}%`,
              top: `${-M * 100}%`,
              width: `${(1 + 2 * M) * 100}%`,
              height: `${(1 + 2 * M) * 100}%`,
              transform: `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${r.toFixed(4)})`,
              transformOrigin: `${originPct}% ${originPct}%`,
              willChange: moving ? "transform" : "auto",
            }}
          >
            <div className="pointer-events-auto absolute inset-0">
              <MapSvg
                view={settled}
                type={type}
                mode={mode}
                selectedKey={selectedKey}
                s={s}
                onSelect={onSelect}
              />
            </div>
          </div>

          {/* Interactive City Chips */}
          {k < 2.0
            ? PROJECTED_SCREENSHOT_CITIES.map((c) => {
                const isSel = c.key === selectedKey;
                const px = (((c.x - vx) * k) / W) * 100;
                const py = (((c.y - vy) * k) / H) * 100;
                const cityMeta =
                  REGION_METRICS[c.key] ||
                  REGION_METRICS[c.name] ||
                  REGION_METRICS["Tallinn"];

                let mainVal = c.priceStr;
                let subVal: string | null = showHeatChips ? null : c.changeStr;
                let subColor = c.changePos
                  ? "text-emerald-400"
                  : "text-rose-400";
                let statusDot = c.dotColor;

                if (mode === "transactions" || metric === "tehingud") {
                  mainVal = cityMeta.tx.count;
                  subVal = `${cityMeta.tx.pos ? "▲" : "▼"} ${cityMeta.tx.pct}`;
                  subColor = cityMeta.tx.pos
                    ? "text-emerald-400"
                    : "text-rose-400";
                  statusDot = "#fbbf24";
                } else if (mode === "listings" || metric === "pakkumised") {
                  mainVal = cityMeta.listings.count;
                  subVal = `${cityMeta.listings.pos ? "▲" : "▼"} ${cityMeta.listings.pct}`;
                  subColor = cityMeta.listings.pos
                    ? "text-emerald-400"
                    : "text-rose-400";
                  statusDot = "#fbbf24";
                } else if (metric === "tootlus") {
                  mainVal = cityMeta.yield;
                  subVal = "Brutotootlus";
                  subColor = "text-amber-400";
                } else if (metric === "noudlus") {
                  mainVal = cityMeta.demand;
                  subVal = "Nõudluse suhe";
                  subColor = "text-sky-400";
                } else if (mode === "growth" || metric === "growth") {
                  mainVal = c.changeStr;
                  subVal = "12k korteri m²";
                  subColor = c.changePos ? "text-emerald-400" : "text-rose-400";
                }

                if (!showChangeOnChip) subVal = null;

                const isNarva = c.key === "Narva";
                const showTallinnIcon = Boolean(c.isTallinn && mode !== "heat");

                return (
                  <div
                    key={c.key}
                    className="absolute pointer-events-auto"
                    style={{
                      left: `${px.toFixed(2)}%`,
                      top: `${py.toFixed(2)}%`,
                      zIndex: isSel ? 35 : 25,
                    }}
                  >
                    {/* Glowing Jewel Pinpoint Dot (Matches Image 1 reference) */}
                    <div className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none">
                      {isSel && (
                        <div
                          className="w-10 h-10 rounded-full absolute -top-3.5 -left-3.5 border-2 animate-ping opacity-60"
                          style={{ borderColor: statusDot }}
                        />
                      )}
                      {/* Ambient soft glow */}
                      <div
                        className="w-8 h-8 rounded-full absolute -top-2.5 -left-2.5 opacity-40 animate-pulse"
                        style={{
                          backgroundColor: statusDot,
                          filter: "blur(5px)",
                        }}
                      />
                      {/* Middle glow */}
                      <div
                        className="w-5 h-5 rounded-full absolute -top-1 -left-1 opacity-70"
                        style={{
                          backgroundColor: statusDot,
                          filter: "blur(2px)",
                        }}
                      />
                      {/* Crisp jewel bead */}
                      <div
                        className="relative w-3.5 h-3.5 rounded-full border-[1.5px] border-white/80 shadow-[0_0_10px_rgba(255,255,255,0.7)] flex items-center justify-center"
                        style={{ backgroundColor: statusDot }}
                      >
                        {/* Specular highlight */}
                        <div className="w-1 h-1 rounded-full bg-white opacity-90 -translate-x-0.5 -translate-y-0.5" />
                      </div>
                    </div>

                    {/* City Info Card */}
                    <button
                      type="button"
                      onClick={() => onSelect(c.key)}
                      className={`absolute flex items-center gap-2.5 rounded-xl border px-3 py-1.5 text-left backdrop-blur-xl transition-all cursor-pointer whitespace-nowrap ${
                        isSel
                          ? "border-amber-400/90 bg-[#0d1627]/95 shadow-[0_0_24px_rgba(251,191,36,0.35)]"
                          : "border-white/10 bg-[#080d16]/92 shadow-[0_8px_30px_rgba(0,0,0,0.85)] hover:border-white/30 hover:bg-[#0c1628]"
                      }`}
                      style={{
                        transform: isNarva
                          ? "translate(calc(-100% - 14px), -50%)"
                          : "translate(14px, -50%)",
                      }}
                    >
                      {showTallinnIcon ? (
                        <TallinnBuildingsIcon />
                      ) : mode === "regions" || mode === "heat" ? (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full shadow-[0_0_8px_currentColor]"
                          style={{ backgroundColor: statusDot, color: statusDot }}
                        />
                      ) : null}
                      <div>
                        <div className="text-[10.5px] sm:text-[11px] font-medium text-zinc-400 leading-tight">
                          {c.name}
                        </div>
                        <div className="text-[13px] sm:text-[14px] font-bold text-white leading-tight tracking-tight mt-0.5">
                          {mainVal}
                        </div>
                        {subVal && (
                          <div
                            className={`text-[9.5px] sm:text-[10px] font-semibold leading-tight mt-0.5 ${subColor}`}
                          >
                            {subVal}
                          </div>
                        )}
                      </div>
                    </button>
                  </div>
                );
              })
            : chips.map(({ it, dir }) => {
                const { place, x, y } = it;
                const isSel = place.key === selectedKey;
                const price = priceOf(place.city, type);
                const growthView = mode === "growth";
                const g = growthView ? growthOfRegion(place.city.region) : null;
                const color = markerColor(place, type, mode);
                const vs = vsNationalPct(place.city, type);

                const cityMeta =
                  REGION_METRICS[place.city.name] || REGION_METRICS["Tallinn"];

                let mainVal = fmtPrice(price, type);
                let subVal =
                  vs !== null
                    ? `${vs >= 0 ? "▲" : "▼"} ${vs > 0 ? "+" : ""}${vs}% vs Eesti`
                    : "";
                let subColor = "text-gray-400";

                if (mode === "transactions" || metric === "tehingud") {
                  mainVal = cityMeta.tx.count;
                  subVal = `${cityMeta.tx.pos ? "▲" : "▼"} ${cityMeta.tx.pct}`;
                  subColor = cityMeta.tx.pos
                    ? "text-emerald-400"
                    : "text-rose-400";
                } else if (mode === "listings" || metric === "pakkumised") {
                  mainVal = cityMeta.listings.count;
                  subVal = `${cityMeta.listings.pos ? "▲" : "▼"} ${cityMeta.listings.pct}`;
                  subColor = cityMeta.listings.pos
                    ? "text-emerald-400"
                    : "text-rose-400";
                } else if (metric === "tootlus") {
                  mainVal = cityMeta.yield;
                  subVal = "Brutotootlus";
                } else if (metric === "noudlus") {
                  mainVal = cityMeta.demand;
                  subVal = "Nõudluse suhe";
                } else if (growthView) {
                  mainVal = g
                    ? `${g.pct < 0 ? "▼" : "▲"} ${fmtPct(g.pct)}`
                    : "–";
                  subVal = "korteri m² hind";
                }

                if (!showChangeOnChip) subVal = "";

                const isTallinn = place.city.name === "Tallinn";
                const showTallinnIcon = isTallinn && mode !== "heat";

                return (
                  <button
                    key={place.key}
                    suppressHydrationWarning
                    type="button"
                    aria-pressed={isSel}
                    onClick={() => onSelect(place.key)}
                    onDoubleClick={(e) => e.stopPropagation()}
                    className={`absolute flex items-center gap-2 whitespace-nowrap rounded-xl border bg-[#080f1a]/90 px-3 py-1.5 text-left backdrop-blur-md transition-all hover:z-30 hover:bg-[#0c1828]/95 ${
                      isSel
                        ? "z-20 border-yellow-400/90 shadow-[0_0_22px_rgba(250,204,21,0.28)]"
                        : "z-10 border-white/10"
                    } ${isSel || k >= 2.4 ? "" : "max-sm:hidden"}`}
                    style={{
                      left: `${((((x - vx) * k) / W) * 100).toFixed(2)}%`,
                      top: `${((((y - vy) * k) / H) * 100).toFixed(2)}%`,
                      transform: chipTransform(dir, gapFor(place.key)),
                      minWidth: isTallinn ? CHIP_W + 16 : CHIP_W,
                    }}
                  >
                    {showTallinnIcon ? <TallinnBuildingsIcon /> : null}
                    <div>
                      <span className="block text-[10px] leading-tight text-gray-300 sm:text-[11px]">
                        {place.city.name}
                      </span>
                      <span
                        suppressHydrationWarning
                        className="block text-[12px] font-bold leading-tight text-white sm:text-[14px]"
                      >
                        {mainVal}
                      </span>
                      {subVal && (
                        <span
                          className={`block text-[9px] font-semibold leading-tight sm:text-[10px] ${subColor}`}
                        >
                          {subVal}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
        </div>

        <div
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: GRAIN, opacity: 0.045 }}
        />
        <div
          className="pointer-events-none absolute inset-0 rounded-2xl"
          style={{ boxShadow: "inset 0 0 90px 12px rgba(2,5,10,0.65)" }}
        />

        {/* ── TOP-RIGHT SEARCH BAR ── */}
        <div className="absolute right-14 top-4 z-40 sm:right-[4.25rem] sm:top-5">
          <MapPlaceSearch type={type} onPick={onSelect} />
        </div>

        {/* ── ZOOM TOOLS & LAYERS (Top-Right edge) ── */}
        <div className="absolute right-4 top-4 z-40 flex flex-col divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/10 bg-[#07101a]/85 shadow-2xl backdrop-blur-md sm:right-5 sm:top-5">
          <button
            type="button"
            aria-label="Suumi sisse"
            onClick={() => zoomBy(1.7)}
            disabled={k >= MAX_K - 0.01}
            className="grid h-7 w-7 place-items-center text-gray-300 hover:text-white hover:bg-white/[0.07] sm:h-8 sm:w-8"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Suumi välja"
            onClick={() => zoomBy(1 / 1.7)}
            disabled={k <= 1.01}
            className="grid h-7 w-7 place-items-center text-gray-300 hover:text-white hover:bg-white/[0.07] sm:h-8 sm:w-8"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Näita kogu Eestit"
            onClick={() => animateTo(1, W / 2, H / 2)}
            disabled={k <= 1.01}
            className="grid h-7 w-7 place-items-center text-gray-300 hover:text-white hover:bg-white/[0.07] sm:h-8 sm:w-8"
          >
            <LocateFixed className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Kihid"
            className="grid h-7 w-7 place-items-center text-gray-300 hover:text-white hover:bg-white/[0.07] sm:h-8 sm:w-8"
          >
            <Layers className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Täisekraan"
            onClick={toggleFullscreen}
            className="grid h-7 w-7 place-items-center text-gray-300 hover:text-white hover:bg-white/[0.07] sm:h-8 sm:w-8"
          >
            {isFs ? (
              <Minimize className="h-3.5 w-3.5" />
            ) : (
              <Maximize className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* ── BOTTOM DOCK TABS (Piirkonnad, Tehingud, Pakkumised, Heatmap) ── */}
        <ModePill
          mode={mode}
          onModeChange={(m) => {
            onModeChange(m);
            if (m === "regions") setMetric("hinnad");
            else if (m === "transactions") setMetric("tehingud");
            else if (m === "listings") setMetric("pakkumised");
            else if (m === "heat") setMetric("hinnad");
          }}
          className="absolute bottom-5 left-1/2 z-40 -translate-x-1/2"
        />

        {/* ── DYNAMIC BOTTOM LEGENDS ── */}
        {mode === "heat" && (
          <div className="absolute bottom-5 left-4 z-40 rounded-xl border border-white/10 bg-[#07101a]/90 p-3 shadow-2xl backdrop-blur-md sm:left-5">
            <div className="mb-2 text-[11px] font-semibold text-white">
              Hinnatase (€/m²)
            </div>
            <div
              className="w-56 sm:w-64 h-2 rounded-full"
              style={{
                background:
                  "linear-gradient(to right, #0d9488 0%, #10b981 25%, #eab308 50%, #f97316 75%, #ef4444 100%)",
              }}
            />
            <div className="flex justify-between text-[9px] font-medium text-zinc-400 mt-1.5">
              <span>&lt; 800</span>
              <span>800–1,200</span>
              <span>1,200–1,800</span>
              <span>1,800–2,500</span>
              <span>&gt; 2,500</span>
            </div>
          </div>
        )}

        {(mode === "listings" || metric === "pakkumised") &&
          mode !== "heat" && (
            <div className="absolute bottom-5 left-4 z-40 rounded-xl border border-white/10 bg-[#07101a]/90 p-3 shadow-2xl backdrop-blur-md sm:left-5">
              <div className="mb-2 text-[11px] font-semibold text-white">
                Pakkumiste arv (aktiivsed kuulutused)
              </div>
              <div className="flex items-center gap-3 text-center">
                {[
                  { label: "1–10", size: 4 },
                  { label: "11–50", size: 7 },
                  { label: "51–200", size: 10 },
                  { label: "201–500", size: 14 },
                  { label: "501–1,000", size: 18 },
                  { label: "> 1,000", size: 23 },
                ].map((it, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5">
                    <div className="h-6 flex items-center justify-center">
                      <div
                        className="rounded-full bg-amber-400 shadow-[0_0_10px_#fbbf24]"
                        style={{
                          width: `${it.size}px`,
                          height: `${it.size}px`,
                        }}
                      />
                    </div>
                    <span className="text-[9px] text-zinc-400">{it.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

        {(mode === "transactions" || metric === "tehingud") &&
          mode !== "heat" && (
            <div className="absolute bottom-5 left-4 z-40 rounded-xl border border-white/10 bg-[#07101a]/90 p-3 shadow-2xl backdrop-blur-md sm:left-5">
              <div className="mb-2 text-[11px] font-semibold text-white">
                Tehingute arv (12 kuud)
              </div>
              <div className="flex items-center gap-3 text-center">
                {[
                  { label: "1–5", size: 4 },
                  { label: "6–20", size: 7 },
                  { label: "21–50", size: 10 },
                  { label: "51–200", size: 14 },
                  { label: "201–500", size: 18 },
                  { label: "> 500", size: 23 },
                ].map((it, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5">
                    <div className="h-6 flex items-center justify-center">
                      <div
                        className="rounded-full bg-amber-400 shadow-[0_0_10px_#fbbf24]"
                        style={{
                          width: `${it.size}px`,
                          height: `${it.size}px`,
                        }}
                      />
                    </div>
                    <span className="text-[9px] text-zinc-400">{it.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

        {/* Scale bar (Exact screenshot style) */}
        <div
          className="pointer-events-none absolute bottom-4 right-5 z-30 hidden text-[10px] text-zinc-400 sm:block"
          aria-hidden="true"
        >
          <div className="flex justify-between text-[9px] text-zinc-400 mb-1 w-32 tabular-nums">
            <span>0</span>
            <span>25</span>
            <span>50</span>
            <span>100 km</span>
          </div>
          <div className="relative h-1.5 w-32 border-b border-zinc-500/70 flex justify-between">
            <span className="h-1.5 w-px bg-zinc-500/70" />
            <span className="h-1.5 w-px bg-zinc-500/70" />
            <span className="h-1.5 w-px bg-zinc-500/70" />
            <span className="h-1.5 w-px bg-zinc-500/70" />
          </div>
        </div>

        <div
          className={`pointer-events-none absolute bottom-14 left-1/2 z-40 -translate-x-1/2 rounded-lg border border-white/10 bg-[#07101a]/90 px-3 py-1.5 text-xs text-gray-200 transition-opacity duration-300 ${hint ? "opacity-100" : "opacity-0"}`}
        >
          Suumimiseks hoia all Ctrl (⌘) ja keri
        </div>
      </div>
    </div>
  );
}
