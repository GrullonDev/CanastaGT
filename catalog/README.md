# Catálogo privado en la Mac

La app local corre por separado del comparador. Usa Node.js 24 o posterior, Podman con máquina activa y un proveedor de Compose. Los comandos se ejecutan desde la raíz del repositorio.

```sh
npm ci
npm run catalogo:setup
# Edita CATALOG_STORE_1 y CATALOG_STORE_2 en .env si corresponde.
podman compose -f compose.catalogo.yml up -d
npm run catalogo
```

Abre http://127.0.0.1:3100/. Guarda los productos manualmente. El catálogo empieza vacío. Los identificadores 1 y 2 son estables: cambiar el nombre de una tienda cambia la etiqueta de todas sus observaciones. No intercambies las etiquetas si deseas mantener la asociación. Las categorías son texto libre.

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
