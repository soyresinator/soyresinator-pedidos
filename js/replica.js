// Soy Resinator · página de una réplica (heavy-bolt.html…). La réplica va en <main data-pid="…">.
// Pensada para el móvil: foto, precio en su puerta y botón siempre a mano. El pedido sigue en index.html#pedido
// (el carrito vive en el navegador, así que lo añadido aquí aparece allí).
import * as C from './core.js?v=20261129';
import { plazoDias, totales, transitoTexto } from './calc.js?v=20270111';
import { abrirEditor, editable, textoAbrir } from './editor.js?v=20270206';

const S = { cfg: null, cat: null, ship: null, serie: [], remote: { ok: false }, resenas: null, abiertos: true };
const PID = document.getElementById('main').dataset.pid;
let prod = null, picker = null;
const elegidos = {};   // accesorios marcados en esta página (tipo → cantidad) mientras la réplica no está en el pedido

// Mismas familias que el catálogo (catalogo.js): las ediciones de un modelo se enseñan juntas.
const FAMILIAS = [
  { id: 'heavy-bolt', nombre: 'Heavy Bolt',
    ids: ['heavy-bolt', 'heavy-bolt-wolf', 'heavy-bolt-ultrasea', 'heavy-bolt-emberdrakes', 'heavy-bolt-blackcrusaders', 'heavy-bolt-sanguine'] },
  { id: 'founders-bolt', nombre: 'Founders Bolt', ids: ['founders-bolt', 'founders-bolt-wolf', 'founders-bolt-blackcrusaders'] }
];
// Foto de cada accesorio que tiene ficha propia en el catálogo.
const FOTO_EXTRA = { asa: 'heavy-bolt-carry-handle', culata: 'heavy-bolt-shoulder-stock', tambor: 'heavy-bolt-drum-magazine', stand: 'display-stand' };

const TXT = {
  en: { volver: 'The collection', ediciones: '{n} editions', orig: 'Original', kit: "What's in the kit", acc: 'Accessories made for it', acc_nota: 'Pick what you want: it is added to your replica, and you see the total before you order.', acc_btn: 'See it with accessories in 3D', mas: 'More from the forge', en_pedido: 'In your cart', ver: 'View cart', medidas: 'Measurements', total: '{total} at your door', foto: 'Photo {n} of {m}', opiniones: 'Reviews of the {nombre}', acc_sel: 'Selected. It goes into your cart with your {nombre}.', acc_ok: 'Added to the {nombre} in your cart', acc_no: 'Removed', acc_todos: 'All accessories', con_acc: 'With accessories: {total}', inicio: 'Home', f_rep: 'Replica', f_env: 'Shipping to {pais}', f_tot: 'Total at your door', f_acc: 'Accessories', f_pais: 'Choose your country to see shipping and the total', eds_ver: 'See all', eds_otras: 'Other editions', eds_det: 'View details' },
  es: { volver: 'La colección', ediciones: '{n} ediciones', orig: 'Original', kit: 'Qué trae el kit', acc: 'Accesorios hechos para ella', acc_nota: 'Elige lo que quieras: se añade a tu réplica y ves el total antes de pedir.', acc_btn: 'Verla con accesorios en 3D', mas: 'Más de la forja', en_pedido: 'En tu carrito', ver: 'Ver carrito', medidas: 'Medidas', total: '{total} en tu puerta', foto: 'Foto {n} de {m}', opiniones: 'Opiniones del {nombre}', acc_sel: 'Elegido. Entra en tu carrito junto con tu {nombre}.', acc_ok: 'Añadido al {nombre} de tu carrito', acc_no: 'Quitado', acc_todos: 'Todos los accesorios', con_acc: 'Con accesorios: {total}', inicio: 'Inicio', f_rep: 'Réplica', f_env: 'Envío a {pais}', f_tot: 'Total en tu puerta', f_acc: 'Accesorios', f_pais: 'Elige tu país para ver el envío y el total', eds_ver: 'Ver todas', eds_otras: 'Otras ediciones', eds_det: 'Ver detalles' },
  pt: { volver: 'A coleção', ediciones: '{n} edições', orig: 'Original', kit: 'O que vem no kit', acc: 'Acessórios feitos para ela', acc_nota: 'Escolha o que quiser: é adicionado à sua réplica e você vê o total antes de pedir.', acc_btn: 'Ver com acessórios em 3D', mas: 'Mais da forja', en_pedido: 'No seu carrinho', ver: 'Ver carrinho', medidas: 'Medidas', total: '{total} na sua porta', foto: 'Foto {n} de {m}', opiniones: 'Avaliações do {nombre}', acc_sel: 'Selecionado. Entra no seu carrinho junto com o seu {nombre}.', acc_ok: 'Adicionado ao {nombre} do seu carrinho', acc_no: 'Removido', acc_todos: 'Todos os acessórios', con_acc: 'Com acessórios: {total}', inicio: 'Início', f_rep: 'Réplica', f_env: 'Envio para {pais}', f_tot: 'Total na sua porta', f_acc: 'Acessórios', f_pais: 'Escolha seu país para ver o envio e o total', eds_ver: 'Ver todas', eds_otras: 'Outras edições', eds_det: 'Ver detalhes' },
  de: { volver: 'Die Kollektion', ediciones: '{n} Editionen', orig: 'Original', kit: 'Das ist im Kit', acc: 'Passendes Zubehör', acc_nota: 'Wähle, was du möchtest: Es kommt zu deiner Replik dazu, und du siehst die Summe vor der Bestellung.', acc_btn: 'Mit Zubehör in 3D ansehen', mas: 'Mehr aus der Schmiede', en_pedido: 'In deinem Warenkorb', ver: 'Warenkorb ansehen', medidas: 'Maße', total: '{total} bis zu deiner Tür', foto: 'Foto {n} von {m}', opiniones: 'Bewertungen zum {nombre}', acc_sel: 'Ausgewählt. Kommt zusammen mit deinem {nombre} in den Warenkorb.', acc_ok: 'Zum {nombre} in deinem Warenkorb hinzugefügt', acc_no: 'Entfernt', acc_todos: 'Alles Zubehör', con_acc: 'Mit Zubehör: {total}', inicio: 'Start', f_rep: 'Replik', f_env: 'Versand nach {pais}', f_tot: 'Gesamt bis zur Haustür', f_acc: 'Zubehör', f_pais: 'Wähle dein Land, um Versand und Summe zu sehen', eds_ver: 'Alle ansehen', eds_otras: 'Weitere Editionen', eds_det: 'Details ansehen' },
  fr: { volver: 'La collection', ediciones: '{n} éditions', orig: 'Original', kit: 'Ce que contient le kit', acc: 'Accessoires faits pour elle', acc_nota: 'Choisissez ce que vous voulez : c’est ajouté à votre réplique et vous voyez le total avant de commander.', acc_btn: 'La voir avec accessoires en 3D', mas: 'Encore de la forge', en_pedido: 'Dans votre panier', ver: 'Voir le panier', medidas: 'Dimensions', total: '{total} à votre porte', foto: 'Photo {n} sur {m}', opiniones: 'Avis sur le {nombre}', acc_sel: 'Sélectionné. Il entre dans votre panier avec votre {nombre}.', acc_ok: 'Ajouté au {nombre} de votre panier', acc_no: 'Retiré', acc_todos: 'Tous les accessoires', con_acc: 'Avec accessoires : {total}', inicio: 'Accueil', f_rep: 'Réplique', f_env: 'Livraison : {pais}', f_tot: 'Total livré chez vous', f_acc: 'Accessoires', f_pais: 'Choisissez votre pays pour voir la livraison et le total', eds_ver: 'Tout voir', eds_otras: 'Autres éditions', eds_det: 'Voir les détails' },
  it: { volver: 'La collezione', ediciones: '{n} edizioni', orig: 'Originale', kit: 'Cosa c’è nel kit', acc: 'Accessori fatti per lei', acc_nota: 'Scegli quello che vuoi: viene aggiunto alla tua replica e vedi il totale prima di ordinare.', acc_btn: 'Guardala con accessori in 3D', mas: 'Altro dalla forgia', en_pedido: 'Nel tuo carrello', ver: 'Vedi carrello', medidas: 'Misure', total: '{total} alla tua porta', foto: 'Foto {n} di {m}', opiniones: 'Recensioni del {nombre}', acc_sel: 'Selezionato. Entra nel tuo carrello insieme al tuo {nombre}.', acc_ok: 'Aggiunto al {nombre} del tuo carrello', acc_no: 'Rimosso', acc_todos: 'Tutti gli accessori', con_acc: 'Con accessori: {total}', inicio: 'Home', f_rep: 'Replica', f_env: 'Spedizione: {pais}', f_tot: 'Totale a casa tua', f_acc: 'Accessori', f_pais: 'Scegli il tuo paese per vedere spedizione e totale', eds_ver: 'Vedi tutte', eds_otras: 'Altre edizioni', eds_det: 'Vedi dettagli' }
};
const tx = (k, v = {}) => ((TXT[C.getLang()] || TXT.en)[k] || TXT.en[k]).replace(/\{(\w+)\}/g, (_, x) => v[x]);
const e = C.esc, t = C.t;
const $ = id => document.getElementById(id);
const paisActual = () => S.ship.paises.find(p => p.code === C.loadCart().pais) || null;
const enPedido = () => C.loadCart().items.length;
const CARRO = '<svg class="ico-carro" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2.5l2.2 11h10.6l1.9-8H7"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>';
const familia = () => FAMILIAS.find(f => f.ids.includes(PID));
const corto = (fam, p) => p.nombre.replace(fam.nombre, '').replace(/version/i, '').trim() || tx('orig');
const estrellas = n => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);

async function main() {
  try {
    const [cfg, cat, ship, serie] = await Promise.all([
      C.loadJSON('data/config.json'), C.loadJSON('data/catalog.json'), C.loadJSON('data/shipping.json'),
      C.loadJSON('data/colores-serie.json').catch(() => ({ colores: [] })), C.initI18n()
    ]);
    cat.productos = cat.productos.filter(p => !p.oculto);
    Object.assign(S, { cfg, cat, ship, serie: serie.colores || [] });
    prod = cat.productos.find(p => p.id === PID);
  } catch (err) { prod = null; }
  if (!prod) { location.replace('./#catalogo'); return; }   // réplica retirada o datos sin cargar: al catálogo

  C.applyI18n();
  C.setupChrome(S.cfg);
  const cart = C.loadCart();
  if (!cart.pais) {
    const region = String(navigator.language || '').split('-')[1];
    if (region && S.ship.paises.some(p => p.code === region.toUpperCase())) { cart.pais = region.toUpperCase(); C.saveCart(cart); }
  }
  pintar();
  setTimeout(() => C.ev('prod', { pid: PID, pag: 1 }), 1000);   // misma señal que la tarjeta del catálogo vista 1 s

  document.addEventListener('sr:lang', pintar);
  document.addEventListener('sr:cart', barra);
  window.addEventListener('storage', barra);
  document.addEventListener('click', clic);

  const resenasP = S.cfg.api_url ? fetch(S.cfg.api_url + '?accion=resenas').then(x => x.json()).then(r => { if (r && r.ok) { S.resenas = r; pintar(); } }).catch(() => {}) : null;
  S.remote = await C.loadRemote(S.cfg);
  if (S.remote.ok) {
    S.abiertos = !(S.remote.pedidos_abiertos === false || S.remote.pedidos_abiertos === 'no');
    pintar();
    document.dispatchEvent(new CustomEvent('sr:remoto'));
  }
  await resenasP;
}

/* ---------- Pintar ---------- */
function pintar() {
  const foco = document.activeElement && document.activeElement.id === 'pais';
  // Los datos del servidor llegan después y se repinta: que la página no salte si ya ha bajado.
  const y = scrollY, abiertas = [...document.querySelectorAll('.rp-faq details[open]')].map(d => d.dataset.faq);
  const k = document.querySelector('.rp-acord'); if (k) kitAbierto = k.open;
  $('rp').style.minHeight = $('rp').offsetHeight + 'px';
  $('rp').innerHTML =galeria() + `<div class="wrap rp-col">${cabecera()}${compra()}</div>`
    + `<div class="wrap rp-col rp-resto">${kit()}${accesorios()}${ediciones()}${resenas()}${otras()}${respuestas()}</div>`;
  miga();
  document.title = `${prod.nombre} · Soy Resinator`;
  picker = C.countryPicker($('pais'), S.ship.paises, () => C.loadCart().pais, code => {
    const c = C.loadCart();
    if (c.pais !== code) c.envio = 'standard';
    c.pais = S.ship.paises.some(p => p.code === code) ? code : '';
    C.saveCart(c);
    C.ev('pais', { pais: code, donde: 'replica' });
    pintar();
  });
  picker.paint();
  if (foco) $('pais').focus();
  abiertas.forEach(q => { const d = document.querySelector(`.rp-faq details[data-faq="${q}"]`); if (d) d.open = true; });
  const actual = document.querySelector('.rp-eds-fila [aria-current]');   // la edición abierta, a la vista en su fila
  if (actual) actual.parentElement.scrollLeft = actual.offsetLeft - actual.parentElement.offsetLeft - 16;
  $('rp').style.minHeight = '';
  if (Math.abs(scrollY - y) > 2) scrollTo(0, y);
  montarGaleria();
  vigilarBotones();
  barra();
}

/** Ruta de arriba: Inicio / colección / esta réplica. Dice dónde se está y por dónde se vuelve. */
function miga() {
  const nav = document.querySelector('.rp-miga');
  if (!nav) return;
  const col = S.cat.colecciones.find(c => c.id === prod.coleccion);
  nav.setAttribute('aria-label', 'Breadcrumb');
  nav.innerHTML = `<ol><li><a href="./">${e(tx('inicio'))}</a></li>
    ${col ? `<li><a href="./#col-${e(col.id)}">${e(col.etiqueta ? t(col.etiqueta) : col.nombre)}</a></li>` : ''}
    <li aria-current="page">${e(prod.nombre)}</li></ol>`;
}

function galeria() {
  const fotos = [`${prod.id}-1.webp`, ...(prod.fotos_extra || [])];
  const n = fotos.length + 1;
  return `<div class="rp-galeria" id="rp-galeria">
    <div class="rp-fotos" tabindex="0" aria-label="${e(prod.nombre)}">
      ${fotos.map((f, i) => `<img src="img/${e(f)}" alt="${e(prod.nombre)}" width="1200" height="675" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async">`).join('')}
      <a class="rp-medidas" href="img/${e(prod.id)}-2.webp?v=171" target="_blank" rel="noopener"><img src="img/${e(prod.id)}-2.webp?v=171" alt="${e(t('cat.ficha') + ': ' + prod.nombre)}" width="1600" height="900" loading="lazy" decoding="async"></a>
    </div>
    <p class="rp-cuenta" aria-hidden="true"><span id="rp-n">1</span> / <span id="rp-m">${n}</span></p>
    ${prod.especial ? `<span class="badge">${e(t('cat.especial'))}</span>` : ''}
    ${editable(prod) && S.abiertos ? `<button type="button" class="rp-3d" data-editor><b aria-hidden="true">3D</b> ${e(textoAbrir(prod))}</button>` : ''}
  </div>`;
}

function cabecera() {
  const m = S.resenas && S.resenas.medias && S.resenas.medias[PID];
  const media = m && m.n ? String(m.media).replace('.', C.locale().startsWith('en') ? '.' : ',') : '';
  const dest = paisActual();
  const alt = dest ? C.otraMoneda(prod.pvp, dest.code) : '';
  const tax = dest ? t(dest.ue ? 'precio.ue' : 'precio.fuera_ue') : '';
  const fam = familia();
  return `<header class="rp-cab">
    <h1>${e(prod.nombre)}</h1>
    ${fam && fam.ids.length > 1 ? `<p class="rp-eds-enlace"><a href="#rp-eds">${e(tx('eds_otras'))} (${fam.ids.length - 1}) · ${e(tx('eds_ver'))}</a></p>` : ''}
    ${media ? `<p class="rating-line"><a href="#rp-resenas" aria-label="${e(t(m.n === 1 ? 'rev.media_aria_1' : 'rev.media_aria', { media, n: m.n }))}"><span aria-hidden="true">★ ${e(media)} · ${e(t(m.n === 1 ? 'faqr.resenas_1' : 'faqr.resenas', { n: m.n }))}</span></a></p>` : ''}
    <p class="price-row"><span class="price">${e(C.money(prod.pvp))}</span>${alt ? `<span class="price-alt">${e(alt)}</span>` : ''}${tax ? `<span class="tax">${e(tax)}</span>` : ''}</p>
  </header>`;
}

/** Las ediciones del mismo modelo, en una fila que se desliza: se cambia de una a otra sin volver al catálogo. */
function ediciones() {
  const fam = familia();
  if (!fam) return '';
  const g = fam.ids.map(id => S.cat.productos.find(p => p.id === id)).filter(Boolean);
  if (g.length < 2) return '';
  return `<nav class="rp-sec rp-eds" id="rp-eds" aria-labelledby="rp-eds-t">
    <h2 id="rp-eds-t">${e(fam.nombre)} · ${e(tx('eds_otras'))}</h2>
    <div class="rp-eds-fila">${g.filter(p => p.id !== PID).map(p => `
      <a href="${p.id}.html" ${p.id === PID ? 'aria-current="page"' : ''} data-ed="${p.id}">
        <img src="img/${p.id}-1.webp" alt="" width="1200" height="675" loading="lazy" decoding="async">
        <span><b>${e(corto(fam, p))}</b> ${e(C.money(p.pvp))}</span>
        <span class="rp-eds-btn">${e(tx('eds_det'))}</span>
      </a>`).join('')}</div>
  </nav>`;
}

function compra() {
  const dest = paisActual();
  const tot = dest ? totales([{ pid: prod.id }], S.cat, dest, S.ship) : null;
  const extra = unidad() ? 0 : sumaElegidos();
  const bien = tot && !tot.consultar;
  const alt = bien ? C.otraMoneda(tot.total + extra, dest.code) : '';
  const fila = (k, v, cl = '') => `<div class="${cl}"><dt>${e(k)}</dt><dd>${v}</dd></div>`;
  const puerta = `<dl class="rp-cuenta-p">
      ${fila(tx('f_rep'), e(C.money(prod.pvp)))}
      ${extra ? fila(tx('f_acc'), '+' + e(C.money(extra))) : ''}
      ${bien ? fila(tx('f_env', { pais: C.countryName(dest) }), e(C.money(tot.envio)))
        + fila(tx('f_tot'), `<strong>${e(C.money(tot.total + extra))}</strong>${alt ? `<small>${e(alt)}</small>` : ''}`, 'rp-total') : ''}
    </dl>${dest ? '' : `<p class="rp-aduana">${e(tx('f_pais'))}</p>`}`;
  const aduana = !dest || dest.ue ? '' : t(dest.aranceles_origen ? 'precio.aduanas_origen' : 'precio.aduanas');
  const dias = S.abiertos ? plazoDias(prod.horas, S.remote, S.cfg) : null;
  const transito = transitoTexto(dest, S.cfg, t);
  const plazo = dias === null ? '' : `<p class="eta-line">${e(t('cat.plazo', {
    fecha: new Date(Date.now() + dias * 86400000).toLocaleDateString(C.locale(), { day: 'numeric', month: 'long' })
  }) + (transito ? '. ' + transito : ''))}</p>`;
  let paleta = '';
  if (prod.partes.length && S.abiertos) {
    const cs = C.coloresParaParte(prod.partes[0], S.remote, S.serie, S.cfg.stock_minimo_g);
    const nombres = prod.partes.map(pt => t(pt.etiqueta)).join(', ');
    paleta = `<button type="button" class="paleta" data-editor><span class="paleta-fila" aria-hidden="true">${cs.slice(0, 9).map(c => `<i style="background:${e(c.hex)}"></i>`).join('')}</span>
      <span>${e(cs.length > 1 ? t('ed.paleta', { n: cs.length }) : t('cat.colores_elegir'))}: <strong>${e(nombres)}</strong></span></button>`;
  }
  const ed = editable(prod);
  const botones = S.abiertos
    ? `<button class="btn btn-primary rp-cta btn-block" type="button" data-add>${CARRO}${e(t(ed ? 'ed.serie' : 'cat.anadir'))}</button>`
      + (ed ? `<button class="btn btn-serie btn-block" type="button" data-editor>${e(textoAbrir(prod))}</button>` : '')
    : `<p class="closed-inline">${e(t('cerrado.texto'))}</p>`;
  return `<div class="rp-compra">
    <div class="rp-envio">
      <label for="pais">${e(t('pais.envio_a'))}</label>
      <div class="combo"><input id="pais" class="select combo-input" autocomplete="off"></div>
    </div>
    ${puerta}
    ${aduana ? `<p class="rp-aduana">${e(aduana)}</p>` : ''}
    ${plazo}
    ${paleta}
    <div class="rp-botones" id="rp-botones">${botones}</div>
    <p class="area-line">${e(t(prod.sin_manual ? 'cat.area_corta_sin' : 'cat.area_corta'))}</p>
  </div>`;
}

/** Qué trae el kit: plegado, y la descripción partida en puntos para leerla de un vistazo. */
function kit() {
  const frases = C.hasKey('desc.' + prod.id) ? t('desc.' + prod.id).replace(/([.!?])\s+(?=[A-ZÀ-Ý0-9])/g, '$1\n').split('\n').map(x => x.trim().replace(/\.$/, '')).filter(Boolean) : [];
  const puntos = [...prod.incluye.map(k => t(k)), ...frases];
  return `<section class="rp-sec rp-sec-acord">
    <details class="rp-acord" data-faq="kit"${kitAbierto ? ' open' : ''}>
      <summary><h2>${e(tx('kit'))}</h2></summary>
      <ul class="includes">${puntos.map(p => `<li>${e(p)}</li>`).join('')}</ul>
      ${prod.accesorio ? '' : `<p class="nf-line">${e(t('aviso.nf_corto'))} · <a href="faq.html#no-funcional">${e(t('aviso.mas'))}</a></p>`}
    </details>
  </section>`;
}
let kitAbierto = false;

/* ---------- Accesorios ----------
 * Cada uno en su cuadro, con botón. Si la réplica ya está en el pedido, el accesorio se añade a esa unidad;
 * si no, queda elegido y entra con la réplica al añadirla. El Custom Badge pide un texto: se termina en el editor. */
const unidad = () => C.loadCart().items.filter(i => i.pid === PID).pop() || null;
const defExtra = tipo => S.cat.extras_def[tipo] || {};
const cuantos = tipo => { const u = unidad(); return Number(u ? (u.extras || {})[tipo] : elegidos[tipo]) || 0; };
const sumaElegidos = () => (prod.extras || []).reduce((s, x) => s + x.pvp * (Number(elegidos[x.tipo]) || 0), 0);

function ponAccesorio(tipo) {
  const x = (prod.extras || []).find(z => z.tipo === tipo), def = defExtra(tipo);
  if (!x || !S.abiertos) return;
  const u = unidad(), n = cuantos(tipo) ? 0 : 1, nombre = t(def.etiqueta);
  if (def.nota_obligatoria && n) {   // hay que decir qué badge: se abre el editor en accesorios, con él ya puesto
    C.ev('extra', { pid: PID, tipo, n, donde: 'replica' });
    abrirEditor(u ? { S, pid: PID, uid: u.uid, extras: { [tipo]: 1 }, vista: 'accesorios', hecho: () => pintar() }
      : { S, pid: PID, extras: { ...elegidos, [tipo]: 1 }, vista: 'accesorios', hecho: () => { location.href = './#pedido'; } });
    return;
  }
  if (u) {
    const cart = C.loadCart(), it = cart.items.find(i => i.uid === u.uid);
    it.extras = it.extras || {}; it.extras_op = it.extras_op || {};
    if (n) { it.extras[tipo] = 1; if (x.opcion_defecto) it.extras_op[tipo] = x.opcion_defecto; }
    else { delete it.extras[tipo]; delete it.extras_op[tipo]; }
    C.saveCart(cart);
    C.toast(n ? tx('acc_ok', { nombre: prod.nombre }) : tx('acc_no') + ': ' + nombre);
  } else {
    if (n) elegidos[tipo] = 1; else delete elegidos[tipo];
    C.toast(n ? tx('acc_sel', { nombre: prod.nombre }) : tx('acc_no') + ': ' + nombre);
  }
  C.ev('extra', { pid: PID, tipo, n, donde: 'replica' });
  pintar();
}

/** Lo que se le puede añadir a esta réplica: con foto los que tienen ficha propia, en línea el resto. */
function accesorios() {
  const xs = (prod.extras || []).map(x => ({ ...x, def: defExtra(x.tipo) })).filter(x => x.def.etiqueta);
  if (!xs.length) return '';
  const precio = x => x.tipo === 'bala' ? t('extra.precio_ud', { precio: C.money(x.pvp) }) : '+' + C.money(x.pvp);
  return `<section class="rp-sec" id="rp-acc" aria-labelledby="rp-acc-t">
    <h2 id="rp-acc-t">${e(tx('acc'))}</h2>
    <p class="rp-nota">${e(tx('acc_nota'))}</p>
    <ul class="rp-cuadros">${xs.map(x => {
      const n = cuantos(x.tipo), nombre = t(x.def.etiqueta);
      return `<li class="${n ? 'puesto' : ''}">
        ${FOTO_EXTRA[x.tipo] ? `<img src="img/${FOTO_EXTRA[x.tipo]}-1.webp" alt="" width="1200" height="675" loading="lazy" decoding="async">` : `<span class="rp-sin-foto" aria-hidden="true">${e(nombre)}</span>`}
        <h3>${e(nombre)}</h3>
        <p>${e(precio(x))}</p>
        ${S.abiertos ? `<button type="button" class="btn btn-sm ${n ? 'rp-quita' : 'btn-serie'}" data-acc="${x.tipo}" aria-pressed="${n ? 'true' : 'false'}" aria-label="${e((n ? t('ped.quitar') : t('ed.poner')) + ': ' + nombre)}">${e(n ? t('ped.quitar') : t('ed.poner'))}</button>` : ''}
      </li>`; }).join('')}</ul>
    ${S.abiertos && editable(prod) ? `<button class="btn btn-serie btn-block" type="button" data-editor="acc">${e(tx('acc_btn'))}</button>` : ''}
    <p><a class="rp-enlace" href="accesorios.html">${e(tx('acc_todos'))}</a></p>
  </section>`;
}

/** Reseñas: primero las de esta réplica y las de su familia; si no hay, las de la tienda. */
function resenas() {
  const r = S.resenas;
  if (!r || !r.resenas || !r.resenas.length) return '';
  const fam = familia();
  const ids = fam ? fam.ids : [PID];
  const propias = r.resenas.filter(x => (x.pids || []).some(p => ids.includes(p)));
  const lista = (propias.length ? propias : r.resenas).slice(0, 8);
  const nombre = pid => (S.cat.productos.find(p => p.id === pid) || {}).nombre || '';
  const media = String(r.total.media).replace('.', C.locale().startsWith('en') ? '.' : ',');
  return `<section class="rp-sec rp-resenas" id="rp-resenas" aria-labelledby="rp-res-t">
    <h2 id="rp-res-t">${e(propias.length ? tx('opiniones', { nombre: fam ? fam.nombre : prod.nombre }) : t('rev.titulo'))}</h2>
    <p class="rp-res-media"><span class="stars-ro" aria-hidden="true">${estrellas(Math.round(r.total.media))}</span> ${e(t(r.total.n === 1 ? 'rev.media_total_1' : 'rev.media_total', { media, n: r.total.n }))}</p>
    <div class="rp-res-fila">${lista.map(x => `
      <article class="rp-res">
        <p class="stars-ro" role="img" aria-label="${e(t('rev.estrellas_aria', { n: x.estrellas }))}">${estrellas(x.estrellas)}</p>
        <p class="review-text">${e(x.texto)}</p>
        ${(x.fotos || []).length ? `<div class="review-fotos">${x.fotos.map((f, i) => `
          <a class="review-foto" href="${e(f.grande)}" target="_blank" rel="noopener noreferrer" aria-label="${e(t('rev.foto_ver', { n: i + 1, nombre: x.nombre }))}"><img src="${e(f.mini)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></a>`).join('')}</div>` : ''}
        <p class="review-who">${e(x.nombre)}${x.pais ? ' · ' + e(x.pais) : ''}${(x.pids || []).length ? ' · ' + e(x.pids.map(nombre).filter(Boolean).join(', ')) : ''}</p>
      </article>`).join('')}</div>
    <p class="rp-nota">${e(t('rev.verificadas'))}</p>
  </section>`;
}

function respuestas() {
  const dest = paisActual();
  const tot = dest ? totales([{ pid: prod.id }], S.cat, dest, S.ship) : null;
  const envio = tot && !tot.consultar ? t('faqr.envio_a', { pais: C.countryName(dest), precio: C.money(tot.envio) }) : t('faqr.envio_sin');
  const aduana = dest && !dest.ue ? ' ' + t(dest.aranceles_origen ? 'precio.aduanas_origen' : 'precio.aduanas') : '';
  const filas = [
    ['plazo', t('faqr.plazo_q'), t('faqr.plazo_a')],
    ['envio', t('faqr.envio_q'), envio + aduana],
    ...(prod.accesorio ? [] : [['kit', t('faqr.kit_q'), t('faqr.kit_a')]]),
    ['pago', t('faqr.pago_q'), t('pago.tarjeta') + '. ' + t('pago.dos_partes') + ': ' + t('pago.dos_partes_ayuda')]
  ];
  return `<section class="rp-sec" aria-labelledby="rp-faq-t">
    <h2 id="rp-faq-t">${e(t('faqr.t'))}</h2>
    <div class="rp-faq">${filas.map(f => `<details data-faq="${f[0]}"><summary>${e(f[1])}</summary><p>${e(f[2])}</p></details>`).join('')}</div>
    <p><a class="rp-enlace" href="faq.html">${e(t('faqr.mas'))}</a></p>
  </section>`;
}

/** Otras réplicas de la colección, para seguir mirando sin volver atrás. */
function otras() {
  const fam = familia();
  const fuera = fam ? fam.ids : [PID];
  const vistas = new Set();
  const lista = S.cat.productos.filter(p => !p.accesorio && !fuera.includes(p.id)).filter(p => {
    const f = FAMILIAS.find(x => x.ids.includes(p.id));   // de cada familia, solo la primera
    const k = f ? f.id : p.id;
    if (vistas.has(k)) return false;
    vistas.add(k); return true;
  });
  const orden = S.cat.portada || [];
  lista.sort((a, b) => (orden.indexOf(a.id) < 0 ? 99 : orden.indexOf(a.id)) - (orden.indexOf(b.id) < 0 ? 99 : orden.indexOf(b.id)));
  return `<section class="rp-sec" aria-labelledby="rp-mas-t">
    <h2 id="rp-mas-t">${e(tx('mas'))}</h2>
    <div class="rp-mas">${lista.slice(0, 8).map(p => `
      <a href="${p.id}.html" data-otra="${p.id}"><img src="img/${p.id}-1.webp" alt="" width="1200" height="675" loading="lazy" decoding="async">
        <span><b>${e(p.nombre)}</b> ${e(C.money(p.pvp))}</span></a>`).join('')}</div>
  </section>`;
}

/* ---------- Galería ---------- */
function montarGaleria() {
  const fila = document.querySelector('.rp-fotos');
  if (!fila) return;
  fila.querySelectorAll('img').forEach(img => img.addEventListener('error', () => {
    (img.closest('a') || img).remove();   // sin ficha de medidas (o foto rota): fuera, y la cuenta se ajusta
    $('rp-m').textContent = String(fila.children.length);
    $('rp-m').parentElement.hidden = fila.children.length < 2;
  }, { once: true }));
  let medidas = false;
  fila.addEventListener('scroll', () => {
    const i = Math.round(fila.scrollLeft / Math.max(1, fila.clientWidth));
    $('rp-n').textContent = String(i + 1);
    if (!medidas && fila.children[i] && fila.children[i].classList.contains('rp-medidas')) { medidas = true; C.ev('ficha', { pid: PID }); }
  }, { passive: true });
}

/* ---------- Barra fija de abajo ----------
 * Aparece cuando los botones de compra salen de la pantalla. Con algo ya en el pedido pasa a ser «Ver pedido». */
let io = null, botonesALaVista = true;
function vigilarBotones() {
  if (io) io.disconnect();
  const b = $('rp-botones');
  if (!b || !('IntersectionObserver' in window)) { botonesALaVista = false; return; }
  io = new IntersectionObserver(en => { botonesALaVista = en[0].isIntersecting || en[0].boundingClientRect.top > 0; barra(); }, { threshold: 0.2 });   // aún no se ha llegado a ellos: tampoco sale
  io.observe(b);
}
function barra() {
  const el = $('rp-barra');
  if (!el || !prod) return;
  const n = enPedido();
  const dest = paisActual();
  const tot = dest ? totales([{ pid: prod.id }], S.cat, dest, S.ship) : null;
  const sub = tot && !tot.consultar ? tx('total', { total: C.money(tot.total) }) : (dest ? '' : t('pais.elige'));
  let html = '';
  if (unidad()) {   // esta réplica ya está en el pedido: lo siguiente es verlo
    const items = C.loadCart().items;
    html = `<p><b>${e(tx('en_pedido'))}</b><span>${e(prod.nombre + (n > 1 ? ' +' + (n - 1) : ''))}</span></p>
      <a class="btn rp-cta" href="./#pedido" data-ver>${e(tx('ver'))}</a>`;
  } else if (S.abiertos) {   // aunque haya otras cosas en el pedido, aquí se invita a añadir esta
    const extra = sumaElegidos();
    html = `<p><b>${e(prod.nombre)} · ${e(C.money(prod.pvp))}</b>${extra ? `<span>${e(tx('con_acc', { total: C.money(prod.pvp + extra) }))}</span>` : sub ? `<span>${e(sub)}</span>` : ''}</p>
      <button class="btn rp-cta" type="button" data-add="barra">${CARRO}${e(t('cat.anadir'))}</button>`;
  }
  el.innerHTML = html;
  const ver = !!html && !botonesALaVista;
  el.hidden = !ver;
  document.body.classList.toggle('con-rp-barra', ver);
}

/* ---------- Acciones ---------- */
function clic(ev) {
  const txt = ev.target.closest('.rp-res .review-text');   // reseña larga: se abre entera al tocarla
  if (txt) { txt.classList.add('entera'); return; }
  const acc = ev.target.closest('[data-acc]');
  if (acc) { ponAccesorio(acc.dataset.acc); return; }
  const b = ev.target.closest('[data-editor], [data-add], [data-ed], [data-otra], [data-ver], details[data-faq] > summary');
  if (!b) return;
  if (b.matches('[data-editor]')) {
    if (!S.abiertos) return;
    if (b.dataset.editor) C.ev('replica_boton', { pid: PID, b: b.dataset.editor });
    abrirEditor({ S, pid: PID, extras: { ...elegidos }, vista: b.dataset.editor === 'acc' ? 'accesorios' : undefined, hecho: () => { location.href = './#pedido'; } });
  } else if (b.matches('[data-add]')) {
    if (!S.abiertos) return;
    const cart = C.loadCart();
    const it = C.newItem(prod);
    Object.keys(elegidos).forEach(tipo => {   // los accesorios marcados en la página entran con la réplica
      const x = prod.extras.find(z => z.tipo === tipo);
      it.extras[tipo] = elegidos[tipo]; it.extras_op = it.extras_op || {};
      if (x && x.opcion_defecto) it.extras_op[tipo] = x.opcion_defecto;
      delete elegidos[tipo];
    });
    cart.items.push(it);
    C.saveCart(cart);
    C.ev('carrito', { pid: PID, pvp: prod.pvp, n: cart.items.length, extras: Object.keys(it.extras).join(',') });
    pintar();
    C.toast(t('cat.anadido', { nombre: prod.nombre }));
  } else if (b.matches('[data-ed]')) C.ev('familia_version', { pid: b.dataset.ed });
  else if (b.matches('[data-otra]')) C.ev('replica_otra', { pid: b.dataset.otra });
  else if (b.matches('[data-ver]')) C.ev('replica_boton', { pid: PID, b: 'ver_pedido' });
  else if (!b.parentElement.open) C.ev('detalles', { pid: PID, q: b.parentElement.dataset.faq });
}

main();
