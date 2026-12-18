import { ImageResponse } from "next/og";
import { BasketLogo } from "../components/SiteHeader.tsx";

export const dynamic = "force-static";
const size = { width: 180, height: 180 };

export function generateImageMetadata() {
  return process.env.CANASTA_PAGES === "1" ? [{ id: "apple-icon.png", size, contentType: "image/png" }] : [];
}

export default function Image() {
  return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: "#004526" }}>
    <BasketLogo size={180} />
  </div>, size);
}
