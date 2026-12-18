import type { Metadata } from "next";
import styles from "../app/BudgetHome.module.css";

export const pagesBase = new URL("https://grullondev.github.io/CanastaGT/");

export function pagesMetadata(title: string, description: string, path: string): Metadata {
  const url = new URL(path, pagesBase).href;
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", locale: "es_GT",
      images: [{ url: "icon/share.png", width: 1200, height: 630, type: "image/png" }] },
    twitter: { card: "summary_large_image" },
  };
}

export function BasketLogo({ size }: { size: number }) {
  return <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <g stroke="#f1cb54" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 18 4 15h21l4-15H6Z" fill="#f1cb54" />
      <path d="m10 17 9-12 8 12" />
      <path d="m23 16 2-9 9 2-2 8" fill="#f1cb54" />
    </g>
    <path d="m14 23 1 5m5-5v5m6-5-1 5m3-17 3 1" stroke="#004526" strokeWidth="2" strokeLinecap="round" />
  </svg>;
}

export function SiteHeader({ current }: { current?: "home" | "catalog" }) {
  return <header className={styles.masthead}>
    <nav className={styles.nav} aria-label="Secciones de CanastaGT">
      <a href="/CanastaGT/" aria-current={current === "home" ? "page" : undefined} className={styles.brand}>
        <BasketLogo size={34} />CanastaGT
      </a>
      <a href="/CanastaGT/productos.html" aria-current={current === "catalog" ? "page" : undefined}>Catálogo</a>
    </nav>
  </header>;
}
