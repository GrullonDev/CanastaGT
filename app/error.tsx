"use client";

import { Aviso } from "../components/Aviso.tsx";

export default function Error({ retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  const volver = retry ?? reset;
  return (
    <main className="pagina">
      <header className="encabezado">
        <p className="marca">CanastaGT</p>
        <Aviso />
      </header>
      <section className="resumen aviso-estado" role="alert">
        <h1 className="resumen-titulo">Algo salió mal.</h1>
        <p>No pudimos mostrar la comparación. Puedes volver a intentarlo.</p>
        {volver && (
          <button type="button" className="boton" onClick={() => volver()}>
            Intentar de nuevo
          </button>
        )}
      </section>
    </main>
  );
}
