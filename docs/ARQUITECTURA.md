# Arquitectura y mantenimiento

## Capas

- `public/muestra/socio.js`: personalizador original adaptado y selector de vistas. Es un bundle capturado; editar mediante adaptadores reproducibles y cambios puntuales.
- `template-picker.js/css`: desplegable nativo de plantillas con el tema del editor. Toma sus opciones del registro existente y sincroniza selección, teclado y estado deshabilitado. `install-template-picker.mjs` lo instala desde el flujo de generación de plantillas.
- `modern-lobbies-page.mjs` y `modern-lobbies.js/css`: vistas de Fenarys, Fortuna SJK, RavenBet y LuckRex sobre el controlador común, con catálogos locales separados. Ver [recuperación y sanitización](FENARYS-FORTUNA-RAVENBET-LUCKREX.md).
- `signature-lobbies-page.mjs`, `signature-lobbies.js/css` y `signature-catalog.mjs`: diseños originales Aureum, Kitsune y Orbit, con portadas propias, catálogo local curado y controlador compartido entre los tres. El instalador registra paletas, nombres y rutas; las vistas conservan `window.__demo`, `data-catalog` y `design-editor.js` para la personalización y edición visual. Ver [diseños Signature](SIGNATURE.md).
- `design-settings.mjs`: normaliza tipografía, fondos y contenido importado; genera CSS limitado a valores permitidos.
- `design-editor.js`: monta controles, persiste ajustes y comunica vistas mediante mensajes del mismo origen. Las vistas aceptan cambios sólo desde su padre.
- `element-settings.mjs`, `element-store.mjs`, `element-editor.js` y `element-view.js`: edición visual por plantilla/pantalla con IndexedDB, historial, restauración y recursos incluidos en archivos. Ver [edición visual](EDICION-VISUAL.md).
- `content-settings.mjs`: textos acotados, imágenes data locales y secciones permitidas; elimina claves y secciones desconocidas.
- `content-editor.js`: portada y orden de Resort. Los textos se asignan con `textContent`. No se interpreta HTML del usuario.
- `resort.html/css/js`: lobby propio; catálogo curado, búsqueda, favoritos y vistas de juego local.
- `bateupix.js`: controlador común de Bateupix, Cobraya, Lunabet, Multisala, Pinaplay, Celuapuestas40, Bet30 y CasinoTower30; cada plantilla carga su catálogo y recursos locales. Pinaplay añade colecciones y portadas móviles; Celuapuestas40 añade accesos por experiencia y categorías. Ver [Cobraya/Lunabet](COBRAYA-LUNABET.md), [Multisala](MULTISALA.md), [Pinaplay](PINAPLAY.md), [Celuapuestas40](CELUAPUESTAS40.md) y [Bet30/CasinoTower30](BET30-CASINOTOWER30.md).
- `template-registry.mjs`: registro único de plantillas (id, nombre, motor, origen, licencia, lobby y paleta). Ver [Registro de plantillas](PLANTILLAS.md).
- `submit-design.js/css`: formulario «Enviar diseño» al final del panel del editor.
- `src/worker.mjs` y `src/demo-api.mjs`: recursos estáticos, alias de miniaturas, cabeceras de seguridad y contratos de demostración. Sin servicios de apuestas.
- `src/submissions.mjs`, `src/admin.mjs`, `src/admin-ui.mjs` y `src/http.mjs`: recepción y validación de diseños (D1 + R2) y panel `/admin` con Cloudflare Access. Ver [Envío de diseños](ENVIOS.md). La tabla está en `migrations/`.

## Datos

El código de marca se conserva en el hash original. Los ajustes adicionales usan `rushybet:design-extras:v1` en localStorage; se normalizan al leer, importar o editar. Las imágenes se guardan como data URL comprimidas. Los ajustes se comparten por JSON; no se sincronizan entre equipos automáticamente.

La tipografía se aplica con CSS y tamaños base medidos sin escala. Los textos anidados y nuevos usan la misma escala, evitando multiplicaciones sucesivas. Las fuentes están recuperadas localmente.

## Recuperación de capturas

```sh
node scripts/recover.mjs --out public "captura1.har" "captura2.har"
node scripts/adapt-demo.mjs
node scripts/add-template.mjs
npm run check:assets
```

Los HAR permanecen fuera del repositorio. El manifiesto intermedio se genera en `work/`. El adaptador instala el editor y la descarga de ajustes; `add-template.mjs` registra Resort y no sobrescribe sus archivos propios. Antes de publicar una nueva captura, revisar conflictos, recursos faltantes y pruebas de navegador.

## Regenerar las plantillas originales

`node scripts/install-lobby-templates.mjs` genera también `aureum.html`, `kitsune.html` y `orbit.html`, y mantiene las veinte opciones del selector. Modificar el generador, los estilos o el controlador; los HTML se regeneran. Las imágenes de juegos se reutilizan desde recursos locales y las portadas viven en `public/muestra/signature/assets/`. No se agregan dependencias ni servicios externos.

## Añadir una sección Resort

Añadir la sección al HTML y a `SECTION_NAMES`; extender el mapa de nodos en `applyContent`, incluir un valor inicial y probar ocultado/orden/restablecimiento. No mover elementos dentro del árbol de un componente React: Resort usa DOM propio para esta función.
