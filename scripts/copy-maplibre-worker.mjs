// MapLibre loads its web worker from a file next to its own module. Turbopack does not emit that file,
// so we serve a copy from public/ and point MapLibre at it with setWorkerUrl() (see EstoniaMaplibreMap).
// Runs automatically before `dev` and `build`.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve("maplibre-gl/package.json"));
const outDir = join(root, "public", "maplibre");

mkdirSync(outDir, { recursive: true });
copyFileSync(join(pkgDir, "dist", "maplibre-gl-worker.mjs"), join(outDir, "maplibre-gl-worker.mjs"));
console.log("maplibre worker copied to public/maplibre/");
