// Interfaz del panel /admin. Se sirve sólo después de validar Cloudflare Access (ver admin.mjs).
// Todo dato del cliente se inserta con textContent; las imágenes sólo como data: verificadas en <img>.

export const ADMIN_HTML = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Maker · Diseños recibidos</title><link rel="stylesheet" href="/admin/app.css"></head>
<body><header class="top"><h1>Diseños recibidos</h1><span id="sesion" class="muted"></span></header>
<main class="layout">
<section class="list" aria-label="Lista de diseños">
<form id="filtros" class="filters"><label>Estado<select name="estado"><option value="">Todos</option><option value="nuevo">Nuevos</option><option value="revisando">Revisando</option><option value="aprobado">Aprobados</option><option value="descartado">Descartados</option></select></label>
<label class="grow">Buscar<input name="q" type="search" placeholder="Referencia, marca, email o nombre" maxlength="80"></label><button type="submit">Actualizar</button></form>
<p id="estado-lista" class="muted" role="status"></p>
<table><thead><tr><th>Fecha</th><th>Referencia</th><th>Marca</th><th>Plantilla</th><th>Contacto</th><th>Estado</th></tr></thead><tbody id="filas"></tbody></table>
<button id="mas" type="button" hidden>Ver más</button>
</section>
<section id="detalle" class="detail" aria-live="polite"><p class="muted">Elegí un diseño de la lista para ver lo que armó el cliente.</p></section>
</main><script type="module" src="/admin/app.js"></script></body></html>`;

export const ADMIN_CSS = `:root{color-scheme:light dark;--bg:#f6f6f3;--panel:#fff;--text:#1c1c1a;--muted:#6b6a65;--line:#e2e0da;--accent:#2f5bea;--ok:#1f8a4c;--warn:#b7791f;--bad:#b42318}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--panel:#1e1e1c;--text:#ecebe6;--muted:#a3a19a;--line:#33322f;--accent:#7c9bff}}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;font:15px/1.45 system-ui,sans-serif;background:var(--bg);color:var(--text)}
.top{display:flex;justify-content:space-between;align-items:baseline;padding:16px 24px;border-bottom:1px solid var(--line);background:var(--panel)}h1{font-size:20px;margin:0}
.muted{color:var(--muted)}.layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:16px;padding:16px 24px;align-items:start}
@media (max-width:980px){.layout{grid-template-columns:1fr;padding:12px 16px}}
.list,.detail{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:16px;min-width:0}
.filters{display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin-bottom:8px}.filters label{display:grid;gap:4px;font-size:13px;color:var(--muted)}.grow{flex:1;min-width:180px}
input,select,textarea,button{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:7px 10px}button,.button{cursor:pointer;background:var(--accent);color:#fff;border-color:transparent;text-decoration:none;display:inline-block;border-radius:6px;padding:7px 12px}
.button.secondary{background:transparent;color:var(--accent);border:1px solid var(--accent)}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--muted);font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
tbody tr{cursor:pointer}tbody tr:hover,tbody tr[aria-selected=true]{background:color-mix(in srgb,var(--accent) 10%,transparent)}
td.ref{font-family:ui-monospace,monospace;white-space:nowrap}.overflow{overflow-x:auto}
.badge{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;border:1px solid currentColor}.b-nuevo{color:var(--accent)}.b-revisando{color:var(--warn)}.b-aprobado{color:var(--ok)}.b-descartado{color:var(--muted)}
.detail h2{margin:0 0 4px;font-size:19px}.detail h3{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin:20px 0 8px}
dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 14px;margin:0}dt{color:var(--muted)}dd{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}
.swatches{display:flex;flex-wrap:wrap;gap:10px}.swatch{display:grid;gap:4px;font-size:12px;text-align:center}.swatch span{width:56px;height:36px;border-radius:6px;border:1px solid var(--line)}
.checker{background:repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 50%/16px 16px;border:1px solid var(--line);border-radius:6px;max-width:100%;max-height:180px;padding:6px}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.rules{list-style:none;padding:0;margin:0;display:grid;gap:8px}.rules li{border:1px solid var(--line);border-radius:8px;padding:8px 10px}.rules img{max-height:64px;margin-top:4px}
.form{display:grid;gap:8px}.form textarea{min-height:80px;width:100%}.error{color:var(--bad)}`;

export const ADMIN_JS = String.raw`
const $ = selector => document.querySelector(selector);
const IMAGE = /^data:image\/(?:png|jpeg|webp|svg\+xml)[;,]/;
const COLOR_NAMES = { p: 'Principal', b: 'Botones', s: 'Secundario', f: 'Fondo', t: 'Tarjetas' };
const STATE_NAMES = { nuevo: 'Nuevo', revisando: 'Revisando', aprobado: 'Aprobado', descartado: 'Descartado' };
let next = null, selected = null;

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === 'text') node.textContent = String(value);
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child != null && child !== false) node.append(child);
  return node;
}
function image(src, alt, className) {
  if (typeof src !== 'string' || !IMAGE.test(src)) return null;
  const img = el('img', { alt, class: className || 'checker', loading: 'lazy' });
  img.src = src;
  return img;
}
const date = value => value ? new Date(value).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '';
const badge = state => el('span', { class: 'badge b-' + state, text: STATE_NAMES[state] || state });
function list(entries) {
  const dl = el('dl');
  for (const [label, value] of entries) if (value !== '' && value != null) dl.append(el('dt', { text: label }), el('dd', {}, value instanceof Node ? value : String(value)));
  return dl;
}
async function api(path, options) {
  const response = await fetch(path, { credentials: 'same-origin', ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) throw new Error(data.error || 'Error ' + response.status);
  return data;
}

async function load(append) {
  const form = new FormData($('#filtros'));
  const params = new URLSearchParams();
  for (const key of ['estado', 'q']) if (form.get(key)) params.set(key, form.get(key));
  if (append && next) params.set('cursor', next);
  $('#estado-lista').textContent = 'Cargando…';
  try {
    const data = await api('/admin/api/disenos?' + params);
    if (!append) $('#filas').replaceChildren();
    for (const row of data.disenos) {
      const tr = el('tr', { tabindex: 0, 'data-id': row.id },
        el('td', { text: date(row.creado) }), el('td', { class: 'ref', text: row.referencia }), el('td', { text: row.marca || '—' }),
        el('td', { text: row.plantilla_nombre }), el('td', {}, el('div', { text: row.contacto_nombre }), el('div', { class: 'muted', text: row.contacto_email })),
        el('td', {}, badge(row.estado)));
      tr.addEventListener('click', () => open(row.id));
      tr.addEventListener('keydown', event => { if (event.key === 'Enter') open(row.id); });
      $('#filas').append(tr);
    }
    next = data.siguiente;
    $('#mas').hidden = !next;
    const count = $('#filas').children.length;
    $('#estado-lista').textContent = count ? count + ' diseño' + (count === 1 ? '' : 's') : 'Todavía no hay diseños con estos filtros.';
  } catch (error) { $('#estado-lista').textContent = error.message; }
}

function colors(per) {
  const box = el('div', { class: 'swatches' });
  for (const [key, label] of Object.entries(COLOR_NAMES)) {
    const value = per[key];
    const chip = el('span');
    if (value && value !== 'auto') chip.style.background = value;
    box.append(el('div', { class: 'swatch' }, chip, el('strong', { text: label }), el('span', { class: 'muted', text: value === 'auto' ? 'automático' : value })));
  }
  return box;
}

function rules(design) {
  const section = el('div');
  const pages = Object.entries(design.elementos?.pages || {}).filter(([, items]) => items.length);
  if (!pages.length) return el('p', { class: 'muted', text: 'Sin cambios por elemento.' });
  for (const [page, items] of pages) {
    const ul = el('ul', { class: 'rules' });
    for (const rule of items) {
      const details = [];
      if (rule.hidden) details.push('oculto');
      if (rule.text != null) details.push('texto: «' + rule.text + '»');
      for (const key of ['color', 'background', 'borderColor']) if (rule[key]) details.push(key + ' ' + rule[key]);
      for (const key of ['fontSize', 'weight', 'radius', 'padding', 'width', 'height', 'align', 'fit', 'position']) if (rule[key] != null) details.push(key + ' ' + rule[key]);
      ul.append(el('li', {}, el('strong', { text: rule.target.label + ' · ' + rule.target.type }), el('div', { class: 'muted', text: details.join(' · ') || 'reemplazo de imagen' }),
        rule.image ? image(design.elementos.assets[rule.image], 'Imagen nueva de ' + rule.target.label) : null));
    }
    section.append(el('h4', { text: page.replace(':', ' · ') }), ul);
  }
  return section;
}

async function open(id) {
  selected = id;
  for (const row of document.querySelectorAll('#filas tr')) row.setAttribute('aria-selected', String(row.dataset.id === id));
  const panel = $('#detalle');
  panel.replaceChildren(el('p', { class: 'muted', text: 'Cargando diseño…' }));
  try {
    const { registro, diseno, plantilla, enlaceEditor } = await api('/admin/api/disenos/' + encodeURIComponent(id));
    if (selected !== id) return;
    const ajustes = diseno.ajustes || {};
    const content = ajustes.content || {};
    const logo = diseno.marca.logo;
    const estado = el('select', { name: 'estado' });
    for (const [value, label] of Object.entries(STATE_NAMES)) estado.append(el('option', { value, text: label, selected: value === registro.estado }));
    const notas = el('textarea', { name: 'notas', maxlength: 2000, placeholder: 'Notas internas' });
    notas.value = registro.notas || '';
    const saved = el('span', { class: 'muted', role: 'status' });
    const save = el('button', { type: 'button', text: 'Guardar estado' });
    save.addEventListener('click', async () => {
      save.disabled = true; saved.textContent = 'Guardando…';
      try {
        await api('/admin/api/disenos/' + encodeURIComponent(id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ estado: estado.value, notas: notas.value }) });
        saved.textContent = 'Guardado.'; load(false);
      } catch (error) { saved.textContent = error.message; saved.className = 'error'; }
      save.disabled = false;
    });
    const editor = el('a', { class: 'button', href: enlaceEditor, target: '_blank', rel: 'noopener noreferrer', text: 'Abrir en el editor' });
    const download = el('a', { class: 'button secondary', href: '/admin/api/disenos/' + encodeURIComponent(id) + '/descarga', text: 'Descargar ajustes (JSON)' });
    panel.replaceChildren(
      el('h2', { text: (diseno.marca.nombre || 'Sin nombre') + ' ' }, badge(registro.estado)),
      el('p', { class: 'muted', text: diseno.referencia + ' · recibido ' + date(diseno.creado) }),
      el('div', { class: 'actions' }, editor, download),
      el('p', { class: 'muted', text: '«Abrir en el editor» carga plantilla, vista y colores. Para logo, fondo y cambios por elemento usá «Cargar ajustes» en el editor con el JSON descargado.' }),
      el('h3', { text: 'Contacto' }),
      list([['Nombre', diseno.contacto.nombre], ['Email', el('a', { href: 'mailto:' + diseno.contacto.email, text: diseno.contacto.email })], ['Teléfono', diseno.contacto.telefono], ['Comentario', diseno.contacto.comentario], ['País', registro.pais]]),
      el('h3', { text: 'Plantilla' }),
      list([['Plantilla', plantilla ? plantilla.name : diseno.plantilla], ['Origen', plantilla && plantilla.origin], ['Licencia', plantilla && (plantilla.license || 'sin registrar')], ['Vista', diseno.vista], ['Dispositivo', diseno.dispositivo === 'celular' ? 'Celular' : 'Computadora']]),
      el('h3', { text: 'Colores' }), colors(diseno.marca.per),
      el('h3', { text: 'Logo' }), logo ? el('div', {}, image(logo.dataUrl, 'Logo del cliente'), el('p', { class: 'muted', text: logo.archivo + (logo.svg ? ' · SVG (revisar antes de publicar)' : '') })) : el('p', { class: 'muted', text: 'Sin logo propio.' }),
      el('h3', { text: 'Tipografía y fondo' }),
      list([['Letra', ajustes.font], ['Tamaño', ajustes.scale + '%'], ['Peso', ajustes.weight], ['Esquinas', ajustes.radius], ['Fondo propio', ajustes.image ? (ajustes.imageEnabled ? 'activo' : 'cargado, oculto') : 'no']]),
      ajustes.image ? image(ajustes.image, 'Fondo elegido por el cliente') : null,
      diseno.plantilla === 'duplicada' ? el('div', {}, el('h3', { text: 'Portada Resort' }),
        list([['Título', content.title], ['Descripción', content.description], ['Botón', content.button], ['Secciones', (content.sections || []).filter(key => !(content.hidden || []).includes(key)).join(' → ')]]),
        image(content.image, 'Imagen de portada')) : null,
      el('h3', { text: 'Cambios por elemento' }), rules(diseno),
      el('h3', { text: 'Seguimiento' }), el('div', { class: 'form' }, estado, notas, el('div', { class: 'actions' }, save, saved))
    );
  } catch (error) { panel.replaceChildren(el('p', { class: 'error', text: error.message })); }
}

$('#filtros').addEventListener('submit', event => { event.preventDefault(); load(false); });
$('#filtros [name=estado]').addEventListener('change', () => load(false));
$('#mas').addEventListener('click', () => load(true));
api('/admin/api/sesion').then(data => { $('#sesion').textContent = data.email; }).catch(error => { $('#sesion').textContent = error.message; });
load(false);
`;
