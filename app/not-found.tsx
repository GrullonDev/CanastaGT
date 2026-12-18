import { SiteHeader } from "../components/SiteHeader.tsx";
import styles from "./BudgetHome.module.css";

const pages = process.env.CANASTA_PAGES === "1";
export const metadata = pages ? {
  title: "Página no encontrada · CanastaGT",
  description: "La página que buscas no está disponible. Puedes volver al inicio o consultar el catálogo de CanastaGT.",
} : { title: "404: This page could not be found." };

export default function NotFound() {
  if (!pages) return <div className={styles.defaultError}>
    <div><h1>404</h1><div><h2>This page could not be found.</h2></div></div>
  </div>;
  return <><SiteHeader /><main className={styles.home}>
    <section className={styles.intro}><h1>No encontramos esta página</h1>
      <p>Revisa la dirección o continúa desde aquí.</p>
      <div className={styles.recovery}><a href="/CanastaGT/">Ir al inicio</a>
        <a href="/CanastaGT/productos.html">Ver el catálogo</a></div>
    </section>
  </main></>;
}
