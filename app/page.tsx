import { CatalogNav } from "../components/CatalogNav.tsx";
import navStyles from "../components/CatalogNav.module.css";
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
        <nav className={navStyles.nav} aria-label="Secciones de CanastaGT">
          <a href="/CanastaGT/productos.html">Catálogo</a>
          <a href="/CanastaGT/" aria-current="page">Inicio</a>
        </nav>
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