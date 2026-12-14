import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: process.env.CANASTA_PUBLIC_CATALOG === "1" ? "CanastaGT · Precios observados" : "CanastaGT · ¿Una tienda o dos?",
  description: process.env.CANASTA_PUBLIC_CATALOG === "1"
    ? "Consulta precios de Guatemala con su fecha de observación."
    : "Demostración con precios ficticios: compara comprar todo en una tienda o dividir la compra, con el traslado adicional incluido.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-GT">
      <body>{children}</body>
    </html>
  );
}
