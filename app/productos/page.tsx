import { CatalogNav } from "../../components/CatalogNav.tsx";
import { Icono } from "../../components/Icono.tsx";
import { Products } from "./Products.tsx";
import variants from "./variantes.json";
import styles from "./productos.module.css";

export const metadata = {
  title: "Catálogo de productos · CanastaGT",
  description: "Productos y presentaciones por tienda en Guatemala. Referencias históricas por fecha de observación.",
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
        <Products readPrices={process.env.CANASTA_PAGES === "1"} />
      </main>
    </>
  );
}
