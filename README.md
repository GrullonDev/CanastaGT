# CanastaGT

Nombre de trabajo para un comparador de canastas de supermercado en Ciudad de Guatemala. El piloto busca responder si conviene comprar todo en una tienda o dividir la compra, después de sumar el traslado adicional.

**Estado:** demo de comparación con precios ficticios. No hay integración con tiendas, precios en vivo ni acuerdos comerciales.

## Piloto propuesto

- Semanas 1–2: confirmar permiso de uso de datos, seleccionar una zona y una canasta de hasta 50 productos; comenzar con 2–3 comercios.
- Semanas 3–6: registrar observaciones semanales por tienda, sucursal o canal; comparar opciones usando la misma canasta.
- Semanas 7–8: revisar ahorro neto, cobertura y costo de actualización. Solo considerar un MVP si el ahorro neto promedio supera 10% y hay al menos una vía acordada para obtener precios o una señal comercial concreta, sin confundirla con permiso de uso de datos.

Consulta el [plan de medición](docs/piloto.md), la [plantilla ficticia](data/precios.ejemplo.csv) y las [reglas para agentes](AGENTS.md).

## Demo de desarrollo en GitHub Pages

Usa Node.js 24 y ejecuta los comandos en la raíz del repositorio. Para trabajar en la raíz local `/`, usa `npm ci` y `npm run dev`. La exportación para Pages se activa solo en el comando de compilación indicado abajo.

```sh
npm ci
npm run lint
npm run typecheck
npm test
CANASTA_PAGES=1 npm run build
demo=$(mktemp -d)
cp -R out "$demo/CanastaGT"
python3 -m http.server 4173 --bind 127.0.0.1 --directory "$demo"
```

Abre [la demo local](http://127.0.0.1:4173/CanastaGT/) y detén el servidor con Ctrl+C al terminar. Comprueba que se carguen los scripts, la hoja de estilos y las dos fuentes sin errores y que aparezca el aviso de precios ficticios. Con un paquete de arroz y uno de frijol, cambia el traslado sin recargar la página.

| Traslado | Una tienda | Dos tiendas | Resultado |
| --- | --- | --- | --- |
| Q20.00 | Q300.00 | Q295.00 | Dividir ahorra Q5.00 |
| Q25.00 | Q300.00 | Q300.00 | Empate, se recomienda una tienda |
| Q30.00 | Q300.00 | Q305.00 | Dividir cuesta Q5.00 más |

Next.js lee `data/piloto.csv` en `app/page.tsx` durante la compilación. El navegador recibe los datos sintéticos y recalcula en `Comparador` sin consultar el CSV ni depender de un servidor Node.js. Para actualizar los datos hay que volver a compilar.

### Configuración inicial del repositorio

Antes de integrar en `develop`, un administrador debe configurar lo siguiente.

1. En **Settings → Pages → Build and deployment → Source**, elegir **GitHub Actions**.
2. En **Settings → Environments → github-pages → Deployment branches and tags**, elegir **Selected branches and tags** y permitir únicamente una regla de tipo **Branch** con el nombre exacto `develop`. No permitir etiquetas. Conservar las demás protecciones y revisores.

Los PR hacia `develop` solo validan. Un push a `develop` repite los controles y, si pasan, publica el contenido de `out/` en el entorno `github-pages`. El primer despliegue se espera tras integrar el PR. Verifica el enlace del despliegue sin sesión iniciada con los mismos tres casos antes de anunciar la URL pública. La demo existente es independiente.
