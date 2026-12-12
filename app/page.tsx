import { Comparador } from "../components/Comparador.tsx";
import { filas } from "../components/fuente.ts";
import { Aviso } from "../components/Aviso.tsx";

// Fecha fija y visible: los datos son ficticios.
const FECHA_COMPARACION = "2026-12-12";

export default function Page() {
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
