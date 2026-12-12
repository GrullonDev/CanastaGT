import type { Comparison } from "../lib/contract.ts";

export type Producto = { clave: string; id: string; size: number; unit: string; nombre: string; etiqueta: string };

export type Estado =
  | { tipo: "vacia" }
  | { tipo: "invalido"; cantidad: boolean; traslado: boolean }
  | { tipo: "sin-datos" }
  | { tipo: "error" }
  | { tipo: "listo"; comparacion: Comparison; productos: Producto[]; centavos: number };
