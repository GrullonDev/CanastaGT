# Catálogo privado en la Mac

La app local corre por separado del comparador. Usa Node.js 24 o posterior, Podman con máquina activa y un proveedor de Compose. Los comandos se ejecutan desde la raíz del repositorio.

```sh
npm ci
npm run catalogo:setup
# Edita CATALOG_STORE_1 a CATALOG_STORE_4 en .env si corresponde.
podman compose -f compose.catalogo.yml up -d
npm run catalogo
```

Abre http://127.0.0.1:3100/. Guarda los productos manualmente. El catálogo empieza vacío. Los identificadores 1 a 4 corresponden por defecto a La Torre, Paiz, Walmart y Maxi Despensa. Se conserva la configuración existente de .env. Los identificadores son estables: cambiar el nombre de una tienda cambia la etiqueta de todas sus observaciones. No intercambies las etiquetas si deseas mantener la asociación. Las categorías son texto libre.

El primer setup genera una contraseña aleatoria en .env y nunca sobrescribe ese archivo. No publiques .env. Conserva la misma contraseña y el mismo COMPOSE_PROJECT_NAME para reutilizar la base. CATALOG_DB_PORT y CATALOG_PORT controlan los puertos locales. La API usa el cliente psql de la imagen PostgreSQL 16 mediante Podman Compose. El cliente recibe la consulta y el parámetro por entrada estándar. No se instala un controlador adicional en la aplicación.

El arranque ejecuta `npm run catalogo:migrate`. La creación de la tabla es repetible. Guarda precios de Q0.01 a Q9999999.99 como centavos enteros. Acepta punto o coma decimal, sin separadores de miles. La fecha de observación no puede superar el día actual en Guatemala. Un envío idéntico para la misma fecha y tienda devuelve el mismo registro. Cada presentación se conserva por separado.

## Parar y volver a iniciar

Detén Next con Ctrl+C. Ejecuta `podman compose -f compose.catalogo.yml down` sin eliminar los volúmenes. Repite los dos últimos comandos de arranque. El volumen datos pertenece al proyecto Compose. Usar la opción de eliminación de volúmenes borraría las compras guardadas.

## Verificación con datos ficticios

Usa una copia de QA aislada y puertos libres. Ejecuta la prueba de escritura solo después de verificar que la base de QA comienza vacía.

```sh
export COMPOSE_PROJECT_NAME=canasta-qa CATALOG_DB_PORT=55432 CATALOG_PORT=3990
npm run catalogo:setup
podman compose -f compose.catalogo.yml up -d
npm run catalogo:migrate
node --env-file=.env catalog/test/persistence.ts write
podman compose -f compose.catalogo.yml down
podman compose -f compose.catalogo.yml up -d
npm run catalogo:migrate
node --env-file=.env catalog/test/persistence.ts read
podman compose -f compose.catalogo.yml down
```

La compilación `CANASTA_PAGES=1 npm run build` usa la app raíz y no necesita iniciar la base. No copies el directorio catalog al sitio estático.

## Revisión privada y publicación

Ejecuta `python3 -B scripts/revision.py /ruta/privada/canastagt-precios-revision-v5.csv` desde la raíz. El informe se imprime localmente. No escribe en PostgreSQL ni en Firebase. La cobertura cuenta tiendas distintas con precio normal por grupo marcado. Una coincidencia no acredita equivalencia, disponibilidad ni permiso de reutilización. Las filas promocionales se informan aparte. Verifica los EAN contra la fuente, conservando los ceros iniciales.

Firebase Realtime Database reserva `/review` para borradores privados. Solo una operación administrativa puede escribir. El único nodo de lectura pública es `/catalog/public` cuando sus indicadores `approved` y `reuseConfirmed` son booleanos verdaderos. Su campo `data` contiene el estado listo de `lib/storefront.ts`. No incluyas notas de revisión ni borradores en ese nodo. Pages usa exclusivamente el ejemplo ficticio. Publicar datos reales requiere aprobación de Jorge y confirmación de reutilización.

Para probar las reglas con datos ficticios, desde la raíz y con Firebase CLI y Java instalados:

    GCLOUD_PROJECT=demo-canasta firebase emulators:exec --only database --project demo-canasta 'node scripts/firebase-qa.ts'
    python3 -B -m unittest discover -s scripts -q

## Lector público de Pages

La portada mantiene la demostración. Solo una compilación con `CANASTA_PUBLIC_CATALOG=1` selecciona el lector de la portada. No se configura esta variable en el workflow. El navegador solo solicita `GET https://canasta-gt-default-rtdb.firebaseio.com/catalog/public.json` sin credenciales, redirecciones ni caché. Al fallar permite reintentar y no muestra datos de demostración.

La copia requiere `approved: true`, `reuseConfirmed: true` y `data` conforme a `StorefrontState` con estado `ready`. La fecha de la copia y las observaciones son fechas ISO de Guatemala. Cada precio normal debe tener `confirmed: true`, `available: true`, `condition: ""`, `price` en centavos enteros positivos, fecha de observación `from` y vigencia inclusiva `until`. La fecha de consulta se calcula en Guatemala. Si la observación más reciente no es elegible, el lector no recupera precios anteriores. No se infieren disponibilidad, vigencia ni confirmación. Las promociones se mantienen fuera de la copia.

La prueba del emulador indicada arriba redirige la petición del lector al proyecto de demostración en loopback con datos sintéticos. La prueba de red simula una desconexión. El lector del navegador no administra datos.

### Observaciones históricas

La copia aprobada admite una lista opcional `data.references` independiente de `data.products` y `data.rows`. Cada referencia contiene `name`, `brand`, `size`, `unit`, `store`, `branch`, fecha ISO `from`, precio normal `price` en centavos, `kind: "normal"`, `condition: ""` y `source` con la URL HTTPS de la ficha de esa tienda. El nombre, marca, variante y presentación se revisan antes de incluirlos. Las referencias se muestran con su sucursal y fecha, sin afirmaciones de disponibilidad ni vigencia.

Una copia que solo presenta referencias deja vacías las listas de productos y precios para recomendaciones. El lector admite su omisión por Realtime Database. Solo los precios de `data.rows` validados para la fecha de consulta pueden participar en una canasta. Ningún precio descartado pasa automáticamente a la lista histórica.

### Catálogo de productos en Pages

El workflow de Pages define `CANASTA_PAGES=1` al compilar. `app/productos/page.tsx` lee esa variable y activa en el navegador la consulta anónima a `/catalog/public.json` de la instancia configurada. La portada conserva su comparador ficticio. No se requiere ninguna credencial ni otra variable. La ruta publicada es `/CanastaGT/productos.html`.

El listado estático conserva todas las variantes y tiendas. Solo se muestra una referencia cuando existe una única coincidencia entre tienda, nombre completo (nombre y marca separados por un espacio) y presentación (cantidad y unidad). Ninguna referencia se incorpora a la canasta. Sin autorización, en caso de error o ante una respuesta vacía, se conserva el texto «Precio por confirmar». No hay precios reales en el build.

Las pruebas de Chrome en macOS usan la exportación y el emulador local del proyecto demo-canasta. Se intercepta la solicitud del navegador y se entrega la respuesta anónima del emulador. Los datos son sintéticos. El trabajo catalog-qa solo corre en pull requests y no despliega.
