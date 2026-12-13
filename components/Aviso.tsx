import { Icono } from "./Icono.tsx";

export function Aviso() {
  return <span className="aviso"><Icono nombre="info" />Precios ficticios de demostración</span>;
}

export function Pie() {
  return (
    <footer>
      <Aviso />
      <p>No son precios de mercado ni de ninguna tienda real.</p>
    </footer>
  );
}
