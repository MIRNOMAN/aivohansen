"use client";

// Floating interface around the map: metric list, view tabs, legend, search, map controls, scale bar
// and the region details card. Presentational only; EstoniaMaplibreMap owns the state.
import { useEffect, useId, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  Box,
  ChevronDown,
  History,
  Layers,
  LocateFixed,
  Maximize,
  Minimize,
  Minus,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { MapMetric, MapMode } from "./mapStyle";
import { DEMAND_CLASSES, YIELD_CLASSES } from "./mapStyle";
import {
  CLASS_RADII,
  LISTING_CLASSES,
  PRICE_LEGEND,
  PRICE_LEGEND_BREAKS,
  PRICE_STOPS,
  SAMPLE_DATA_LABEL,
  TONE_STYLE,
  TRANSACTION_CLASSES,
  fmtInt,
  fmtPct,
  fmtPrice,
  marketTone,
  type RegionStats,
} from "./sampleData";

type IconProps = { className?: string };

// ── Icons (drawn to match the design) ────────────────────────────
const svgProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function PriceBarsIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M3 21h18" />
      <path d="M5.5 21V12" />
      <path d="M9.5 21V6" />
      <path d="M13.5 21V9" />
      <path d="M17.5 21V4" />
    </svg>
  );
}
function DealsIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4z" />
      <path d="M8.6 12.4 12 9.6l3.4 2.8V16H8.6z" />
    </svg>
  );
}
function ListingsIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M7 3h7.5L19 7.5V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M14 3v5h5" />
      <circle cx="11" cy="14" r="2.6" />
      <path d="M11 12.4v1.6l1 .7" />
    </svg>
  );
}
function ChangeIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M7.2 16.8 16.8 7.2" />
      <path d="M12.6 7.2h4.2v4.2" />
    </svg>
  );
}
function YieldIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.2V12l3.2 2" />
    </svg>
  );
}
function DemandIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M4 9.5a5 5 0 0 1 9-3" />
      <path d="M13.4 3.6v3.3h-3.3" />
      <path d="M20 14.5a5 5 0 0 1-9 3" />
      <path d="M10.6 20.4v-3.3h3.3" />
      <circle cx="17" cy="7.5" r="2.2" />
      <circle cx="7" cy="16.5" r="2.2" />
    </svg>
  );
}
function TabListingsIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.6v5.2" />
      <path d="M12 16.2v.2" />
    </svg>
  );
}
function TabHeatIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="9" cy="10" r="4.2" />
      <circle cx="16.4" cy="8" r="2.6" />
      <circle cx="15.2" cy="16.2" r="3.4" />
      <path d="M7.6 18.6h.01M4.4 14.8h.01M19.8 12.6h.01M12 3.6h.01" strokeWidth={2.4} />
    </svg>
  );
}

// ── Metric list (top left) ───────────────────────────────────────
export const METRICS: { id: MapMetric; label: string; icon: ComponentType<IconProps> }[] = [
  { id: "hinnad", label: "Hinnad (€/m²)", icon: PriceBarsIcon },
  { id: "tehingud", label: "Tehingute arv", icon: DealsIcon },
  { id: "pakkumised", label: "Pakkumiste arv", icon: ListingsIcon },
  { id: "muutus", label: "12 kuu muutus", icon: ChangeIcon },
  { id: "tootlus", label: "Üüritootlus", icon: YieldIcon },
  { id: "noudlus", label: "Pakkumine vs nõudlus", icon: DemandIcon },
];

export function MetricPanel({
  metric,
  onChange,
  expanded,
  onToggle,
}: {
  metric: MapMetric;
  onChange: (m: MapMetric) => void;
  expanded: boolean;
  onToggle: () => void;
}) {
  const listId = useId();
  return (
    <nav
      aria-label="Kaardi näitaja"
      className="hud-panel pointer-events-auto w-[min(287px,calc(100vw-24px))] overflow-hidden rounded-md"
    >
      <ul id={listId} className="flex flex-col py-[3px]">
        {METRICS.map((m) => {
          const active = m.id === metric;
          if (!expanded && !active) return null;
          const Icon = m.icon;
          return (
            <li key={m.id} className="px-[3px]">
              <div
                className={`flex items-center rounded-[5px] border transition-colors ${
                  active ? "border-[#d9a514] bg-[#f5b800]/[0.07]" : "border-transparent hover:bg-white/[0.04]"
                }`}
              >
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => (active ? onToggle() : onChange(m.id))}
                  className="flex h-[38px] flex-1 items-center gap-[18px] rounded-[5px] pl-[14px] text-left text-[15px] leading-none tracking-[-0.005em] outline-none focus-visible:ring-2 focus-visible:ring-[#f5b800]/70"
                >
                  <Icon className={`h-[19px] w-[19px] shrink-0 ${active ? "text-[#f5b800]" : "text-zinc-300"}`} />
                  <span className={active ? "text-[#f5c02e]" : "text-zinc-200"}>{m.label}</span>
                </button>
                {active && (
                  <button
                    type="button"
                    onClick={onToggle}
                    aria-expanded={expanded}
                    aria-controls={listId}
                    aria-label={expanded ? "Peida näitajate loend" : "Näita kõiki näitajaid"}
                    className="mr-1 flex h-[30px] w-[30px] items-center justify-center rounded text-zinc-200 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-[#f5b800]/70"
                  >
                    <ChevronDown className={`h-[18px] w-[18px] transition-transform ${expanded ? "" : "-rotate-90"}`} />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// ── View tabs (bottom left) ──────────────────────────────────────
export const MODES: { id: MapMode; label: string; icon: ComponentType<IconProps> }[] = [
  { id: "piirkonnad", label: "Piirkonnad", icon: Box },
  { id: "tehingud", label: "Tehingud", icon: History },
  { id: "pakkumised", label: "Pakkumised", icon: TabListingsIcon },
  { id: "heatmap", label: "Heatmap", icon: TabHeatIcon },
];

export function ModeTabs({ mode, onChange }: { mode: MapMode; onChange: (m: MapMode) => void }) {
  return (
    <div role="tablist" aria-label="Kaardivaade" className="hud-panel pointer-events-auto flex rounded-md p-[3px]">
      {MODES.map((m) => {
        const active = m.id === mode;
        const Icon = m.icon;
        return (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(m.id)}
            className={`flex h-[52px] flex-1 flex-col items-center justify-center gap-[3px] rounded-[5px] border px-1 text-[11px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#f5b800]/70 sm:h-[48px] sm:flex-none sm:flex-row sm:gap-[10px] sm:px-[17px] sm:text-[15px] ${
              active
                ? "border-[#d9a514] bg-[#f5b800]/[0.09] text-[#f5c02e]"
                : "border-transparent text-zinc-200 hover:bg-white/[0.04] hover:text-white"
            }`}
          >
            <Icon className={`h-[19px] w-[19px] shrink-0 ${active ? "text-[#f5b800]" : "text-zinc-300"}`} />
            <span>{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── Legend (bottom left, above the tabs) ─────────────────────────
function LegendShell({ title, sample, children }: { title: string; sample?: boolean; children: ReactNode }) {
  return (
    <section aria-label={title} className="hud-panel pointer-events-auto w-[min(489px,calc(100vw-24px))] rounded-md px-[18px] pb-[13px] pt-[13px]">
      <h2 className="mb-[14px] flex items-baseline justify-between gap-3 text-[14px] font-normal leading-none text-zinc-100">
        <span>{title}</span>
        {sample && (
          <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">{SAMPLE_DATA_LABEL}</span>
        )}
      </h2>
      {children}
    </section>
  );
}

function DotLegend({ title, classes }: { title: string; classes: { label: string }[] }) {
  return (
    <LegendShell title={title} sample>
      <ul className="grid grid-cols-6 items-end gap-1">
        {classes.map((c, i) => {
          const d = Math.round(CLASS_RADII[i] * 2.6 + 2);
          return (
            <li key={c.label} className="flex flex-col items-center gap-[10px]">
              <span className="flex h-[22px] items-center justify-center">
                <span
                  className="block rounded-full"
                  style={{
                    width: d,
                    height: d,
                    background: "radial-gradient(circle, #ffd65c 0%, #f5b400 62%, #e09a00 100%)",
                    boxShadow: `0 0 ${Math.round(d * 0.6)}px rgba(245,184,0,0.55)`,
                  }}
                />
              </span>
              <span className="whitespace-nowrap text-[12px] leading-none text-zinc-200">{c.label}</span>
            </li>
          );
        })}
      </ul>
    </LegendShell>
  );
}

function SwatchLegend({ title, items }: { title: string; items: { label: string; color: string }[] }) {
  return (
    <LegendShell title={title} sample>
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        {items.map((it) => (
          <li key={it.label} className="flex items-center gap-2 text-[12px] text-zinc-200">
            <span className="h-[10px] w-[10px] rounded-full" style={{ background: it.color, boxShadow: `0 0 8px ${it.color}` }} />
            {it.label}
          </li>
        ))}
      </ul>
    </LegendShell>
  );
}

export function Legend({ mode, metric }: { mode: MapMode; metric: MapMetric }) {
  if (mode === "heatmap") {
    // Each class gets an equal fifth of the bar; stops inside a class are placed proportionally.
    const b = PRICE_LEGEND_BREAKS;
    const pos = (p: number) => {
      const i = Math.max(0, Math.min(b.length - 2, b.findIndex((x, k) => p <= b[k + 1])));
      return ((i + (p - b[i]) / (b[i + 1] - b[i])) / (b.length - 1)) * 100;
    };
    const gradient = PRICE_STOPS.map(([p, c]) => `${c} ${pos(p).toFixed(1)}%`).join(", ");
    return (
      <LegendShell title="Hinnatase (€/m²)">
        <div className="h-[13px] rounded-full" style={{ background: `linear-gradient(to right, ${gradient})` }} />
        <div className="mt-[12px] flex justify-between text-[12px] leading-none text-zinc-200">
          {PRICE_LEGEND.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
      </LegendShell>
    );
  }
  if (mode === "tehingud") return <DotLegend title="Tehingute arv (12 kuud)" classes={TRANSACTION_CLASSES} />;
  if (mode === "pakkumised") return <DotLegend title="Pakkumiste arv (aktiivsed kuulutused)" classes={LISTING_CLASSES} />;
  if (metric === "muutus") {
    const tones = ["langus", "stabiilne", "moodukas", "tugev", "kuum"] as const;
    return <SwatchLegend title="Hinnamuutus 12 kuud" items={tones.map((t) => ({ label: TONE_STYLE[t].label, color: TONE_STYLE[t].dot }))} />;
  }
  if (metric === "tootlus") return <SwatchLegend title="Üüritootlus (bruto)" items={YIELD_CLASSES} />;
  if (metric === "noudlus") return <SwatchLegend title="Ostjaid pakkumise kohta" items={DEMAND_CLASSES} />;
  return null; // Piirkonnad + Hinnad: the design shows no legend; chips carry the numbers.
}

// ── Search (top right) ───────────────────────────────────────────
export interface SearchItem {
  key: string;
  label: string;
  sub: string;
  value?: string;
  onSelect: () => void;
}

export function SearchBox({ getResults }: { getResults: (q: string) => SearchItem[] }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(() => (query.trim() ? getResults(query.trim()) : []), [query, getResults]);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const choose = (item: SearchItem) => {
    item.onSelect();
    setQuery(item.label);
    setOpen(false);
  };
  const showList = open && query.trim().length > 0;

  return (
    <div ref={wrapRef} className="pointer-events-auto relative w-full">
      <Search aria-hidden className="pointer-events-none absolute left-[18px] top-1/2 h-[19px] w-[19px] -translate-y-1/2 text-zinc-200" />
      <input
        type="search"
        role="combobox"
        aria-label="Otsi piirkonda, linna või aadressi"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        value={query}
        placeholder="Otsi piirkonda, linna või aadressi..."
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && results[active]) {
            e.preventDefault();
            choose(results[active]);
          } else if (e.key === "Escape") {
            if (query) setQuery("");
            else (e.target as HTMLInputElement).blur();
            setOpen(false);
          }
        }}
        className="hud-panel h-[50px] w-full rounded-md pl-[56px] pr-10 text-[15px] text-white placeholder:text-zinc-400 outline-none transition-colors focus:border-[#d9a514]/80 [&::-webkit-search-cancel-button]:hidden"
      />
      {query && (
        <button
          type="button"
          aria-label="Tühjenda otsing"
          onClick={() => {
            setQuery("");
            setOpen(false);
          }}
          className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-zinc-400 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {showList && (
        <ul id={listId} role="listbox" className="hud-panel absolute left-0 right-0 top-[56px] z-50 max-h-[min(360px,60vh)] overflow-y-auto rounded-md !bg-[#0a111c]/[0.98] p-1">
          {results.length === 0 && <li className="px-4 py-3 text-[13px] text-zinc-400">Ei leitud ühtegi kohta</li>}
          {results.map((r, i) => (
            <li
              key={r.key}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(r)}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded px-4 py-2.5 ${i === active ? "bg-white/[0.07]" : ""}`}
            >
              <span className="min-w-0">
                <span className="block truncate text-[14px] text-zinc-100">{r.label}</span>
                <span className="block truncate text-[12px] text-zinc-400">{r.sub}</span>
              </span>
              {r.value && <span className="shrink-0 text-[13px] font-medium text-zinc-200">{r.value}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Map controls (right) ─────────────────────────────────────────
const ctrlBtn =
  "flex h-[50px] w-[50px] items-center justify-center text-zinc-100 outline-none transition-colors hover:text-white hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f5b800]/70";

export interface LayerToggle {
  id: string;
  label: string;
  on: boolean;
}

export function MapControls({
  onZoomIn,
  onZoomOut,
  onReset,
  layers,
  onToggleLayer,
  fullscreen,
  canFullscreen,
  onToggleFullscreen,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  layers: LayerToggle[];
  onToggleLayer: (id: string) => void;
  fullscreen: boolean;
  canFullscreen: boolean;
  onToggleFullscreen: () => void;
}) {
  const [layersOpen, setLayersOpen] = useState(false);
  const popId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!layersOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setLayersOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setLayersOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [layersOpen]);

  return (
    <div className="pointer-events-auto flex flex-col items-end gap-[10px]">
      <div className="hud-panel flex flex-col overflow-hidden rounded-md">
        <button type="button" aria-label="Suumi sisse" title="Suumi sisse" onClick={onZoomIn} className={ctrlBtn}>
          <Plus className="h-[22px] w-[22px]" strokeWidth={1.6} />
        </button>
        <button type="button" aria-label="Suumi välja" title="Suumi välja" onClick={onZoomOut} className={ctrlBtn}>
          <Minus className="h-[22px] w-[22px]" strokeWidth={1.6} />
        </button>
      </div>
      <button type="button" aria-label="Näita kogu Eestit" title="Kogu Eesti" onClick={onReset} className={`hud-panel rounded-md ${ctrlBtn}`}>
        <LocateFixed className="h-[22px] w-[22px]" strokeWidth={1.6} />
      </button>
      <div ref={wrapRef} className="relative">
        <button
          type="button"
          aria-label="Kaardikihid"
          title="Kaardikihid"
          aria-expanded={layersOpen}
          aria-controls={popId}
          onClick={() => setLayersOpen((v) => !v)}
          className={`hud-panel rounded-md ${ctrlBtn} ${layersOpen ? "!border-[#d9a514] text-[#f5c02e]" : ""}`}
        >
          <Layers className="h-[22px] w-[22px]" strokeWidth={1.6} />
        </button>
        {layersOpen && (
          <div id={popId} role="group" aria-label="Kaardikihid" className="hud-panel absolute right-[60px] top-0 w-[240px] rounded-md p-2">
            <div className="px-2 pb-2 pt-1 text-[12px] font-medium uppercase tracking-[0.1em] text-zinc-400">Kaardikihid</div>
            {layers.map((l) => (
              <label key={l.id} className="flex cursor-pointer items-center justify-between gap-3 rounded px-2 py-2 text-[14px] text-zinc-200 hover:bg-white/[0.05]">
                {l.label}
                <input
                  type="checkbox"
                  checked={l.on}
                  onChange={() => onToggleLayer(l.id)}
                  className="h-4 w-4 cursor-pointer accent-[#f5b800]"
                />
              </label>
            ))}
          </div>
        )}
      </div>
      {canFullscreen && (
        <button
          type="button"
          aria-label={fullscreen ? "Välju täisekraanist" : "Täisekraan"}
          title={fullscreen ? "Välju täisekraanist" : "Täisekraan"}
          onClick={onToggleFullscreen}
          className={`hud-panel rounded-md ${ctrlBtn}`}
        >
          {fullscreen ? <Minimize className="h-[20px] w-[20px]" strokeWidth={1.6} /> : <Maximize className="h-[20px] w-[20px]" strokeWidth={1.6} />}
        </button>
      )}
    </div>
  );
}

// ── Scale bar (bottom right) ─────────────────────────────────────
export function ScaleBar({ metersPerPixel }: { metersPerPixel: number }) {
  // Pick a total length whose quarters are round numbers and whose bar is ~150-230 px wide.
  const candidates = [400, 1000, 2000, 4000, 10000, 20000, 40000, 100000, 200000, 400000];
  const total = candidates.find((m) => m / metersPerPixel >= 150) ?? candidates[candidates.length - 1];
  const width = Math.round(total / metersPerPixel);
  const km = total >= 1000;
  const fmt = (m: number) => (km ? `${+(m / 1000).toFixed(1)}` : `${m}`);
  const unit = km ? "km" : "m";
  const marks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <div className="pointer-events-none select-none text-zinc-200" style={{ width }} aria-label={`Mõõtkava: ${fmt(total)} ${unit}`} role="img">
      <div className="relative mb-[7px] h-[13px] text-[12px] leading-none">
        {[0, 0.25, 0.5].map((f) => (
          <span key={f} className="absolute -translate-x-1/2" style={{ left: f * width }}>
            {fmt(total * f)}
          </span>
        ))}
        <span className="absolute right-0 translate-x-[30%] whitespace-nowrap">
          {fmt(total)} {unit}
        </span>
      </div>
      <div className="relative h-[8px] border-b border-zinc-300/90">
        {marks.map((f) => (
          <span key={f} className="absolute bottom-0 w-px bg-zinc-300/90" style={{ left: f * width - (f === 1 ? 1 : 0), height: f === 0 || f === 1 ? 8 : 6 }} />
        ))}
      </div>
    </div>
  );
}

// ── Region details (opens on click) ──────────────────────────────
function Change({ value, invert = false }: { value: number; invert?: boolean }) {
  const up = value >= 0;
  const good = invert ? !up : up;
  return (
    <span className={`inline-flex items-center gap-1 ${good ? "text-[#4ade80]" : "text-[#ff5c5c]"}`}>
      <span aria-hidden className="text-[0.75em]">{up ? "▲" : "▼"}</span>
      {fmtPct(value)}
    </span>
  );
}

export function RegionDetails({ region, onClose, onZoom }: { region: RegionStats; onClose: () => void; onZoom: () => void }) {
  const tone = TONE_STYLE[marketTone(region)];
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), [region.id]);
  const rows: [string, ReactNode][] = [
    ["Tehingud (12 kuud)", <>{fmtInt(region.transactions)} <Change value={region.transactionsChange} /></>],
    ["Pakkumised", <>{fmtInt(region.listings)} <Change value={region.listingsChange} /></>],
    ["Üüritootlus", `${region.rentalYield.toFixed(1)}%`],
    ["Ostjaid pakkumise kohta", `${region.demandRatio.toFixed(2)}x`],
  ];
  return (
    <section
      role="dialog"
      aria-label={`${region.name}: piirkonna andmed`}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="hud-panel pointer-events-auto w-[min(300px,calc(100vw-24px))] rounded-md p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold leading-tight text-white">{region.name}</h2>
          <p className="mt-0.5 text-[12px] text-zinc-400">{region.countyLabel}</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          aria-label="Sulge"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded text-zinc-400 outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-[#f5b800]/70"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 flex items-baseline gap-3">
        <span className="text-[22px] font-semibold tracking-tight text-white">{fmtPrice(region.price)}</span>
        <span className="text-[13px]"><Change value={region.priceChange} /></span>
      </div>
      <div className="mt-1 flex items-center gap-2 text-[12px] text-zinc-300">
        <span className="h-2 w-2 rounded-full" style={{ background: tone.dot, boxShadow: `0 0 6px ${tone.dot}` }} />
        {tone.label}
      </div>
      <dl className="mt-3 divide-y divide-white/[0.06] border-y border-white/[0.06] text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-3 py-2">
            <dt className="text-zinc-400">{k}</dt>
            <dd className="flex items-center gap-2 font-medium text-zinc-100">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">{SAMPLE_DATA_LABEL}</span>
        <button
          type="button"
          onClick={onZoom}
          className="rounded border border-[#d9a514] bg-[#f5b800]/[0.09] px-3 py-1.5 text-[13px] text-[#f5c02e] outline-none hover:bg-[#f5b800]/[0.16] focus-visible:ring-2 focus-visible:ring-[#f5b800]/70"
        >
          Suumi piirkonda
        </button>
      </div>
    </section>
  );
}
