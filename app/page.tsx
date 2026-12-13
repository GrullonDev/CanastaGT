import { fechaCorta } from "../components/formato.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Comparador } from "../components/Comparador.tsx";
import { Icono } from "../components/Icono.tsx";
import { Aviso, Pie } from "../components/Aviso.tsx";
import { parseCsv } from "../lib/engine.ts";

// Fecha fija y visible: los datos son ficticios.
const FECHA_COMPARACION = "2026-12-12";

export default function Page() {
  const filas = parseCsv(readFileSync(join(process.cwd(), "data", "piloto.csv"), "utf8"));
  return (
    <main className="pagina">
      <header className="encabezado">
        <p className="marca"><Icono nombre="shopping_basket" />CanastaGT</p>
        <time dateTime={FECHA_COMPARACION}>{fechaCorta(FECHA_COMPARACION)}</time>
        <h1>¿Una tienda o dos?</h1>
        <Aviso />
      </header>
      <Comparador rows={filas} date={FECHA_COMPARACION} />
      <Pie />
    </main>
  );
}
