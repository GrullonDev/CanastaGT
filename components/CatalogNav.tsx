import styles from "./CatalogNav.module.css";

export function CatalogNav({ catalog }: { catalog: boolean }) {
  const pages = process.env.CANASTA_PAGES === "1";
  return (
    <nav className={styles.nav} aria-label="Secciones de CanastaGT">
      <a href={pages ? "/CanastaGT/productos.html" : "/productos"} aria-current={catalog ? "page" : undefined}>
        Catálogo
      </a>
      <a href={pages ? "/CanastaGT/" : "/"} aria-current={!catalog ? "page" : undefined}>
        {pages ? "Inicio" : "Comparador ficticio"}
      </a>
    </nav>
  );
}
