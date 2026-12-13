// Formato y lectura de entradas. Todo en centavos enteros; sin coma flotante.

export function formatoQ(centavos: number): string {
  const abs = Math.abs(centavos);
  const quetzales = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const resto = String(abs % 100).padStart(2, "0");
  return `${centavos < 0 ? "-" : ""}Q${quetzales}.${resto}`;
}

export function formatoPorcentaje(valor: number): string {
  const abs = Math.abs(valor);
  return `${Number.isInteger(abs) ? String(abs) : abs.toFixed(1)} %`;
}

// tienda_demo_a -> "Tienda demo A"; arroz -> "Arroz"
export function etiquetaDesdeId(id: string): string {
  const partes = id.split("_").filter(Boolean);
  if (partes.length === 0) return id;
  return partes
    .map((p, i) => (p.length === 1 ? p.toUpperCase() : i === 0 ? p.charAt(0).toUpperCase() + p.slice(1) : p))
    .join(" ");
}

export function presentacion(size: number, unit: string): string {
  return `${size} ${unit}`;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre",
];

function partesFecha(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso);
  if (!m) return null;
  const mes = Number(m[2]);
  if (mes < 1 || mes > 12) return null;
  return [Number(m[1]), mes, Number(m[3])];
}

export function fechaCorta(iso: string): string {
  const p = partesFecha(iso);
  return p ? `${p[2]} ${MESES[p[1] - 1]} ${p[0]}` : iso;
}

export function fechaLarga(iso: string): string {
  const p = partesFecha(iso);
  return p ? `${p[2]} de ${MESES_LARGOS[p[1] - 1]} de ${p[0]}` : iso;
}

export type LecturaTraslado = { ok: true; centavos: number } | { ok: false; mensaje: string };

export function leerTraslado(texto: string): LecturaTraslado {
  const t = texto.trim();
  if (t === "") {
    return { ok: false, mensaje: "Escribe cuánto cuesta el traslado adicional. Si no hay, escribe 0." };
  }
  if (t.startsWith("-")) {
    return { ok: false, mensaje: "El traslado no puede ser negativo." };
  }
  const m = /^(\d+)(?:[.,](\d+))?$/.exec(t);
  if (!m) {
    return { ok: false, mensaje: "Usa solo números, por ejemplo 20, 20.00 o 20,50." };
  }
  const entero = m[1].replace(/^0+(?=\d)/, "");
  const decimales = m[2] ?? "";
  if (decimales.length > 2) {
    return { ok: false, mensaje: "Usa como máximo dos decimales." };
  }
  if (entero.length > 9) {
    return { ok: false, mensaje: "Ese monto es demasiado grande." };
  }
  return { ok: true, centavos: Number(entero) * 100 + Number(decimales.padEnd(2, "0")) };
}

export const MAX_PAQUETES = 99;

export type LecturaPaquetes = { ok: true; paquetes: number } | { ok: false; mensaje: string };

// Cantidad de paquetes: solo enteros de 0 a 99. No corrige ni recorta lo escrito.
export function leerPaquetes(texto: string): LecturaPaquetes {
  const t = texto.trim();
  if (t === "") {
    return { ok: false, mensaje: "Escribe cuántos paquetes. Si no lo quieres, escribe 0." };
  }
  if (t.startsWith("-")) {
    return { ok: false, mensaje: "La cantidad no puede ser negativa." };
  }
  if (!/^\d+$/.test(t)) {
    return { ok: false, mensaje: "Usa solo números enteros, sin decimales ni letras, por ejemplo 2." };
  }
  const entero = t.replace(/^0+(?=\d)/, "");
  if (entero.length > 2 || Number(entero) > MAX_PAQUETES) {
    return { ok: false, mensaje: `El máximo es ${MAX_PAQUETES} paquetes.` };
  }
  return { ok: true, paquetes: Number(entero) };
}

export function plural(n: number, singular: string, pluralTexto: string): string {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}
