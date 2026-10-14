"use client";

import EstoniaMaplibreMap from "./EstoniaMaplibreMap";

export default function MapLab() {
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#04080f] text-white">
      <EstoniaMaplibreMap />
    </div>
  );
}
