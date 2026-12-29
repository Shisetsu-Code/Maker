// Panel /admin: lista y detalle de los diseños enviados. Protegido con Cloudflare Access.
import { getTemplate } from '../public/muestra/template-registry.mjs';
import { json, HttpError, readBoundedJson, assertSameOrigin } from './http.mjs';
import { STATES, editorLink, objectKey } from './submissions.mjs';
import { ADMIN_HTML, ADMIN_CSS, ADMIN_JS } from './admin-ui.mjs';

const ADMIN_HEADERS = {
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY'
};
const PAGE_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

const decoder = new TextDecoder();
function base64url(value) {
  const normal = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(normal + '='.repeat((4 - (normal.length % 4)) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

const keyCache = new Map();
async function accessKeys(team, fetchImpl, refresh = false) {
  const cached = keyCache.get(team);
  if (!refresh && cached && cached.expires > Date.now()) return cached.keys;
  const response = await fetchImpl(`https://${team}/cdn-cgi/access/certs`);
  if (!response.ok) throw new HttpError(503, 'No se pudieron leer las claves de Cloudflare Access.');
  const { keys } = await response.json();
  keyCache.set(team, { keys: Array.isArray(keys) ? keys : [], expires: Date.now() + 60 * 60 * 1000 });
  return keyCache.get(team).keys;
}

/** Verifica el JWT que Cloudflare Access agrega a cada pedido autenticado. */
export async function verifyAccessToken(token, { team, aud, fetchImpl = fetch, now = Date.now() }) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3) throw new HttpError(401, 'Falta la sesión de Cloudflare Access.');
  let header, payload;
  try {
    header = JSON.parse(decoder.decode(base64url(parts[0])));
    payload = JSON.parse(decoder.decode(base64url(parts[1])));
  } catch { throw new HttpError(401, 'Sesión de Access inválida.'); }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new HttpError(401, 'Sesión de Access inválida.');
  let jwk = (await accessKeys(team, fetchImpl)).find(key => key.kid === header.kid);
  if (!jwk) jwk = (await accessKeys(team, fetchImpl, true)).find(key => key.kid === header.kid);
  if (!jwk) throw new HttpError(401, 'Sesión de Access inválida.');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, base64url(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!valid) throw new HttpError(401, 'Sesión de Access inválida.');
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (payload.iss !== `https://${team}` || !audiences.includes(aud)) throw new HttpError(403, 'Esta sesión no corresponde a este panel.');
  const seconds = now / 1000;
  if (typeof payload.exp !== 'number' || payload.exp <= seconds || (typeof payload.nbf === 'number' && payload.nbf > seconds + 60)) throw new HttpError(401, 'La sesión de Access venció.');
  return payload;
}

function cookie(request, name) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return null;
}

/** Falla cerrado: sin Access configurado, el panel sólo abre en loopback con ADMIN_LOCAL=1 (.dev.vars). */
export async function authorizeAdmin(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  if (env.ADMIN_LOCAL === '1' && LOCAL_HOSTS.has(url.hostname)) return { email: 'local' };
  const team = env.ACCESS_TEAM_DOMAIN, aud = env.ACCESS_AUD;
  if (!team || !aud || !/^[a-z\d-]+\.cloudflareaccess\.com$/.test(team)) throw new HttpError(503, 'El panel no está configurado. Definí ACCESS_TEAM_DOMAIN y ACCESS_AUD.');
  const token = request.headers.get('cf-access-jwt-assertion') || cookie(request, 'CF_Authorization');
  const payload = await verifyAccessToken(token, { team, aud, fetchImpl });
  const allowed = (env.ADMIN_EMAILS || '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean);
  const email = String(payload.email || '').toLowerCase();
  if (allowed.length && !allowed.includes(email)) throw new HttpError(403, 'Tu cuenta no tiene acceso a este panel.');
  return { email };
}

const LIST_COLUMNS = 'id, referencia, creado, actualizado, estado, plantilla, vista, dispositivo, marca, contacto_nombre, contacto_email, contacto_telefono, bytes';
const ID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

async function listDesigns(url, env) {
  const estado = STATES.includes(url.searchParams.get('estado')) ? url.searchParams.get('estado') : null;
  const query = (url.searchParams.get('q') || '').trim().slice(0, 80);
  const like = query ? '%' + query.replace(/[\\%_]/g, char => '\\' + char) + '%' : null;
  const [cursorDate, cursorId] = (url.searchParams.get('cursor') || '').split('|');
  const hasCursor = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(cursorDate || '') && ID.test(cursorId || '');
  const { results } = await env.DB.prepare(`SELECT ${LIST_COLUMNS} FROM disenos
    WHERE (?1 IS NULL OR estado = ?1)
      AND (?2 IS NULL OR referencia LIKE ?2 ESCAPE '\\' OR marca LIKE ?2 ESCAPE '\\' OR contacto_email LIKE ?2 ESCAPE '\\' OR contacto_nombre LIKE ?2 ESCAPE '\\')
      AND (?3 IS NULL OR creado < ?3 OR (creado = ?3 AND id < ?4))
    ORDER BY creado DESC, id DESC LIMIT 51`)
    .bind(estado, like, hasCursor ? cursorDate : null, hasCursor ? cursorId : null).all();
  const page = results.slice(0, 50).map(row => ({ ...row, plantilla_nombre: getTemplate(row.plantilla)?.name ?? row.plantilla }));
  const last = page.at(-1);
  return json({ ok: true, disenos: page, siguiente: results.length > 50 && last ? `${last.creado}|${last.id}` : null }, 200, ADMIN_HEADERS);
}

async function loadDesign(id, env) {
  const row = await env.DB.prepare('SELECT * FROM disenos WHERE id = ?1').bind(id).first();
  if (!row) throw new HttpError(404, 'No encontramos ese diseño.');
  const object = await env.DISENOS.get(objectKey(id));
  if (!object) throw new HttpError(404, 'El archivo del diseño no está disponible.');
  return { row, design: await object.json() };
}

async function updateDesign(request, id, env) {
  assertSameOrigin(request);
  const { value } = await readBoundedJson(request, 8 * 1024);
  if (!value || typeof value !== 'object') throw new HttpError(400, 'Cambio inválido.');
  if (value.estado !== undefined && !STATES.includes(value.estado)) throw new HttpError(422, 'Estado desconocido.');
  const notas = typeof value.notas === 'string' ? value.notas.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 2000) : undefined;
  const result = await env.DB.prepare('UPDATE disenos SET estado = COALESCE(?2, estado), notas = COALESCE(?3, notas), actualizado = ?4 WHERE id = ?1')
    .bind(id, value.estado ?? null, notas ?? null, new Date().toISOString()).run();
  if (!result.meta?.changes) throw new HttpError(404, 'No encontramos ese diseño.');
  return json({ ok: true }, 200, ADMIN_HEADERS);
}

/** Rutas /admin y /admin/api/*. Devuelve null si la ruta no es del panel. */
export async function handleAdmin(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  if (url.pathname !== '/admin' && !url.pathname.startsWith('/admin/')) return null;
  try {
    const user = await authorizeAdmin(request, env, fetchImpl);
    const method = request.method;
    if (url.pathname === '/admin' || url.pathname === '/admin/') {
      if (method !== 'GET' && method !== 'HEAD') throw new HttpError(405, 'Método no permitido.');
      return new Response(ADMIN_HTML, { headers: { ...ADMIN_HEADERS, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': PAGE_CSP } });
    }
    if (url.pathname === '/admin/app.js') return new Response(ADMIN_JS, { headers: { ...ADMIN_HEADERS, 'content-type': 'text/javascript; charset=utf-8' } });
    if (url.pathname === '/admin/app.css') return new Response(ADMIN_CSS, { headers: { ...ADMIN_HEADERS, 'content-type': 'text/css; charset=utf-8' } });
    if (!url.pathname.startsWith('/admin/api/')) throw new HttpError(404, 'No encontrado.');
    if (!env.DB || !env.DISENOS) throw new HttpError(503, 'Los envíos no están configurados en este entorno.');
    if (url.pathname === '/admin/api/sesion') return json({ ok: true, email: user.email }, 200, ADMIN_HEADERS);
    if (url.pathname === '/admin/api/disenos') {
      if (method !== 'GET') throw new HttpError(405, 'Método no permitido.');
      return await listDesigns(url, env);
    }
    const match = /^\/admin\/api\/disenos\/([^/]+)(\/descarga)?$/.exec(url.pathname);
    if (!match || !ID.test(match[1])) throw new HttpError(404, 'No encontrado.');
    const id = match[1];
    if (match[2]) {
      if (method !== 'GET') throw new HttpError(405, 'Método no permitido.');
      const { design } = await loadDesign(id, env);
      const file = { version: 2, referencia: design.referencia, plantilla: design.plantilla, marca: design.marca, ajustes: design.ajustes, elementos: design.elementos };
      return new Response(JSON.stringify(file, null, 2), { headers: { ...ADMIN_HEADERS, 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="diseno-${design.referencia}.json"` } });
    }
    if (method === 'PATCH') return await updateDesign(request, id, env);
    if (method !== 'GET') throw new HttpError(405, 'Método no permitido.');
    const { row, design } = await loadDesign(id, env);
    const template = getTemplate(design.plantilla);
    return json({ ok: true, registro: row, diseno: design, plantilla: template, enlaceEditor: editorLink(design) }, 200, ADMIN_HEADERS);
  } catch (error) {
    if (error instanceof HttpError) {
      if (url.pathname.startsWith('/admin/api/')) return json({ ok: false, error: error.message }, error.status, ADMIN_HEADERS);
      return new Response(error.message, { status: error.status, headers: { ...ADMIN_HEADERS, 'content-type': 'text/plain; charset=utf-8' } });
    }
    console.error(JSON.stringify({ event: 'admin-failed', path: url.pathname, message: String(error?.message || error).slice(0, 200) }));
    return json({ ok: false, error: 'Error interno del panel.' }, 500, ADMIN_HEADERS);
  }
}
