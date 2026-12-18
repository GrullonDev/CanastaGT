import { pagesMetadata, SiteHeader } from "../../components/SiteHeader.tsx";
import { CatalogNav } from "../../components/CatalogNav.tsx";
import { Icono } from "../../components/Icono.tsx";
import { Products } from "./Products.tsx";
import variants from "./variantes.json";
import styles from "./productos.module.css";

const pages = process.env.CANASTA_PAGES === "1";
const details = {
  title: "Catálogo de productos · CanastaGT",
  description: "Productos y presentaciones por tienda en Guatemala. Referencias históricas por fecha de observación.",
};

export const metadata = pages ? pagesMetadata(details.title, details.description, "productos.html") : details;

export default function ProductsPage() {
  return (
    <>
      {pages ? <SiteHeader current="catalog" /> : <CatalogNav catalog />}
      <main className={styles.catalog}>
        <header>
          {!pages && <p className="marca"><Icono nombre="shopping_basket" />CanastaGT</p>}
          <h1>Catálogo de productos</h1>
          <p>{variants.length} productos y variantes. La lista de tiendas no garantiza existencias.</p>
          <p>{pages ? "Los productos con precio observado se pueden usar en la canasta del inicio. Los demás aún no tienen precio publicado." : "Estos productos no se incluyen en las canastas ni en los cálculos de ahorro del comparador ficticio."}</p>
        </header>
        <Products readPrices={pages} />
      </main>
    </>
  );
}
