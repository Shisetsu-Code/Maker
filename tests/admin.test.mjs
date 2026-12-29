import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleAdmin, verifyAccessToken } from '../src/admin.mjs';
import { handleSubmission } from '../src/submissions.mjs';
import { ADMIN_JS } from '../src/admin-ui.mjs';
import { fakeD1, fakeR2 } from './helpers/cloudflare-fakes.mjs';

const TEAM = 'maker-test.cloudflareaccess.com';
const AUD = 'aud-123';
const b64url = bytes => Buffer.from(bytes).toString('base64url');

async function signer() {
  const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1' };
  const sign = async (payload, kid = 'k1') => {
    const head = b64url(JSON.stringify({ alg: 'RS256', kid })) + '.' + b64url(JSON.stringify(payload));
    return head + '.' + b64url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(head))));
  };
  const fetchImpl = async url => { assert.equal(url, `https://${TEAM}/cdn-cgi/access/certs`); return Response.json({ keys: [jwk] }); };
  return { sign, fetchImpl };
}
const claims = (extra = {}) => ({ iss: `https://${TEAM}`, aud: [AUD], email: 'admin@example.com', exp: Math.floor(Date.now() / 1000) + 600, ...extra });

async function seeded() {
  const env = { DB: await fakeD1(), DISENOS: fakeR2(), ADMIN_LOCAL: '1' };
  const body = JSON.stringify({ plantilla: 'kitsune', marca: { per: { p: '#ff624c', n: 'Zorro' }, nombre: 'Zorro' }, contacto: { nombre: 'Bea', email: 'bea@example.com' } });
  const request = new Request('http://127.0.0.1:8787/api/disenos', { method: 'POST', body, headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:8787' } });
  const original = console.log; console.log = () => {};
  try { assert.equal((await handleSubmission(request, env)).status, 201); } finally { console.log = original; }
  const { id } = await env.DB.prepare('SELECT id FROM disenos').first();
  return { env, id };
}
const local = (path, init) => new Request('http://127.0.0.1:8787' + path, init);

test('non admin paths are ignored', async () => {
  assert.equal(await handleAdmin(local('/administrar'), {}), null);
  assert.equal(await handleAdmin(local('/api/disenos'), {}), null);
});

test('the panel fails closed without Access and only allows the local bypass on loopback', async () => {
  assert.equal((await handleAdmin(local('/admin'), {})).status, 503);
  assert.equal((await handleAdmin(new Request('https://maker.example/admin'), { ADMIN_LOCAL: '1' })).status, 503);
  const page = await handleAdmin(local('/admin'), { ADMIN_LOCAL: '1' });
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('Access tokens are verified: signature, audience, issuer, expiry and allowed emails', async () => {
  const { sign, fetchImpl } = await signer();
  const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, DB: await fakeD1(), DISENOS: fakeR2() };
  const call = async (token, extraEnv = {}) => handleAdmin(new Request('https://maker.example/admin/api/sesion', { headers: token ? { 'cf-access-jwt-assertion': token } : {} }), { ...env, ...extraEnv }, fetchImpl);
  const ok = await call(await sign(claims()));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).email, 'admin@example.com');
  assert.equal((await call(null)).status, 401);
  assert.equal((await call(await sign(claims({ aud: ['otra'] })))).status, 403);
  assert.equal((await call(await sign(claims({ iss: 'https://otro.cloudflareaccess.com' })))).status, 403);
  assert.equal((await call(await sign(claims({ exp: Math.floor(Date.now() / 1000) - 5 })))).status, 401);
  assert.equal((await call(await sign(claims(), 'desconocida'))).status, 401);
  const tampered = (await sign(claims())).split('.');
  tampered[1] = b64url(JSON.stringify(claims({ email: 'intruso@example.com' })));
  assert.equal((await call(tampered.join('.'))).status, 401);
  assert.equal((await call(await sign(claims()), { ADMIN_EMAILS: 'otra@example.com' })).status, 403);
  assert.equal((await call(await sign(claims()), { ADMIN_EMAILS: 'Otra@example.com, ADMIN@example.com' })).status, 200);
  const cookie = await handleAdmin(new Request('https://maker.example/admin/api/sesion', { headers: { cookie: 'a=b; CF_Authorization=' + await sign(claims()) } }), env, fetchImpl);
  assert.equal(cookie.status, 200);
  await assert.rejects(verifyAccessToken('a.b', { team: TEAM, aud: AUD, fetchImpl }), { status: 401 });
});

test('admins list, open, download and update designs', async () => {
  const { env, id } = await seeded();
  const list = await (await handleAdmin(local('/admin/api/disenos'), env)).json();
  assert.equal(list.disenos.length, 1);
  assert.equal(list.disenos[0].plantilla_nombre, 'Kitsune');
  assert.equal(list.disenos[0].marca, 'Zorro');
  assert.equal(list.siguiente, null);
  assert.equal((await (await handleAdmin(local('/admin/api/disenos?q=bea%40'), env)).json()).disenos.length, 1);
  assert.equal((await (await handleAdmin(local('/admin/api/disenos?q=%25'), env)).json()).disenos.length, 0);
  assert.equal((await (await handleAdmin(local('/admin/api/disenos?estado=aprobado'), env)).json()).disenos.length, 0);

  const detail = await (await handleAdmin(local('/admin/api/disenos/' + id), env)).json();
  assert.equal(detail.diseno.marca.nombre, 'Zorro');
  assert.equal(detail.plantilla.id, 'kitsune');
  assert.match(detail.enlaceEditor, /^\/muestra\/socio\.html#v=1&.*pl=kitsune/);

  const download = await handleAdmin(local(`/admin/api/disenos/${id}/descarga`), env);
  assert.match(download.headers.get('content-disposition'), /^attachment; filename="diseno-MK-[A-Z2-9]{6}\.json"$/);
  const file = await download.json();
  assert.equal(file.version, 2);
  assert.ok(file.ajustes && file.elementos);

  const patch = body => local('/admin/api/disenos/' + id, { method: 'PATCH', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:8787' } });
  assert.equal((await handleAdmin(patch({ estado: 'aprobado', notas: 'Listo para armar' }), env)).status, 200);
  const row = await env.DB.prepare('SELECT estado, notas, actualizado FROM disenos WHERE id = ?1').bind(id).first();
  assert.deepEqual([row.estado, row.notas], ['aprobado', 'Listo para armar']);
  assert.ok(row.actualizado);
  assert.equal((await handleAdmin(patch({ estado: 'publicado' }), env)).status, 422);
  const crossSite = local('/admin/api/disenos/' + id, { method: 'PATCH', body: '{"estado":"descartado"}', headers: { 'content-type': 'application/json', origin: 'https://evil.example' } });
  assert.equal((await handleAdmin(crossSite, env)).status, 403);
  assert.equal((await handleAdmin(local('/admin/api/disenos/no-es-un-id'), env)).status, 404);
  assert.equal((await handleAdmin(local('/admin/api/disenos/00000000-0000-4000-8000-000000000000'), env)).status, 404);
  assert.equal((await handleAdmin(local('/admin/api/disenos', { method: 'DELETE' }), env)).status, 405);
});

test('the panel script never renders client data as HTML', () => {
  assert.doesNotMatch(ADMIN_JS, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/);
  assert.match(ADMIN_JS, /textContent/);
});
