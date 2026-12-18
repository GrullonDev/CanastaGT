import { CatalogNav } from "../components/CatalogNav.tsx";
import { pagesMetadata, SiteHeader } from "../components/SiteHeader.tsx";
import { PublicCatalog } from "../components/PublicCatalog.tsx";
import { Escaparate } from "../components/Escaparate.tsx";
import { fixture } from "../lib/storefront.ts";
import { PagesHome } from "./PagesHome.tsx";

export const metadata = process.env.CANASTA_PAGES === "1" ? pagesMetadata(
  "CanastaGT · Arma tu canasta",
  "Estima tu canasta con precios históricos de Guatemala, tu presupuesto y el traslado de cada recorrido.",
  "",
) : {};

export default function Page() {
  if (process.env.CANASTA_PAGES === "1") {
    return (
      <>
        <SiteHeader current="home" />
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
