import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Comparador } from "../components/Comparador.tsx";
import { Aviso } from "../components/Aviso.tsx";
import { parseCsv } from "../lib/engine.ts";

// Fecha fija y visible: los datos son ficticios.
const FECHA_COMPARACION = "2026-12-12";

export default function Page() {
  const filas = parseCsv(readFileSync(join(process.cwd(), "data", "piloto.csv"), "utf8"));
  return (
    <main className="pagina">
      <header className="encabezado">
        <p className="marca">CanastaGT</p>
        <h1>¿Conviene comprar todo en una tienda o dividir la compra?</h1>
        <p className="subtitulo">
          Compara el total de cada opción, con el costo del traslado adicional incluido.
        </p>
        <Aviso fecha={FECHA_COMPARACION} />
      </header>
      <Comparador rows={filas} date={FECHA_COMPARACION} />
    </main>
  );
}
