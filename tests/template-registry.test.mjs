import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { TEMPLATES, TEMPLATE_IDS, ENGINES, ORIGINS, SCRIPT_TEMPLATES, getTemplate, isTemplateId } from '../public/muestra/template-registry.mjs';
import { registerLobbyTemplates } from '../scripts/install-lobby-templates.mjs';

const root = 'public/muestra/';

test('registry entries are unique and well formed', () => {
  assert.equal(new Set(TEMPLATE_IDS).size, TEMPLATES.length);
  for (const template of TEMPLATES) {
    assert.match(template.id, /^[a-z\d]{2,30}$/);
    assert.ok(Object.hasOwn(ENGINES, template.engine), template.id);
    assert.ok(ORIGINS.includes(template.origin), template.id);
    assert.match(template.lobby, /^[a-z\d-]+\.html$/);
    if (template.palette) for (const color of Object.values(template.palette)) assert.match(color, /^#[\da-f]{6}$/);
  }
  for (const template of SCRIPT_TEMPLATES) assert.ok(template.palette, `${template.id} needs a palette to be registered`);
  assert.equal(getTemplate('__proto__'), null);
  assert.equal(isTemplateId('constructor'), false);
});

test('editor selector, bundle and registry list the same templates', async () => {
  const html = await readFile(root + 'socio.html', 'utf8');
  const start = html.indexOf('id="seg-plantilla"');
  assert.ok(start > 0, 'template selector group not found');
  const group = html.slice(start, html.indexOf('</div>', start));
  const selector = [...group.matchAll(/data-valor="([^"]+)"/g)].map(match => match[1]);
  assert.equal(selector.length, new Set(selector).size, 'duplicated selector buttons');
  assert.deepEqual(new Set(selector), new Set(TEMPLATE_IDS));

  const bundle = await readFile(root + 'socio.js', 'utf8');
  const names = bundle.match(/zo=Object\.freeze\(\{([^}]*)\}/)[1];
  const bundleNames = Object.fromEntries([...names.matchAll(/([a-z\d]+):`([^`]+)`/g)].map(match => [match[1], match[2]]));
  assert.deepEqual(bundleNames, Object.fromEntries(TEMPLATES.map(template => [template.id, template.name])));

  for (const template of SCRIPT_TEMPLATES) {
    const palette = bundle.match(new RegExp(template.id + ':Object\\.freeze\\(\\{p:`(#[\\da-f]{6})`,f:`(#[\\da-f]{6})`,t:`(#[\\da-f]{6})`\\}\\)'));
    assert.ok(palette, `${template.id} palette missing in bundle`);
    assert.deepEqual(palette.slice(1), [template.palette.primary, template.palette.background, template.palette.card]);
  }
  assert.equal(registerLobbyTemplates(bundle), bundle, 'the bundle must already contain every registry template');
});

test('every template lobby page exists', async () => {
  for (const template of TEMPLATES) await access(root + template.lobby);
});
