"use client";

import { useState } from "react";
import { Escaparate } from "../components/Escaparate.tsx";
import { fixture } from "../lib/storefront.ts";
import { Products } from "./productos/Products.tsx";
import styles from "./productos/productos.module.css";

export function PagesHome() {
    const [showDemo, setShowDemo] = useState(false);

    return (
        <>
            <div className={styles.catalog}>
                <button type="button" onClick={() => setShowDemo(value => !value)}>
                    {showDemo ? "Volver a precios observados" : "Probar demo"}
                </button>
            </div>
            {showDemo ? (
                <Escaparate state={fixture} />
            ) : (
                <main className={styles.catalog}>
                    <header>
                        <h1>Precios observados</h1>
                    </header>
                    <Products readPrices={true} />
                </main>
            )}
        </>
    );
}