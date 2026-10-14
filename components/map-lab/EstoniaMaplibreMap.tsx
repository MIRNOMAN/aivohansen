"use client";

// Estonia property map (MapLibre GL). Four views: Piirkonnad, Tehingud, Pakkumised, Heatmap.
// - Geometry is static files in public/geo (built by scripts/build-maplibre-geo.mjs); no tile server.
// - Numbers come from ./sampleData (sample data, labelled "Näidisandmed" in the UI).
// - Region chips are HTML buttons on top of the canvas. While the map moves they are only translated
//   (one style write each per frame); collision checks run once the camera settles.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import {
  ESTONIA_BOUNDS,
  GEO_URL,
  MAX_BOUNDS,
  buildStyle,
  leaderId,
  mix,
  modePaint,
  priceColor,
  regionColor,
  type MapMetric,
  type MapMode,
} from "./mapStyle";
import {
  Legend,
  MapControls,
  MetricPanel,
  ModeTabs,
  PriceBarsIcon,
  RegionDetails,
  ScaleBar,
  SearchBox,
  type LayerToggle,
  type SearchItem,
} from "./MapHud";
import {
  REGIONS,
  SAMPLE_DATA_LABEL,
  TONE_STYLE,
  buildVillageSamples,
  fmtInt,
  fmtPct,
  fmtPrice,
  marketTone,
  regionById,
  regionForCounty,
  type RegionStats,
} from "./sampleData";

maplibregl.setWorkerUrl(`/maplibre/maplibre-gl-worker.mjs?v=${maplibregl.getVersion()}`);

// ── View <-> metric wiring ───────────────────────────────────────
const METRIC_MODE: Record<MapMetric, MapMode> = {
  hinnad: "piirkonnad",
  tehingud: "tehingud",
  pakkumised: "pakkumised",
  muutus: "piirkonnad",
  tootlus: "piirkonnad",
  noudlus: "piirkonnad",
};

type View = { mode: MapMode; metric: MapMetric };
const DEFAULT_VIEW: View = { mode: "piirkonnad", metric: "hinnad" };

/** Metric that goes with a view: Tehingud/Pakkumised/Heatmap have their own; Piirkonnad keeps a regional one. */
function metricForMode(mode: MapMode, current: MapMetric): MapMetric {
  if (mode === "tehingud" || mode === "pakkumised") return mode;
  if (mode === "heatmap") return "hinnad";
  return METRIC_MODE[current] === "piirkonnad" ? current : "hinnad";
}
const viewHash = (v: View) => (v.mode === "piirkonnad" && v.metric !== "hinnad" ? `#${v.mode}/${v.metric}` : `#${v.mode}`);
function viewFromHash(hash: string): View | null {
  const [m, met] = hash.replace(/^#/, "").split("/");
  if (m !== "piirkonnad" && m !== "tehingud" && m !== "pakkumised" && m !== "heatmap") return null;
  const wanted = met && met in METRIC_MODE ? (met as MapMetric) : "hinnad";
  return { mode: m, metric: metricForMode(m, wanted) };
}

const GEO_LABELS: { id: string; text: string; lng: number; lat: number; kind: "water" | "country" | "home" }[] = [
  { id: "soome", text: "Soome laht", lng: 24.05, lat: 59.78, kind: "water" },
  { id: "liivi", text: "Liivi laht", lng: 23.85, lat: 57.74, kind: "water" },
  { id: "peipsi", text: "Peipsi järv", lng: 27.52, lat: 58.72, kind: "water" },
  { id: "lati", text: "LÄTI", lng: 25.55, lat: 57.36, kind: "country" },
  { id: "venemaa", text: "VENEMAA", lng: 29.05, lat: 58.3, kind: "country" },
  { id: "eesti", text: "ESTONIA", lng: 25.72, lat: 58.67, kind: "home" },
];

type LayerKey = "mesh" | "borders" | "basemap" | "labels" | "chips";
const LAYER_LABELS: Record<LayerKey, string> = {
  chips: "Piirkondade sildid",
  mesh: "Külade piirid",
  borders: "Maakonnapiirid",
  labels: "Kohanimed",
  basemap: "Teed ja naaberriigid",
};

interface Chip {
  value: string;
  change?: number;
  dot: string;
  glow: string;
  aria: string;
}

function chipFor(r: RegionStats, mode: MapMode, metric: MapMetric): Chip {
  const toneLabel = TONE_STYLE[marketTone(r)].label;
  if (mode === "tehingud") {
    return {
      value: `${fmtInt(r.transactions)} tehingut`,
      change: r.transactionsChange,
      dot: "#ffe9a6",
      glow: "rgba(255,196,40,0.75)",
      aria: `${r.name}: ${fmtInt(r.transactions)} tehingut, muutus ${fmtPct(r.transactionsChange)}`,
    };
  }
  if (mode === "pakkumised") {
    return {
      value: `${fmtInt(r.listings)} pakkumist`,
      change: r.listingsChange,
      dot: "#ffe39a",
      glow: "rgba(255,188,30,0.75)",
      aria: `${r.name}: ${fmtInt(r.listings)} pakkumist, muutus ${fmtPct(r.listingsChange)}`,
    };
  }
  if (mode === "heatmap") {
    const c = priceColor(r.price);
    return { value: fmtPrice(r.price), dot: mix(c, "#ffffff", 0.62), glow: `${c}cc`, aria: `${r.name}: ${fmtPrice(r.price)}` };
  }
  const c = regionColor(r, metric).dot;
  const glow = `${c}b3`;
  if (metric === "muutus") return { value: fmtPct(r.priceChange), dot: c, glow, aria: `${r.name}: hinnamuutus ${fmtPct(r.priceChange)}, ${toneLabel}` };
  if (metric === "tootlus") return { value: `${r.rentalYield.toFixed(1)}%`, dot: c, glow, aria: `${r.name}: üüritootlus ${r.rentalYield.toFixed(1)}%` };
  if (metric === "noudlus") return { value: `${r.demandRatio.toFixed(2)}x`, dot: c, glow, aria: `${r.name}: ${r.demandRatio.toFixed(2)} ostjat pakkumise kohta` };
  return {
    value: fmtPrice(r.price),
    change: r.priceChange,
    dot: c,
    glow,
    aria: `${r.name}: ${fmtPrice(r.price)}, muutus ${fmtPct(r.priceChange)}, ${toneLabel}`,
  };
}

function chipRank(r: RegionStats, mode: MapMode): number {
  if (mode === "tehingud") return r.transactions;
  if (mode === "pakkumised") return r.listings;
  return r.price;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function fitPadding(el: HTMLElement) {
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (w < 640) return { top: 128, bottom: 190, left: 12, right: 12 };
  return {
    top: Math.round(h * 0.07),
    bottom: Math.round(h * 0.07),
    left: Math.round(w * 0.035),
    right: Math.round(w * 0.09),
  };
}

const metersPerPixel = (map: maplibregl.Map) =>
  (40075016.686 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom());

// ── Component ────────────────────────────────────────────────────
export default function EstoniaMaplibreMap() {
  const rootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const hudRefs = useRef<(HTMLElement | null)[]>([]);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pinEls = useRef(new Map<string, HTMLDivElement>());
  const labelEls = useRef(new Map<string, HTMLDivElement>());
  const searchPinEl = useRef<HTMLDivElement | null>(null);
  const villageNames = useRef<{ name: string; folded: string; county: string; lng: number; lat: number }[]>([]);

  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>(DEFAULT_VIEW);
  const { mode, metric } = view;
  const [metricsOpen, setMetricsOpen] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchPin, setSearchPin] = useState<{ name: string; lng: number; lat: number } | null>(null);
  const [zoom, setZoom] = useState(0);
  const [mpp, setMpp] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    chips: true,
    mesh: true,
    borders: true,
    labels: true,
    basemap: true,
  });

  const selected = selectedId ? regionById(selectedId) ?? null : null;

  // ── Overlay positioning ────────────────────────────────────────
  const positionOverlay = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const place = (el: HTMLElement | null | undefined, lng: number, lat: number) => {
      if (!el) return;
      const p = map.project([lng, lat]);
      el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
    };
    for (const r of REGIONS) place(pinEls.current.get(r.id), r.lng, r.lat);
    for (const l of GEO_LABELS) place(labelEls.current.get(l.id), l.lng, l.lat);
    if (searchPin) place(searchPinEl.current, searchPin.lng, searchPin.lat);
  }, [searchPin]);

  // Collision pass: higher-ranked chips win; losers keep their dot, hide the card. Towns wait for minZoom.
  const layoutChips = useCallback(() => {
    const map = mapRef.current;
    const overlay = overlayRef.current;
    if (!map || !overlay) return;
    const z = map.getZoom();
    const W = overlay.clientWidth;
    const H = overlay.clientHeight;
    const oBox = overlay.getBoundingClientRect();
    const taken: { x0: number; y0: number; x1: number; y1: number }[] = [];
    for (const el of hudRefs.current) {
      if (!el || el.offsetParent === null) continue;
      const b = el.getBoundingClientRect();
      taken.push({ x0: b.left - oBox.left, y0: b.top - oBox.top, x1: b.right - oBox.left, y1: b.bottom - oBox.top });
    }
    const hit = (a: (typeof taken)[number]) => taken.some((b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0);

    const order = [...REGIONS].sort((a, b) => {
      if (a.id === selectedId) return -1;
      if (b.id === selectedId) return 1;
      if (a.main !== b.main) return a.main ? -1 : 1;
      return chipRank(b, mode) - chipRank(a, mode);
    });
    // Pass 1: which pins are shown at this zoom; every visible dot is reserved before any card is placed.
    const shown: { r: RegionStats; card: HTMLElement; x: number; y: number }[] = [];
    for (const r of order) {
      const el = pinEls.current.get(r.id);
      if (!el) continue;
      const visible = r.main || z >= (r.minZoom ?? 0);
      el.hidden = !visible;
      const card = el.querySelector<HTMLElement>("[data-card]");
      if (!visible || !card) continue;
      const p = map.project([r.lng, r.lat]);
      shown.push({ r, card, x: p.x, y: p.y });
      taken.push({ x0: p.x - 10, y0: p.y - 10, x1: p.x + 10, y1: p.y + 10 });
    }
    // Pass 2: the card goes right of its dot, else left, else it is hidden (the dot stays).
    const inView = (a: (typeof taken)[number]) => a.x0 >= 0 && a.x1 <= W && a.y0 >= 0 && a.y1 <= H;
    for (const { r, card, x, y } of shown) {
      const w = card.offsetWidth;
      const h = card.offsetHeight;
      const right = { x0: x + 14, y0: y - h / 2 - 3, x1: x + 20 + w + 3, y1: y + h / 2 + 3 };
      const left = { x0: x - 20 - w - 3, y0: right.y0, x1: x - 14, y1: right.y1 };
      const fits = (a: typeof right) => inView(a) && (r.id === selectedId || !hit(a));
      const box = fits(right) ? right : fits(left) ? left : null;
      card.style.visibility = box ? "" : "hidden";
      card.style.transform = box === left ? "translateX(calc(-100% - 40px))" : "";
      card.setAttribute("aria-hidden", box ? "false" : "true");
      if (box) taken.push(box);
    }
  }, [mode, selectedId]);

  // ── Map setup (once) ───────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: buildStyle(),
        bounds: ESTONIA_BOUNDS,
        fitBoundsOptions: { padding: fitPadding(container) },
        maxBounds: MAX_BOUNDS,
        minZoom: 4.5,
        maxZoom: 14,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        attributionControl: false,
        renderWorldCopies: false,
        fadeDuration: 0,
      });
    } catch {
      setFailed(true);
      return;
    }
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();

    const sync = () => {
      setZoom(map.getZoom());
      setMpp(metersPerPixel(map));
    };
    sync();

    let hoverId: number | string | null = null;
    const setHover = (id: number | string | null) => {
      if (hoverId !== null) map.setFeatureState({ source: "counties", id: hoverId }, { hover: false });
      hoverId = id;
      if (hoverId !== null) map.setFeatureState({ source: "counties", id: hoverId }, { hover: true });
    };
    map.on("mousemove", "ee-land", (e) => {
      map.getCanvas().style.cursor = "pointer";
      const id = e.features?.[0]?.id;
      if (id !== undefined && id !== hoverId) setHover(id);
    });
    map.on("mouseleave", "ee-land", () => {
      map.getCanvas().style.cursor = "";
      setHover(null);
    });
    map.on("click", (e) => {
      const f = map.queryRenderedFeatures(e.point, { layers: ["ee-land"] })[0];
      const region = f ? regionForCounty(String(f.properties?.name)) : undefined;
      setSelectedId(region?.id ?? null);
    });
    map.on("zoomend", sync);
    map.on("moveend", sync);
    map.on("error", (e) => console.warn("[map]", e.error?.message ?? e));

    map.on("load", async () => {
      setReady(true);
      try {
        const res = await fetch(GEO_URL.villages);
        const data = await res.json();
        const samples = buildVillageSamples(data);
        villageNames.current = samples.map((v) => ({ name: v.name, folded: fold(v.name), county: v.county, lng: v.lng, lat: v.lat }));
        const source = map.getSource("villages") as maplibregl.GeoJSONSource | undefined;
        source?.setData({
          type: "FeatureCollection",
          features: samples.map((v) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: [v.lng, v.lat] },
            properties: { p: v.price, t: v.transactions, l: v.listings },
          })),
        });
      } catch (err) {
        console.warn("[map] village data unavailable", err);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  // Keep the overlay glued to the map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let frame = 0;
    const onMove = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        positionOverlay();
      });
    };
    const onSettle = () => {
      positionOverlay();
      layoutChips();
    };
    map.on("move", onMove);
    map.on("moveend", onSettle);
    map.on("resize", onSettle);
    onSettle();
    return () => {
      cancelAnimationFrame(frame);
      map.off("move", onMove);
      map.off("moveend", onSettle);
      map.off("resize", onSettle);
    };
  }, [ready, positionOverlay, layoutChips]);

  // Re-run collisions after any render that can change chip sizes or HUD size.
  useEffect(() => {
    if (!ready) return;
    const id = requestAnimationFrame(() => {
      positionOverlay();
      layoutChips();
    });
    return () => cancelAnimationFrame(id);
  }, [ready, mode, metric, selectedId, layers, metricsOpen, zoom, positionOverlay, layoutChips]);

  // ── View / metric styling ──────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const mp = modePaint(mode, metric);
    for (const [id, on] of Object.entries(mp.visible)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    type PaintProp = Parameters<maplibregl.Map["setPaintProperty"]>[1];
    for (const [layer, prop, value] of mp.paint) map.setPaintProperty(layer, prop as PaintProp, value);
    for (const [layer, filter] of mp.filter) map.setFilter(layer, filter);
  }, [ready, mode, metric]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const vis = (id: string, on: boolean) => map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    vis("ee-mesh", layers.mesh);
    vis("ee-county-line", layers.borders);
    vis("ee-county-glow", layers.borders);
    vis("ctx-roads", layers.basemap);
  }, [ready, layers]);

  // Selected county outline.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const features = map.querySourceFeatures("counties");
    const ids = new Set(features.map((f) => f.id));
    for (const id of ids) {
      if (id === undefined) continue;
      const name = features.find((f) => f.id === id)?.properties?.name;
      map.setFeatureState({ source: "counties", id }, { selected: !!selected && selected.county === name && selected.main });
    }
  }, [ready, selected]);

  // ── View in the URL hash (#tehingud, #piirkonnad/tootlus, …) so a view can be linked ──
  useEffect(() => {
    const readHash = () => setView((cur) => viewFromHash(window.location.hash) ?? cur);
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  const showView = useCallback((next: View) => {
    setView(next);
    const hash = viewHash(next);
    if (window.location.hash !== hash) history.replaceState(null, "", hash);
  }, []);

  // Phones start with the metric list folded so the map stays visible.
  useEffect(() => {
    if (window.matchMedia("(max-width: 639px)").matches) setMetricsOpen(false);
  }, []);

  // ── Fullscreen ─────────────────────────────────────────────────
  useEffect(() => {
    setCanFullscreen(typeof document !== "undefined" && !!document.fullscreenEnabled);
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen().catch(() => undefined);
  }, []);

  // ── Actions ────────────────────────────────────────────────────
  const changeMetric = useCallback(
    (m: MapMetric) => {
      showView({ metric: m, mode: m === "hinnad" && mode === "heatmap" ? "heatmap" : METRIC_MODE[m] });
      if (window.matchMedia("(max-width: 639px)").matches) setMetricsOpen(false);
    },
    [mode, showView],
  );
  const changeMode = useCallback((m: MapMode) => showView({ mode: m, metric: metricForMode(m, metric) }), [metric, showView]);

  const resetView = useCallback(() => {
    const map = mapRef.current;
    const el = containerRef.current;
    if (!map || !el) return;
    setSelectedId(null);
    setSearchPin(null);
    map.fitBounds(ESTONIA_BOUNDS, { padding: fitPadding(el), duration: 700 });
  }, []);

  const flyToRegion = useCallback((r: RegionStats, zoomTo = 9) => {
    mapRef.current?.flyTo({ center: [r.lng, r.lat], zoom: Math.max(mapRef.current.getZoom(), zoomTo), speed: 1.4 });
  }, []);

  const getResults = useCallback(
    (q: string): SearchItem[] => {
      const f = fold(q);
      const regions = REGIONS.filter((r) => fold(r.name).includes(f) || fold(r.countyLabel).includes(f)).map<SearchItem>((r) => ({
        key: `r-${r.id}`,
        label: r.name,
        sub: r.countyLabel,
        value: fmtPrice(r.price),
        onSelect: () => {
          setSearchPin(null);
          setSelectedId(r.id);
          flyToRegion(r, 8.6);
        },
      }));
      const villages = villageNames.current
        .filter((v) => v.folded.includes(f))
        .sort((a, b) => Number(!a.folded.startsWith(f)) - Number(!b.folded.startsWith(f)) || a.name.localeCompare(b.name, "et"))
        .slice(0, Math.max(0, 8 - regions.length))
        .map<SearchItem>((v) => ({
          key: `v-${v.name}-${v.lng}`,
          label: v.name,
          sub: `${v.county} maakond`,
          onSelect: () => {
            setSelectedId(null);
            setSearchPin({ name: v.name, lng: v.lng, lat: v.lat });
            mapRef.current?.flyTo({ center: [v.lng, v.lat], zoom: 11.5, speed: 1.4 });
          },
        }));
      return [...regions, ...villages];
    },
    [flyToRegion],
  );

  const layerToggles: LayerToggle[] = (Object.keys(LAYER_LABELS) as LayerKey[]).map((id) => ({ id, label: LAYER_LABELS[id], on: layers[id] }));
  const leader = leaderId(mode, metric);
  const chips = useMemo(() => new Map(REGIONS.map((r) => [r.id, chipFor(r, mode, metric)])), [mode, metric]);
  const setHud = (i: number) => (el: HTMLElement | null) => {
    hudRefs.current[i] = el;
  };

  return (
    <div ref={rootRef} className="relative h-full w-full overflow-hidden bg-[#060d17] font-sans text-white">
      {/* maplibre-gl.css sets position:relative on the container, so it fills an absolute wrapper. */}
      <div className="absolute inset-0">
        <div
          ref={containerRef}
          className="h-full w-full"
          role="region"
          aria-label="Eesti kinnisvarahindade kaart"
          aria-busy={!ready}
        />
      </div>

      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-[14px] text-zinc-300">
          Kaarti ei saa kuvada: brauser ei toeta WebGL-i.
        </div>
      )}

      {/* HUD comes first in the DOM so keyboard users reach search and controls before the chips. */}
      {/* ── HUD ─────────────────────────────────────────────────────── */}
      <div className="pointer-events-none absolute inset-0 z-10 [&_*]:[-webkit-tap-highlight-color:transparent]">
        <div ref={setHud(0)} className="absolute left-3 top-[70px] sm:left-[28px] sm:top-[22px]">
          <MetricPanel metric={metric} onChange={changeMetric} expanded={metricsOpen} onToggle={() => setMetricsOpen((v) => !v)} />
        </div>

        <div ref={setHud(1)} className="absolute left-3 right-3 top-3 sm:left-auto sm:right-[28px] sm:top-[23px] sm:w-[min(510px,calc(100vw-360px))]">
          <SearchBox getResults={getResults} />
        </div>

        <div ref={setHud(2)} className="absolute right-3 top-[70px] sm:right-[28px] sm:top-[101px]">
          <MapControls
            onZoomIn={() => mapRef.current?.zoomIn({ duration: 250 })}
            onZoomOut={() => mapRef.current?.zoomOut({ duration: 250 })}
            onReset={resetView}
            layers={layerToggles}
            onToggleLayer={(id) => setLayers((l) => ({ ...l, [id]: !l[id as LayerKey] }))}
            fullscreen={fullscreen}
            canFullscreen={canFullscreen}
            onToggleFullscreen={toggleFullscreen}
          />
        </div>

        <div className="absolute bottom-3 left-3 right-3 flex flex-col items-start gap-3 sm:bottom-[25px] sm:left-[28px] sm:right-auto sm:gap-[22px]">
          <div ref={setHud(3)} className="max-sm:w-full">
            <Legend mode={mode} metric={metric} />
          </div>
          <div ref={setHud(4)} className="w-full sm:w-auto">
            <ModeTabs mode={mode} onChange={changeMode} />
          </div>
        </div>

        {selected && (
          <div ref={setHud(5)} className="absolute bottom-[148px] right-3 sm:bottom-[96px] sm:right-[28px]">
            <RegionDetails
              region={selected}
              onClose={() => setSelectedId(null)}
              onZoom={() => flyToRegion(selected, 9.2)}
            />
          </div>
        )}

        <div ref={setHud(6)} className="absolute bottom-[20px] right-[34px] hidden flex-col items-end gap-[6px] sm:flex">
          {mpp > 0 && <ScaleBar metersPerPixel={mpp} />}
        </div>
        <p className="absolute bottom-[3px] right-3 text-[10px] leading-tight text-zinc-500 max-sm:hidden sm:right-[28px]">
          {SAMPLE_DATA_LABEL} · Piirid © OpenStreetMap (ODbL), geoBoundaries · Natural Earth
        </p>
      </div>
      {/* ── Map overlay: geo labels, region chips, search pin ───────── */}
      <div
        ref={overlayRef}
        className={`pointer-events-none absolute inset-0 z-[1] overflow-hidden transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`}
      >
        {layers.labels &&
          GEO_LABELS.map((l) => (
            <div
              key={l.id}
              ref={(el) => {
                if (el) labelEls.current.set(l.id, el);
                else labelEls.current.delete(l.id);
              }}
              aria-hidden
              className="absolute left-0 top-0 will-change-transform"
            >
              <span
                className={`block -translate-x-1/2 -translate-y-1/2 whitespace-nowrap ${
                  l.kind === "water"
                    ? "text-[19px] italic tracking-[0.04em] text-[#7f93ad]/75"
                    : l.kind === "country"
                      ? "text-[22px] font-medium tracking-[0.06em] text-[#8796ab]/70"
                      : "text-[25px] font-medium tracking-[0.08em] text-[#9aa9bd]/60"
                } ${l.kind === "home" ? "max-sm:hidden" : "max-sm:text-[14px]"}`}
              >
                {l.text}
              </span>
            </div>
          ))}

        {layers.chips &&
          REGIONS.map((r) => {
            const c = chips.get(r.id)!;
            const isSelected = r.id === selectedId;
            const big = mode === "tehingud" || mode === "pakkumised";
            return (
              <div
                key={r.id}
                ref={(el) => {
                  if (el) pinEls.current.set(r.id, el);
                  else pinEls.current.delete(r.id);
                }}
                className="absolute left-0 top-0 will-change-transform"
                style={{ zIndex: isSelected ? 3 : r.main ? 2 : 1 }}
              >
                {leader === r.id && (
                  <PriceBarsIcon className="pointer-events-none absolute -left-[26px] -top-[44px] h-[34px] w-[34px] text-[#f5b800] drop-shadow-[0_0_8px_rgba(245,184,0,0.85)]" />
                )}
                <button
                  type="button"
                  aria-label={c.aria}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(isSelected ? null : r.id)}
                  className="group pointer-events-auto absolute left-0 top-0 block -translate-y-1/2 text-left outline-none"
                >
                  <span
                    aria-hidden
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform group-hover:scale-110 ${
                      big ? "h-[16px] w-[16px]" : "h-[15px] w-[15px]"
                    }`}
                    style={{ left: 0, background: c.dot, boxShadow: `0 0 10px 3px ${c.glow}, 0 0 2px ${c.dot}` }}
                  />
                  <span
                    data-card
                    className={`ml-[20px] block whitespace-nowrap rounded-[6px] border px-[11px] py-[8px] shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-colors sm:px-[13px] sm:py-[9px] ${
                      isSelected
                        ? "border-[#d9a514] bg-[#0a0f18]/95"
                        : "border-white/[0.11] bg-[#0a0f18]/[0.88] group-hover:border-white/30"
                    } group-focus-visible:ring-2 group-focus-visible:ring-[#f5b800]/80`}
                  >
                    <span className="block text-[12px] leading-[1.25] text-zinc-100 sm:text-[14px]">{r.name}</span>
                    <span
                      className={`block text-[15px] font-medium leading-[1.3] tracking-[-0.01em] sm:text-[18.5px] ${
                        isSelected ? "text-[#f5c02e]" : "text-white"
                      }`}
                    >
                      {c.value}
                    </span>
                    {c.change !== undefined && (
                      <span
                        className={`mt-[3px] flex items-center gap-[6px] text-[12px] leading-none sm:text-[14px] ${
                          c.change >= 0 ? "text-[#4ade80]" : "text-[#ff4f4f]"
                        }`}
                      >
                        <span aria-hidden className="text-[0.72em]">{c.change >= 0 ? "▲" : "▼"}</span>
                        {fmtPct(c.change)}
                      </span>
                    )}
                  </span>
                </button>
              </div>
            );
          })}

        {searchPin && (
          <div ref={searchPinEl} className="absolute left-0 top-0 z-[4] will-change-transform" role="status">
            <span className="absolute h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#f5b800] bg-[#f5b800]/20 shadow-[0_0_14px_rgba(245,184,0,0.7)]" />
            <span className="absolute left-[16px] -translate-y-1/2 whitespace-nowrap rounded-[5px] border border-white/[0.12] bg-[#0a0f18]/90 px-2.5 py-1 text-[13px] text-zinc-100">
              {searchPin.name}
            </span>
          </div>
        )}
      </div>

    </div>
  );
}
