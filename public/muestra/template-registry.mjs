// Registro único de plantillas de Maker.
// Lo leen el editor, los scripts de instalación, el Worker (validación de envíos) y los tests.
// Para sumar una plantilla: agregala acá, generá su página y corré `npm test`;
// el test de registro verifica que el editor, el selector y los archivos coincidan.

/** Motores que dibujan cada plantilla. */
export const ENGINES = Object.freeze({
  socio: 'Personalizador original (bundle capturado)',
  resort: 'Lobby propio con portada y secciones editables',
  bateupix: 'Controlador común de lobbies capturados',
  modern: 'Lobbies modernos sobre el controlador común',
  signature: 'Diseños originales Signature'
});

/** Origen del diseño: `captura` (reconstruido desde HAR con autorización), `propio` u `original`. */
export const ORIGINS = Object.freeze(['captura', 'propio', 'original']);

export const SCREENS = Object.freeze(['lobby', 'panel']);
export const DEVICES = Object.freeze(['compu', 'celular']);

const t = (id, name, engine, origin, lobby, palette = null, extra = {}) => Object.freeze({
  id,
  name,
  engine,
  origin,
  // Referencia a la autorización o licencia que permite usar el diseño (contrato, ticket, URL interna).
  license: extra.license ?? null,
  lobby,
  palette: palette && Object.freeze({ primary: palette[0], background: palette[1], card: palette[2] }),
  // `script`: la registra scripts/install-lobby-templates.mjs dentro del bundle del editor.
  registration: extra.registration ?? 'bundle',
  editable: Object.freeze({ elements: true, content: extra.content === true })
});

// El orden de las plantillas registradas por script es el orden de inyección en el bundle: no reordenar.
export const TEMPLATES = Object.freeze([
  t('clasica', 'Rushybet', 'socio', 'captura', 'vista-socio-lobby.html'),
  t('azul', 'RushyClub azul', 'socio', 'captura', 'vista-azul.html'),
  t('blaze', 'BlazeBet', 'socio', 'captura', 'vista-blaze.html'),
  t('brasa', 'Brasa', 'socio', 'captura', 'vista-brasa.html'),
  t('duplicada', 'Rushybet 2', 'resort', 'propio', 'resort.html', null, { content: true }),
  t('bateupix', 'Bateupix', 'bateupix', 'captura', 'bateupix.html'),
  t('fenarys', 'Fenarys', 'modern', 'captura', 'fenarys.html', ['#f2bd3f', '#07080a', '#101218'], { registration: 'script' }),
  t('fortunasjk', 'Fortuna SJK', 'modern', 'captura', 'fortunasjk.html', ['#1ec463', '#080b09', '#0d1a12'], { registration: 'script' }),
  t('ravenbet', 'RavenBet', 'modern', 'captura', 'ravenbet.html', ['#c41e1e', '#080707', '#191313'], { registration: 'script' }),
  t('luckrex', 'LuckRex', 'modern', 'captura', 'luckrex.html', ['#ffd700', '#0a0a0a', '#181710'], { registration: 'script' }),
  t('bet30', 'Bet30', 'bateupix', 'captura', 'bet30.html', ['#da4168', '#000032', '#14142f'], { registration: 'script' }),
  t('casinotower30', 'CasinoTower30', 'bateupix', 'captura', 'casinotower30.html', ['#fdca55', '#1c1c1c', '#29251c'], { registration: 'script' }),
  t('celuapuestas40', 'Celuapuestas40', 'bateupix', 'captura', 'celuapuestas40.html', ['#da4167', '#000032', '#11112b'], { registration: 'script' }),
  t('pinaplay', 'Pinaplay', 'bateupix', 'captura', 'pinaplay.html', ['#71c92e', '#012326', '#012e32'], { registration: 'script' }),
  t('multisala', 'Multisala', 'bateupix', 'captura', 'multisala.html', ['#c34ee8', '#100a18', '#21132d'], { registration: 'script' }),
  t('cobraya', 'Cobraya', 'bateupix', 'captura', 'cobraya.html', ['#ffc400', '#0c0d10', '#202126'], { registration: 'script' }),
  t('lunabet', 'Lunabet', 'bateupix', 'captura', 'lunabet.html', ['#4d8df7', '#090d18', '#161e31'], { registration: 'script' }),
  t('aureum', 'Aureum', 'signature', 'original', 'aureum.html', ['#d5b77b', '#101815', '#1b2520'], { registration: 'script' }),
  t('kitsune', 'Kitsune', 'signature', 'original', 'kitsune.html', ['#ff624c', '#120f18', '#211b27'], { registration: 'script' }),
  t('orbit', 'Orbit', 'signature', 'original', 'orbit.html', ['#79f5d0', '#0a101e', '#141d30'], { registration: 'script' })
]);

const BY_ID = new Map(TEMPLATES.map(template => [template.id, template]));
export const TEMPLATE_IDS = Object.freeze([...BY_ID.keys()]);
export const isTemplateId = id => typeof id === 'string' && BY_ID.has(id);
export const getTemplate = id => (isTemplateId(id) ? BY_ID.get(id) : null);
/** Plantillas que scripts/install-lobby-templates.mjs inyecta en el bundle, en orden. */
export const SCRIPT_TEMPLATES = Object.freeze(TEMPLATES.filter(template => template.registration === 'script'));
