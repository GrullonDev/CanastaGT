import { ImageResponse } from "next/og";
import { BasketLogo } from "../components/SiteHeader.tsx";

export const dynamic = "force-static";
const socialSize = { width: 1200, height: 630 };
const iconSize = { width: 48, height: 48 };

export function generateImageMetadata() {
  return process.env.CANASTA_PAGES === "1" ? [
    { id: "icon.png", size: iconSize, contentType: "image/png" },
    { id: "share.png", size: socialSize, contentType: "image/png" },
  ] : [];
}

// La convención opengraph-image activa metadatos sociales incluso si devuelve cero imágenes.
export default async function Image({ id }: { id: Promise<string> }) {
  const social = await id === "share.png";
  const size = social ? socialSize : iconSize;
  return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: "#004526" }}>
    {social ? <div style={{ display: "flex", flexDirection: "column", padding: 72, color: "#fef9f0" }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: 52 }}><BasketLogo size={90} />CanastaGT</div>
      <div style={{ fontSize: 84, margin: "28px 0" }}>Arma tu canasta sin salirte del presupuesto</div>
      <div style={{ fontSize: 40 }}>Precios observados en Guatemala · beta</div>
    </div> : <BasketLogo size={size.width} />}
  </div>, size);
}
