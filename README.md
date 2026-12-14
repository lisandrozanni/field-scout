# Field Scout

PWA para registrar monitoreos de plagas desde el celular, incluso sin señal. El mapa sugiere un lote según tu ubicación y cada carga queda guardada en el dispositivo hasta que se sincroniza. Tocá un lote para consultar su historial cuando tengas conexión.

**[Probá la app](https://field-scout-pied.vercel.app)** — Web en Vercel y API en Railway.

## Demo en el celular

https://github.com/user-attachments/assets/53f2e455-c728-4dea-9537-95e956251276

## Cómo correrlo en local

Necesitás Docker con Compose y Node.js 22.12 o posterior dentro de la rama 22.

Para levantar el backend (la API y PostgreSQL), corré esto desde la raíz del proyecto:

```bash
docker compose up --build
```

La API queda en `http://localhost:3000`. Al iniciar, ejecuta las migraciones y carga los cinco lotes de [lotes.geojson](api/data/lotes.geojson). Los volúmenes conservan los datos de PostgreSQL y las fotos. Podés ajustar la configuración con el [.env.example](.env.example).

Para levantar la web, abrí otra terminal y corré esto desde la raíz:

```bash
cd web
npm install
cp -n .env.example .env.local
npm run build
npm start -- --port 3001
```

Abrí `http://localhost:3001`. El service worker se genera con el build de producción. Si cambiás `NEXT_PUBLIC_API_URL` en `web/.env.local`, volvé a compilar. Para correr los tests ejecutá `npm test` desde `web`.

## Qué probar

1. Abrí la app con conexión y esperá que aparezcan los lotes. En Chrome como Safari podés instalarla desde **Compartir → Agregar a inicio**.
2. En **Depuración**, activá la simulación con los lotes originales. La Loma 1 y Callejón se detectan en sus puntos centrales. El borde entre La Loma 1 y La Loma 2 y el punto de Callejón con 100 m de precisión son ambiguos. El punto del camino queda fuera.
3. Apagá la simulación y tocá **Trasladar los lotes a mi ubicación**. Con permiso de GPS, podés caminar un poco y ver cómo cambia la detección.
4. Activá el modo avión y guardá una carga con foto. Volvé a conectarte con la app abierta y verificá en **Cargas** que pase de pendiente a sincronizada.

## Cómo funciona

- **Mapa y detección.** Leaflet muestra los lotes y tu ubicación sobre el mapa de OpenStreetMap. Turf hace el cálculo en el navegador y PostgreSQL guarda la geometría GeoJSON en `jsonb`. Se sugiere un lote si todo el círculo de precisión cae dentro de él y no toca otro. En los demás casos elegís el lote en el formulario.
- **Actualización de lotes.** La app muestra primero los lotes guardados en IndexedDB. Al abrir con conexión o al reconectar, pide el catálogo completo en `GET /fields` como GeoJSON. Si la respuesta es válida, reemplaza la copia local en una sola transacción. Sin conexión o si falla la consulta, sigue usando la última copia guardada.
- **Offline.** Next.js y TypeScript organizan la web. Serwist guarda la interfaz y las teselas visitadas. Dexie guarda las cargas en IndexedDB.
- **iOS.** Safari en iPhone carece de Background Sync, una función que Chrome en Android puede usar para reintentar envíos en segundo plano. Field Scout guarda las cargas pendientes en IndexedDB y las retoma al abrir la app con conexión o al reconectar mientras está abierta.
- **Sincronización.** La app intenta enviar las cargas en serie al abrir, al reconectar, al guardar o con el botón **Sincronizar ahora**. Un fallo temporal deja la carga pendiente para el próximo intento. La app usa un bloqueo entre pestañas cuando está disponible. NestJS valida el registro y TypeORM lo guarda en PostgreSQL. Si se corta la red después de guardar, el cliente reenvía el mismo UUID y el servidor devuelve el registro existente con `200`, sin duplicarlo. Una carga nueva devuelve `201`.

## Mejoras propuestas

- Descargar el mapa de una zona antes de salir al campo, con un proveedor que permita guardarlo para usarlo sin señal.
- Mostrar mensajes de validación propios debajo de cada campo y llevar el foco al primer error.
- Reintentar envíos en segundo plano con Background Sync en los navegadores compatibles.
