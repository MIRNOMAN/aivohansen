import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    // Geodata and the MapLibre worker are requested with a ?v= version query, so they can be cached hard.
    return [
      {
        source: "/:dir(geo|maplibre)/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default nextConfig;
