import { Escaparate } from "../components/Escaparate.tsx";
import { fixture } from "../lib/storefront.ts";

export default function Page() {
  return <Escaparate state={fixture} />;
}
