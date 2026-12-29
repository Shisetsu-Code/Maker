// Envío de diseños desde el editor: validación, normalización y guardado (D1 + R2).
// Todo lo que entra se vuelve a normalizar acá con las mismas reglas del navegador:
// el servidor nunca confía en lo que el editor dice haber validado.
import { getTemplate, SCREENS, DEVICES } from '../public/muestra/template-registry.mjs';
import { normalizeSettings } from '../public/muestra/design-settings.mjs';
import { normalizeElements } from '../public/muestra/element-settings.mjs';
import { json, HttpError, readBoundedJson, assertSameOrigin, clientAddress } from './http.mjs';

export const MAX_SUBMISSION_BYTES = 20 * 1024 * 1024;
export const STATES = Object.freeze(['nuevo', 'revisando', 'aprobado', 'descartado']);

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g;
const text = (value, max) => (typeof value === 'string' ? value.replace(CONTROL, '').trim().slice(0, max) : '');
const line = (value, max) => text(value, max).replace(/[\r\n\t]+/g, ' ');
const HEX = /^#?([\da-f]{6})$/i;
const hex = value => { const match = HEX.exec(typeof value === 'string' ? value : ''); return match ? '#' + match[1].toLowerCase() : null; };
const RASTER = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const SVG = /^data:image\/svg\+xml(?:;charset=utf-8)?(?:;base64,[A-Za-z0-9+/=]+|,[^<>]*?)$/i;
const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?)+$/i;
const PHONE = /^\+?[\d\s().-]{6,24}$/;

/** Colores y opciones de marca del personalizador (`G.per` del bundle). Sólo pasan claves conocidas. */
export function normalizeBrand(value) {
  const per = value && typeof value === 'object' ? value : {};
  const colorOrAuto = key => (per[key] === 'auto' ? 'auto' : hex(per[key]) ?? 'auto');
  const out = {
    p: hex(per.p) ?? '#ff5500',
    b: colorOrAuto('b'),
    ba: /^[a-z]{1,20}$/.test(per.ba ?? '') ? per.ba : 'liso',
    f: hex(per.f) ?? '#0f0f0f',
    t: colorOrAuto('t'),
    tb: per.tb === true,
    s: colorOrAuto('s'),
    x: ['calido', 'neutro', 'frio'].includes(per.x) ? per.x : 'calido',
    im: per.im !== false,
    ic: /^[a-z]{1,4}$/.test(per.ic ?? '') ? per.ic : 'p',
    n: line(per.n, 60)
  };
  return out;
}

export function normalizeLogo(value) {
  if (!value || typeof value !== 'object') return null;
  const image = data => (typeof data === 'string' && ((data.length <= 2_000_000 && RASTER.test(data)) || (data.length <= 400_000 && SVG.test(data))) ? data : null);
  const dataUrl = image(value.dataUrl);
  if (!dataUrl) return null;
  const ratio = Number(value.proporcion);
  return {
    dataUrl,
    original: image(value.original),
    archivo: line(value.archivo, 80).replace(/[^\w .()-]/g, '') || 'logo',
    proporcion: Number.isFinite(ratio) && ratio > 0 ? Math.min(20, Math.max(0.05, ratio)) : 4,
    svg: dataUrl.startsWith('data:image/svg')
  };
}

export function normalizeContact(value) {
  const contact = value && typeof value === 'object' ? value : {};
  const errors = [];
  const nombre = line(contact.nombre, 80);
  const email = line(contact.email, 120).toLowerCase();
  const telefono = line(contact.telefono, 24);
  const comentario = text(contact.comentario, 1000);
  if (nombre.length < 2) errors.push('Escribí tu nombre.');
  if (!EMAIL.test(email)) errors.push('Revisá el email de contacto.');
  if (telefono && !PHONE.test(telefono)) errors.push('Revisá el teléfono.');
  return { value: { nombre, email, telefono, comentario }, errors };
}

/** Valida un envío completo. Devuelve `{ ok, value }` o `{ ok:false, errors }`. */
export function normalizeSubmission(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['Envío inválido.'] };
  const errors = [];
  if (typeof input.sitio === 'string' && input.sitio.trim() !== '') errors.push('Envío inválido.');
  const template = getTemplate(input.plantilla);
  if (!template) errors.push('La plantilla elegida no existe.');
  const contact = normalizeContact(input.contacto);
  errors.push(...contact.errors);
  if (errors.length) return { ok: false, errors: [...new Set(errors)] };
  const marca = input.marca && typeof input.marca === 'object' ? input.marca : {};
  const per = normalizeBrand(marca.per);
  return {
    ok: true,
    value: {
      version: 1,
      plantilla: template.id,
      vista: SCREENS.includes(input.vista) ? input.vista : 'lobby',
      dispositivo: DEVICES.includes(input.dispositivo) ? input.dispositivo : 'compu',
      marca: { per, nombre: line(marca.nombre, 60) || per.n, logo: normalizeLogo(marca.logo) },
      ajustes: normalizeSettings(input.ajustes),
      elementos: normalizeElements(input.elementos),
      contacto: contact.value
    }
  };
}

/** Enlace que abre el editor con la plantilla, la vista y los colores del envío. */
export function editorLink(design) {
  const strip = value => (value === 'auto' ? 'auto' : value.replace('#', ''));
  const { per } = design.marca;
  const params = new URLSearchParams({
    v: '1', p: strip(per.p), b: strip(per.b), ba: per.ba, f: strip(per.f), t: strip(per.t), tb: per.tb ? '1' : '0',
    s: strip(per.s), x: per.x, im: per.im ? '1' : '0', ic: per.ic, n: design.marca.nombre || per.n,
    vista: design.vista, disp: design.dispositivo, pl: design.plantilla
  });
  return '/muestra/socio.html#' + params.toString();
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newReference() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return 'MK-' + [...bytes].map(byte => ALPHABET[byte % ALPHABET.length]).join('');
}

export const objectKey = id => `disenos/${id}.json`;

/** POST /api/disenos */
export async function handleSubmission(request, env, now = new Date()) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Usá POST para enviar un diseño.' }, 405, { allow: 'POST' });
  if (!env.DB || !env.DISENOS) return json({ ok: false, error: 'Los envíos no están configurados en este entorno.' }, 503);
  try {
    assertSameOrigin(request);
    if (env.ENVIOS_LIMITE) {
      const { success } = await env.ENVIOS_LIMITE.limit({ key: 'envio:' + clientAddress(request) });
      if (!success) return json({ ok: false, error: 'Recibimos varios envíos seguidos. Esperá un minuto y volvé a intentar.' }, 429, { 'retry-after': '60' });
    }
    const { value: input } = await readBoundedJson(request, MAX_SUBMISSION_BYTES);
    const result = normalizeSubmission(input);
    if (!result.ok) return json({ ok: false, errors: result.errors, error: result.errors[0] }, 422);
    const id = crypto.randomUUID();
    const referencia = newReference();
    const creado = now.toISOString();
    const design = { ...result.value, id, referencia, creado };
    const body = JSON.stringify(design);
    await env.DISENOS.put(objectKey(id), body, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { referencia, plantilla: design.plantilla }
    });
    try {
      await env.DB.prepare(`INSERT INTO disenos (id, referencia, creado, estado, plantilla, vista, dispositivo, marca, contacto_nombre, contacto_email, contacto_telefono, comentario, bytes, pais)
        VALUES (?1, ?2, ?3, 'nuevo', ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`)
        .bind(id, referencia, creado, design.plantilla, design.vista, design.dispositivo, design.marca.nombre,
          design.contacto.nombre, design.contacto.email, design.contacto.telefono || null, design.contacto.comentario || null,
          body.length, line(request.cf?.country, 2) || null)
        .run();
    } catch (error) {
      await env.DISENOS.delete(objectKey(id)).catch(() => {});
      throw error;
    }
    console.log(JSON.stringify({ event: 'design-submitted', id, plantilla: design.plantilla, bytes: body.length }));
    return json({ ok: true, referencia }, 201);
  } catch (error) {
    if (error instanceof HttpError) return json({ ok: false, error: error.message }, error.status);
    console.error(JSON.stringify({ event: 'design-submit-failed', message: String(error?.message || error).slice(0, 200) }));
    return json({ ok: false, error: 'No pudimos guardar tu diseño. Probá de nuevo en unos minutos.' }, 500);
  }
}
