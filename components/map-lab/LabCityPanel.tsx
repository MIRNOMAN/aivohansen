"use client";

import Link from "next/link";
import type { PropertyType } from "@/lib/estoniaData";
import { GROWTH_COLOR, GROWTH_LABEL, GROWTH_PERIOD_LABEL, GROWTH_SOURCE, countyOfRegion, fmtPct, growthOfRegion } from "./growthData";
import { TYPICAL_2ROOM_M2, UNIT, colorFor, fmtInt, fmtPrice, grossYieldPct, levelFor, national, priceOf, rankOf, subtitleOf, type Place } from "./labData";

const TYPE_LABEL: Record<PropertyType, string> = {
  apartment: "Korterid",
  house: "Majad",
  rent: "Üür (2-toaline)",
  land: "Krundid",
};

export default function LabCityPanel({
  place,
  type,
  onTypeChange,
}: {
  place: Place;
  type: PropertyType;
  onTypeChange: (t: PropertyType) => void;
}) {
  const city = place.city;
  const price = priceOf(city, type);
  const color = colorFor(price, type);
  const rank = place.kind === "seat" ? rankOf(city, type) : null; // ranking only makes sense among the 16 seats
  const nat = national(type);
  const vsNat = price > 0 ? Math.round((price / nat.avgNational - 1) * 100) : null;
  const yieldPct = grossYieldPct(city);
  // Price change is only known per county, so it is shown for places where the county is the natural reference.
  const growth = place.kind === "seat" || place.kind === "town" ? growthOfRegion(city.region) : null;

  const rows: { type: PropertyType; value: string; sub?: string }[] = [
    { type: "apartment", value: fmtPrice(city.apartmentPricePerM2, "apartment") },
    {
      type: "house",
      value: fmtPrice(city.housePricePerM2, "house"),
      sub: `eramu ${fmtInt(city.houseByType.detached)} · paarismaja ${fmtInt(city.houseByType.semi)} · ridaelamu ${fmtInt(city.houseByType.townhouse)}`,
    },
    { type: "land", value: fmtPrice(city.landPricePerM2 ?? 0, "land") },
    { type: "rent", value: fmtPrice(city.rentPerMonth, "rent") },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#07101f]">
      {/* Header, tinted by the selected price level */}
      <div suppressHydrationWarning className="relative px-5 pb-5 pt-5" style={{ background: `linear-gradient(180deg, ${color}1f 0%, transparent 100%)` }}>
        <p className="text-[11px] uppercase tracking-widest text-gray-500">{subtitleOf(place)}</p>
        <h2 className="mt-0.5 text-2xl font-black tracking-tight text-white">{city.name}</h2>
        <p className="text-xs text-gray-500">{fmtInt(city.population)} elanikku</p>

        <div className="mt-4 flex items-end gap-2">
          <span suppressHydrationWarning className="text-4xl font-black tabular-nums tracking-tight" style={{ color }}>
            {price > 0 ? `€${fmtInt(price)}` : "–"}
          </span>
          <span className="pb-1 text-sm text-gray-400">{price > 0 ? UNIT[type].replace("€", "") : "andmed puuduvad"}</span>
        </div>
        <p className="mt-0.5 text-xs text-gray-500">{TYPE_LABEL[type]}</p>

        {price > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            <span suppressHydrationWarning className="rounded-md border px-2 py-0.5 font-medium" style={{ color, borderColor: `${color}55`, background: `${color}14` }}>
              {levelFor(price, type)}
            </span>
            {rank && (
              <span className="rounded-md border border-white/10 px-2 py-0.5 text-gray-300">
                {rank.rank}. koht {rank.of}-st
              </span>
            )}
            {vsNat !== null && (
              <span className="rounded-md border border-white/10 px-2 py-0.5 text-gray-300">
                {vsNat > 0 ? "+" : ""}
                {vsNat}% Eesti keskmisest
              </span>
            )}
          </div>
        )}
      </div>

      {/* Per-type prices, each row switches the map */}
      <div className="border-t border-white/[0.06] px-2 py-2">
        <p className="px-3 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-widest text-gray-600">Hinnad linnas</p>
        {rows.map((r) => {
          const active = r.type === type;
          return (
            <button
              key={r.type}
              type="button"
              onClick={() => onTypeChange(r.type)}
              aria-pressed={active}
              className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                active ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
              }`}
            >
              <span>
                <span className={`block text-sm ${active ? "font-semibold text-white" : "text-gray-300"}`}>{TYPE_LABEL[r.type]}</span>
                {r.sub && <span className="block text-[11px] text-gray-600">{r.sub}</span>}
              </span>
              <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-white">{r.value}</span>
            </button>
          );
        })}
      </div>

      {/* Year-over-year apartment price change of the county (official transaction statistics) */}
      {growth && (
        <div className="border-t border-white/[0.06] px-5 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-600">Korterite hinnamuutus · {countyOfRegion(city.region)} maakond</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span suppressHydrationWarning className="text-2xl font-black tabular-nums" style={{ color: GROWTH_COLOR[growth.level] }}>
              {fmtPct(growth.pct)}
            </span>
            <span suppressHydrationWarning className="text-sm font-medium" style={{ color: GROWTH_COLOR[growth.level] }}>
              {GROWTH_LABEL[growth.level]}
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-300">
            m²-hinna mediaan €{fmtInt(growth.med24)} → €{fmtInt(growth.med25)} ({GROWTH_PERIOD_LABEL})
          </p>
          <p className="text-[11px] text-gray-500">
            {fmtInt(growth.n25)} korteritehingut 2025. aastal (2024: {fmtInt(growth.n24)})
          </p>
          {growth.thin && <p className="mt-1 text-[11px] text-amber-400/80">Vähe tehinguid, näitaja kõigub aastati palju.</p>}
          <p className="mt-1 text-[11px] leading-snug text-gray-600">Kogu maakonna näitaja, mitte selle linna oma. Allikas: {GROWTH_SOURCE}.</p>
        </div>
      )}

      {/* Indicative yield */}
      {yieldPct !== null && (
        <div className="border-t border-white/[0.06] px-5 py-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-gray-300">Ligikaudne brutotootlus</span>
            <span className="text-sm font-semibold tabular-nums text-white">≈ {yieldPct.toFixed(1).replace(".", ",")}% aastas</span>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-gray-600">
            2-toalise korteri (≈{TYPICAL_2ROOM_M2} m²) üür ×12 jagatud ostuhinnaga. Hinnanguline, ei arvesta kulusid ega tühjalt seisvat aega.
          </p>
        </div>
      )}

      {/* National context, labelled as national */}
      <div className="border-t border-white/[0.06] px-5 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-600">Eesti turg · {nat.period}</p>
        <p className="mt-1 text-sm text-gray-300">
          <span className="font-semibold text-white">
            {nat.yoyChange > 0 ? "+" : ""}
            {nat.yoyChange}%
          </span>{" "}
          aastas
          {type !== "rent" && <span className="text-gray-500"> · {fmtInt(nat.transactions)} tehingut</span>}
        </p>
        <p className="text-[11px] text-gray-600">Üle-eestiline näitaja, mitte selle linna oma.</p>
      </div>

      {/* Primary action stays prominent */}
      <div className="border-t border-white/[0.06] p-4">
        <Link
          href="/"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-3 text-sm font-bold text-black transition-colors hover:bg-yellow-300"
        >
          Mis on minu kinnisvara väärt? →
        </Link>
        <p className="mt-3 text-center text-[10px] leading-snug text-gray-600">
          Allikas: Ruumiameti ja Statistikaameti agregeeritud turustatistika (linnamediaanid), üür KV.ee. Orientiirid, mitte ametlik hindamisakt.
        </p>
      </div>
    </div>
  );
}
