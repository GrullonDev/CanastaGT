"use client";

import { useEffect, useState } from "react";
import { hoyEnGuatemala, observarHoyGt } from "../app/catalogo/validacion.ts";
import { readPublicCatalog } from "../lib/public-catalog.ts";
import type { StorefrontState } from "../lib/storefront.ts";
import { Escaparate } from "./Escaparate.tsx";

export function PublicCatalog() {
  const [state, setState] = useState<StorefrontState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let date = "";
    async function load(today: string) {
      if (date === today) return;
      date = today;
      setState({ status: "loading" });
      const result = await readPublicCatalog(today, fetch, controller.signal);
      if (!controller.signal.aborted && date === today) setState(result);
    }
    const stop = observarHoyGt(load);
    const refresh = () => load(hoyEnGuatemala());
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      stop();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [attempt]);

  return <Escaparate state={state} published onRetry={() => setAttempt(n => n + 1)} />;
}
