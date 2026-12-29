# Registro de plantillas

`public/muestra/template-registry.mjs` es la fuente única de las plantillas. Lo usan:

- `scripts/install-lobby-templates.mjs`: toma nombres y paletas para registrar las plantillas en el bundle del editor.
- `src/submissions.mjs`: sólo acepta envíos con una plantilla registrada.
- `src/admin.mjs`: muestra nombre, origen y licencia en el panel.
- `tests/template-registry.test.mjs`: verifica que el selector del editor (`#seg-plantilla` en `socio.html`), los nombres y paletas del bundle (`socio.js`) y las páginas de lobby coincidan con el registro.

## Campos

| Campo | Significado |
|---|---|
| `id` | Identificador usado en el editor, los enlaces (`pl=`), los ajustes por elemento (`<id>:lobby`) y los envíos. No cambiarlo una vez publicado. |
| `name` | Nombre visible. |
| `engine` | Motor que la dibuja: `socio`, `resort`, `bateupix`, `modern`, `signature`. |
| `origin` | `captura` (reconstruida desde HAR), `propio` u `original`. |
| `license` | Referencia a la autorización o licencia del diseño (contrato, ticket, enlace interno). Se ve en el panel; completala para cada plantilla de captura. |
| `lobby` | Página del lobby dentro de `public/muestra/`. |
| `palette` | Colores iniciales `primary`, `background`, `card` (obligatorio para las registradas por script). |
| `registration` | `bundle` (ya viene en el bundle) o `script` (la inyecta `install-lobby-templates.mjs`, en el orden del registro). |
| `editable` | `elements` (edición visual) y `content` (portada y secciones, sólo Resort). |

## Sumar una plantilla

1. Generá su página y recursos (ver los scripts `*-page.mjs` y `sanitize-*`).
2. Agregala al final de `TEMPLATES` con `registration: 'script'` y su paleta.
3. Agregá el generador de página en `install-lobby-templates.mjs` si usa un motor nuevo, y corré `node scripts/install-lobby-templates.mjs`.
4. `npm test`: el test de registro falla si falta el botón del selector, el nombre o la paleta en el bundle, o la página del lobby.
