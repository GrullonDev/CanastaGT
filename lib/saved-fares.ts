import { leerTraslado } from "../components/formato.ts";
import { storeNames } from "./storefront.ts";

export const fareStorageKey = "canastagt.saved-fares.v2";
const zoneNumbers: Record<string, number[]> = {
  "Ciudad de Guatemala": [...Array.from({ length: 19 }, (_, i) => i + 1), 21, 24, 25],
  "Villa Nueva": [1, 2, 4, 5, 8],
  "San Miguel Petapa": [1, 7, 8, 10],
  Mixco: [1, 2, 4, 6, 7, 8],
  "Santa Catarina Pinula": [1, 2, 4, 10],
  "San José Pinula": [1, 2, 3, 4],
};
export const municipalities = [...Object.keys(zoneNumbers), "Otro municipio"];
export function zonesFor(municipality: string) {
  if (!Object.hasOwn(zoneNumbers, municipality)) return [];
  return zoneNumbers[municipality].map(n => `Zona ${n}`).concat("Otra zona");
}
export function locationKey(municipality: string, zone: string) {
  if (municipality === "Otro municipio" && !zone) return municipality;
  return zonesFor(municipality).includes(zone) ? `${municipality}, ${zone}` : "";
}
const locations = municipalities.flatMap(m => m === "Otro municipio" ? [m] : zonesFor(m).map(z => locationKey(m, z)));
export const routeKey = (stops: string[]) => JSON.stringify(stops);

type ZoneFares = Record<string, number>;
export type SavedFares = { location: string; fares: Record<string, ZoneFares> };
export const emptyFares = (): SavedFares => ({ location: "", fares: {} });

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
  if (typeof data.location === "string" && locations.includes(data.location)) saved.location = data.location;
  if (!record(data.fares)) return saved;
  for (const zone of locations) {
    const rows = data.fares[zone];
    if (!record(rows)) continue;
    for (const [key, cents] of Object.entries(rows)) {
      if (validRoute(key) && typeof cents === "number" && Number.isSafeInteger(cents)
        && cents >= 0 && cents <= 99_999_999_999) (saved.fares[zone] ??= {})[key] = cents;
    }
  }
  return saved;
}

export function writeFare(saved: SavedFares, location: string, key: string, raw: string): SavedFares {
  if (!locations.includes(location) || !validRoute(key)) return saved;
  const rows = { ...saved.fares[location] };
  if (raw.trim()) {
    const fare = leerTraslado(raw);
    if (!fare.ok) return saved;
    rows[key] = fare.centavos;
  } else {
    delete rows[key];
  }
  const fares = { ...saved.fares };
  if (Object.keys(rows).length) fares[location] = rows;
  else delete fares[location];
  return { ...saved, fares };
}

export function selectLocation(saved: SavedFares, location: string, drafts: Map<string, string>) {
  if (!locations.includes(location)) return saved;
  let next = { ...saved, location };
  for (const [key, raw] of drafts) {
    if (next.fares[location]?.[key] === undefined) next = writeFare(next, location, key, raw);
  }
  return next;
}

export function currentQuotes(saved: SavedFares, location: string, drafts: Map<string, string>,
  key: string, draft: string | null) {
  const quotes = new Map<string, string>();
  for (const [key, cents] of Object.entries(saved.fares[location] ?? {})) {
    quotes.set(key, (cents / 100).toFixed(2));
  }
  for (const [key, raw] of drafts) quotes.set(key, raw);
  if (draft !== null) quotes.set(key, draft);
  return quotes;
}

export function hasSavedFares(saved: SavedFares) {
  return Boolean(saved.location || Object.keys(saved.fares).length);
}
