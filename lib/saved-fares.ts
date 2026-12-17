import { leerTraslado } from "../components/formato.ts";
import { storeNames } from "./storefront.ts";

export const fareStorageKey = "canastagt.saved-fares.v1";
export const zones = [...Array.from({ length: 19 }, (_, i) => i + 1), 21, 24, 25]
  .map(n => `Zona ${n}`).concat("Otro municipio");
export const routeKey = (stops: string[]) => JSON.stringify(stops);

type ZoneFares = Record<string, number>;
export type SavedFares = { zone: string; fares: Record<string, ZoneFares> };
export const emptyFares = (): SavedFares => ({ zone: "", fares: {} });

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validRoute(key: string) {
  try {
    const stops = JSON.parse(key);
    return Array.isArray(stops) && stops.length > 0 && stops.every(s => storeNames.includes(s))
      && new Set(stops).size === stops.length && routeKey(stops) === key;
  } catch { return false; }
}

export function readFares(raw: string | null): SavedFares {
  const saved = emptyFares();
  if (!raw) return saved;
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return saved; }
  if (!record(data)) return saved;
  if (typeof data.zone === "string" && zones.includes(data.zone)) saved.zone = data.zone;
  if (!record(data.fares)) return saved;
  for (const zone of zones) {
    const rows = data.fares[zone];
    if (!record(rows)) continue;
    for (const [key, cents] of Object.entries(rows)) {
      if (validRoute(key) && typeof cents === "number" && Number.isSafeInteger(cents)
        && cents >= 0 && cents <= 99_999_999_999) (saved.fares[zone] ??= {})[key] = cents;
    }
  }
  return saved;
}

export function writeFare(saved: SavedFares, key: string, raw: string): SavedFares {
  if (!zones.includes(saved.zone) || !validRoute(key)) return saved;
  const rows = { ...saved.fares[saved.zone] };
  if (raw.trim()) {
    const fare = leerTraslado(raw);
    if (!fare.ok) return saved;
    rows[key] = fare.centavos;
  } else {
    delete rows[key];
  }
  const fares = { ...saved.fares };
  if (Object.keys(rows).length) fares[saved.zone] = rows;
  else delete fares[saved.zone];
  return { zone: saved.zone, fares };
}

export function selectZone(saved: SavedFares, zone: string, drafts: Map<string, string>) {
  let next = { ...saved, zone };
  const remaining = new Map<string, string>();
  if (!saved.zone && zones.includes(zone)) {
    for (const [key, raw] of drafts) {
      if (saved.fares[zone]?.[key] !== undefined) continue;
      next = writeFare(next, key, raw);
      remaining.set(key, raw);
    }
  }
  return { saved: next, drafts: remaining };
}

export function currentQuotes(saved: SavedFares, drafts: Map<string, string>) {
  const quotes = new Map<string, string>();
  for (const [key, cents] of Object.entries(saved.fares[saved.zone] ?? {})) {
    quotes.set(key, (cents / 100).toFixed(2));
  }
  for (const [key, raw] of drafts) quotes.set(key, raw);
  return quotes;
}

export function hasSavedFares(saved: SavedFares) {
  return Boolean(saved.zone || Object.keys(saved.fares).length);
}
