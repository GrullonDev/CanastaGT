import "../../app/globals.css";

export const metadata = { title: "Catálogo local · CanastaGT", robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="es-GT"><body>{children}</body></html>;
}
