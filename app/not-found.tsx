import DefaultNotFound from "next/dist/client/components/builtin/not-found";
import { SiteHeader } from "../components/SiteHeader.tsx";
import styles from "./BudgetHome.module.css";

export default function NotFound() {
  if (process.env.CANASTA_PAGES !== "1") return <DefaultNotFound />;
  return <><SiteHeader /><main className={styles.home}>
    <section className={styles.intro}><h1>No encontramos esta página</h1>
      <p>Revisa la dirección o continúa desde aquí.</p>
      <div className={styles.recovery}><a href="/CanastaGT/">Ir al inicio</a>
        <a href="/CanastaGT/productos.html">Ver el catálogo</a></div>
    </section>
  </main></>;
}
