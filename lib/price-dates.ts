import { esFechaValidaIso } from "../app/catalogo/validacion.ts";
import { fechaCorta } from "../components/formato.ts";

export function priceDates(dates: readonly string[], today: string): string {
  if (!esFechaValidaIso(today)) return "";
  const valid = dates.filter(date => esFechaValidaIso(date) && date <= today).sort();
  if (!valid.length) return "";
  const first = valid[0], last = valid[valid.length - 1];
  const days = (Date.parse(today) - Date.parse(first)) / 86_400_000;
  const age = days === 0 ? "hoy" : days === 1 ? "ayer" : `hace ${days} días`;
  const range = first === last ? `el ${fechaCorta(first)} (${age})`
    : `entre el ${fechaCorta(first)} y el ${fechaCorta(last)}`;
  return `Precios observados ${range}` + (days >= 30 ? ". Pueden estar desactualizados." : "");
}
