import { fechaCorta } from "../components/formato.ts";
import { Comparador } from "../components/Comparador.tsx";
import { Icono } from "../components/Icono.tsx";
import { Aviso, Pie } from "../components/Aviso.tsx";
import { fixture } from "../lib/storefront.ts";

export default function Page() {
  const { date, rows } = fixture;
  return (
    <main className="pagina">
      <header className="encabezado">
        <p className="marca"><Icono nombre="shopping_basket" />CanastaGT</p>
        <time dateTime={date}>{fechaCorta(date)}</time>
        <h1>¿Una tienda o dos?</h1>
        <Aviso />
      </header>
      <Comparador rows={rows} date={date} />
      <Pie />
    </main>
  );
}
