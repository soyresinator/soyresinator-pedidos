// Soy Resinator · manual de montaje en 3D.
// Cada paso: "base" = lo ya montado; "mueve" = piezas del paso, cada una con su ruta de entrada (de fuera a montada).
// El visor es genérico: para otra réplica solo cambian el .glb y el .json (?m=<id>).
import * as T from './lib/forja-three.js';

const $ = id => document.getElementById(id);
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);
// En el portal se llega desde "Mi pedido" con un enlace firmado (?id&m&e&k): las piezas las sirve el Apps Script desde Drive. En local, sin firma, salen de datos/.
const PORTAL = params.has('k'), F = (params.get('m') || 'las-pistol').replace(/[^a-z0-9-]/g, '');
const VERSIONES = { // manuales con varias versiones: el cliente elige la suya la primera vez
  'founders-bolt': { 'founders-bolt': 'Founders Bolt', 'founders-bolt-wolf': 'Founders Bolt Wolf Version', 'founders-bolt-blackcrusaders': 'Founders Bolt Black Crusaders', 'renegade-bolt': 'Renegade Bolt', 'plague-bolt': 'Plague Bolt' },
  'heavybolt-pistol': { 'heavybolt-pistol': 'Heavy Bolt Pistol', 'heavybolt-pistol-suppressed': 'Heavy Bolt Pistol Suppressed' }
};
const lee = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, pon = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* modo privado */ } };
const VS = PORTAL && VERSIONES[F], pedida = params.get('v') || lee('m3d_v_' + F);
const M = !VS ? F : params.get('v') !== '' && VS[pedida] ? pedida : null;      // null: aún no ha elegido (?v= vacío: quiere cambiar)
const UI = {
  es: { gira: ['Gira con un dedo', 'Arrastra para girar'], acerca: ['Acerca con dos', 'Rueda para acercar'], nota: 'Hazlo en cualquier momento, también a mitad de un paso, para ver dónde va cada pieza.',
        carga: 'Cargando el modelo…', error: 'No se ha podido cargar el modelo 3D. Usa el manual con fotos.', ant: 'Anterior', sig: 'Siguiente paso', fin: 'Terminar', otra: 'Volver a empezar',
        dentro: 'Ver por dentro', centrar: 'Centrar vista', piezas: 'Piezas de este paso', play: 'Ver el montaje', pausa: 'Pausa', tiempo: 'Avance del montaje', paso: (n, t, f) => `Paso ${n} de ${t} · ${f}`, conj: n => `Lo que montaste en el paso ${n}`, opc: (n, t, f) => `Opcional · Paso ${n} de ${t} · ${f}`, volver: 'Volver al final',
        fotos: 'Manual con fotos', pedido: 'Volver a mi pedido', cambia: 'Cambiar de versión', elige: ['¿Qué versión tienes?', 'Elige la tuya para ver sus pasos.'], caducado: 'Este enlace ha caducado. Vuelve a entrar en «Mi pedido» para abrir el manual.' },
  en: { gira: ['Rotate with one finger', 'Drag to rotate'], acerca: ['Zoom with two', 'Scroll to zoom'], nota: 'Do it at any time, even halfway through a step, to see where each part goes.',
        carga: 'Loading the model…', error: 'The 3D model could not be loaded. Use the manual with pictures.', ant: 'Back', sig: 'Next step', fin: 'Finish', otra: 'Start again',
        dentro: 'See inside', centrar: 'Reset view', piezas: 'Parts for this step', play: 'Play assembly', pausa: 'Pause', tiempo: 'Assembly progress', paso: (n, t, f) => `Step ${n} of ${t} · ${f}`, conj: n => `What you built in step ${n}`, opc: (n, t, f) => `Optional · Step ${n} of ${t} · ${f}`, volver: 'Back to the end',
        fotos: 'Manual with pictures', pedido: 'Back to my order', cambia: 'Change version', elige: ['Which version do you have?', 'Choose yours to see its steps.'], caducado: 'This link has expired. Go back to “My order” to open the manual again.' },
  fr: { gira: ['Tourne avec un doigt', 'Fais glisser pour tourner'], acerca: ['Zoome avec deux', 'Molette pour zoomer'], nota: 'Fais-le à tout moment, même au milieu d\'une étape, pour voir où va chaque pièce.',
        carga: 'Chargement du modèle…', error: 'Le modèle 3D n\'a pas pu être chargé. Utilise le manuel avec photos.', ant: 'Retour', sig: 'Étape suivante', fin: 'Terminer', otra: 'Recommencer',
        dentro: 'Voir l\'intérieur', centrar: 'Recentrer', piezas: 'Pièces de cette étape', play: 'Voir le montage', pausa: 'Pause', tiempo: 'Avancement du montage', paso: (n, t, f) => `Étape ${n} sur ${t} · ${f}`, conj: n => `Ce que tu as monté à l'étape ${n}`, opc: (n, t, f) => `Optionnel · Étape ${n} sur ${t} · ${f}`, volver: 'Revenir à la fin',
        fotos: 'Manuel avec photos', pedido: 'Retour à ma commande', cambia: 'Changer de version', elige: ['Quelle version as-tu ?', 'Choisis la tienne pour voir ses étapes.'], caducado: 'Ce lien a expiré. Reviens à « Ma commande » pour rouvrir le manuel.' },
  de: { gira: ['Mit einem Finger drehen', 'Ziehen zum Drehen'], acerca: ['Mit zwei zoomen', 'Mausrad zum Zoomen'], nota: 'Das geht jederzeit, auch mitten in einem Schritt, um zu sehen, wohin jedes Teil kommt.',
        carga: 'Modell wird geladen…', error: 'Das 3D-Modell konnte nicht geladen werden. Nutze die Anleitung mit Fotos.', ant: 'Zurück', sig: 'Nächster Schritt', fin: 'Fertig', otra: 'Von vorn beginnen',
        dentro: 'Hineinsehen', centrar: 'Ansicht zentrieren', piezas: 'Teile für diesen Schritt', play: 'Montage abspielen', pausa: 'Pause', tiempo: 'Fortschritt der Montage', paso: (n, t, f) => `Schritt ${n} von ${t} · ${f}`, conj: n => `Was du in Schritt ${n} montiert hast`, opc: (n, t, f) => `Optional · Schritt ${n} von ${t} · ${f}`, volver: 'Zurück zum Ende',
        fotos: 'Anleitung mit Fotos', pedido: 'Zurück zu meiner Bestellung', cambia: 'Version wechseln', elige: ['Welche Version hast du?', 'Wähle deine aus, um ihre Schritte zu sehen.'], caducado: 'Dieser Link ist abgelaufen. Geh zurück zu „Meine Bestellung“, um die Anleitung wieder zu öffnen.' },
  pt: { gira: ['Rode com um dedo', 'Arraste para rodar'], acerca: ['Aproxime com dois', 'Roda do rato para aproximar'], nota: 'Faça-o a qualquer momento, também a meio de um passo, para ver onde vai cada peça.',
        carga: 'A carregar o modelo…', error: 'Não foi possível carregar o modelo 3D. Use o manual com fotos.', ant: 'Anterior', sig: 'Passo seguinte', fin: 'Terminar', otra: 'Recomeçar',
        dentro: 'Ver por dentro', centrar: 'Centrar vista', piezas: 'Peças deste passo', play: 'Ver a montagem', pausa: 'Pausa', tiempo: 'Progresso da montagem', paso: (n, t, f) => `Passo ${n} de ${t} · ${f}`, conj: n => `O que montou no passo ${n}`, opc: (n, t, f) => `Opcional · Passo ${n} de ${t} · ${f}`, volver: 'Voltar ao final',
        fotos: 'Manual com fotos', pedido: 'Voltar à minha encomenda', cambia: 'Mudar de versão', elige: ['Que versão tem?', 'Escolha a sua para ver os passos.'], caducado: 'Esta ligação expirou. Volte a «A minha encomenda» para abrir o manual outra vez.' },
  it: { gira: ['Ruota con un dito', 'Trascina per ruotare'], acerca: ['Ingrandisci con due', 'Rotella per ingrandire'], nota: 'Puoi farlo in qualsiasi momento, anche a metà di un passo, per vedere dove va ogni pezzo.',
        carga: 'Caricamento del modello…', error: 'Non è stato possibile caricare il modello 3D. Usa il manuale con le foto.', ant: 'Indietro', sig: 'Passo successivo', fin: 'Fine', otra: 'Ricomincia',
        dentro: 'Vedi l\'interno', centrar: 'Centra la vista', piezas: 'Pezzi di questo passo', play: 'Guarda il montaggio', pausa: 'Pausa', tiempo: 'Avanzamento del montaggio', paso: (n, t, f) => `Passo ${n} di ${t} · ${f}`, conj: n => `Quello che hai montato nel passo ${n}`, opc: (n, t, f) => `Opzionale · Passo ${n} di ${t} · ${f}`, volver: 'Torna alla fine',
        fotos: 'Manuale con foto', pedido: 'Torna al mio ordine', cambia: 'Cambia versione', elige: ['Quale versione hai?', 'Scegli la tua per vedere i suoi passi.'], caducado: 'Questo link è scaduto. Torna a «Il mio ordine» per riaprire il manuale.' }
};
const TONOS = { // los mismos tonos reales que visor3d/tonos.json: [hex, metal, rugosidad]
  negro: ['#2b2926', 0, .72], 'gris-titan': ['#6f7479', .45, .4], 'verde-oscuro': ['#68724D', 0, .75], 'rojo-escarlata': ['#DE4343', 0, .7], acero: ['#c3c7cc', .85, .3], pavonado: ['#4a4d52', .75, .38], laton: ['#c79a3b', .7, .35], dorado: ['#c9a24e', .55, .42],
  'azul-apagado': ['#5F778E', 0, .75], 'rojo-gema': ['#a01010', .2, .2], 'cobre-rojo': ['#a04a2c', .6, .35], 'blanco-marfil': ['#e9e4d6', 0, .75], 'rojo-oscuro': ['#BB3D43', 0, .75], hueso: ['#d8ccb0', 0, .7], carne: ['#c98b80', 0, .6],
  madera: ['#7D6556', 0, .75], 'madera-oscura': ['#5b4332', 0, .7], arena: ['#E8DBB7', 0, .75]
};
// en el portal el idioma es el de toda la web (sr_lang)
const clave = k => PORTAL && k === 'lang' ? 'sr_lang' : 'm3d_' + M + '_' + k, guarda = { leer: k => lee(clave(k)), poner: (k, v) => pon(clave(k), v) };

let L = params.get('lang') || guarda.leer('lang') || (navigator.language || 'es').slice(0, 2);
if (!UI[L]) L = 'en';
let D, n = 0, t = 0, andando = false, dentro = false, terminado = false, marcada = null;
const piezas = {};           // id → { malla, mat, centro, caja }
const puestas = new Set();   // partes opcionales ya montadas: salen en la réplica terminada
let seg = [];                // tramos de tiempo de los movimientos del paso

/* ---------- Portal: enlaces, versión y descarga ---------- */
const enlace = (pagina, v) => { const q = new URLSearchParams(['id', 'm', 'e', 'k'].map(k => [k, params.get(k) || ''])); if (v !== undefined) q.set('v', v); return pagina + '?' + q; };
function enlaces() {
  if (!PORTAL) return;
  $('enlaces').hidden = false; $('e-fotos').href = enlace('manual.html'); $('e-pedido').href = 'pedido.html?id=' + encodeURIComponent(params.get('id') || '');
  $('e-version').hidden = !VS || !M; $('e-version').href = enlace('manual3d.html', '');
  $('e-fotos').textContent = UI[L].fotos; $('e-pedido').textContent = UI[L].pedido; $('e-version').textContent = UI[L].cambia;
}
/** Pantalla para elegir versión. */
function elegir() {
  document.body.classList.add('eligiendo'); document.documentElement.lang = L; $('idioma').value = L;
  $('p-titulo').textContent = UI[L].elige[0]; $('p-texto').textContent = UI[L].elige[1];
  $('piezas').replaceChildren(...Object.entries(VS).map(([v, nom]) => el('li', {}, el('a', { className: 'opcion', href: enlace('manual3d.html', v), textContent: nom }))));
}
/** Manual 3D del portal: { visor, glb en base64 }. Se guarda en el dispositivo mientras vale el enlace, para no bajarlo otra vez si el móvil recarga la página. */
async function bajar() {
  const caduca = Number(params.get('e')) * 1000; if (!(caduca > Date.now())) throw new Error('enlace_caducado');
  const { api_url } = await (await fetch('data/config.json', { cache: 'no-cache' })).json();
  const url = enlace(api_url, M) + '&accion=manual'; let caja = null, r = null;
  try { caja = await caches.open('manual3d'); r = await caja.match(url); } catch (e) { /* sin caché: se baja siempre */ }
  if (!r) {
    r = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(60000) : undefined });
    const j = await r.clone().json(); if (!j.ok || !j.manual.visor) throw new Error(j.error || 'sin_3d');
    if (caja) try {
      for (const q of await caja.keys()) if (Number(new URL(q.url).searchParams.get('e')) * 1000 < Date.now()) await caja.delete(q);
      await caja.put(url, new Response(JSON.stringify(j)));
    } catch (e) { /* sin sitio */ }
  }
  const { visor, glb } = (await r.json()).manual, b = atob(glb), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  pon('m3d_v_' + F, M); return [visor, a.buffer];
}
enlaces();

/* ---------- Escena ---------- */
let renderer;
try { renderer = new T.WebGLRenderer({ canvas: $('lienzo'), antialias: true, alpha: true, powerPreference: 'low-power' }); }
catch (e) { $('carga').textContent = UI[L].error; document.body.classList.add('fallo'); throw e; }
renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
const escena = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 5, 9000);
escena.environment = new T.PMREMGenerator(renderer).fromScene(new T.RoomEnvironment(), .04).texture;
escena.environmentIntensity = .8;
const foco1 = new T.DirectionalLight(0xffffff, 1.7); foco1.position.set(-1, 1.6, 1.2); cam.add(foco1);
const foco2 = new T.DirectionalLight(0xffd9bd, .6); foco2.position.set(1.6, -.4, .6); cam.add(foco2);
escena.add(cam);
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

/* ---------- Órbita: un dedo gira, dos dedos acercan y desplazan, la rueda acerca ---------- */
const orb = { az: 0, el: .3, d: 600, c: V() }, meta = { az: 0, el: .3, d: 600, c: V() };
const dedos = new Map(); let pellizco = null, tocado = 0;
const lienzo = $('lienzo');
// aviso de gestos: cada uno se apaga cuando el cliente lo usa por primera vez; después queda una línea discreta en todos los pasos
const tactil = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && innerWidth < 900;
function gesto(k) {
  if (k) { if ($('g-' + k).classList.contains('hecho')) return; guarda.poner(k, 1); }
  for (const x of ['gira', 'acerca']) { $('g-' + x).textContent = UI[L][x][tactil ? 0 : 1]; $('g-' + x).classList.toggle('hecho', !!guarda.leer(x) || x === k || $('g-' + x).classList.contains('hecho')); }
  $('g-nota').textContent = UI[L].nota;
  $('gesto').classList.toggle('sabido', !document.querySelector('.gesto span:not(.hecho)'));
}
const pan = (dx, dy) => {
  const k = meta.d * Math.tan(cam.fov * Math.PI / 360) * 2 / lienzo.clientHeight;
  meta.c.addScaledVector(V(1, 0, 0).applyQuaternion(cam.quaternion), -dx * k).addScaledVector(V(0, 1, 0).applyQuaternion(cam.quaternion), dy * k);
};
const zoom = f => {  gesto('acerca'); meta.d = Math.min(4500, Math.max(60, meta.d * f)); pinta(); };
lienzo.addEventListener('pointerdown', e => { lienzo.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); tocado = 0; pellizco = null; });
lienzo.addEventListener('pointermove', e => {
  const a = dedos.get(e.pointerId); if (!a) return;
  const dx = e.clientX - a.x, dy = e.clientY - a.y; a.x = e.clientX; a.y = e.clientY; tocado += Math.abs(dx) + Math.abs(dy);
  if (dedos.size === 1 && !(e.buttons & 2) && !e.shiftKey) { meta.az -= dx * .009; meta.el = Math.min(1.5, Math.max(-1.5, meta.el + dy * .009)); if (tocado > 40) gesto('gira'); }
  else if (dedos.size === 1) pan(dx, dy);
  else {
    const [p, q] = [...dedos.values()], s = Math.hypot(p.x - q.x, p.y - q.y);
    if (pellizco) zoom(pellizco / s);
    pellizco = s; pan(dx / 2, dy / 2);
  }
  pinta();
});
for (const ev of ['pointerup', 'pointercancel']) lienzo.addEventListener(ev, e => {
  if (ev === 'pointerup' && dedos.size === 1 && tocado < 8) toca(e);
  dedos.delete(e.pointerId); pellizco = null;
});
lienzo.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
lienzo.addEventListener('contextmenu', e => e.preventDefault());

/* ---------- Montaje ---------- */
const suave = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
const visibles = p => new Set([...p.base, ...p.mueve.flatMap(m => m.p)]);
// los pasos opcionales van detrás de los normales, por bloques (a, b, c); cada bloque lleva su propia cuenta
const bloque = i => { const op = D.pasos[i].op, l = D.pasos.map((q, k) => k).filter(k => D.pasos[k].op === op); return { op, l, k: l.indexOf(i) }; };
const numero = i => { const b = bloque(i); return (b.op || '').toUpperCase() + (b.k + 1); };
const rotulo = (i, f) => { const b = bloque(i); return UI[L][b.op ? 'opc' : 'paso'](b.k + 1, b.l.length, f); };
/** Lo que se ve: las piezas del paso o, al terminar, la réplica con las partes opcionales que se hayan montado. */
function enEscena() {
  const v = visibles(D.pasos[n]); if (!terminado) return v;
  for (const o of puestas) { D.opciones[o].forEach(id => v.delete(id)); D.pasos.filter(q => q.op === o).forEach(q => q.mueve.filter(m => !m.sale).forEach(m => m.p.forEach(id => v.add(id)))); }
  return v;
}
/** Muelle que sigue la curva del cargador: cada vértice guarda su altura en el eje (s) y su separación (d); estirar solo cambia s. */
function curvar(id, f, ds) {
  const P = piezas[id], c = D.curva; if (P.f === f && P.ds === ds) return; P.f = f; P.ds = ds; P.malla.frustumCulled = false;
  const pos = P.malla.geometry.attributes.position, G = c.ang * Math.PI / 180, R = c.r, sg = c.sg || 1;     // sg -1: el cargador se curva hacia +Y
  if (!P.sd) {
    P.sd = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const y = -sg * pos.getZ(i), z = pos.getY(i), dy = y - c.y + R, dz = z - c.z, a = Math.atan2(-dz, dy); let s, d;
      if (dz >= 0) { s = dz; d = y - c.y; } else if (a <= G) { s = -R * a; d = Math.hypot(dy, dz) - R; }
      else { const vy = dy - R * Math.cos(G), vz = dz + R * Math.sin(G); s = -R * G + vy * Math.sin(G) + vz * Math.cos(G); d = vy * Math.cos(G) - vz * Math.sin(G); }
      P.sd[2 * i] = s; P.sd[2 * i + 1] = d;
    }
  }
  for (let i = 0; i < pos.count; i++) {
    const s = c.s0 + (P.sd[2 * i] - c.s0) * f + ds, d = P.sd[2 * i + 1], a = Math.max(0, Math.min(G, -s / R)), q = Math.max(0, -s - R * G);
    pos.setZ(i, -sg * (c.y - R * (1 - Math.cos(a)) - q * Math.sin(a) + d * Math.cos(a))); pos.setY(i, c.z + Math.max(0, s) - R * Math.sin(a) - q * Math.cos(a) - d * Math.sin(a));
  }
  pos.needsUpdate = true;
}

/** Reparte el tiempo del paso: cada movimiento va detrás del anterior; los "junto", a la vez que él. */
function repartir(p) {
  seg = []; let fin = 0;
  for (const m of p.mueve) {
    if (m.vista) fin += .7;                                 // tiempo para que la cámara llegue al otro lado
    const ini = m.junto && seg.length ? seg[seg.length - 1].ini : fin, dur = m.bayoneta ? 2 : m.giro ? 1.5 : m.ruta.length > 2 ? 1.7 : 1.1;
    const largos = m.ruta.slice(1).map((q, i) => Math.hypot(...q.map((v, k) => v - m.ruta[i][k])));
    const caja = new T.Box3(); m.p.forEach(id => caja.union(piezas[id].caja));
    seg.push({ m, ini, dur, largos, total: largos.reduce((a, b) => a + b, 0), pivote: m.p.length > 1 || m.giro || m.bayoneta ? caja.getCenter(V()) : piezas[m.p[0]].centro });
    fin = Math.max(fin, ini + dur + .15);
  }
  seg.total = fin;
}
/** Desplazamiento del movimiento s cuando lleva hecho u (0 = fuera, 1 = montado). Deja en s.ang los grados de inclinación. */
function punto(s, u) {
  let r = u * s.total; const R = s.m.ruta;
  for (let i = 0; i < s.largos.length; i++) {
    if (r <= s.largos[i] || i === s.largos.length - 1) { const k = s.largos[i] ? Math.min(1, r / s.largos[i]) : 1; s.ang = s.m.inc ? s.m.inc[i] + (s.m.inc[i + 1] - s.m.inc[i]) * k : 0; return V(...R[i]).lerp(V(...R[i + 1]), k); }
    r -= s.largos[i];
  }
}
const gira = (o, eje, a, c) => { const q = new T.Quaternion().setFromAxisAngle(eje, a); o.position.sub(c).applyQuaternion(q).add(c); o.quaternion.premultiply(q); };
function colocar(x) {
  const p = D.pasos[n], seg0 = x * seg.total, vis = enEscena(), activas = {}, curvas = {}, recorre = {};
  for (const id in piezas) { const o = piezas[id].malla; o.visible = vis.has(id); o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); }
  for (const s of seg) {
    const u0 = suave((seg0 - s.ini) / s.dur), by = s.m.bayoneta, u = by ? Math.min(1, u0 / .6) : u0, d = punto(s, u);      // bayoneta: entra recta y al final gira hasta su sitio
    for (const id of s.m.p) {
      const o = piezas[id].malla; activas[id] = Math.max(activas[id] || 0, 1 - u0);
      if (s.m.giro) { // rosca a derechas: gira en el tramo final, cuando ya toca el agujero
        gira(o, V(...s.m.giro.eje).normalize(), -(1 - Math.max(0, (u - .45) / .55)) * s.m.giro.vueltas * 2 * Math.PI, s.pivote);
      }
      if (by) gira(o, V(...by.eje).normalize(), -(1 - Math.max(0, (u0 - .6) / .4)) * by.grados * Math.PI / 180, s.pivote);
      if (s.ang) gira(o, V(1, 0, 0), s.ang * Math.PI / 180, s.pivote);
      if (s.m.sale && u0 >= 1) o.visible = false;
      if (s.m.muelle && s.m.muelle.de) {
        const { eje: e, de, fin = 1 } = s.m.muelle, f = de + (fin - de) * u;
        if (e === 'curva') { curvas[id] = (curvas[id] || 1) * f; recorre[id] = (recorre[id] || 0) + (s.m.muelle.s || 0) * (1 - u); }
        else { o.scale[e] *= f; o.position[e] += piezas[id].caja.max[e] * (1 - f); }   // solo el estirado: lo que ya se haya desplazado se queda igual
      } else if (s.m.muelle) { // el muelle llega con su largo libre y se comprime al final; con "fin", lo aplasta otra pieza contra su base
        const { largo, fin, eje: e } = s.m.muelle, f = fin ? 1 + (fin - 1) * u : 1 + (largo - 1) * (1 - Math.max(0, (u - .8) / .2));
        const ancla = fin ? piezas[id].caja.min[e] : s.pivote[e];
        o.scale[e] *= f; o.position[e] = ancla + (o.position[e] - ancla) * f;
      }
      o.position.add(d);
    }
  }
  if (D.curva) for (const id of D.curva.p) curvar(id, terminado ? 1 : curvas[id] || 1, recorre[id] || 0);
  // brillo de brasa en las piezas del paso: fuerte mientras esperan, y se apaga al quedar montadas
  for (const id in piezas) {
    const { mat } = piezas[id], a = activas[id], sel = marcada && marcada.includes(id);
    mat.emissiveIntensity = sel ? .5 : a === undefined || terminado ? 0 : .3 * Math.min(1, a * 4);
    const tras = dentro && !sel && (p.ver.length ? p.ver : p.base).includes(id);   // cada paso dice qué estorba; si no, todo lo ya montado
    if (mat.transparent !== tras) { mat.transparent = tras; mat.depthWrite = !tras; mat.needsUpdate = true; }
    mat.emissive.set(tras ? '#a9bcc4' : '#ffb000'); if (tras) mat.emissiveIntensity = .3;   // las piezas negras traslúcidas se perderían sobre el fondo
    mat.opacity = tras ? .28 : 1; piezas[id].malla.renderOrder = tras ? 2 : 0;
  }
}

/** Lado desde el que se mira en el instante x: el del paso, o el del último movimiento que pide otro. */
function vistaEn(x) {
  let v = D.pasos[n].vista;
  if (!terminado) for (const s of seg) if (s.m.vista && x * seg.total >= s.ini - .6) v = s.m.vista;
  return v;
}
/** Encuadre: la distancia justa para que quepan las piezas del foco, tanto separadas como montadas. */
function encuadrar(deGolpe) {
  const p = D.pasos[n], pts = [], caja = new T.Box3();
  const mete = (c, d) => { for (let i = 0; i < 8; i++) { const v = V(i & 1 ? c.max.x : c.min.x, i & 2 ? c.max.y : c.min.y, i & 4 ? c.max.z : c.min.z).add(d); pts.push(v); caja.expandByPoint(v); } };
  const foco = terminado ? [...enEscena()] : (p.foco || (p.mueve.length ? p.base.filter(() => p.base.length < 2) : p.base));
  foco.forEach(id => mete(piezas[id].caja, V()));
  if (!terminado) {
    const fuera = {};
    for (const m of p.mueve) for (const id of m.p) { (fuera[id] = fuera[id] || V()).add(V(...m.ruta[0])); if (m.muelle && m.muelle.s) { const a = D.curva.ang * Math.PI / 180; fuera[id].add(V(0, Math.cos(a), -(D.curva.sg || 1) * Math.sin(a)).multiplyScalar(m.muelle.s)); } }
    // los tramos largos por fuera (raíl, upper) no mandan en el encuadre: si no, el paso se vería diminuto
    for (const id in fuera) { const d = fuera[id].clone(); if (d.length() > 185 && !p.entero) d.setLength(185); mete(piezas[id].caja, d); mete(piezas[id].caja, V()); }
  }
  vista = vistaEn(t); const dir = V(...vista).normalize();
  meta.az = Math.atan2(dir.x, dir.z); meta.el = Math.asin(dir.y);
  while (meta.az - orb.az > Math.PI) orb.az += 2 * Math.PI;
  while (meta.az - orb.az < -Math.PI) orb.az -= 2 * Math.PI;
  // centro y distancia en los ejes de la cámara
  const der = V(Math.cos(meta.az), 0, -Math.sin(meta.az)), arr = dir.clone().cross(der), c0 = caja.getCenter(V());
  const alto = lienzo.clientHeight || 1, aviso = $('gesto').offsetHeight / alto, bajo = 32 / alto;   // franjas del aviso de gestos (arriba) y de los botones (abajo)
  const tv = Math.tan(cam.fov * Math.PI / 360), th = tv * cam.aspect;
  const rel = pts.map(v => { const r = v.clone().sub(c0); return [r.dot(der), r.dot(arr), r.dot(dir)]; });
  const med = k => (Math.max(...rel.map(r => r[k])) + Math.min(...rel.map(r => r[k]))) / 2, cx = med(0), cy = med(1);
  meta.d = Math.max(150, 1.1 * Math.max(...rel.map(r => Math.max(Math.abs(r[0] - cx) / th, Math.abs(r[1] - cy) / (tv * (1 - aviso - bajo))) + r[2])));
  meta.c.copy(c0).addScaledVector(der, cx).addScaledVector(arr, cy + meta.d * tv * (aviso - bajo));
  if (deGolpe || quieto) { orb.az = meta.az; orb.el = meta.el; orb.d = meta.d; orb.c.copy(meta.c); }
}

/* ---------- Bucle: solo dibuja cuando algo cambia (batería del móvil) ---------- */
let pedido = 0, antes = 0, sucio = true, vista = null;
const pinta = () => { sucio = true; if (!pedido) { antes = performance.now(); pedido = requestAnimationFrame(bucle); } };
function bucle(ahora) {
  pedido = 0;
  const dt = Math.min(.1, Math.max(0, (ahora - antes) / 1000)); antes = ahora;
  if (andando) { t = Math.min(1, t + dt / seg.total); if (t >= 1) { andando = false; mandos(); } mueveBarra(); }
  if (terminado && !dedos.size && !quieto) meta.az += dt * .35;
  const k = 1 - Math.exp(-dt * 9); let falta = 0;
  for (const x of ['az', 'el', 'd']) { const d = meta[x] - orb[x]; orb[x] += d * k; falta += Math.abs(d) / (x === 'd' ? 100 : 1); }
  falta += orb.c.distanceTo(meta.c) / 100; orb.c.lerp(meta.c, k);
  if (piezas.listo) { colocar(t); if (!dedos.size && vistaEn(t) !== vista) encuadrar(); }
  const ce = Math.cos(orb.el);
  cam.position.set(Math.sin(orb.az) * ce, Math.sin(orb.el), Math.cos(orb.az) * ce).multiplyScalar(orb.d).add(orb.c); cam.lookAt(orb.c); cam.updateMatrixWorld();
  renderer.render(escena, cam); sucio = false;
  if (andando || (terminado && !quieto) || falta > .002) pinta();
}
new ResizeObserver(() => {
  const w = $('escena').clientWidth, h = $('escena').clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  if (piezas.listo) encuadrar(true); pinta();
}).observe($('escena'));

/* ---------- Tocar una pieza dice su nombre ---------- */
const rayo = new T.Raycaster();
function toca(e) {
  const r = lienzo.getBoundingClientRect();
  rayo.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam);
  const hit = rayo.intersectObjects(Object.values(piezas).filter(p => p.malla && p.malla.visible && !p.mat.transparent).map(p => p.malla), false)[0];
  marcar(hit ? [hit.object.name] : null);
}
function marcar(ids, nom) {
  marcada = ids && marcada && marcada.join() === ids.join() ? null : ids;
  $('nombre').hidden = !marcada; if (marcada) $('nombre').textContent = nom || D.textos[L].piezas[marcada[0]];
  document.querySelectorAll('#piezas button').forEach(b => b.setAttribute('aria-pressed', !!marcada && b.dataset.ids.split(',').includes(marcada[0])));
  pinta();
}

/* ---------- Panel ---------- */
const el = (tag, props = {}, ...hijos) => { const x = Object.assign(document.createElement(tag), props); x.append(...hijos); return x; };
function mueveBarra() { $('tiempo').value = Math.round(t * 1000); $('tiempo').style.setProperty('--v', t * 100 + '%'); }
function mandos() {
  $('play').classList.toggle('andando', andando); $('play').setAttribute('aria-label', UI[L][andando ? 'pausa' : 'play']);
  $('dentro').setAttribute('aria-pressed', dentro);
}
function textos() {
  const u = UI[L], X = D.textos[L], p = D.pasos[n], tx = X.pasos[n], b0 = bloque(n);
  document.documentElement.lang = L; document.title = X.titulo + ' · Soy Resinator';
  $('titulo').textContent = X.titulo; $('idioma').value = L; enlaces();
  gesto(); $('dentro').textContent = u.dentro; $('centrar').textContent = u.centrar; $('ant').textContent = u.ant; $('tiempo').setAttribute('aria-label', u.tiempo);
  $('sig').textContent = terminado ? u.otra : b0.k < b0.l.length - 1 ? u.sig : b0.op ? u.volver : u.fin; $('ant').disabled = n === 0 && !terminado;
  $('fase').textContent = terminado ? '' : rotulo(n, X.fases[p.fase]);
  $('p-titulo').textContent = terminado ? X.fin[0] : tx.titulo; $('p-texto').textContent = terminado ? X.fin[1] : tx.texto;
  $('avisos').replaceChildren(...(terminado ? [] : tx.avisos.map(a => el('p', { className: a.ojo ? 'ojo' : '' }, el('b', { textContent: a.pre + ': ' }), a.txt))));
  // piezas del paso, agrupadas por nombre (2 × Placa de unión). Los conjuntos ya montados en otro paso no se repiten.
  const vistas = new Set(D.pasos.slice(0, n).flatMap(q => [...visibles(q)])), grupos = {};
  for (const m of p.mueve) if (m.p.every(id => vistas.has(id))) { // conjunto ya montado que entra en este paso
    const k = D.pasos.findIndex(q => m.p.every(id => visibles(q).has(id)));   // el primer paso en que estuvo completo
    grupos[u.conj(numero(k))] = m.p;
  }
  for (const id of visibles(p)) if (!vistas.has(id)) (grupos[X.piezas[id]] = grupos[X.piezas[id]] || []).push(id);
  $('t-piezas').hidden = terminado && !X.opc; $('t-piezas').textContent = terminado ? (X.opc || [''])[0] : u.piezas;
  $('piezas').replaceChildren(...(terminado ? Object.entries(X.opciones || {}).map(([o, nom]) => {
    const b = el('button', { type: 'button', className: 'opcion' + (puestas.has(o) ? ' hecha' : '') }, nom); b.onclick = () => ir(D.pasos.findIndex(q => q.op === o));
    return el('li', {}, b);
  }).concat(X.opc ? el('li', { className: 'nota' }, X.opc[1]) : []) : Object.entries(grupos).map(([nom, ids]) => {
    const b = el('button', { type: 'button' }, el('i', { style: 'background:' + TONOS[D.color[ids[0]]][0] }), (ids.length > 1 && !vistas.has(ids[0]) ? ids.length + ' × ' : '') + nom);
    b.dataset.ids = ids.join(); b.setAttribute('aria-pressed', false); b.onclick = () => marcar(ids, nom);
    return el('li', {}, b);
  })));
  $('marcas').replaceChildren(...b0.l.map(i => {
    const q = D.pasos[i], b = el('button', { type: 'button', className: i < n || terminado ? 'hecho' : '' });
    b.setAttribute('aria-label', rotulo(i, X.pasos[i].titulo)); if (i === n && !terminado) b.setAttribute('aria-current', 'step');
    b.onclick = () => ir(i);
    return el('li', { className: i > b0.l[0] && q.fase !== D.pasos[i - 1].fase ? 'corte' : '' }, b);
  }));
  mandos();
}
let espera = 0;
const FIN = Infinity, ultimo = () => D.pasos.filter(q => !q.op).length - 1;
function ir(i, deGolpe) {
  clearTimeout(espera);
  terminado = i === FIN; n = terminado ? ultimo() : Math.max(0, Math.min(D.pasos.length - 1, i));
  guarda.poner('paso', n);
  repartir(D.pasos[n]); dentro = !terminado && D.pasos[n].ver.length > 0; andando = false; t = terminado ? 1 : 0;
  marcada = null; $('nombre').hidden = true; $('texto').scrollTop = 0;
  textos(); mueveBarra(); encuadrar(deGolpe); pinta();
  // se ve un momento despiezado y luego se monta solo una vez
  if (!terminado && !quieto && !params.has('t')) espera = setTimeout(() => { andando = true; mandos(); pinta(); }, 1100);
}
function sigue() {
  if (terminado) return ir(0);
  const b = bloque(n); if (b.k < b.l.length - 1) return ir(n + 1);
  if (b.op) puestas.add(b.op); ir(FIN);
}
$('sig').onclick = sigue;
$('ant').onclick = () => { const b = bloque(n); ir(terminado ? n : b.op && !b.k ? FIN : n - 1); };
$('play').onclick = () => { clearTimeout(espera); if (terminado) return ir(n); if (!andando && t >= 1) t = 0; andando = !andando; mandos(); mueveBarra(); pinta(); };
$('tiempo').oninput = e => { clearTimeout(espera); andando = false; t = e.target.value / 1000; mandos(); mueveBarra(); pinta(); };
$('dentro').onclick = () => { dentro = !dentro; mandos(); pinta(); };
$('centrar').onclick = () => { encuadrar(); pinta(); };
$('idioma').onchange = e => { L = e.target.value; guarda.poner('lang', L); if (D) textos(); else { enlaces(); if (!M) elegir(); } };
addEventListener('keydown', e => {
  if (!D || /INPUT|SELECT/.test(e.target.tagName)) return;
  if (e.key === 'ArrowRight' && !terminado) sigue(); else if (e.key === 'ArrowLeft') $('ant').click();
});

/* ---------- Carga ---------- */
$('carga').textContent = UI[L].carga; $('idioma').value = L;
if (!M) elegir();
else try {
  const lector = new T.GLTFLoader().setDRACOLoader(new T.DRACOLoader().setDecoderPath(new URL('./lib/draco/', import.meta.url).href)); let glb;
  if (PORTAL) [D, glb] = await bajar(); else D = await (await fetch(`datos/${M}.json`)).json();
  const gltf = await (glb ? lector.parseAsync(glb, '') : lector.loadAsync('datos/' + D.glb));
  const mallas = []; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isMesh) mallas.push(o); });
  for (const o of mallas) { o.geometry.applyMatrix4(o.matrixWorld); o.geometry.computeBoundingBox(); }
  for (const id in D.copias || {}) { // piezas repetidas (balas): comparten malla, o la llevan desplazada
    const [de, ...d] = [D.copias[id]].flat(); let g = mallas.find(o => o.name === de).geometry;
    if (d.length) { g = g.clone().translate(...d); g.computeBoundingBox(); }
    mallas.push({ name: id, geometry: g });
  }
  for (const o of mallas) {
    const [hex, metalness, roughness] = TONOS[D.color[o.name]];
    const mat = new T.MeshStandardMaterial({ color: hex, metalness, roughness, emissive: '#ffb000', emissiveIntensity: 0 });
    const malla = new T.Mesh(o.geometry, mat), caja = o.geometry.boundingBox;
    malla.name = o.name; malla.visible = false; escena.add(malla);
    piezas[o.name] = { malla, mat, caja, centro: caja.getCenter(V()) };
  }
  Object.defineProperty(piezas, 'listo', { value: true, enumerable: false });
  const faltan = Object.keys(D.color).filter(id => !piezas[id]); if (faltan.length) throw new Error('Faltan piezas: ' + faltan);
  $('carga').hidden = true;
  const pedidoPaso = Number(params.get('paso')) || Number(guarda.leer('paso')) + 1 || 1;
  ir(pedidoPaso - 1, true);
  if (params.has('t')) { t = Number(params.get('t')); mueveBarra(); pinta(); }
  window.manual3d = { ir, poner: x => { clearTimeout(espera); andando = false; t = x; mandos(); mueveBarra(); encuadrar(true); pinta(); }, dibuja: () => bucle(performance.now()), estado: () => ({ n, t, andando, dentro, terminado }), piezas };
} catch (e) { console.error(e); D = null; $('carga').textContent = UI[L][e.message === 'enlace_caducado' ? 'caducado' : 'error']; document.body.classList.add('fallo'); }
