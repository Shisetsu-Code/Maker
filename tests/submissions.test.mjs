import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSubmission, handleSubmission, editorLink, MAX_SUBMISSION_BYTES } from '../src/submissions.mjs';
import worker from '../src/worker.mjs';
import { fakeD1, fakeR2, limiter } from './helpers/cloudflare-fakes.mjs';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const origin = 'https://maker.example';

function valid(overrides = {}) {
  return {
    version: 1, sitio: '', plantilla: 'aureum', vista: 'lobby', dispositivo: 'celular',
    marca: { per: { p: '#AABBCC', b: 'auto', ba: 'liso', f: '#101010', t: 'auto', tb: false, s: 'auto', x: 'frio', im: true, ic: 'p', n: 'Mi Casino', extra: '<script>' }, nombre: 'Mi Casino', logo: { dataUrl: PNG, archivo: 'logo.png', proporcion: 3 } },
    ajustes: { font: 'barlow', scale: 110, image: PNG, evil: 'x' },
    elementos: { version: 1, pages: {}, assets: {} },
    contacto: { nombre: 'Ana Pérez', email: 'Ana@Example.com', telefono: '+54 11 5555-5555', comentario: 'Hola' },
    ...overrides
  };
}
function post(body, headers = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request(origin + '/api/disenos', { method: 'POST', body: text, headers: { 'content-type': 'application/json', origin, 'sec-fetch-site': 'same-origin', ...headers } });
}
async function env(extra = {}) { return { DB: await fakeD1(), DISENOS: fakeR2(), ENVIOS_LIMITE: limiter(), ...extra }; }

test('normalization keeps only known brand fields and reruns the editor validators', () => {
  const result = normalizeSubmission(valid());
  assert.equal(result.ok, true);
  const { value } = result;
  assert.equal(value.plantilla, 'aureum');
  assert.equal(value.dispositivo, 'celular');
  assert.equal(value.marca.per.p, '#aabbcc');
  assert.equal(value.marca.per.x, 'frio');
  assert.equal('extra' in value.marca.per, false);
  assert.equal(value.marca.logo.dataUrl, PNG);
  assert.equal(value.marca.logo.svg, false);
  assert.equal(value.ajustes.font, 'barlow');
  assert.equal(value.ajustes.image, PNG);
  assert.equal('evil' in value.ajustes, false);
  assert.equal(value.contacto.email, 'ana@example.com');
});

test('normalization rejects unknown templates, bad contacts and the honeypot', () => {
  assert.deepEqual(normalizeSubmission(valid({ plantilla: '__proto__' })).errors, ['La plantilla elegida no existe.']);
  assert.ok(normalizeSubmission(valid({ contacto: { nombre: 'A', email: 'no-email' } })).errors.length === 2);
  assert.equal(normalizeSubmission(valid({ sitio: 'http://spam' })).ok, false);
  assert.equal(normalizeSubmission(null).ok, false);
  assert.equal(normalizeSubmission([]).ok, false);
});

test('unsafe images and control characters are dropped', () => {
  const { value } = normalizeSubmission(valid({
    marca: { per: { n: 'Casino\u0000‮<b>' }, logo: { dataUrl: 'javascript:alert(1)' } },
    ajustes: { image: 'https://tracker.example/pixel.png' },
    contacto: { nombre: 'Ana\nPérez', email: 'ana@example.com', comentario: 'línea 1\nlínea 2\u0007' }
  }));
  assert.equal(value.marca.logo, null);
  assert.equal(value.marca.per.n, 'Casino<b>');
  assert.equal(value.ajustes.image, '');
  assert.equal(value.contacto.nombre, 'Ana Pérez');
  assert.equal(value.contacto.comentario, 'línea 1\nlínea 2');
  const svg = normalizeSubmission(valid({ marca: { logo: { dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+' } } })).value.marca.logo;
  assert.equal(svg.svg, true);
  assert.equal(normalizeSubmission(valid({ marca: { logo: { dataUrl: 'data:image/svg+xml,<svg onload=alert(1)>' } } })).value.marca.logo, null);
});

test('editor link reproduces template, view and colors', () => {
  const { value } = normalizeSubmission(valid());
  const link = new URL(editorLink(value), origin);
  assert.equal(link.pathname, '/muestra/socio.html');
  const params = new URLSearchParams(link.hash.slice(1));
  assert.equal(params.get('v'), '1');
  assert.equal(params.get('pl'), 'aureum');
  assert.equal(params.get('p'), 'aabbcc');
  assert.equal(params.get('disp'), 'celular');
  assert.equal(params.get('n'), 'Mi Casino');
});

test('a valid submission is stored in R2 and indexed in D1', async () => {
  const bindings = await env();
  const response = await handleSubmission(post(valid()), bindings, new Date('2026-11-24T12:00:00Z'));
  assert.equal(response.status, 201);
  const { ok, referencia } = await response.json();
  assert.equal(ok, true);
  assert.match(referencia, /^MK-[A-Z2-9]{6}$/);
  const row = await bindings.DB.prepare('SELECT * FROM disenos').first();
  assert.equal(row.referencia, referencia);
  assert.equal(row.estado, 'nuevo');
  assert.equal(row.plantilla, 'aureum');
  assert.equal(row.contacto_email, 'ana@example.com');
  const stored = JSON.parse(bindings.DISENOS.objects.get(`disenos/${row.id}.json`).body);
  assert.equal(stored.referencia, referencia);
  assert.equal(stored.creado, '2026-11-24T12:00:00.000Z');
  assert.equal(stored.marca.logo.dataUrl, PNG);
  assert.equal(bindings.ENVIOS_LIMITE.keys[0], 'envio:local');
});

test('submissions from other sites, wrong types, oversized bodies and bursts are refused', async () => {
  const bindings = await env();
  assert.equal((await handleSubmission(post(valid(), { origin: 'https://evil.example' }), bindings)).status, 403);
  const noOrigin = new Request(origin + '/api/disenos', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
  assert.equal((await handleSubmission(noOrigin, bindings)).status, 403);
  assert.equal((await handleSubmission(post(valid(), { 'sec-fetch-site': 'cross-site' }), bindings)).status, 403);
  assert.equal((await handleSubmission(post(valid(), { 'content-type': 'text/plain' }), bindings)).status, 415);
  assert.equal((await handleSubmission(post('{"a":', {}), bindings)).status, 400);
  assert.equal((await handleSubmission(post('x'.repeat(MAX_SUBMISSION_BYTES + 1)), bindings)).status, 413);
  assert.equal((await handleSubmission(new Request(origin + '/api/disenos'), bindings)).status, 405);
  assert.equal((await handleSubmission(post(valid({ plantilla: 'nope' })), bindings)).status, 422);
  const limited = await env({ ENVIOS_LIMITE: limiter(1) });
  assert.equal((await handleSubmission(post(valid()), limited)).status, 201);
  assert.equal((await handleSubmission(post(valid()), limited)).status, 429);
  assert.equal(bindings.DISENOS.objects.size, 0);
});

test('a failed index write leaves no orphan file and a missing setup answers 503', async () => {
  const bindings = await env();
  bindings.DB = { prepare: () => ({ bind: () => ({ run: async () => { throw new Error('D1 down'); } }) }) };
  const original = console.error; console.error = () => {};
  try { assert.equal((await handleSubmission(post(valid()), bindings)).status, 500); }
  finally { console.error = original; }
  assert.equal(bindings.DISENOS.objects.size, 0);
  assert.equal((await handleSubmission(post(valid()), {})).status, 503);
});

test('the worker routes submissions and adds security headers', async () => {
  const bindings = { ...(await env()), ASSETS: { fetch: async () => new Response('asset') } };
  const original = console.log; console.log = () => {};
  try {
    const response = await worker.fetch(post(valid()), bindings);
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('strict-transport-security'), /max-age=31536000/);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  } finally { console.log = original; }
});
