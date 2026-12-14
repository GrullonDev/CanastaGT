import { CatalogNav } from "../components/CatalogNav.tsx";
import { PublicCatalog } from "../components/PublicCatalog.tsx";
import { Escaparate } from "../components/Escaparate.tsx";
import { fixture } from "../lib/storefront.ts";

export default function Page() {
  if (process.env.CANASTA_PUBLIC_CATALOG === "1") return <PublicCatalog />;
  return (
    <>
      <CatalogNav catalog={false} />
      <Escaparate state={fixture} />
    </>
  );
}
