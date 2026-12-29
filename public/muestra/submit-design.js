// «Enviar diseño»: manda plantilla, marca, ajustes y cambios por elemento al equipo de Maker.
// El servidor vuelve a validar todo (src/submissions.mjs); esto sólo arma el paquete y muestra el resultado.
const MAX_BYTES = 20 * 1024 * 1024;

function linkState() {
  try { return new URLSearchParams(location.hash.replace(/^#/, '')); } catch { return new URLSearchParams(); }
}

/** Monta el formulario después de `anchor` (la lista de controles del editor). */
export function mountSubmitDesign(anchor, collect) {
  const box = document.createElement('section');
  box.className = 'design-submit';
  box.setAttribute('aria-labelledby', 'design-submit-title');
  box.setAttribute('data-maker-ui', '');
  box.innerHTML = `<h3 id="design-submit-title">Enviar diseño</h3>
  <p>Cuando te guste, mandanos tu diseño tal cual está: plantilla, colores, logo, fondo y cambios. Con eso armamos tu casino.</p>
  <form novalidate>
    <label>Tu nombre<input name="nombre" autocomplete="name" maxlength="80" required></label>
    <label>Email<input name="email" type="email" autocomplete="email" maxlength="120" required></label>
    <label>Teléfono o WhatsApp (opcional)<input name="telefono" type="tel" autocomplete="tel" maxlength="24"></label>
    <label>Comentarios (opcional)<textarea name="comentario" maxlength="1000" rows="3"></textarea></label>
    <label class="design-submit-trap" aria-hidden="true">Sitio web<input name="sitio" tabindex="-1" autocomplete="off"></label>
    <button type="submit">Enviar diseño</button>
  </form>
  <p class="design-submit-status" role="status" aria-live="polite"></p>`;
  anchor.after(box);
  const form = box.querySelector('form');
  const button = form.querySelector('button');
  const status = box.querySelector('.design-submit-status');
  const say = (text, kind = '') => { status.textContent = text; status.dataset.kind = kind; };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    if ((fields.nombre || '').trim().length < 2) return say('Escribí tu nombre.', 'error');
    if (!form.elements.email.checkValidity() || !fields.email) return say('Revisá el email de contacto.', 'error');
    button.disabled = true;
    say('Enviando tu diseño…');
    try {
      const { ajustes, elementos } = await collect();
      const marca = window.__dmMarca?.leer?.() ?? {};
      const state = linkState();
      const body = JSON.stringify({
        version: 1,
        sitio: fields.sitio || '',
        plantilla: marca.plantilla || state.get('pl') || 'clasica',
        vista: marca.vista || state.get('vista') || 'lobby',
        dispositivo: state.get('disp') || (matchMedia('(min-width: 1100px)').matches ? 'compu' : 'celular'),
        marca: { per: marca.per, nombre: marca.nombre, logo: marca.logo },
        ajustes,
        elementos,
        contacto: { nombre: fields.nombre, email: fields.email, telefono: fields.telefono, comentario: fields.comentario }
      });
      if (body.length > MAX_BYTES) throw Error('El diseño pesa demasiado. Probá con imágenes más livianas.');
      const response = await fetch('/api/disenos', { method: 'POST', headers: { 'content-type': 'application/json' }, body, credentials: 'same-origin' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw Error(result.error || 'No pudimos enviar tu diseño. Probá de nuevo.');
      say(`¡Listo! Recibimos tu diseño. Tu número de referencia es ${result.referencia}. Te vamos a escribir a ${fields.email}.`, 'ok');
      form.reset();
    } catch (error) {
      say(error.message || 'No pudimos enviar tu diseño. Probá de nuevo.', 'error');
    } finally {
      button.disabled = false;
    }
  });
  return box;
}
