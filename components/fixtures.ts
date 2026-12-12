// Datos ficticios de demostración. Totales escritos a mano; nada se calcula aquí.
// No son precios de mercado. Solo components/fuente.ts importa este archivo.
import type { Comparison, Observation, Purchase } from "../lib/contract.ts";

export const FILAS: Observation[] = [
  { id: "arroz", size: 1000, unit: "g", store: "tienda_demo_a", price: 15000, from: "2026-12-12", until: "2026-12-19", available: true, condition: "" },
  { id: "frijol", size: 500, unit: "g", store: "tienda_demo_a", price: 15000, from: "2026-12-12", until: "2026-12-19", available: true, condition: "" },
  { id: "arroz", size: 1000, unit: "g", store: "tienda_demo_b", price: 12500, from: "2026-12-12", until: "2026-12-19", available: true, condition: "" },
  { id: "frijol", size: 500, unit: "g", store: "tienda_demo_b", price: 19000, from: "2026-12-12", until: "2026-12-19", available: true, condition: "" },
];

const arrozA: Purchase = { id: "arroz", size: 1000, unit: "g", quantity: 1000, store: "tienda_demo_a", packages: 1, subtotal: 15000 };
const arrozB: Purchase = { ...arrozA, store: "tienda_demo_b", subtotal: 12500 };
const frijolA: Purchase = { id: "frijol", size: 500, unit: "g", quantity: 500, store: "tienda_demo_a", packages: 1, subtotal: 15000 };

const unaTiendaCompleta = { purchases: [arrozA, frijolA], subtotal: 30000, travel: 0, total: 30000 };
const divisionBase = { purchases: [arrozB, frijolA], subtotal: 27500 };

function division(travel: number, netSavings: number, savingsPercent: number, best: "single" | "split"): Comparison {
  return {
    single: unaTiendaCompleta,
    split: { ...divisionBase, travel, total: 27500 + travel },
    best, netSavings, savingsPercent,
  };
}

// Clave: "arroz:1000:g:1000|frijol:500:g:500" + "@" + viaje en centavos ("*" = cualquiera).
type Caso = { items: string; viaje: number | "*"; resultado: Comparison };

const CANASTA_COMPLETA = "arroz:1000:g:1000|frijol:500:g:500";

const CASOS: Caso[] = [
  { items: CANASTA_COMPLETA, viaje: 0, resultado: division(0, 2500, 8.3, "split") },
  { items: CANASTA_COMPLETA, viaje: 2000, resultado: division(2000, 500, 1.7, "split") },
  { items: CANASTA_COMPLETA, viaje: 2500, resultado: division(2500, 0, 0, "single") },
  { items: CANASTA_COMPLETA, viaje: 3000, resultado: division(3000, -500, -1.7, "single") },
  {
    items: "arroz:1000:g:1000", viaje: "*",
    resultado: {
      single: { purchases: [arrozB], subtotal: 12500, travel: 0, total: 12500 },
      split: null, best: "single", netSavings: null, savingsPercent: null,
    },
  },
  {
    items: "frijol:500:g:500", viaje: "*",
    resultado: {
      single: { purchases: [frijolA], subtotal: 15000, travel: 0, total: 15000 },
      split: null, best: "single", netSavings: null, savingsPercent: null,
    },
  },
];

export function buscarCaso(items: string, viaje: number): Comparison | null {
  const caso = CASOS.find(c => c.items === items && (c.viaje === "*" || c.viaje === viaje));
  return caso ? caso.resultado : null;
}
