# Hinnaparing.ee: map prototype (hand-off package)

> **Confidential.** This package is shared only for the job it was sent for. Please do not publish it, reuse it
> in other projects, or pass it on. Please do not upload it to public repositories or public AI tools.

An interactive, dark "glow" map of Estonia with county price levels, drill-down from county seats to towns and
Tallinn districts, search, a ranking list and a city panel. It is a prototype of an upgrade for
https://hinnaparing.ee (an Estonian property-price site). The live site itself is not part of this package.

## Run it

Requires Node.js 20+.

```bash
npm install
npm run dev        # http://localhost:3000  (redirects to /map-lab)
npm run build      # production build check
npm run typecheck
```

No environment variables, API keys, accounts or external services are needed. The only network access is Google
Fonts (Inter) while building.

## What is in here

```
app/map-lab/page.tsx            route (noindex)
components/map-lab/
  MapLab.tsx                    page shell: search, type tabs, legend, ranking list, view modes
  GlowMap.tsx                   the map itself (SVG, d3-zoom, chips, scale bar, fullscreen)
  LabCityPanel.tsx              right-hand city panel
  PlaceSearch.tsx               combobox search
  labData.ts                    places, prices, colours, formatting helpers
  growthData.ts                 county price-change numbers (public Land Board statistics)
lib/estoniaGeo.ts               GENERATED map geometry (pre-projected SVG paths)
lib/estoniaData.ts              PLACEHOLDER price data (see below)
scripts/build-estonia-geo.mjs   regenerates lib/estoniaGeo.ts from open geodata
```

Keep these paths and the `@/` import alias as they are: the files get merged back into the real project, so a
change that stays inside `components/map-lab/` is easy to take over.

### MapLibre map (what `/map-lab` renders now)

```
components/map-lab/
  EstoniaMaplibreMap.tsx        the map: camera, view switching, region chips, collision layout
  mapStyle.ts                   MapLibre style + per-view paint rules (Piirkonnad, Tehingud, Pakkumised, Heatmap)
  MapHud.tsx                    metric list, view tabs, legends, search, map controls, scale bar, region card
  sampleData.ts                 SAMPLE DATA (näidisandmed): region numbers + invented village-level values
public/geo/                     GENERATED static geodata, loaded at runtime (≈ 475 kB gzipped in total)
scripts/build-maplibre-geo.mjs  regenerates public/geo from geoBoundaries (ADM1 counties, ADM3 villages) + Natural Earth
scripts/copy-maplibre-worker.mjs copies MapLibre's worker to public/maplibre (runs before dev and build)
```

- All four views from the mockups are built. The active view is kept in the URL hash (`#tehingud`,
  `#heatmap`, `#piirkonnad/tootlus`, ...) so a view can be linked.
- The basemap is drawn from the static files (no tile server, no API key, no font server).
- The fine mesh is the real village boundaries (4 710 villages). The village-level prices and counts in the
  Heatmap, Tehingud and Pakkumised views are invented in `sampleData.ts`, and the UI labels them "Näidisandmed".
- The MapLibre map no longer imports `lib/estoniaGeoJSON.ts` (~500 kB). Only the older SVG `GlowMap.tsx` uses it.

## About the data

- `lib/estoniaData.ts` is **placeholder data**. City names, coordinates and populations are real, but every price
  was deliberately varied and rounded. Numbers on screen are for layout and colour work only.
- `components/map-lab/growthData.ts` holds year-over-year apartment price change per county, taken from public
  Maa- ja Ruumiamet (Estonian Land Board) statistics.
- Map geometry: county and municipal boundaries © OpenStreetMap contributors (ODbL) via geoBoundaries;
  neighbouring countries and lakes from Natural Earth (public domain). The attribution line is shown under the map
  and should stay.
- The interface text is Estonian and should stay Estonian.

## How the map works (short)

- The map is one SVG in a Web-Mercator projection (viewBox 1000 x 714). Geometry is pre-projected by
  `scripts/build-estonia-geo.mjs`.
- Pan and zoom use `d3-zoom`. While a gesture runs, the existing drawing is only moved and scaled with a CSS
  transform on the GPU; roughly 160 ms after the gesture stops, the vectors are redrawn crisply for the new view.
  Please keep that two-phase approach: redrawing the SVG every frame was far too slow.
- The mouse wheel only zooms with Ctrl/Cmd held, so the page can still scroll. One-finger touch only pans once the
  map is zoomed in.
- Place labels ("chips") are real buttons placed on top of the SVG, with simple collision avoidance. More places
  appear as you zoom in.
- Colours are used for meaning (price level, or price change in the "Hinnamuutus" view), so please keep the
  legends truthful when changing styles.

## The map views

The design mockups show four map views. This is where each one stands in the package:

| View | Status |
| --- | --- |
| Piirkonnad (regions) | built: counties tinted by price level, county-seat chips, drill-down to towns and districts |
| Heatmap | built, called "Soojuskaart" in the UI |
| Tehingud (transactions) | **not built yet** |
| Pakkumised (listings) | **not built yet** |

There is also an extra view, "Hinnamuutus" (county apartment price change: red = falling, green = normal growth,
gold = fast growth), which is already built.

There is no real transaction or listing data in this package. If Tehingud and Pakkumised are part of the job, build
them on clearly marked sample data that lives in its own file (for example `components/map-lab/sampleData.ts`), so
it can be swapped for real data later. Sample points must never be able to pass for real transactions or real
listings: label them "näidisandmed" (sample data) in the UI.

## What we would like help with

The exact scope is agreed in the offer. The areas of interest are:

1. Smooth pan, zoom and pinch on real phones (iPhone Safari, mid-range Android) and on a typical laptop.
2. Visual polish that fits the dark UI: markers, chips, typography, spacing, hover and focus states.
3. Performance review: first paint, redraw cost after zooming, bundle size.
4. Accessibility basics: keyboard use and screen-reader labels.
5. The Tehingud and Pakkumised views described above, with sample data, if they are included in the offer.

Please do not add a backend, tracking or analytics, or heavy new dependencies without asking first.
