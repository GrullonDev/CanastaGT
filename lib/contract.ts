export type Item = { id: string; size: number; unit: string; quantity: number };
export type Observation = Omit<Item, "quantity"> & {
  store: string; price: number; from: string; until: string;
  available: boolean; condition: string;
};
export type Purchase = Item & { store: string; packages: number; subtotal: number };
export type Plan = { purchases: Purchase[]; subtotal: number; travel: number; total: number };
export type Comparison = {
  single: Plan | null; split: Plan | null;
  best: "single" | "split" | null;
  netSavings: number | null; savingsPercent: number | null;
};
