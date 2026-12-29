// Utilidades HTTP compartidas por la API pública y el panel de administración.

export function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Lee un cuerpo JSON sin pasar de `max` bytes, aunque falte o mienta Content-Length. */
export async function readBoundedJson(request, max) {
  const type = request.headers.get('content-type') || '';
  if (!/^application\/json(?:\s*;|$)/i.test(type)) throw new HttpError(415, 'El cuerpo debe ser JSON.');
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) throw new HttpError(413, 'El envío es demasiado grande.');
  if (!request.body) throw new HttpError(400, 'Falta el cuerpo de la solicitud.');
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) { await reader.cancel(); throw new HttpError(413, 'El envío es demasiado grande.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return { value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), size }; }
  catch { throw new HttpError(400, 'El JSON no es válido.'); }
}

/**
 * Rechaza pedidos que cambian datos si no vienen del mismo sitio (CSRF y envíos desde otras páginas).
 * Los navegadores actuales mandan Origin en todo POST/PATCH; sin Origin se rechaza.
 */
export function assertSameOrigin(request) {
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (origin !== url.origin) throw new HttpError(403, 'Origen no permitido.');
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') throw new HttpError(403, 'Origen no permitido.');
}

export function clientAddress(request) {
  return request.headers.get('cf-connecting-ip') || 'local';
}
