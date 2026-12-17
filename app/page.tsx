import { CatalogNav } from "../components/CatalogNav.tsx";
import styles from "./BudgetHome.module.css";
import { PublicCatalog } from "../components/PublicCatalog.tsx";
import { Escaparate } from "../components/Escaparate.tsx";
import { fixture } from "../lib/storefront.ts";
import { PagesHome } from "./PagesHome.tsx";

export const metadata = process.env.CANASTA_PAGES === "1" ? {
  title: "CanastaGT · Arma tu canasta",
  description: "Estima tu canasta con precios históricos de Guatemala, tu presupuesto y el traslado de cada recorrido.",
} : {};

export default function Page() {
  if (process.env.CANASTA_PAGES === "1") {
    return (
      <>
        <div className={styles.masthead}>
          <nav className={styles.nav} aria-label="Secciones de CanastaGT">
            <a href="/CanastaGT/" aria-current="page" className={styles.brand}>
              <svg width="34" height="34" viewBox="0 0 40 40" fill="none" aria-hidden="true">
                <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m6 18 4 15h21l4-15H6Z" fill="currentColor" />
                  <path d="m10 17 9-12 8 12" />
                  <path d="m23 16 2-9 9 2-2 8" fill="currentColor" />
                </g>
                <path d="m14 23 1 5m5-5v5m6-5-1 5m3-17 3 1" stroke="var(--verde)" strokeWidth="2" strokeLinecap="round" />
              </svg>
              CanastaGT
            </a>
            <a href="/CanastaGT/productos.html">Catálogo</a>
          </nav>
        </div>
        <PagesHome />
      </>
    );
  }

  if (process.env.CANASTA_PUBLIC_CATALOG === "1") return <PublicCatalog />;
  return (
    <>
      <CatalogNav catalog={false} />
      <Escaparate state={fixture} />
    </>
  );
}