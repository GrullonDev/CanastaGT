// Ejercita el manejador real del campo de paquetes de components/Comparador.tsx,
// sin navegador ni dependencias nuevas: se sustituyen solo useMemo y useState de
// React por versiones síncronas y se llama al componente como una función.
// La prueba de la función pura vive en cantidad.test.ts; esta vigila que el
// componente no altere lo escrito antes de leerlo.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import ts from "typescript";

type Nodo = { props: Record<string, unknown> };
type Evento = { target: { value: string } };

const valores: unknown[] = [];
let siguiente = 0;

const hooks = {
  useMemo: <T,>(calcular: () => T): T => calcular(),
  useState: <T,>(inicial: T | (() => T)) => {
    const k = siguiente++;
    if (!(k in valores)) valores[k] = typeof inicial === "function" ? (inicial as () => T)() : inicial;
    const asignar = (nuevo: T | ((previo: T) => T)) => {
      valores[k] = typeof nuevo === "function" ? (nuevo as (previo: T) => T)(valores[k] as T) : nuevo;
    };
    return [valores[k] as T, asignar] as const;
  },
};
(globalThis as Record<string, unknown>).__hooksDePrueba = hooks;

registerHooks({
  // Solo Comparador.tsx recibe los hooks de prueba; el resto de módulos no cambia.
  resolve: (especificador, contexto, siguienteResolve) =>
    especificador === "react" && contexto.parentURL?.endsWith("Comparador.tsx")
      ? {
          url: "data:text/javascript,export const {useMemo,useState}=globalThis.__hooksDePrueba",
          shortCircuit: true,
        }
      : siguienteResolve(especificador, contexto),
  // Node no transpila JSX: se hace con el TypeScript ya instalado.
  load: (url, contexto, siguienteLoad) =>
    url.endsWith(".tsx")
      ? {
          format: "module",
          shortCircuit: true,
          source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
            compilerOptions: {
              jsx: ts.JsxEmit.ReactJSX,
              module: ts.ModuleKind.ESNext,
              target: ts.ScriptTarget.ES2022,
            },
          }).outputText,
        }
      : siguienteLoad(url, contexto),
});

const { Comparador } = await import("../components/Comparador.tsx");
const { parseCsv } = await import("../lib/engine.ts");
const filas = parseCsv(readFileSync(new URL("../data/piloto.csv", import.meta.url), "utf8"));

function aplanar(nodo: unknown): Nodo[] {
  if (Array.isArray(nodo)) return nodo.flatMap(aplanar);
  if (typeof nodo === "object" && nodo !== null && "props" in nodo) {
    const n = nodo as Nodo;
    return [n, ...aplanar(n.props.children)];
  }
  return [];
}

function pintar(): Nodo[] {
  siguiente = 0;
  return aplanar(Comparador({ rows: filas, date: "2026-12-12" }));
}

function campoArroz() {
  const nombre = "Paquetes de Arroz 1000 g";
  const nodo = pintar().find(n => n.props["aria-label"] === nombre);
  if (!nodo) throw new Error(`No se encontró el campo "${nombre}" en Comparador.tsx`);
  const { onChange } = nodo.props;
  if (typeof onChange !== "function") throw new Error(`El campo "${nombre}" no tiene manejador onChange`);
  return {
    props: nodo.props,
    escribir: (texto: string) => (onChange as (e: Evento) => void)({ target: { value: texto } }),
  };
}

function tipoDeResultado(): string {
  const nodo = pintar().find(n => "estado" in n.props);
  if (!nodo) throw new Error("No se encontró el componente de resultado con su estado");
  return (nodo.props.estado as { tipo: string }).tipo;
}

beforeEach(() => {
  valores.length = 0;
});

test("un valor inicial válido compara", () => {
  assert.equal(tipoDeResultado(), "listo");
});

test("las cantidades inválidas se conservan, marcan error y no comparan", () => {
  for (const texto of ["1.5", "1,5", "-3", "abc", "1e1", "100", ""]) {
    campoArroz().escribir(texto);
    const { props } = campoArroz();
    assert.equal(props.value, texto, `"${texto}" se alteró al escribirlo`);
    assert.equal(props["aria-invalid"], true, `"${texto}" no se marcó como inválido`);
    assert.equal(tipoDeResultado(), "invalido", `"${texto}" no debía comparar`);
  }
});

test("al corregir la cantidad vuelve a comparar", () => {
  campoArroz().escribir("1.5");
  assert.equal(tipoDeResultado(), "invalido");
  for (const texto of ["2", "0", "99"]) {
    campoArroz().escribir(texto);
    assert.equal(campoArroz().props.value, texto);
    assert.notEqual(campoArroz().props["aria-invalid"], true);
    assert.notEqual(tipoDeResultado(), "invalido");
  }
});
