"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Icono } from "../../components/Icono.tsx";
import { fechaCorta, formatoQ, plural } from "../../components/formato.ts";
import { IconoCatalogo } from "./IconosCatalogo.tsx";
import styles from "./catalogo.module.css";
import type {
  ApiErrorResponse,
  CatalogoResponse,
  NuevoProductoInput,
  Product,
  Store,
} from "./types.ts";
import {
  MAX_CATEGORIA,
  MAX_MARCA,
  MAX_NOMBRE,
  MAX_PRESENTACION,
  extraerCategorias,
  filtrarYOrdenarProductos,
  hoyEnGuatemala,
  observarHoyGt,
  validarNuevoProducto,
} from "./validacion.ts";

type EstadoCarga = "cargando" | "listo" | "error";

type Confirmacion = {
  producto: Product;
  tiendaNombre: string;
  ocultoPorFiltros: boolean;
};

function Monto({ centavos }: { centavos: number }) {
  const texto = formatoQ(centavos);
  if (texto.length <= "Q999,999.99".length) {
    return <span className={styles.montoFijo}>{texto}</span>;
  }
  const partes = texto.split(",");
  return (
    <span className={styles.montoQ}>
      {partes.map((parte, i) => (
        <Fragment key={i}>
          {i < partes.length - 1 ? `${parte},` : parte}
          {i < partes.length - 1 && <wbr />}
        </Fragment>
      ))}
    </span>
  );
}

const ORDEN_CAMPOS = [
  "storeId",
  "name",
  "presentation",
  "category",
  "brand",
  "price",
  "observedOn",
] as const;

type ResultadoConsulta =
  | { ok: true; data: CatalogoResponse }
  | { ok: false; abortado: boolean; mensaje: string };

async function consultarCatalogo(signal?: AbortSignal): Promise<ResultadoConsulta> {
  try {
    const res = await fetch("/api/catalogo", {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal,
    });
    const cuerpo = (await res.json().catch(() => null)) as
      | (CatalogoResponse & ApiErrorResponse)
      | null;
    if (!res.ok || !cuerpo || !Array.isArray(cuerpo.stores) || !Array.isArray(cuerpo.products)) {
      return {
        ok: false,
        abortado: false,
        mensaje:
          cuerpo?.error ?? "No pudimos cargar el catálogo en este momento. Intenta de nuevo.",
      };
    }
    return { ok: true, data: { stores: cuerpo.stores, products: cuerpo.products } };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, abortado: true, mensaje: "" };
    }
    return {
      ok: false,
      abortado: false,
      mensaje: "No hay conexión con el catálogo local. Revisa e intenta de nuevo.",
    };
  }
}

function AvisoLocal() {
  return (
    <span className="aviso">
      <Icono nombre="info" />
      Registros locales capturados a mano. No están publicados.
    </span>
  );
}

export default function Catalogo() {
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [estadoCarga, setEstadoCarga] = useState<EstadoCarga>("cargando");
  const [errorCarga, setErrorCarga] = useState<string>("");

  const [busqueda, setBusqueda] = useState("");
  const [tiendaFiltro, setTiendaFiltro] = useState<number | null>(null);
  const [categoriaFiltro, setCategoriaFiltro] = useState("");

  const [hoyGt, setHoyGt] = useState(() => hoyEnGuatemala());
  useEffect(() => {
    const cancelar = observarHoyGt(setHoyGt);
    const actualizar = () => setHoyGt(hoyEnGuatemala());
    window.addEventListener("focus", actualizar);
    document.addEventListener("visibilitychange", actualizar);
    return () => {
      cancelar();
      window.removeEventListener("focus", actualizar);
      document.removeEventListener("visibilitychange", actualizar);
    };
  }, []);

  const [form, setForm] = useState<NuevoProductoInput>(() => ({
    storeId: "",
    name: "",
    brand: "",
    category: "",
    presentation: "",
    price: "",
    observedOn: hoyGt,
  }));
  const [erroresCampo, setErroresCampo] = useState<Record<string, string>>({});
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null);

  const refsCampos = useRef<Record<string, HTMLInputElement | HTMLSelectElement | null>>({});

  const aplicarRespuestaCatalogo = useCallback((cuerpo: CatalogoResponse) => {
    setStores(cuerpo.stores);
    setProducts(cuerpo.products);
    setEstadoCarga("listo");
    setErrorCarga("");

    setForm(prev => {
      if (
        prev.storeId !== "" &&
        cuerpo.stores.some(s => String(s.id) === prev.storeId)
      ) {
        return prev;
      }
      return {
        ...prev,
        storeId: cuerpo.stores.length > 0 ? String(cuerpo.stores[0].id) : "",
      };
    });
  }, []);

  const cargarCatalogo = useCallback(
    async (opciones?: { silencioso?: boolean }) => {
      const silencioso = opciones?.silencioso ?? false;
      if (!silencioso) {
        setEstadoCarga("cargando");
        setErrorCarga("");
      }

      const resultado = await consultarCatalogo();
      if (!resultado.ok) {
        if (!silencioso && !resultado.abortado) {
          setEstadoCarga("error");
          setErrorCarga(resultado.mensaje);
        }
        return false;
      }

      aplicarRespuestaCatalogo(resultado.data);
      return true;
    },
    [aplicarRespuestaCatalogo],
  );

  useEffect(() => {
    const controller = new AbortController();
    let activo = true;

    async function iniciar() {
      const resultado = await consultarCatalogo(controller.signal);
      if (!activo || (!resultado.ok && resultado.abortado)) return;
      if (!resultado.ok) {
        setEstadoCarga("error");
        setErrorCarga(resultado.mensaje);
        return;
      }
      aplicarRespuestaCatalogo(resultado.data);
    }

    void iniciar();
    return () => {
      activo = false;
      controller.abort();
    };
  }, [aplicarRespuestaCatalogo]);

  const nombresTienda = useMemo(() => {
    const mapa = new Map<number, string>();
    for (const s of stores) {
      mapa.set(s.id, s.name);
    }
    return mapa;
  }, [stores]);

  const categoriasDisponibles = useMemo(() => extraerCategorias(products), [products]);

  const productosFiltrados = useMemo(
    () =>
      filtrarYOrdenarProductos(products, {
        busqueda,
        storeId: tiendaFiltro,
        category: categoriaFiltro,
      }),
    [products, busqueda, tiendaFiltro, categoriaFiltro],
  );

  const hayFiltrosActivos =
    busqueda.trim() !== "" || tiendaFiltro !== null || categoriaFiltro !== "";

  function limpiarFiltros() {
    setBusqueda("");
    setTiendaFiltro(null);
    setCategoriaFiltro("");
  }

  function actualizarCampo<K extends keyof NuevoProductoInput>(
    campo: K,
    valor: NuevoProductoInput[K],
  ) {
    setForm(prev => ({ ...prev, [campo]: valor }));
    setErroresCampo(prev => {
      if (!(campo in prev)) return prev;
      const siguiente = { ...prev };
      delete siguiente[campo];
      return siguiente;
    });
    if (errorGuardado) setErrorGuardado(null);
  }

  function enfocarPrimerError(errores: Record<string, string>) {
    for (const clave of ORDEN_CAMPOS) {
      if (errores[clave]) {
        refsCampos.current[clave]?.focus();
        return;
      }
    }
    const primera = Object.keys(errores)[0];
    if (primera) refsCampos.current[primera]?.focus();
  }

  async function enviarProducto() {
    if (guardando) return;
    setConfirmacion(null);
    setErrorGuardado(null);

    const fechaLimite = hoyEnGuatemala();
    setHoyGt(fechaLimite);
    const validacion = validarNuevoProducto(form, stores, fechaLimite);
    if (!validacion.ok) {
      setErroresCampo(validacion.errores);
      enfocarPrimerError(validacion.errores);
      return;
    }

    setErroresCampo({});
    setGuardando(true);

    try {
      const res = await fetch("/api/catalogo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validacion.payload),
      });

      const cuerpo = (await res.json().catch(() => null)) as
        | ({ product?: Product } & ApiErrorResponse)
        | null;

      if (res.status === 201 || (res.ok && cuerpo?.product)) {
        const creado = cuerpo?.product;
        if (!creado) {
          setErrorGuardado("El servidor respondió sin el producto guardado. Intenta de nuevo.");
          return;
        }

        const tiendaNombre =
          nombresTienda.get(creado.storeId) ?? `Supermercado #${creado.storeId}`;

        // Mantener la tienda seleccionada y limpiar los campos del producto recién creado.
        setForm(prev => ({
          storeId: String(creado.storeId),
          name: "",
          brand: "",
          category: "",
          presentation: "",
          price: "",
          observedOn: prev.observedOn || fechaLimite,
        }));

        const ocultoPorFiltros =
          filtrarYOrdenarProductos([creado], {
            busqueda,
            storeId: tiendaFiltro,
            category: categoriaFiltro,
          }).length === 0;

        setConfirmacion({
          producto: creado,
          tiendaNombre,
          ocultoPorFiltros,
        });

        const refrescado = await cargarCatalogo({ silencioso: true });
        if (!refrescado) {
          setProducts(prev => [creado, ...prev.filter(p => p.id !== creado.id)]);
        }
        return;
      }

      if (res.status === 400) {
        const campos = cuerpo?.fields ?? {};
        setErroresCampo(campos);
        setErrorGuardado(
          cuerpo?.error ?? "Revisa los campos marcados antes de guardar.",
        );
        if (Object.keys(campos).length > 0) {
          enfocarPrimerError(campos);
        }
        return;
      }

      setErrorGuardado(
        cuerpo?.error ??
          "No pudimos guardar el producto porque el servicio no está disponible. Tus datos siguen en el formulario.",
      );
    } catch {
      setErrorGuardado(
        "No pudimos conectar para guardar el producto. Tus datos siguen en el formulario; intenta de nuevo.",
      );
    } finally {
      setGuardando(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void enviarProducto();
  }

  function enfocarFormulario() {
    const destino =
      stores.length > 0 ? refsCampos.current.name : refsCampos.current.storeId;
    destino?.focus();
    destino?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <div className={styles.raiz}>
      <main className={styles.pagina}>
        <header className={styles.encabezado}>
          <div className={styles.encabezadoSup}>
            <p className={styles.marca}>
              <Icono nombre="shopping_basket" />
              CanastaGT
            </p>
            <div className={`${styles.avisoWrap} ${styles.avisoEscritorio}`}>
              <AvisoLocal />
            </div>
          </div>
          <h1 className={styles.titulo}>Catálogo de precios</h1>
          <p className={styles.subtitulo}>
            Consulta productos, presentaciones y precios recientes por supermercado, o agrega una observación local.
          </p>
          <a href="#agregar-producto" className={styles.atajoMovil}>
            <Icono nombre="add" />
            Agregar producto
          </a>
        </header>

        <section className={styles.columnaCatalogo} aria-labelledby="titulo-lista-catalogo">
          <div className={styles.panel}>
            <div className={styles.panelCabeza}>
              <h2 id="titulo-lista-catalogo" className={styles.tituloSeccion}>
                <Icono nombre="storefront" />
                Productos en catálogo
              </h2>
              {estadoCarga === "listo" && (
                <span className={styles.contador}>
                  {hayFiltrosActivos
                    ? `${productosFiltrados.length} de ${products.length}`
                    : plural(products.length, "producto", "productos")}
                </span>
              )}
            </div>

            <div className={styles.controlesBusqueda}>
              <div className={styles.grupoCampo}>
                <label className={styles.etiqueta} htmlFor="buscar-producto">
                  Buscar producto
                </label>
                <div className={styles.campoBusquedaWrap}>
                  <span className={styles.iconoIzq}>
                    <IconoCatalogo nombre="search" />
                  </span>
                  <input
                    id="buscar-producto"
                    type="text"
                    className={`${styles.campo} ${styles.campoConIcono}`}
                    placeholder="Ej. arroz, frijol, 500 g o marca"
                    autoComplete="off"
                    value={busqueda}
                    onChange={e => setBusqueda(e.target.value)}
                  />
                  {busqueda !== "" && (
                    <button
                      type="button"
                      className={styles.botonLimpiarCampo}
                      aria-label="Limpiar búsqueda"
                      onClick={() => setBusqueda("")}
                    >
                      <IconoCatalogo nombre="close" />
                    </button>
                  )}
                </div>
              </div>

              <div className={styles.filtrosFila}>
                <div className={styles.grupoCampo}>
                  <label className={styles.etiqueta} htmlFor="filtro-supermercado">
                    Supermercado
                  </label>
                  <select
                    id="filtro-supermercado"
                    className={styles.select}
                    value={tiendaFiltro === null ? "" : String(tiendaFiltro)}
                    onChange={e =>
                      setTiendaFiltro(e.target.value === "" ? null : Number(e.target.value))
                    }
                    disabled={estadoCarga === "cargando" && stores.length === 0}
                  >
                    <option value="">Todos los supermercados</option>
                    {stores.map(store => (
                      <option key={store.id} value={String(store.id)}>
                        {store.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.grupoCampo}>
                  <label className={styles.etiqueta} htmlFor="filtro-categoria">
                    Categoría
                  </label>
                  <select
                    id="filtro-categoria"
                    className={styles.select}
                    value={categoriaFiltro}
                    onChange={e => setCategoriaFiltro(e.target.value)}
                    disabled={estadoCarga === "cargando" && categoriasDisponibles.length === 0}
                  >
                    <option value="">Todas las categorías</option>
                    {categoriasDisponibles.map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {estadoCarga === "listo" && (
              <div className={styles.barraResumen}>
                <p className={styles.resumenTexto} role="status" aria-live="polite">
                  {products.length === 0
                    ? "Sin productos registrados."
                    : hayFiltrosActivos
                      ? `Mostrando ${productosFiltrados.length} de ${plural(products.length, "producto", "productos")}.`
                      : `Mostrando ${plural(productosFiltrados.length, "producto", "productos")}.`}
                </p>
                {hayFiltrosActivos && (
                  <button
                    type="button"
                    className={styles.botonSecundario}
                    onClick={limpiarFiltros}
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            )}

            {estadoCarga === "cargando" && (
              <div aria-busy="true" role="status" aria-live="polite">
                <div className={`${styles.estadoCaja} ${styles.estadoNeutro}`}>
                  <p className={styles.estadoCabeza}>
                    <Icono nombre="info" />
                    Cargando catálogo de precios…
                  </p>
                  <p className={styles.estadoTexto}>
                    Estamos consultando los supermercados y productos disponibles.
                  </p>
                </div>
                <ul className={styles.esqueletoLista} aria-hidden="true">
                  {[0, 1, 2].map(i => (
                    <li key={i} className={styles.esqueletoFila}>
                      <div className={styles.esqueletoBloque}>
                        <div className={styles.esqueletoLinea} />
                        <div className={`${styles.esqueletoLinea} ${styles.esqueletoLineaCorta}`} />
                      </div>
                      <div className={styles.esqueletoPrecio} />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {estadoCarga === "error" && (
              <div className={`${styles.estadoCaja} ${styles.estadoError}`} role="alert">
                <p className={styles.estadoCabeza}>
                  <Icono nombre="error" />
                  No pudimos cargar el catálogo
                </p>
                <p className={styles.estadoTexto}>{errorCarga}</p>
                <div className={styles.estadoAcciones}>
                  <button
                    type="button"
                    className={styles.botonSecundario}
                    onClick={() => void cargarCatalogo()}
                  >
                    Reintentar
                  </button>
                </div>
              </div>
            )}

            {estadoCarga === "listo" && products.length === 0 && (
              <div className={`${styles.estadoCaja} ${styles.estadoNeutro}`} role="status">
                <p className={styles.estadoCabeza}>
                  <Icono nombre="info" />
                  Todavía no hay productos en el catálogo
                </p>
                <p className={styles.estadoTexto}>
                  Agrega el primer producto desde el formulario para empezar a registrar precios por supermercado y fecha.
                </p>
                <div className={styles.estadoAcciones}>
                  <button
                    type="button"
                    className={styles.botonEnlace}
                    onClick={enfocarFormulario}
                  >
                    Agregar primer producto
                  </button>
                </div>
              </div>
            )}

            {estadoCarga === "listo" && products.length > 0 && productosFiltrados.length === 0 && (
              <div className={`${styles.estadoCaja} ${styles.estadoNeutro}`} role="status">
                <p className={styles.estadoCabeza}>
                  <Icono nombre="info" />
                  No encontramos coincidencias
                </p>
                <p className={styles.estadoTexto}>
                  Ningún producto coincide con la búsqueda o los filtros elegidos. Prueba limpiar los filtros o cambiar el texto.
                </p>
                <div className={styles.estadoAcciones}>
                  <button
                    type="button"
                    className={styles.botonSecundario}
                    onClick={limpiarFiltros}
                  >
                    Limpiar búsqueda y filtros
                  </button>
                </div>
              </div>
            )}

            {estadoCarga === "listo" && productosFiltrados.length > 0 && (
              <ul className={styles.lista} aria-label="Listado de productos del catálogo">
                {productosFiltrados.map(item => {
                  const tienda =
                    nombresTienda.get(item.storeId) ?? `Supermercado #${item.storeId}`;
                  return (
                    <li key={item.id} className={styles.productoFila}>
                      <div className={styles.productoInfo}>
                        <div className={styles.productoPrincipal}>
                          <span className={styles.productoNombre}>{item.name}</span>
                          <span className={styles.productoPresentacion}>· {item.presentation}</span>
                          {item.brand && (
                            <span className={styles.productoMarca}>· {item.brand}</span>
                          )}
                        </div>
                        <div className={styles.productoMeta}>
                          <span className={styles.tiendaTag}>
                            <Icono nombre="store" />
                            {tienda}
                          </span>
                          <span className={styles.categoriaChip}>{item.category}</span>
                          <time className={styles.fechaObs} dateTime={item.observedOn}>
                            Obs. {fechaCorta(item.observedOn)}
                          </time>
                        </div>
                      </div>

                      <div className={styles.productoPrecio}>
                        <span className={styles.precioValor}>
                          <Monto centavos={item.priceCents} />
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section
          id="agregar-producto"
          className={styles.columnaFormulario}
          aria-labelledby="titulo-agregar-producto"
        >
          <div className={styles.panel}>
            <div className={styles.panelCabeza}>
              <h2 id="titulo-agregar-producto" className={styles.tituloSeccion}>
                <Icono nombre="add" />
                Agregar producto
              </h2>
            </div>
            <p className={styles.formularioNota}>
              Registra una observación de precio en quetzales para un supermercado y presentación específica.
            </p>

            {confirmacion && (
              <div
                className={`${styles.estadoCaja} ${styles.estadoExito}`}
                role="status"
                aria-live="polite"
                style={{ marginBottom: 14, marginTop: 0 }}
              >
                <p className={styles.estadoCabeza}>
                  <Icono nombre="check_circle" />
                  Producto agregado
                </p>
                <p className={styles.estadoTexto}>
                  Se guardó{" "}
                  <strong>
                    {confirmacion.producto.name} · {confirmacion.producto.presentation}
                  </strong>{" "}
                  en {confirmacion.tiendaNombre} por{" "}
                  <strong>{formatoQ(confirmacion.producto.priceCents)}</strong>.
                  {confirmacion.ocultoPorFiltros
                    ? " Los filtros actuales de la lista ocultan este registro."
                    : ""}
                </p>
                {confirmacion.ocultoPorFiltros && (
                  <div className={styles.estadoAcciones}>
                    <button
                      type="button"
                      className={styles.botonSecundario}
                      onClick={() => {
                        setBusqueda("");
                        setCategoriaFiltro("");
                        setTiendaFiltro(confirmacion.producto.storeId);
                        setConfirmacion(prev =>
                          prev ? { ...prev, ocultoPorFiltros: false } : null,
                        );
                      }}
                    >
                      Ver en {confirmacion.tiendaNombre}
                    </button>
                  </div>
                )}
              </div>
            )}

            {errorGuardado && (
              <div
                className={`${styles.estadoCaja} ${styles.estadoError}`}
                role="alert"
                style={{ marginBottom: 14, marginTop: 0 }}
              >
                <p className={styles.estadoCabeza}>
                  <Icono nombre="error" />
                  No se pudo guardar el producto
                </p>
                <p className={styles.estadoTexto}>{errorGuardado}</p>
                <div className={styles.estadoAcciones}>
                  <button
                    type="button"
                    className={styles.botonSecundario}
                    disabled={guardando}
                    onClick={() => void enviarProducto()}
                  >
                    Reintentar
                  </button>
                </div>
              </div>
            )}

            <form className={styles.formulario} noValidate onSubmit={handleSubmit}>
              <div className={styles.grupoCampo}>
                <label className={styles.etiqueta} htmlFor="campo-supermercado">
                  Supermercado
                </label>
                <select
                  id="campo-supermercado"
                  ref={el => {
                    refsCampos.current.storeId = el;
                  }}
                  className={styles.select}
                  value={form.storeId}
                  onChange={e => actualizarCampo("storeId", e.target.value)}
                  disabled={stores.length === 0}
                  aria-invalid={erroresCampo.storeId ? true : undefined}
                  aria-describedby={erroresCampo.storeId ? "error-storeId" : undefined}
                >
                  {stores.length === 0 ? (
                    <option value="">Sin supermercados disponibles</option>
                  ) : (
                    stores.map(store => (
                      <option key={store.id} value={String(store.id)}>
                        {store.name}
                      </option>
                    ))
                  )}
                </select>
                {erroresCampo.storeId && (
                  <p id="error-storeId" className={styles.errorCampo}>
                    <Icono nombre="error" />
                    {erroresCampo.storeId}
                  </p>
                )}
              </div>

              <div className={styles.grupoCampo}>
                <label className={styles.etiqueta} htmlFor="campo-nombre">
                  Nombre del producto
                </label>
                <input
                  id="campo-nombre"
                  ref={el => {
                    refsCampos.current.name = el;
                  }}
                  type="text"
                  className={styles.campo}
                  maxLength={MAX_NOMBRE}
                  autoComplete="off"
                  placeholder="Ej. Arroz blanco"
                  value={form.name}
                  onChange={e => actualizarCampo("name", e.target.value)}
                  aria-invalid={erroresCampo.name ? true : undefined}
                  aria-describedby={erroresCampo.name ? "error-name" : undefined}
                />
                {erroresCampo.name && (
                  <p id="error-name" className={styles.errorCampo}>
                    <Icono nombre="error" />
                    {erroresCampo.name}
                  </p>
                )}
              </div>

              <div className={styles.grupoCampo}>
                <label className={styles.etiqueta} htmlFor="campo-presentacion">
                  Presentación
                </label>
                <input
                  id="campo-presentacion"
                  ref={el => {
                    refsCampos.current.presentation = el;
                  }}
                  type="text"
                  className={styles.campo}
                  maxLength={MAX_PRESENTACION}
                  autoComplete="off"
                  placeholder="Ej. 500 g o 1 L"
                  value={form.presentation}
                  onChange={e => actualizarCampo("presentation", e.target.value)}
                  aria-invalid={erroresCampo.presentation ? true : undefined}
                  aria-describedby={
                    erroresCampo.presentation
                      ? "ayuda-presentacion error-presentation"
                      : "ayuda-presentacion"
                  }
                />
                <p id="ayuda-presentacion" className={styles.ayuda}>
                  Indica cantidad y unidad exacta para no mezclar tamaños distintos.
                </p>
                {erroresCampo.presentation && (
                  <p id="error-presentation" className={styles.errorCampo}>
                    <Icono nombre="error" />
                    {erroresCampo.presentation}
                  </p>
                )}
              </div>

              <div className={styles.grupoCampo}>
                <label className={styles.etiqueta} htmlFor="campo-categoria">
                  Categoría
                </label>
                <input
                  id="campo-categoria"
                  ref={el => {
                    refsCampos.current.category = el;
                  }}
                  type="text"
                  list="categorias-catalogo"
                  className={styles.campo}
                  maxLength={MAX_CATEGORIA}
                  autoComplete="off"
                  placeholder="Ej. Granos básicos"
                  value={form.category}
                  onChange={e => actualizarCampo("category", e.target.value)}
                  aria-invalid={erroresCampo.category ? true : undefined}
                  aria-describedby={erroresCampo.category ? "error-category" : undefined}
                />
                <datalist id="categorias-catalogo">
                  {categoriasDisponibles.map(cat => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
                {erroresCampo.category && (
                  <p id="error-category" className={styles.errorCampo}>
                    <Icono nombre="error" />
                    {erroresCampo.category}
                  </p>
                )}
              </div>

              <div className={styles.grupoCampo}>
                <label className={styles.etiqueta} htmlFor="campo-marca">
                  Marca <span className={styles.opcional}>(opcional)</span>
                </label>
                <input
                  id="campo-marca"
                  ref={el => {
                    refsCampos.current.brand = el;
                  }}
                  type="text"
                  className={styles.campo}
                  maxLength={MAX_MARCA}
                  autoComplete="off"
                  placeholder="Ej. Marca ejemplo"
                  value={form.brand}
                  onChange={e => actualizarCampo("brand", e.target.value)}
                  aria-invalid={erroresCampo.brand ? true : undefined}
                  aria-describedby={erroresCampo.brand ? "error-brand" : undefined}
                />
                {erroresCampo.brand && (
                  <p id="error-brand" className={styles.errorCampo}>
                    <Icono nombre="error" />
                    {erroresCampo.brand}
                  </p>
                )}
              </div>

              <div className={styles.grupoCampo}>
                <label className={styles.etiqueta} htmlFor="campo-precio">
                  Precio en quetzales (GTQ)
                </label>
                <div className={styles.campoMoneda}>
                  <span className={styles.prefijo} aria-hidden="true">
                    Q
                  </span>
                  <input
                    id="campo-precio"
                    ref={el => {
                      refsCampos.current.price = el;
                    }}
                    type="text"
                    inputMode="decimal"
                    className={`${styles.campo} ${styles.campoConPrefijo}`}
                    autoComplete="off"
                    placeholder="12.50"
                    value={form.price}
                    onChange={e => actualizarCampo("price", e.target.value)}
                    aria-invalid={erroresCampo.price ? true : undefined}
                    aria-describedby={
                      erroresCampo.price ? "ayuda-precio error-price" : "ayuda-precio"
                    }
                  />
                </div>
                <p id="ayuda-precio" className={styles.ayuda}>
                  Usa punto o coma con hasta dos decimales, por ejemplo 12.50.
                </p>
                {erroresCampo.price && (
                  <p id="error-price" className={styles.errorCampo}>
                    <Icono nombre="error" />
                    {erroresCampo.price}
                  </p>
                )}
              </div>

              <div className={styles.grupoCampo}>
                <label className={styles.etiqueta} htmlFor="campo-fecha">
                  Fecha de observación
                </label>
                <input
                  id="campo-fecha"
                  ref={el => {
                    refsCampos.current.observedOn = el;
                  }}
                  type="date"
                  className={styles.campo}
                  max={hoyGt}
                  value={form.observedOn}
                  onChange={e => actualizarCampo("observedOn", e.target.value)}
                  aria-invalid={erroresCampo.observedOn ? true : undefined}
                  aria-describedby={
                    erroresCampo.observedOn ? "ayuda-fecha error-observedOn" : "ayuda-fecha"
                  }
                />
                <p id="ayuda-fecha" className={styles.ayuda}>
                  Fecha en Guatemala (sin fechas futuras).
                </p>
                {erroresCampo.observedOn && (
                  <p id="error-observedOn" className={styles.errorCampo}>
                    <Icono nombre="error" />
                    {erroresCampo.observedOn}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className={styles.botonPrimario}
                disabled={guardando || stores.length === 0}
              >
                {guardando ? "Guardando producto…" : "Agregar producto"}
              </button>
            </form>
          </div>
        </section>

        <div className={styles.pieWrap}>
          <footer><AvisoLocal /></footer>
        </div>
      </main>
    </div>
  );
}
