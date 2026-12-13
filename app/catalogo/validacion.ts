import type { NuevoProductoInput, NuevoProductoPayload, Product, Store } from "./types.ts";

export const MAX_NOMBRE = 120;
export const MAX_MARCA = 80;
export const MAX_CATEGORIA = 80;
export const MAX_PRESENTACION = 120;
export const MAX_PRECIO_CENTAVOS = 999_999_999;

export function hoyEnGuatemala(ahora: Date = new Date()): string {
  try {
    const partes = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Guatemala",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(ahora);
    const y = partes.find(p => p.type === "year")?.value;
    const m = partes.find(p => p.type === "month")?.value;
    const d = partes.find(p => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback abajo si el entorno no soporta timeZone.
  }
  const gt = new Date(ahora.getTime() - 6 * 60 * 60 * 1000);
  return gt.toISOString().slice(0, 10);
}

export function esFechaValidaIso(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() + 1 === mes &&
    fecha.getUTCDate() === dia
  );
}

export type LecturaPrecio =
  | { ok: true; texto: string; centavos: number }
  | { ok: false; mensaje: string };

export function leerPrecioGtq(valor: string): LecturaPrecio {
  const t = valor.trim();
  if (t === "") {
    return { ok: false, mensaje: "Escribe el precio en quetzales." };
  }
  if (t.startsWith("-")) {
    return { ok: false, mensaje: "El precio debe ser mayor a Q0.00." };
  }
  const m = /^(\d+)(?:[.,](\d*))?$/.exec(t);
  if (!m) {
    return { ok: false, mensaje: "Usa solo números, con punto o coma, por ejemplo 12.50." };
  }
  if (m[2] !== undefined && m[2].length === 0) {
    return { ok: false, mensaje: "Completa los centavos o quita el separador decimal." };
  }
  const decimales = m[2] ?? "";
  if (decimales.length > 2) {
    return { ok: false, mensaje: "Usa como máximo dos decimales, por ejemplo 12.50." };
  }
  const enteroSinCeros = m[1].replace(/^0+(?=\d)/, "");
  if (enteroSinCeros.length > 7) {
    return { ok: false, mensaje: "El precio máximo permitido es Q9,999,999.99." };
  }
  const centavos = Number(enteroSinCeros) * 100 + Number(decimales.padEnd(2, "0"));
  if (centavos <= 0) {
    return { ok: false, mensaje: "El precio debe ser mayor a Q0.00." };
  }
  if (centavos > MAX_PRECIO_CENTAVOS) {
    return { ok: false, mensaje: "El precio máximo permitido es Q9,999,999.99." };
  }
  return { ok: true, texto: t, centavos };
}

export type ResultadoValidacion =
  | { ok: true; payload: NuevoProductoPayload }
  | { ok: false; errores: Record<string, string> };

export function validarNuevoProducto(
  input: NuevoProductoInput,
  stores: Store[],
  hoyGt: string = hoyEnGuatemala(),
): ResultadoValidacion {
  const errores: Record<string, string> = {};

  const storeIdNum = Number(input.storeId);
  if (!Number.isInteger(storeIdNum) || !stores.some(s => s.id === storeIdNum)) {
    errores.storeId = "Selecciona un supermercado válido.";
  }

  const name = input.name.trim();
  if (!name) {
    errores.name = "Escribe el nombre del producto.";
  } else if (name.length > MAX_NOMBRE) {
    errores.name = `El nombre no puede pasar de ${MAX_NOMBRE} caracteres.`;
  }

  const brandTrimmed = input.brand.trim();
  if (brandTrimmed.length > MAX_MARCA) {
    errores.brand = `La marca no puede pasar de ${MAX_MARCA} caracteres.`;
  }

  const category = input.category.trim();
  if (!category) {
    errores.category = "Escribe o elige una categoría.";
  } else if (category.length > MAX_CATEGORIA) {
    errores.category = `La categoría no puede pasar de ${MAX_CATEGORIA} caracteres.`;
  }

  const presentation = input.presentation.trim();
  if (!presentation) {
    errores.presentation = "Escribe la presentación exacta, por ejemplo 500 g.";
  } else if (presentation.length > MAX_PRESENTACION) {
    errores.presentation = `La presentación no puede pasar de ${MAX_PRESENTACION} caracteres.`;
  }

  const precio = leerPrecioGtq(input.price);
  if (!precio.ok) {
    errores.price = precio.mensaje;
  }

  const observedOn = input.observedOn.trim();
  if (!observedOn) {
    errores.observedOn = "Selecciona la fecha de observación.";
  } else if (!esFechaValidaIso(observedOn)) {
    errores.observedOn = "Usa una fecha válida en formato YYYY-MM-DD.";
  } else if (observedOn > hoyGt) {
    errores.observedOn = "La fecha de observación no puede ser futura.";
  }

  if (Object.keys(errores).length > 0 || !precio.ok) {
    return { ok: false, errores };
  }

  return {
    ok: true,
    payload: {
      storeId: storeIdNum,
      name,
      brand: brandTrimmed === "" ? null : brandTrimmed,
      category,
      presentation,
      price: precio.texto,
      observedOn,
    },
  };
}

export function normalizarBusqueda(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export type FiltroCatalogo = {
  busqueda: string;
  storeId: number | null;
  category: string;
};

export function filtrarYOrdenarProductos(
  products: Product[],
  filtro: FiltroCatalogo,
): Product[] {
  const termino = normalizarBusqueda(filtro.busqueda);

  return products
    .filter(p => {
      if (filtro.storeId !== null && p.storeId !== filtro.storeId) {
        return false;
      }
      if (filtro.category !== "" && p.category !== filtro.category) {
        return false;
      }
      if (!termino) return true;
      const textoProducto = normalizarBusqueda(
        `${p.name} ${p.brand ?? ""} ${p.presentation} ${p.category}`,
      );
      return textoProducto.includes(termino);
    })
    .slice()
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "es-GT") ||
        a.presentation.localeCompare(b.presentation, "es-GT") ||
        b.observedOn.localeCompare(a.observedOn) ||
        a.storeId - b.storeId,
    );
}

export function extraerCategorias(products: Product[]): string[] {
  return [...new Set(products.map(p => p.category.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "es-GT"),
  );
}

export function observarHoyGt(actualizar: (fecha: string) => void) {
  let timer: ReturnType<typeof setTimeout>;
  function programar() {
    const ahora = new Date();
    const hoy = hoyEnGuatemala(ahora);
    actualizar(hoy);
    // Guatemala usa UTC−06 todo el año. Recalcular al despertar si la pestaña estuvo suspendida.
    const medianoche = Date.parse(hoy + "T00:00:00-06:00") + 86_400_000;
    timer = setTimeout(programar, medianoche - ahora.getTime());
  }
  programar();
  return () => clearTimeout(timer);
}
