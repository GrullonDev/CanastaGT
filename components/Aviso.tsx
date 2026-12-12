import { fechaLarga } from "./formato.ts";

export function Aviso({ fecha }: { fecha?: string }) {
  return (
    <aside className="aviso" aria-label="Aviso sobre los datos">
      <p>
        <strong>Precios ficticios de demostración.</strong> No son precios de mercado ni de ninguna tienda real.
      </p>
      {fecha && <p>Fecha de comparación: {fechaLarga(fecha)}.</p>}
    </aside>
  );
}
