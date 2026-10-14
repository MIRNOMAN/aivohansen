import type { Metadata } from "next";
import MapLab from "@/components/map-lab/MapLab";

// Internal prototype: not linked from anywhere, kept out of search results and the sitemap.
export const metadata: Metadata = {
  title: "Kaardi prototüüp | Hinnaparing.ee",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <MapLab />;
}
