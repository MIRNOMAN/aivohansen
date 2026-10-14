"use client";

import { useId, useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { PropertyType } from "@/lib/estoniaData";
import { fmtPrice, priceOf, searchPlaces, subtitleOf } from "./labData";

export default function PlaceSearch({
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
    <div className="relative w-full sm:w-72">
      <div className="flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#07101a] px-3 py-2 transition-colors focus-within:border-yellow-400/50">
        <Search className="h-4 w-4 shrink-0 text-gray-500" />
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
          placeholder="Otsi linna või linnaosa…"
          aria-label="Otsi linna või linnaosa"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          className="w-full bg-transparent text-sm text-white placeholder:text-gray-600 focus:outline-none"
        />
      </div>

      {show && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-72 overflow-auto rounded-xl border border-white/10 bg-[#07101a]/95 p-1 shadow-2xl backdrop-blur-md"
        >
          {results.length === 0 && (
            <li className="px-3 py-2 text-sm text-gray-500">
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
                  <span className="block text-sm text-white">
                    {p.city.name}
                  </span>
                  <span className="block text-[11px] text-gray-500">
                    {subtitleOf(p)}
                  </span>
                </span>
                <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-gray-300">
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
