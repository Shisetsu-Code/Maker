# Envío de diseños y panel de administración

## Cómo funciona

1. El cliente arma su casino en el editor y completa **Enviar diseño** (al final del panel): nombre, email, teléfono opcional y comentario.
2. El navegador manda a `POST /api/disenos` la plantilla, la vista, el dispositivo, la marca (colores, nombre y logo), los ajustes de tipografía y fondo, y los cambios por elemento.
3. El Worker vuelve a validar todo con las mismas reglas del editor (`design-settings.mjs`, `element-settings.mjs`, `template-registry.mjs`) más las de `src/submissions.mjs`. Guarda el diseño completo en R2 (`disenos/<id>.json`) y una fila de índice en D1. El cliente recibe una referencia del tipo `MK-7F3K2Q`.
4. Vos lo ves en **`/admin`**: lista con filtros y búsqueda, detalle con contacto, plantilla, colores, logo, fondo, portada y cambios por elemento, estado (`nuevo`, `revisando`, `aprobado`, `descartado`) y notas internas.
   - **Abrir en el editor** abre el personalizador con la plantilla, la vista y los colores del cliente.
   - **Descargar ajustes (JSON)** baja un archivo que el editor acepta en **Cargar ajustes**, con el fondo, la portada y los cambios por elemento. El logo se ve en el panel; para cargarlo en el editor hay que subirlo a mano.

## Seguridad

| Riesgo | Medida |
|---|---|
| Envíos desde otros sitios (CSRF, bots) | `Origin` y `Sec-Fetch-Site` deben ser del mismo sitio; sin `Origin` se rechaza (403). Campo trampa oculto para bots. |
| Ráfagas y abuso | Límite de 5 envíos por minuto por IP (`ENVIOS_LIMITE`, 429). |
| Cuerpos enormes | Máximo 20 MB, leído en streaming sin confiar en `Content-Length` (413). Sólo `application/json` (415). |
| Datos inválidos o maliciosos | Lista blanca de claves; colores hex; textos sin caracteres de control ni de dirección (bidi); imágenes sólo `data:` PNG/JPEG/WebP en base64 con tope de tamaño. SVG sólo en el logo, sin `<` `>` literales, y marcado para revisión. Plantillas sólo del registro. |
| XSS en el panel | El panel inserta todo con `textContent`; las imágenes sólo como `data:` verificadas en `<img>`; CSP `default-src 'none'; script-src 'self'`, `frame-ancestors 'none'`. Un test impide `innerHTML` en el script del panel. |
| Acceso al panel | Cloudflare Access con verificación del JWT en el Worker (firma RS256, `aud`, `iss`, vencimiento) y lista opcional de emails `ADMIN_EMAILS`. Sin configuración, el panel responde 503 (falla cerrado). |
| Archivos huérfanos | Si falla el índice en D1, se borra el objeto de R2. |
| Datos personales | El contacto vive en D1/R2 privados. Los logs registran id, plantilla y tamaño, nunca el contacto. `/admin` responde con `no-store` y `noindex`. |

## Puesta en marcha en Cloudflare

1. **Base y bucket.** Crealos una vez:

   ```sh
   npx wrangler d1 create maker-disenos
   npx wrangler r2 bucket create maker-disenos
   ```

   Copiá el `database_id` que imprime el primer comando dentro de la entrada `d1_databases` de `wrangler.jsonc` y subí ese cambio. (Si lo omitís, Wrangler ofrece crear los recursos en el primer deploy.) Después aplicá la tabla:

   ```sh
   npm run db:migrate
   ```

2. **Cloudflare Access** (Zero Trust → Access → Applications → Add → Self-hosted):
   - Dominio: el del Worker, ruta `admin` (cubre `/admin` y `/admin/*`). Agregá otra aplicación igual con la ruta `admin/*` si tu panel de Access lo pide por separado.
   - Política: *Allow* sólo para tus emails.
   - Copiá el **Application Audience (AUD) Tag** y el dominio del equipo (`<equipo>.cloudflareaccess.com`).
3. **Variables** en `wrangler.jsonc` (o en el panel del Worker): `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` y, opcional, `ADMIN_EMAILS`. No son secretos, pero sin ellas el panel queda cerrado.
4. Publicá y entrá a `https://<tu-worker>/admin`: Access te pide el código por email y el Worker verifica el token.

## Desarrollo local

```sh
copy .dev.vars.example .dev.vars   # ADMIN_LOCAL=1: abre /admin sin Access, sólo en 127.0.0.1/localhost
npm run db:migrate:local
npm run dev
```

Abrí `http://127.0.0.1:8787/muestra/socio.html`, enviá un diseño y miralo en `http://127.0.0.1:8787/admin`. Los datos locales quedan en `.wrangler/state` (ignorado por git).

## Próximos pasos previstos

- Vista de revisión aislada: abrir el diseño completo (logo, fondo y cambios) sin pisar el editor del navegador del administrador.
- Aviso por email o webhook al recibir un envío.
- Cobro y publicación automática a partir del estado `aprobado`.
