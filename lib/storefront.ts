import type { Observation } from "./contract.ts";

export const storeNames = ["La Torre", "Paiz", "Walmart", "Maxi Despensa"];

export type ReferencePrice = {
  name: string; brand: string; size: number; unit: string;
  store: string; branch: string; from: string; price: number; source: string;
};

export type StorefrontState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; date: string; products: { id: string; name: string; brand: string; size: number; unit: string }[]; stores: string[]; rows: Observation[]; references?: ReferencePrice[] };

const products = [
  { id: "arroz", name: "Arroz", brand: "Marca ficticia", size: 1000, unit: "g" },
  { id: "frijol", name: "Frijol", brand: "Marca ficticia", size: 500, unit: "g" },
];
const date = "2026-12-12";
const prices = [[15000, 15000], [12500, 20000], [20000, 12500], [16000, 16000]];

export const fixture = {
  status: "ready", date, products, stores: storeNames,
  rows: storeNames.flatMap((store, i) => products.map(({ id, size, unit }, j) => ({
    id, size, unit, store, price: prices[i][j], from: date, until: "2026-12-19",
    available: true, condition: "",
  }))),
} satisfies StorefrontState;
