import { CatalogNav } from "../../components/CatalogNav.tsx";
import { Icono } from "../../components/Icono.tsx";
import variants from "./variantes.json";
import styles from "./productos.module.css";

export const metadata = {
  title: "Catálogo de productos · CanastaGT",
  description: "Productos y presentaciones por tienda en Guatemala. Precios por confirmar.",
};

export default function ProductsPage() {
  return (
    <>
      <CatalogNav catalog />
      <main className={styles.catalog}>
        <header>
          <p className="marca"><Icono nombre="shopping_basket" />CanastaGT</p>
          <h1>Catálogo de productos</h1>
          <p>{variants.length} productos y variantes. La lista de tiendas no garantiza existencias.</p>
          <p>Estos productos no se incluyen en las canastas ni en los cálculos de ahorro del comparador ficticio.</p>
        </header>
        <section className={styles.grid} aria-label="Productos y variantes">
          {variants.map(({ name, presentation, stores }) => (
            <article key={name + presentation}>
              <h2>{name}</h2>
              <p>{presentation}</p>
              <ul>
                {stores.map(store => (
                  <li key={store}>
                    <strong>{store}</strong>
                    <span>Precio por confirmar</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      </main>
    </>
  );
}
