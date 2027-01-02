// Soy Resinator · catálogo (index.html). Arranca también la vista de pedido.
import * as C from './core.js?v=20261129';
import * as P from './carrito.js?v=20270213';
import { plazoDias, totales, transitoTexto } from './calc.js?v=20270111';
import { entrada } from './entrada.js?v=20270212';
import { abrirEditor, editable, textoAbrir } from './editor.js?v=20270206';

const state = {
  cfg: null, cat: null, ship: null, serie: [],
  remote: { ok: false },
  resenas: null,
  abiertos: true
};

async function main() {
  try {
    const [cfg, cat, ship, serie] = await Promise.all([
      C.loadJSON('data/config.json'),
      C.loadJSON('data/catalog.json'),
      C.loadJSON('data/shipping.json'),
      C.loadJSON('data/colores-serie.json').catch(() => ({ colores: [] })),
      C.initI18n()
    ]);
    // "oculto": true en catalog.json = aún no presentado; no se muestra ni se puede pedir.
    cat.productos = cat.productos.filter(p => !p.oculto);
    Object.assign(state, { cfg, cat, ship, serie: serie.colores || [] });
  } catch (e) {
    await C.initI18n().catch(() => {});
    C.applyI18n();
    const box = document.getElementById('colecciones');
    box.removeAttribute('aria-busy');
    box.innerHTML = `<p class="notice">${C.esc(C.t('cat.error_carga'))}</p>`;
    return;
  }

  C.applyI18n();
  C.setupChrome(state.cfg);
  portada();
  setupCountry();
  render();
  P.initPedido(state);
  paintFloat();
  entrada(state, add);   // no se espera: la página sigue aunque el 3D tarde o falle
  versionDelHash();

  document.addEventListener('sr:lang', () => { fillCountries(); paintPriceNote(); render(); });
  document.addEventListener('sr:pais', () => { fillCountries(); paintPriceNote(); render(); });
  document.addEventListener('sr:cart', paintFloat);
  document.addEventListener('sr:view', paintFloat);

  // Colores y estado de la forja desde el Apps Script. Si falla, seguimos abiertos y con colores de serie.
  const resenasP = cargarResenas();
  state.remote = await C.loadRemote(state.cfg);
  if (state.remote.ok) {
    state.abiertos = !(state.remote.pedidos_abiertos === false || state.remote.pedidos_abiertos === 'no');
    render();
    P.onRemote();
    document.dispatchEvent(new CustomEvent('sr:remoto'));   // colores y estado de la forja ya disponibles
  }
  await resenasP;
}

/* ---------- Carrusel de la portada ----------
 * Las diapositivas las escribe tools/prerender.py (catalog.json "portada", de más a menos vendida).
 * Aquí: puntos, flechas, zoom lento de la foto visible y avance solo cada 4 s.
 * Se para al tocarlo, al pasar el ratón o con el foco dentro, y no se mueve solo con "reducir movimiento". */
function portada() {
  const box = document.getElementById('portada');
  const track = box && box.querySelector('.pc-track');
  if (!track || !track.children.length) return;
  const slides = [...track.children];
  const dots = box.querySelector('.pc-dots');
  dots.innerHTML = '<span></span>'.repeat(slides.length);
  const actual = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  const ir = (i, suave = true) => track.scrollTo({ left: i * track.clientWidth, behavior: suave ? 'smooth' : 'auto' });
  let idx = 0;
  const pintar = () => {
    idx = actual();
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k === idx));
    slides.forEach((s, k) => s.classList.toggle('on', k === idx));   // la foto visible hace un zoom lento
  };
  track.addEventListener('scroll', pintar, { passive: true });
  pintar();
  // al cambiar el ancho (girar el móvil, redimensionar), volver a cuadrar la diapositiva que se veía
  new ResizeObserver(() => { const i = idx; ir(i, false); }).observe(track);
  box.querySelectorAll('.slide-btn').forEach(b => b.addEventListener('click', () => {
    ir((actual() + Number(b.dataset.dir) + slides.length) % slides.length);
  }));
  track.addEventListener('click', e => {
    const s = e.target.closest('.pc-slide');
    if (!s) return;
    const pos = slides.indexOf(s) + 1;
    const b = e.target.closest('[data-custom]');
    if (b) { C.ev('portada_custom', { pid: s.dataset.pid, pos }); personalizar(b.dataset.custom); return; }
    if (e.target.closest('.pc-link')) C.ev('portada', { pid: s.dataset.pid, pos });
  });

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let pausa = false, reanudar = null;
  const parar = () => { pausa = true; clearTimeout(reanudar); };
  const seguir = (ms) => { clearTimeout(reanudar); reanudar = setTimeout(() => { pausa = false; }, ms); };
  // Solo se para cuando el cliente lo toca o lo maneja con el teclado (pasar el ratón por encima no lo para).
  box.addEventListener('pointerdown', parar);
  box.addEventListener('pointerup', () => seguir(6000));
  box.addEventListener('pointercancel', () => seguir(6000));
  box.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) parar(); });
  box.addEventListener('focusout', () => seguir(4000));
  setInterval(() => {
    // quieto si está parado, la pestaña no se ve o estamos en la vista del pedido
    if (pausa || document.hidden || !box.offsetParent) return;
    const sig = (actual() + 1) % slides.length;
    ir(sig, sig !== 0);
  }, 4000);
}

/* ---------- Reseñas aprobadas ---------- */
async function cargarResenas() {
  if (!state.cfg.api_url) return;
  try {
    const r = await fetch(state.cfg.api_url + '?accion=resenas').then(x => x.json());
    if (!r || !r.ok) return;
    state.resenas = r;
    render();
    P.onRemote();
    pintarResenas();
    document.addEventListener('sr:lang', pintarResenas);
  } catch (e) { /* sin reseñas: no se enseña nada */ }
}

const estrellasTxt = n => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);

function pintarResenas() {
  const r = state.resenas;
  const box = document.getElementById('resenas');
  if (!r || !r.resenas || !r.resenas.length) { box.hidden = true; return; }
  const media = String(r.total.media).replace('.', C.locale().startsWith('en') ? '.' : ',');
  document.getElementById('rev-media').innerHTML =
    `<span><span class="stars-ro" aria-hidden="true">${estrellasTxt(Math.round(r.total.media))}</span> ` +
    C.esc(C.t(r.total.n === 1 ? 'rev.media_total_1' : 'rev.media_total', { media, n: r.total.n })) + '</span>' +
    // en móvil van en una fila deslizable: se avisa si hay más de una
    (Math.min(12, r.resenas.length) > 1 ? `<span class="fila-hint" aria-hidden="true">${C.esc(C.t('fila.desliza'))}</span>` : '');
  const nombreProd = pid => (state.cat.productos.find(p => p.id === pid) || {}).nombre || '';
  document.getElementById('rev-lista').innerHTML = r.resenas.slice(0, 12).map(x => `
    <article class="review">
      <p class="stars-ro" role="img" aria-label="${C.esc(C.t('rev.estrellas_aria', { n: x.estrellas }))}">${estrellasTxt(x.estrellas)}</p>
      <p class="review-text">${C.esc(x.texto)}</p>
      ${(x.fotos || []).length ? `<div class="review-fotos">${x.fotos.map((f, i) => `
        <button type="button" class="review-foto" data-grande="${C.esc(f.grande)}" aria-label="${C.esc(C.t('rev.foto_ver', { n: i + 1, nombre: x.nombre }))}">
          <img src="${C.esc(f.mini)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">
        </button>`).join('')}</div>` : ''}
      <p class="review-who">${C.esc(x.nombre)}${x.pais ? ' · ' + C.esc(x.pais) : ''}${x.pids.length ? ' · ' + C.esc(x.pids.map(nombreProd).filter(Boolean).join(', ')) : ''}</p>
    </article>`).join('');
  box.hidden = false;
  if (!box.dataset.fotos) {
    box.dataset.fotos = '1';
    box.addEventListener('click', e => {
      const b = e.target.closest('.review-foto');
      if (b) verFoto(b.dataset.grande, b);
    });
  }
}

/** Foto de reseña a pantalla completa (dialog nativo: Esc o clic fuera la cierran). */
function verFoto(url, origen) {
  let d = document.getElementById('foto-dialog');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'foto-dialog';
    d.className = 'foto-dialog';
    d.innerHTML = `<img alt="" referrerpolicy="no-referrer"><button type="button" class="btn btn-ghost btn-sm foto-cerrar"></button>`;
    document.body.appendChild(d);
    // Al cerrar, el foco vuelve a la miniatura (si la lista se ha vuelto a pintar, a la equivalente).
    const volver = () => {
      const o = d._origen && d._origen.isConnected ? d._origen
        : document.querySelector(`.review-foto[data-grande="${CSS.escape(d._url || '')}"]`);
      if (o) o.focus();
    };
    d.addEventListener('click', e => {
      if (e.target === d || e.target.closest('.foto-cerrar')) { d.close(); volver(); }
    });
    d.addEventListener('close', volver); // Esc
  }
  d._url = url;
  d.querySelector('.foto-cerrar').textContent = C.t('rev.cerrar');
  d.querySelector('img').src = url;
  d._origen = origen;
  d.showModal();
}

/* ---------- País de envío (para el texto de precios) ---------- */
function setupCountry() {
  const cart = C.loadCart();
  if (!cart.pais) {
    // Primera visita: intentamos deducir el país de la región del navegador.
    const region = String(navigator.language || '').split('-')[1];
    if (region && state.ship.paises.some(p => p.code === region.toUpperCase())) {
      cart.pais = region.toUpperCase();
      C.saveCart(cart);
    }
  }
  picker = C.countryPicker(document.getElementById('pais'), state.ship.paises, () => C.loadCart().pais,
    code => { C.ev('pais', { pais: code, donde: 'catalogo' }); P.setPais(code); });
  paintPriceNote();
}

let picker = null;
function fillCountries() {
  if (picker) picker.paint();
}

function paisActual() {
  const code = C.loadCart().pais;
  return state.ship.paises.find(p => p.code === code) || null;
}

function paintPriceNote() {
  const p = paisActual();
  const note = document.getElementById('precio-nota');
  if (!p) note.textContent = C.t('precio.sin_pais');
  else if (p.ue) note.textContent = '';
  else note.textContent = C.t(p.aranceles_origen ? 'precio.aduanas_origen' : 'precio.aduanas');
  // con moneda propia: se cobra en euros y su importe es orientativo
  const nm = p ? C.notaMoneda(p.code) : '';
  if (nm) note.textContent = (note.textContent ? note.textContent + ' ' : '') + nm;
}

function taxLabel() {
  const p = paisActual();
  if (!p) return '';
  return p.ue ? C.t('precio.ue') : C.t('precio.fuera_ue');
}

/* ---------- Barra flotante "Ver pedido" (móvil) ---------- */
function paintFloat() {
  const n = C.loadCart().items.length;
  const enCatalogo = document.getElementById('pedido').hidden;
  const bar = document.getElementById('cart-float');
  bar.hidden = !(n > 0 && enCatalogo);
  document.getElementById('cart-float-count').textContent = String(n);
  document.body.classList.toggle('has-float', !bar.hidden);
}

/* ---------- Render ---------- */
/* Menú de colecciones: fijo bajo la cabecera mientras se ve el catálogo. Marca la colección que se está viendo
 * y avisa con una flecha de que hay más opciones a la derecha. */
function pintarMenu(cols, nombreCol) {
  let m = document.getElementById('col-menu');
  if (!m) {
    m = document.createElement('nav');
    m.id = 'col-menu'; m.className = 'col-menu';
    document.querySelector('.site-header').insertAdjacentElement('afterend', m);
    m.addEventListener('click', e => {
      const mas = e.target.closest('.col-menu-mas');
      if (mas) { const f = m.querySelector('.col-menu-fila'); f.scrollBy({ left: f.clientWidth * .7, behavior: 'smooth' }); return; }
      const a = e.target.closest('a[data-col]');
      if (a) C.ev('ir_coleccion', { col: a.dataset.col });
    });
    addEventListener('scroll', marcarMenu, { passive: true });
    document.addEventListener('sr:view', verMenu);
    addEventListener('hashchange', verMenu);
  }
  m.setAttribute('aria-label', C.t('cat.ir_a'));
  m.innerHTML = `<div class="col-menu-fila">${cols.map(col => `<a href="#col-${col.id}" data-col="${col.id}">${C.esc(nombreCol(col))}</a>`).join('')}
    <a href="accesorios.html" data-col="accesorios">${C.esc(C.t('acc.titulo'))}</a></div>
    <button type="button" class="col-menu-mas" tabindex="-1" aria-hidden="true"></button>`;
  const fila = m.querySelector('.col-menu-fila');
  const fin = () => m.classList.toggle('al-final', fila.scrollLeft + fila.clientWidth >= fila.scrollWidth - 8);
  fila.addEventListener('scroll', fin, { passive: true }); fin();
  verMenu();
}
function verMenu() {
  const m = document.getElementById('col-menu');
  if (m) { m.hidden = !document.getElementById('pedido').hidden; document.body.classList.toggle('con-menu', !m.hidden); }
}
function marcarMenu() {
  const m = document.getElementById('col-menu');
  if (!m || m.hidden) return;
  const tope = m.getBoundingClientRect().bottom + 60;
  let actual = null;
  m.querySelectorAll('a[href^="#col-"]').forEach((a, i) => {   // la última colección cuyo título ya pasó bajo el menú; al principio, la primera
    const h = document.getElementById(a.hash.slice(1));
    if (h && (i === 0 || h.getBoundingClientRect().top <= tope)) actual = a;
  });
  m.querySelectorAll('a').forEach(a => { if (a === actual) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  const fila = m.querySelector('.col-menu-fila');
  if (actual && m.dataset.actual !== actual.dataset.col) {   // la marcada, siempre a la vista dentro del menú
    m.dataset.actual = actual.dataset.col;
    fila.scrollTo({ left: Math.max(0, actual.offsetLeft - 16), behavior: 'smooth' });
  }
}
function render() {
  const box = document.getElementById('colecciones');
  box.removeAttribute('aria-busy');
  C.avisoForja('cerrado', !state.abiertos);

  const tax = taxLabel();
  paintPriceNote();   // la nota de moneda depende del cambio, que llega con la config del servidor
  const cols = state.cat.colecciones.filter(col => state.cat.productos.some(p => p.coleccion === col.id));
  const nombreCol = col => col.etiqueta ? C.t(col.etiqueta) : col.nombre;
  pintarMenu(cols.filter(col => col.id !== 'accesorios'), nombreCol);
  const nav = '';
  box.innerHTML = nav + cols.map(col => {
    const prods = state.cat.productos.filter(p => p.coleccion === col.id);
    if (col.id === 'accesorios') return '';   // fuera de la portada: van en su página (accesorios.html) y dentro de cada réplica
    return `
      <section class="collection" aria-labelledby="col-${col.id}">
        <h3 class="collection-title" id="col-${col.id}">${C.esc(nombreCol(col))}</h3>
        <div class="grid tiles">${filas(prods, tax)}</div>
      </section>`;
  }).join('');

  box.querySelectorAll('img[data-ph]').forEach(img => {
    img.addEventListener('error', () => img.remove(), { once: true });
  });
  familiasListas(box);
  box.querySelectorAll('.media').forEach(carrusel);
  box.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => add(b.dataset.add)));
  box.querySelectorAll('[data-editor]').forEach(b => b.addEventListener('click', () => personalizar(b.dataset.editor)));
  box.querySelectorAll('details.card-more').forEach(d => d.addEventListener('toggle', () => {
    if (d.open) C.ev('detalles', { pid: (d.closest('article.card') || { id: 'p-' }).id.slice(2) });
  }));
  marcarMenu();
}

/** Productos seguidos con el mismo "fila" (p. ej. las ediciones del Heavy Bolt) van juntos:
 *  en móvil, en una fila que se desliza en horizontal; en pantallas anchas, en la rejilla normal. */
function filas(prods, tax) {
  let html = '', i = 0, sueltas = 0;   // sueltas: cuadros seguidos desde la última cabecera de familia
  while (i < prods.length) {
    const fam = FAMILIAS.find(f => f.ids[0] === prods[i].id);
    if (fam) {
      const g = fam.ids.map(id => prods.find(p => p.id === id)).filter(Boolean);
      html += familia(fam, g, tax);
      sueltas = g.length;
      i++;
      continue;
    }
    if (FAMILIAS.some(f => f.ids.includes(prods[i].id))) { i++; continue; }   // ya va dentro de su familia
    html += tile(prods[i++]);
    sueltas++;
  }
  // Si la última fila queda con un hueco, lo ocupa una casilla discreta hacia «Cómo trabajamos» (no es un producto).
  if (sueltas % 2) html += `<a class="tile-como" href="how-we-work.html" data-como>
      <span class="tile-como-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/></svg><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10l5 3V10l5 3V6l6 2v12z"/><path d="M8 17h2M13 17h2"/></svg><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/></svg></span>
      <strong>${C.esc(C.t('como.titulo'))}</strong>
      <span>${C.esc(C.t('como.pasos_titulo'))}</span>
      <i aria-hidden="true">→</i></a>`;
  return html;
}

/* ---------- Familias con versiones ----------
 * Una portada con todas las ediciones juntas (img/familia-<id>.webp, mosaico de `cols` columnas en el orden de `ids`).
 * Cada réplica de la portada es un botón: al tocarla se abre su ficha debajo. */
const FAMILIAS = [
  { id: 'heavy-bolt', nombre: 'Heavy Bolt', cols: 2,
    ids: ['heavy-bolt', 'heavy-bolt-wolf', 'heavy-bolt-ultrasea', 'heavy-bolt-emberdrakes', 'heavy-bolt-blackcrusaders', 'heavy-bolt-sanguine'] },
  { id: 'founders-bolt', nombre: 'Founders Bolt', cols: 1,
    ids: ['founders-bolt', 'founders-bolt-wolf', 'founders-bolt-blackcrusaders'] }
];
const TXT_FAM = {
  es: { n: '{n} ediciones', desde: 'desde {precio}', toca: 'Elige una edición para ver su ficha', orig: 'Original', ver: 'Ver detalles' },
  en: { n: '{n} editions', desde: 'from {precio}', toca: 'Pick an edition to see its details', orig: 'Original', ver: 'View details' },
  pt: { n: '{n} edições', desde: 'a partir de {precio}', toca: 'Escolha uma edição para ver os detalhes', orig: 'Original', ver: 'Ver detalhes' },
  de: { n: '{n} Editionen', desde: 'ab {precio}', toca: 'Wähle eine Edition, um ihre Details zu sehen', orig: 'Original', ver: 'Details ansehen' },
  fr: { n: '{n} éditions', desde: 'à partir de {precio}', toca: 'Choisissez une édition pour voir sa fiche', orig: 'Original', ver: 'Voir les détails' },
  it: { n: '{n} edizioni', desde: 'da {precio}', toca: "Scegli un'edizione per vedere la scheda", orig: 'Originale', ver: 'Vedi dettagli' }
};
const tf = (k, v = {}) => {
  const d = TXT_FAM[C.locale().slice(0, 2)] || TXT_FAM.en;
  return d[k].replace(/\{(\w+)\}/g, (_, x) => v[x]);
};
/* Portada corta: cada réplica es una foto con su nombre y su precio que lleva a su página (<id>.html).
 * Los accesorios, que no tienen página, van en filas pequeñas con su botón de añadir. */
function tile(p, corto) {
  return `
    <article class="card tile" id="p-${p.id}">
      <a href="${p.id}.html" data-ver="${p.id}" aria-label="${C.esc(p.nombre + ', ' + C.money(p.pvp) + '. ' + tf('ver'))}">
        <img src="img/${p.id}-1.webp" alt="" loading="lazy" decoding="async" width="1200" height="675">
        <h4>${C.esc(corto || p.nombre)}</h4>
        <p><span>${C.esc(C.money(p.pvp))}</span>${notaCorta(p.id)}</p>
        <span class="tile-btn">${C.esc(tf('ver'))}</span>
      </a>
    </article>`;
}
function notaCorta(pid) {
  const m = state.resenas && state.resenas.medias && state.resenas.medias[pid];
  if (!m || !m.n) return '';
  return ` <span class="tile-nota">★ ${C.esc(String(m.media).replace('.', C.locale().startsWith('en') ? '.' : ','))} (${m.n})</span>`;
}
function accFila(p) {
  return `
    <article class="card acc-fila" id="p-${p.id}">
      <img src="img/${p.id}-1.webp" alt="" loading="lazy" decoding="async" width="1200" height="675">
      <div><h4>${C.esc(p.nombre)}</h4><p>${C.esc(C.money(p.pvp))}${p.compatible ? ' · ' + C.esc(C.t(p.compatible)) : ''}</p></div>
      ${state.abiertos ? `<button class="btn btn-serie btn-sm" type="button" data-add="${p.id}" aria-label="${C.esc(C.t('cat.anadir') + ': ' + p.nombre)}">${C.esc(C.t('ed.poner'))}</button>` : ''}
    </article>`;
}
const conPagina = pid => { const p = state.cat && state.cat.productos.find(x => x.id === pid); return !!p && !p.accesorio; };
const famSel = {};   // familia → versión abierta (se conserva entre repintados)
const nombreCorto = (fam, p) => p.nombre.replace(fam.nombre, '').replace(/version/i, '').trim() || tf('orig');

function familia(fam, g, tax) {
  const min = Math.min(...g.map(p => p.pvp));
  return `
    <div class="fam-cab" id="fam-${fam.id}">
      <h4>${C.esc(fam.nombre)}</h4>
      <p>${C.esc(tf('n', { n: g.length }))} · ${C.esc(tf('desde', { precio: C.money(min) }))}</p>
    </div>
    ${g.map(p => tile(p, nombreCorto(fam, p))).join('')}`;
}

/** Abre la ficha de una versión dentro de su familia. `ir`: desplazar hasta ella. */
function abrirVersion(pid, ir) {
  const fam = FAMILIAS.find(f => f.ids.includes(pid));
  if (!fam) return false;
  famSel[fam.id] = pid;
  const box = document.getElementById('fam-' + fam.id);
  if (!box) return false;
  box.querySelectorAll('.fam-celda').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ver === pid)));
  box.querySelectorAll('.fam-ficha > .card').forEach(c => { c.hidden = c.id !== 'p-' + pid; });
  box.querySelector('.fam-toca').hidden = true;
  if (ir) {
    const c = document.getElementById('p-' + pid);
    c.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  return true;
}

function familiasListas(box) {
  box.querySelectorAll('a[data-ver]').forEach(b => b.addEventListener('click', () => C.ev('familia_version', { pid: b.dataset.ver })));
}

/** Enlaces a #p-<id> (carrusel de la portada, forja cerrada): si es una versión de una familia, se abre su ficha. */
function versionDelHash() {
  const m = /^#p-([a-z0-9-]+)$/.exec(location.hash);
  if (m && conPagina(m[1])) location.href = m[1] + '.html';   // los enlaces antiguos a una ficha llevan ahora a su página
}
window.addEventListener('hashchange', versionDelHash);

function card(p, tax) {
  const includes = p.incluye.map(k => `<li>${C.esc(C.t(k))}</li>`).join('');
  let colors;
  if (p.partes.length) {
    // La paleta de verdad, a la vista: se toca y abre el editor en 3D.
    const cs = C.coloresParaParte(p.partes[0], state.remote, state.serie, state.cfg.stock_minimo_g);
    const names = p.partes.map(pt => C.t(pt.etiqueta)).join(', ');
    colors = `<button type="button" class="paleta" data-editor="${p.id}"><span class="paleta-fila" aria-hidden="true">${cs.slice(0, 9).map(c => `<i style="background:${C.esc(c.hex)}"></i>`).join('')}</span>
      <span>${C.esc(cs.length > 1 ? C.t('ed.paleta', { n: cs.length }) : C.t('cat.colores_elegir'))}: <strong>${C.esc(names)}</strong></span></button>`;
  } else {
    colors = `<p class="colors-line">${C.esc(C.t('cat.colores_serie'))}</p>`;
  }
  // Fecha estimada si paga hoy: cola real de la app + horas de esta réplica (misma regla que el carrito).
  // Sin datos de la cola o con la forja cerrada, no se muestra.
  const dias = state.abiertos ? plazoDias(p.horas, state.remote, state.cfg) : null;
  // Precio en su puerta: réplica + envío a su país, sin tener que añadirla para saberlo.
  const dest = paisActual();
  // Tras la fecha de salida, lo que suele tardar el transporte a su país (solo donde lo hemos medido).
  const transito = transitoTexto(dest, state.cfg, C.t);
  const plazo = dias === null ? '' : `<p class="eta-line">${C.esc(C.t('cat.plazo', {
    fecha: new Date(Date.now() + dias * 86400000).toLocaleDateString(C.locale(), { day: 'numeric', month: 'long' })
  }) + (transito ? '. ' + transito : ''))}</p>`;
  const tot = dest ? totales([{ pid: p.id }], state.cat, dest, state.ship) : null;
  const puerta = tot && !tot.consultar ? `<p class="puerta-line">${C.esc(C.t('cat.puerta', { envio: C.money(tot.envio), pais: C.countryName(dest) }))} <strong>${C.esc(C.money(tot.total))}${C.otraMoneda(tot.total, dest.code) ? ' (' + C.esc(C.otraMoneda(tot.total, dest.code)) + ')' : ''}</strong></p>` : '';
  const extras = (p.extras || []).length
    ? `<p class="extras-line">${C.esc(C.t('cat.extras', { precio: C.money(Math.min(...p.extras.map(e => e.pvp))) }))}</p>` : '';
  // Área privada: una línea justo antes del botón (sin manual de montaje, no lo menciona).
  const area = `<p class="area-line">${C.esc(C.t(p.sin_manual ? 'cat.area_corta_sin' : 'cat.area_corta'))}</p>`;
  const action = state.abiertos
    ? (editable(p) ? `<button class="btn btn-primary btn-block" type="button" data-editor="${p.id}" aria-label="${C.esc(textoAbrir(p) + ': ' + p.nombre)}">${C.esc(textoAbrir(p))}</button>` : '')
      + `<button class="btn ${editable(p) ? 'btn-serie' : 'btn-primary'} btn-block" type="button" data-add="${p.id}" aria-label="${C.esc(C.t(editable(p) ? 'ed.serie' : 'cat.anadir') + ': ' + p.nombre)}">${C.esc(C.t(editable(p) ? 'ed.serie' : 'cat.anadir'))}</button>`
    : `<p class="closed-inline">${C.esc(C.t('cerrado.texto'))}</p>`;

  return `
    <article class="card" id="p-${p.id}">
      <div class="media">
        ${p.especial ? `<span class="badge">${C.esc(C.t('cat.especial'))}</span>` : ''}
        <span class="ph-name" aria-hidden="true">${C.esc(p.nombre)}</span>
        <div class="slides" tabindex="-1">
          <img data-ph src="img/${p.id}-1.webp" alt="${C.esc(p.nombre)}" loading="lazy" decoding="async" width="1200" height="675">
          ${(p.fotos_extra || []).map(f => `<img src="img/${C.esc(f)}" alt="${C.esc(p.nombre)}" loading="lazy" decoding="async" width="1200" height="675">`).join('')}
          <a class="slide-ficha" href="img/${p.id}-2.webp?v=171" target="_blank" rel="noopener" aria-label="${C.esc(C.t('cat.ficha') + ': ' + p.nombre)}">
            <img data-ficha src="img/${p.id}-2.webp?v=171" alt="${C.esc(C.t('cat.ficha') + ': ' + p.nombre)}" loading="lazy" decoding="async" width="1600" height="900">
          </a>
        </div>
        <button class="slide-btn prev" type="button" data-dir="-1" aria-label="${C.esc(C.t('cat.foto_ant'))}" hidden>‹</button>
        <button class="slide-btn next" type="button" data-dir="1" aria-label="${C.esc(C.t('cat.foto_sig'))}" hidden>›</button>
        ${editable(p) && state.abiertos ? `<button type="button" class="ver-3d" data-editor="${p.id}"><b aria-hidden="true">3D</b> ${C.esc(textoAbrir(p))}</button>` : ''}
        <div class="slide-dots" aria-hidden="true" hidden><span class="on"></span>${'<span></span>'.repeat(1 + (p.fotos_extra || []).length)}</div>
      </div>
      <div class="card-body">
        <h4>${C.esc(p.nombre)}</h4>
        ${notaProducto(p.id)}
        ${p.compatible ? `<p class="compat-line">${C.esc(C.t(p.compatible))}</p>` : ''}
        <div class="price-row">
          <span class="price">${C.esc(C.money(p.pvp))}</span>
          ${C.otraMoneda(p.pvp, C.loadCart().pais) ? `<span class="price-alt">${C.esc(C.otraMoneda(p.pvp, C.loadCart().pais))}</span>` : ''}
          ${tax ? `<span class="tax">${C.esc(tax)}</span>` : ''}
        </div>
        ${puerta}
        ${plazo}
        ${colors}
        <details class="card-more">
          <summary>${C.esc(C.t('cat.detalles'))}</summary>
          <div class="card-more-body">
            ${C.hasKey('desc.' + p.id) ? `<p class="card-desc">${C.esc(C.t('desc.' + p.id))}</p>` : ''}
            <div>
              <p class="sr-only">${C.esc(C.t('cat.incluye'))}</p>
              <ul class="includes">${includes}</ul>
            </div>
            ${extras}
            ${p.accesorio ? '' : `<p class="nf-line">${C.esc(C.t('aviso.nf_corto'))} · <a href="faq.html#no-funcional">${C.esc(C.t('aviso.mas'))}</a></p>`}
          </div>
        </details>
        ${area}
        <div class="card-actions">${action}</div>
      </div>
    </article>`;
}

/** Carrusel de la tarjeta: foto (-1), fotos extra del catálogo (fotos_extra) y ficha de medidas (-2).
 *  Si falta la ficha, se quita; con una sola imagen no hay controles. */
function carrusel(media) {
  const track = media.querySelector('.slides');
  const ficha = media.querySelector('img[data-ficha]');
  const btns = media.querySelectorAll('.slide-btn');
  const dots = media.querySelector('.slide-dots');
  if (!track || !ficha) return;
  btns.forEach(b => { b.hidden = false; }); dots.hidden = false;
  const fichaSlide = ficha.closest('.slide-ficha');
  ficha.addEventListener('error', () => {
    fichaSlide.remove(); if (dots.lastElementChild) dots.lastElementChild.remove();
    if (track.children.length < 2) { btns.forEach(b => { b.hidden = true; }); dots.hidden = true; }
  }, { once: true });
  const ir = i => track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
  const actual = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  const pid = (media.closest('article.card') || { id: 'p-' }).id.slice(2);
  let fichaVista = false;
  btns.forEach(b => b.addEventListener('click', () => {
    const n = track.children.length;
    ir((actual() + Number(b.dataset.dir) + n) % n);
  }));
  track.addEventListener('scroll', () => {
    const i = actual();
    dots.querySelectorAll('span').forEach((d, k) => d.classList.toggle('on', k === i));
    if (!fichaVista && track.children[i] === fichaSlide) { fichaVista = true; C.ev('ficha', { pid }); }
  }, { passive: true });
  fichaSlide.addEventListener('click', () => C.ev('ficha_abrir', { pid }));
}

/** "★ 4,9 (12)" bajo el nombre, si el producto tiene reseñas publicadas; enlaza a la sección de reseñas. */
function notaProducto(pid) {
  const m = state.resenas && state.resenas.medias && state.resenas.medias[pid];
  if (!m || !m.n) return '';
  const media = String(m.media).replace('.', C.locale().startsWith('en') ? '.' : ',');
  return `<p class="rating-line"><a href="#resenas" aria-label="${C.esc(C.t(m.n === 1 ? 'rev.media_aria_1' : 'rev.media_aria', { media, n: m.n }))}"><span aria-hidden="true">★ ${C.esc(media)} (${m.n})</span></a></p>`;
}

/** Abre el editor en 3D con esa réplica. No añade nada hasta que el cliente confirma; entonces abre el pedido en esa unidad.
 *  Con la forja cerrada no se puede pedir: lleva a su ficha. */
function personalizar(pid, colores) {
  const prod = state.cat.productos.find(p => p.id === pid);
  if (!state.abiertos || !prod) { location.hash = '#p-' + pid; return; }
  abrirEditor({ S: state, pid, colores, hecho: uid => {
    window.addEventListener('hashchange', () => requestAnimationFrame(() => {
      const h = document.getElementById('u-' + uid);
      // desplazar a la unidad entera (con su foto), no solo a su título
      if (h) { (h.closest('.unit') || h).scrollIntoView({ block: 'start' }); h.focus({ preventScroll: true }); }
    }), { once: true });
    location.hash = '#pedido';
  } });
}

function add(pid, colores) {
  if (!state.abiertos) return;
  const prod = state.cat.productos.find(p => p.id === pid);
  if (!prod) return;
  const cart = C.loadCart();
  const it = C.newItem(prod);
  if (colores) Object.assign(it.colores, colores);   // los elegidos en la portada
  cart.items.push(it);
  C.saveCart(cart);
  C.ev('carrito', { pid, pvp: prod.pvp, n: cart.items.length });
  C.toast(C.t('cat.anadido', { nombre: prod.nombre }));
}

main();
