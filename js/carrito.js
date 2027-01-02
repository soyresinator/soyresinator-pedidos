// Soy Resinator · vista de pedido (#pedido en index.html)
// Tarjeta por unidad, datos y envío, pago, resumen, envío al Apps Script y confirmación.
import * as C from './core.js?v=20261129';
import { totales, plazoDias, extrasDe, conEnvio, transitoTexto } from './calc.js?v=20270111';
import { pintarColor } from './vista-color.js?v=20261223';
import { abrirEditor, editable, fotoDe } from './editor.js?v=20270206';

const $ = id => document.getElementById(id);
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RE_ID = /^SR-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

let S = null;              // estado compartido con catalogo.js
const RE_PREFIJO = /^\+\d{1,4}$/;
let intento = { huella: '', clave: '' }; // clave del pedido que se está enviando (ver enviar)
const claveNueva = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join('');
let prefijoTocado = false; // si el cliente escribe su prefijo, ya no lo cambiamos al cambiar de país
let enviando = false;
let notaTimer = null;
let picker = null;         // buscador de país del formulario
let paso = 1;              // 1 = tu réplica y total · 2 = datos de envío y pago
let reglasColor = {};      // data/vista-color.json
let abrirUid = null;       // enlace compartido: su primera réplica se abre ya en el editor

/* =================== Arranque y navegación =================== */

export function initPedido(state) {
  S = state;
  picker = C.countryPicker($('f-pais'), S.ship.paises, () => C.loadCart().pais, code => { clearErr($('f-pais')); setPais(code); });
  wire();
  if (!S.sinVistaColor) C.loadJSON('data/vista-color.json').then(j => { reglasColor = j || {}; if (!$('pedido').hidden) pintarFotos(); }).catch(() => {});
  abrirCompartido();
  paintLegalLabels();
  window.addEventListener('hashchange', route);
  document.addEventListener('sr:lang', () => {
    picker.paint();
    paintLegalLabels();
    if (!$('pedido').hidden && !$('ped-main').hidden) refresh();
  });
  route();
}

/** catalogo.js lo llama cuando llegan los colores y la cola del Apps Script. */
export function onRemote() {
  if (!$('pedido').hidden && !$('ped-main').hidden) refresh();
}

function route() {
  const enPedido = location.hash === '#pedido';
  document.querySelectorAll('[data-view="catalogo"]').forEach(el => { el.hidden = enPedido; });
  $('pedido').hidden = !enPedido;
  if (enPedido) {
    paso = 1;
    $('confirmacion').hidden = true;
    $('ped-main').hidden = false;
    refresh();
    const cart = C.loadCart();
    C.ev('ver_pedido', { n: cart.items.length, pids: cart.items.map(i => i.pid).join(',').slice(0, 200), total: totalActual() });
    window.scrollTo(0, 0);
    $('pedido-titulo').focus({ preventScroll: true });
  } else if (location.hash) {
    // El destino estaba oculto cuando cambió el hash: desplazamos ahora.
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
  }
  document.dispatchEvent(new CustomEvent('sr:view'));
}

function refresh() {
  validarCarrito();
  verPaso();
  renderItems();
  renderPago();
  renderResumen();
  C.avisoForja('ped-cerrado', !S.abiertos);
  $('btn-enviar').disabled = !S.abiertos;
  etiquetaBoton();
}

/* =================== Pago con tarjeta (Stripe) =================== */
// Encendido con "pago_stripe": true en data/config.json (y en el servidor, STRIPE_ACTIVO). ?stripe=1 lo enseña para probarlo.
const VER_STRIPE = new URLSearchParams(location.search).has('stripe');
const stripeWeb = () => !!$('metodo-pago') && (S.cfg.pago_stripe === true || VER_STRIPE);
const conTarjeta = () => stripeWeb() && (C.loadCart().metodo || 'stripe') === 'stripe';
/** Botón final: «Pagar 205 €» (o la mitad, en dos partes) con tarjeta; «Enviar a la forja» con Revolut o sin tarjeta. */
function etiquetaBoton() {
  const btn = $('btn-enviar');
  if (!btn || enviando) return;
  const caja = $('metodo-pago');
  if (caja) caja.hidden = !stripeWeb();
  if ($('pago-marcas')) $('pago-marcas').hidden = !conTarjeta();
  if (!stripeWeb()) { btn.textContent = C.t('res.enviar'); return; }
  // Una sola lista: tarjeta todo ahora · tarjeta en dos partes · Revolut (y solo con Revolut, «un pago o dos partes» debajo).
  const c0 = C.loadCart();
  const comb = (c0.metodo || 'stripe') === 'revolut' ? 'revolut' : 'stripe-' + (c0.modo === 'dos_partes' ? 'dos_partes' : 'completo');
  document.querySelectorAll('input[name="pagocomb"]').forEach(r => { r.checked = r.value === comb; });
  if ($('modo-pago')) $('modo-pago').hidden = conTarjeta();
  // Con tarjeta se cobra en Stripe: fuera el «Aquí no se cobra nada». Con Revolut, la solicitud llega por correo.
  const nada = document.querySelector('[data-i18n="pago.nada_ahora"]');
  if (nada) nada.hidden = conTarjeta();
  $('pago-metodo').textContent = conTarjeta() ? C.t('pago.tarjeta_cargo') : C.t('pago.revolut_metodo');
  $('pago-metodo-1').textContent = conTarjeta() ? C.t('pago.tarjeta_ayuda') : C.t('pago.revolut_metodo');
  const paso1 = document.querySelector('#confirmacion .steps li');
  if (paso1) { paso1.dataset.i18n = 'conf.paso1_revolut'; paso1.textContent = C.t('conf.paso1_revolut'); }
  const cart = C.loadCart();
  const tot = conTarjeta() && cart.items.length ? totales(cart.items, S.cat, paisDe(cart.pais), S.ship) : null;
  // Importes en las dos opciones de tarjeta (si el envío aún no tiene precio, el texto general).
  const tt = cart.items.length ? totales(cart.items, S.cat, paisDe(cart.pais), S.ship) : null;
  const conImporte = !!tt && !tt.consultar && tt.envio !== null;
  const mitad = conImporte ? Math.ceil(tt.total / 2) : 0;
  const pone = (id, k, v) => { const e = $(id); if (e) { e.dataset.i18n = k; e.textContent = C.t(k, v); } };
  if (conImporte) {
    pone('pc-todo', 'pago.tarjeta_todo_ayuda', { total: C.money(tt.total) });
    pone('pc-dos', 'pago.tarjeta_dos_importes', { a: C.money(mitad), b: C.money(tt.total - mitad) });
    // data-i18n con importes: al cambiar de idioma lo repinta etiquetaBoton (sr:lang), no el traductor general.
    delete $('pc-todo').dataset.i18n; delete $('pc-dos').dataset.i18n;
  } else { pone('pc-todo', 'pago.tarjeta_ayuda'); pone('pc-dos', 'pago.tarjeta_dos_ayuda'); }
  if (!tot || tot.consultar || tot.envio === null) { btn.textContent = C.t('res.enviar'); return; }
  btn.textContent = C.t('pago.boton_pagar', { importe: C.money(cart.modo === 'dos_partes' ? Math.ceil(tot.total / 2) : tot.total) });
}

/* =================== Dos pasos: réplica y total → datos =================== */

function verPaso() {
  const hay = C.loadCart().items.length > 0;
  if (!hay) paso = 1;
  $('items').hidden = paso === 2;
  $('paso-1').hidden = paso === 2 || !hay;
  $('ped-form').hidden = paso === 1 || !hay;
  $('barra-total').hidden = true;   // el botón va dentro del resumen, al final: sin barra flotante
  document.body.classList.toggle('con-barra', !$('barra-total').hidden && !$('pedido').hidden);
  $('btn-volver-1').hidden = paso === 1;
  $('btn-coleccion').hidden = paso === 2;
  $('pedido-titulo').textContent = C.t(paso === 2 ? 'datos.titulo' : 'ped.titulo');
}

function irPaso(n) {
  flushNotas();
  if (n === 2) {
    const sinNota = notasQueFaltan(C.loadCart());
    if (sinNota.length) { avisarNota(sinNota[0]); return; }
    C.ev('seccion', { id: 'pedido-datos' });
  }
  paso = n;
  verPaso();
  if (n === 1) renderItems();
  renderPago();
  renderResumen();
  window.scrollTo(0, 0);
  $('pedido-titulo').focus({ preventScroll: true });
}

/** Custom Badge sin explicar: lleva a las notas de esa unidad. */
function avisarNota(it) {
  const ta = $(`n-${it.uid}`);
  if (!ta) return;
  ta.closest('details')?.setAttribute('open', '');
  ta.setAttribute('aria-invalid', 'true');
  C.toast(C.t('err.nota_obligatoria'));
  ta.focus();
}

/** Total siempre a la vista en el paso 1: réplica + extras + envío, también en la moneda del cliente. */
function renderBarra() {
  const cart = C.loadCart();
  if (!cart.items.length) return;
  const pais = paisDe(cart.pais);
  const tot = totales(cart.items, S.cat, pais, S.ship);
  const otra = pais ? C.otraMoneda(tot.total, pais.code) : '';
  const envio = !pais ? C.t('res.envio_pendiente')
    : tot.consultar ? C.t('res.total_sin_envio')
      : C.t('barra.con_envio', { envio: C.money(tot.envio), pais: C.countryName(pais) });
  $('barra-precio').innerHTML = `<strong>${C.esc(C.money(tot.total))}</strong>${otra ? ` <span>${C.esc(otra)}</span>` : ''}<small>${C.esc(envio)}</small>`;
}

/** Bajo el botón de compra: por qué es seguro comprar aquí y cómo contactar. */
const ICO_SEG = {
  pago: '<rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  trato: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  sigue: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
  taller: '<path d="M4 20V10l5 3V10l5 3V6l6 2v12z"/><path d="M8 17h2M13 17h2"/>'
};
function renderConfianza() {
  const box = $('confianza');
  const cfg = S.cfg, ig = '@' + cfg.instagram;
  const fila = (k, cuerpo) => `<li><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICO_SEG[k]}</svg>
      <div><strong>${C.esc(C.t('seg2.' + k + '_t'))}</strong><p>${cuerpo}</p></div></li>`;
  const trato = C.esc(C.t('seg2.trato', { email: '§e', ig: '§i' }))
    .replace('§e', `<a href="mailto:${C.esc(cfg.email)}">${C.esc(cfg.email)}</a>`)
    .replace('§i', `<a href="https://www.instagram.com/${C.esc(cfg.instagram)}/" target="_blank" rel="noopener">${C.esc(ig)}</a>`);
  box.innerHTML = `<h3 class="conf-t">${C.esc(C.t('seg2.t'))}</h3><ul class="conf-lista">
    ${stripeWeb() ? fila('pago', C.esc(C.t('seg2.pago'))) : ''}
    ${fila('trato', trato)}
    ${fila('sigue', C.esc(C.t('seg2.sigue')))}
    ${fila('taller', C.esc(C.t('seg2.taller')))}</ul>`;
}

/** Foto de cada unidad teñida con los colores elegidos (solo si alguno no es el de serie). */
function pintarFotos(uid) {
  C.loadCart().items.forEach(it => {
    if (uid && it.uid !== uid) return;
    const prod = prodDe(it.pid), reglas = reglasColor[it.pid];
    const caja = $(`foto-${it.uid}`);
    if (!prod || !reglas || !caja || !caja.querySelector('canvas')) return;
    const canvas = caja.querySelector('canvas'), nota = caja.querySelector('.vista-nota');
    const cols = {};
    let sinVista = false;
    prod.partes.forEach(p => {
      const c = colorElegido(p, it);
      if (c.de_serie) return;
      if (reglas[p.grupo]) cols[p.grupo] = c.hex; else sinVista = true;
    });
    const cambia = Object.keys(cols).length > 0;
    if (!cambia) { canvas._turno = (canvas._turno || 0) + 1; canvas.hidden = true; nota.hidden = !sinVista; nota.textContent = sinVista ? C.t('vista.parcial') : ''; return; }
    pintarColor(canvas, it.pid, reglas, cols).then(ok => {
      canvas.hidden = !ok;
      nota.hidden = !ok;
      nota.textContent = C.t(sinVista ? 'vista.parcial' : 'vista.nota');
    }).catch(() => { canvas.hidden = true; });
  });
}

/* =================== Compartir la configuración =================== */
// El enlace lleva solo réplicas, colores y extras. Nunca notas, país ni datos personales.

function codigoBuild() {
  const o = C.loadCart().items.map(it => [it.pid, it.colores, it.extras || {}, it.variante || '', it.extras_op || {}]);
  return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function compartir() {
  // web nueva: el enlace abre la página de la réplica con su 3D (S.urlCompartir); en la clásica, el pedido
  const url = S.urlCompartir ? S.urlCompartir(codigoBuild())
    : `${location.origin}${location.pathname}?utm_source=cliente&utm_medium=compartir&utm_campaign=mi-replica&build=${codigoBuild()}#pedido`;
  const nombre = C.loadCart().items.map(i => prodDe(i.pid).nombre).join(' + ');
  C.ev('enlace', { a: 'compartir' });
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'Soy Resinator', text: C.t('comp.texto', { nombre }), url }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  if (await C.copyText(url)) C.toast(C.t('comp.copiado'));
}

function abrirCompartido() {
  const q = new URLSearchParams(location.search), b = q.get('build');
  if (!b) return;
  q.delete('build');
  const resto = q.toString();
  history.replaceState(null, '', location.pathname + (resto ? '?' + resto : '') + location.hash);
  if (b.length > 4000) return;
  try {
    const o = JSON.parse(decodeURIComponent(escape(atob(b.replace(/-/g, '+').replace(/_/g, '/')))));
    if (!Array.isArray(o)) return;
    const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    const nuevos = o.slice(0, 10).filter(a => Array.isArray(a) && prodDe(a[0])).map(a => {
      const it = C.newItem(prodDe(a[0]));
      Object.assign(it.colores, obj(a[1])); it.extras = obj(a[2]); it.extras_op = obj(a[4]);
      if (typeof a[3] === 'string' && a[3]) it.variante = a[3];
      return it;
    });
    if (!nuevos.length) return;
    const cart = C.loadCart();
    cart.items = nuevos.concat(cart.items).slice(0, 10);   // lo que ya tuviera el visitante no se pierde
    abrirUid = nuevos[0].uid;
    C.saveCart(cart);
    C.ev('enlace', { a: 'build-abierta' });
    C.toast(C.t('comp.abierta'));
  } catch (e) { /* enlace roto: se ignora */ }
}

/* =================== Datos auxiliares =================== */

const prodDe = pid => S.cat.productos.find(p => p.id === pid);
const paisBase = code => S.ship.paises.find(p => p.code === code) || null;
/** País con el servicio de envío elegido (Standard o, donde exista, la alternativa Premium). */
const paisDe = code => conEnvio(paisBase(code), C.loadCart().envio);
const paisActual = () => paisDe(C.loadCart().pais);
/** Total del carrito con el país elegido (para la analítica); null si no se puede calcular. */
function totalActual() {
  try { const c = C.loadCart(); return c.items.length ? Math.round(totales(c.items, S.cat, paisActual(), S.ship).total) : 0; } catch (e) { return null; }
}

/** Colores para una parte de una unidad: los disponibles y, si el script no responde, también el ya guardado. */
function coloresDe(part, it) {
  const list = C.coloresParaParte(part, S.remote, S.serie, S.cfg.stock_minimo_g);
  const cur = it.colores[part.grupo];
  if (!S.remote.ok && cur && !list.some(c => c.id === cur) && it.snap && it.snap[part.grupo]) {
    list.push({ id: cur, ...it.snap[part.grupo], de_serie: false });
  }
  return list;
}

function colorElegido(part, it) {
  const list = coloresDe(part, it);
  return list.find(c => c.id === it.colores[part.grupo]) || list[0];
}

/* =================== Validación del carrito guardado =================== */

/**
 * Al volver a la página: quita productos que ya no existen, pone el color de serie
 * donde el color guardado ya no está disponible y quita el montaje fuera de España.
 */
function validarCarrito() {
  const cart = C.loadCart();
  const avisos = [];
  let cambiado = false;

  const antes = cart.items.length;
  cart.items = cart.items.filter(it => it && prodDe(it.pid));
  if (cart.items.length !== antes) { cambiado = true; avisos.push(C.esc(C.t('ped.producto_retirado'))); }

  const pais = paisDe(cart.pais);
  const cambiados = [];
  for (const it of cart.items) {
    const prod = prodDe(it.pid);
    if (!it.uid) { it.uid = C.uid(); cambiado = true; }
    if (!it.colores || typeof it.colores !== 'object') { it.colores = {}; cambiado = true; }
    if (typeof it.nota !== 'string') { it.nota = ''; cambiado = true; }
    if (it.nota.length > S.cfg.nota_max) { it.nota = it.nota.slice(0, S.cfg.nota_max); cambiado = true; }
    // Extras: solo los que tiene el producto, enteros y dentro del máximo.
    if (!it.extras || typeof it.extras !== 'object') { it.extras = {}; cambiado = true; }
    const validos = {};
    extrasDe(it, prod, S.cat).forEach(e => { validos[e.tipo] = e.cantidad; });
    if (JSON.stringify(validos) !== JSON.stringify(it.extras)) { it.extras = validos; cambiado = true; }
    // Opciones de extras (versión del soporte, color del badge): solo de extras elegidos y con un id válido.
    const ops = {};
    extrasDe(it, prod, S.cat).forEach(e => { if (e.opcion) ops[e.tipo] = e.opcion.id; });
    if (JSON.stringify(ops) !== JSON.stringify(it.extras_op || {})) { it.extras_op = ops; cambiado = true; }
    const grupos = prod.partes.map(p => p.grupo);
    Object.keys(it.colores).forEach(g => { if (!grupos.includes(g)) { delete it.colores[g]; cambiado = true; } });
    for (const part of prod.partes) {
      const cur = it.colores[part.grupo];
      if (!cur) { it.colores[part.grupo] = part.de_serie; cambiado = true; continue; }
      // Solo podemos saber si se ha agotado cuando tenemos los datos de COLORES.
      if (S.remote.ok) {
        const list = C.coloresParaParte(part, S.remote, S.serie, S.cfg.stock_minimo_g);
        if (!list.some(c => c.id === cur)) {
          it.colores[part.grupo] = part.de_serie;
          if (it.snap) delete it.snap[part.grupo];
          cambiados.push(`${prod.nombre} · ${C.t(part.etiqueta)}`);
          cambiado = true;
        }
      }
    }
    const vv = varianteDe(it, prod);
    if ((vv ? vv.id : undefined) !== it.variante) { if (vv) it.variante = vv.id; else delete it.variante; cambiado = true; }
    if (it.montaje && !(pais && pais.montaje)) { it.montaje = false; cambiado = true; }
  }
  if (cambiados.length) avisos.push(C.esc(C.t('ped.colores_cambiados', { lista: cambiados.join(', ') })));
  if (cambiado) C.saveCart(cart);

  const box = $('ped-avisos');
  if (avisos.length) {
    box.innerHTML = avisos.map(a => `<p>${a}</p>`).join('');
    box.hidden = false;
  } else if (!cambiado) {
    // Dejamos visible un aviso anterior hasta que el cliente cambie algo.
  }
}

/* =================== Tarjetas por unidad =================== */

function renderItems() {
  const cart = C.loadCart();
  const box = $('items');
  if (!cart.items.length) {
    box.innerHTML = `
      <div class="empty">
        <p>${C.esc(C.t('ped.vacio'))}</p>
        <a class="btn btn-primary" href="#catalogo">${C.esc(C.t('ped.seguir'))}</a>
      </div>`;
    verPaso();
    return;
  }
  verPaso();
  const pais = paisDe(cart.pais);
  box.innerHTML = grupos(cart.items).map((g, i) => itemCard(g[0], i, pais, g)).join('');
  pintarFotos();
  if (abrirUid && !$('pedido').hidden) { const u = abrirUid; abrirUid = null; editar(u); }
}

/** Unidades idénticas (misma réplica, colores, accesorios y nota) se enseñan en una sola línea con su contador. */
function grupos(items) {
  const m = new Map();
  items.forEach(it => {
    const k = JSON.stringify([it.pid, it.colores || {}, it.extras || {}, it.extras_op || {}, it.nota || '', it.variante || '', !!it.montaje]);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(it);
  });
  return [...m.values()];
}
const ICO_PAPELERA = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';

/** Editor en 3D de una unidad que ya está en el pedido. */
function editar(uid) {
  const it = C.loadCart().items.find(i => i.uid === uid);
  if (it) abrirEditor({ S, pid: it.pid, uid, hecho: () => { renderItems(); renderResumen(); const h = $(`u-${uid}`); if (h) h.focus({ preventScroll: true }); } });
}

/** Lo elegido en una réplica, para leer de un vistazo: colores, accesorios (cada uno con su «Quitar») y el botón del editor. */
function eleccionHtml(it, prod, uids) {
  if (!editable(prod)) return prod.variantes ? '' : `<p class="colors-line">${C.esc(C.t('cat.colores_serie'))}</p>`;
  const cols = prod.partes.map(p => {
    const c = colorElegido(p, it);
    return `<li><i style="background:${C.esc(c.hex)}" aria-hidden="true"></i><span>${C.esc(C.colorName(c))}</span></li>`;
  }).join('') || `<li><span>${C.esc(C.t('cat.colores_serie'))}</span></li>`;
  const exs = extrasDe(it, prod, S.cat);
  const acc = exs.length ? `<ul class="el-acc" aria-label="${C.esc(C.t('ed.accesorios'))}">${exs.map(e => {
    const nombre = C.t(S.cat.extras_def[e.tipo].etiqueta);
    return `<li><span>+ ${C.esc(nombre)}${e.cantidad > 1 ? ' × ' + e.cantidad : ''}</span><b>${C.esc(C.money(e.importe))}</b><button type="button" data-act="sin-extra" data-uid="${it.uid}" data-uids="${uids}" data-tipo="${e.tipo}" aria-label="${C.esc(C.t('ped.quitar') + ': ' + nombre)}">×</button></li>`;
  }).join('')}</ul>` : '';
  return `<ul class="el-col">${cols}</ul>${acc}`;
}

function itemCard(it, i, pais, g) {
  const prod = prodDe(it.pid);
  const n = i + 1, cuantas = g.length, uids = g.map(x => x.uid).join(',');
  const max = S.cfg.nota_max;

  // Versión (Display Stand): botones como los de los colores.
  const vSel = varianteDe(it, prod);
  const variantes = vSel ? `
      <fieldset class="part">
        <legend>${C.esc(C.t(prod.variantes.etiqueta))}</legend>
        <div class="pills">${prod.variantes.opciones.map(o => `
          <label class="pill">
            <input type="radio" class="variante" name="v-${it.uid}" value="${C.esc(o.id)}" data-uid="${it.uid}" data-uids="${uids}" ${o.id === vSel.id ? 'checked' : ''}>
            <span>${C.esc(C.t(o.etiqueta))}</span>
          </label>`).join('')}
        </div>
      </fieldset>` : '';

  const montaje = pais && pais.montaje ? `
      <label class="check">
        <input type="checkbox" class="montaje" data-uid="${it.uid}" data-uids="${uids}" ${it.montaje ? 'checked' : ''} aria-describedby="mh-${it.uid}">
        <span>${C.esc(C.t('ped.montaje', { precio: C.money(S.cat.montaje_pvp) }))}</span>
      </label>
      <p class="help" id="mh-${it.uid}">${C.esc(C.t('ped.montaje_ayuda'))}</p>` : '';

  const pag = !prod.accesorio && !prod.oculto;   // los accesorios no tienen página propia
  const kEd = !(prod.extras || []).length ? 'ed.editar_col' : prod.partes.length ? 'ed.editar' : 'ed.abrir_fijo';
  return `
    <article class="unit unit-c" data-uid="${it.uid}">
      <div class="unit-fila">
        <${pag ? `a href="${prod.id}.html" aria-label="${C.esc(prod.nombre)}"` : 'div'} class="unit-foto" id="foto-${it.uid}">
          <img class="unit-thumb" src="img/${C.esc(prod.id)}-1.webp" alt="" width="160" height="90" decoding="async" onerror="this.remove()">
          ${fotoDe(it) ? `<img class="unit-3d" src="${fotoDe(it)}" alt="${C.esc(prod.nombre)}">` : `<canvas hidden aria-hidden="true"></canvas>
          <p class="vista-nota" hidden></p>`}
        </${pag ? 'a' : 'div'}>
        <div class="unit-dat">
          <h3 class="unit-title" id="u-${it.uid}" tabindex="-1">${pag ? `<a href="${prod.id}.html">${C.esc(prod.nombre)}</a>` : C.esc(prod.nombre)}</h3>
          <p class="unit-precio"><span class="price">${C.esc(C.money(prod.pvp))}</span></p>
          ${eleccionHtml(it, prod, uids)}
        </div>
      </div>
      <div class="unit-acc">
        ${editable(prod) ? `<button type="button" class="unit-editar" data-act="editar" data-uid="${it.uid}">${C.esc(C.t(kEd))}</button>` : '<span></span>'}
        <span class="ed-paso unit-paso" role="group" aria-label="${C.esc(prod.nombre)}">
          <button type="button" data-act="del" data-uid="${g[cuantas - 1].uid}" ${cuantas < 2 ? 'disabled' : ''} aria-label="${C.esc(C.t('extra.menos', { nombre: prod.nombre }))}">−</button>
          <output>${cuantas}</output>
          <button type="button" data-act="dup" data-uid="${it.uid}" aria-label="${C.esc(C.t('extra.mas', { nombre: prod.nombre }))}">+</button>
        </span>
        <button type="button" class="unit-papelera" data-act="del-todas" data-uid="${it.uid}" data-uids="${uids}" aria-label="${C.esc(C.t('ped.quitar_aria', { n, nombre: prod.nombre }))}">${ICO_PAPELERA}</button>
      </div>
      ${variantes}
      <details class="notas-mas" ${it.nota || notaOblig(it, prod) ? 'open' : ''}>
        <summary>${C.esc(C.t('ped.notas_abrir'))}</summary>
      <div class="field">
        <label for="n-${it.uid}">${C.esc(C.t('ped.notas'))}</label>
        <textarea id="n-${it.uid}" class="nota" data-uid="${it.uid}" data-uids="${uids}" rows="2" maxlength="${max}" aria-describedby="nc-${it.uid}"${notaOblig(it, prod) ? ' aria-required="true" data-oblig="1"' : ''}>${C.esc(it.nota)}</textarea>
        <p class="help" id="nc-${it.uid}">${C.esc(C.t(notaOblig(it, prod) ? 'ped.caracteres_oblig' : 'ped.caracteres', { n: max - it.nota.length }))}</p>
      </div>
      </details>
      ${montaje}
    </article>`;
}

/** Guarda en el carrito las notas que aún estén pendientes del temporizador. */
function flushNotas() {
  clearTimeout(notaTimer);
  const cart = C.loadCart();
  let cambiado = false;
  document.querySelectorAll('#items textarea.nota').forEach(ta => {
    const v = ta.value.slice(0, S.cfg.nota_max);
    (ta.dataset.uids || ta.dataset.uid).split(',').forEach(u => {
      const it = cart.items.find(i => i.uid === u);
      if (it && it.nota !== v) { it.nota = v; cambiado = true; }
    });
  });
  if (cambiado) C.saveCart(cart);
}

/* =================== País, pago y resumen =================== */

/** Único punto donde cambia el país (catálogo o formulario). */
export function setPais(code) {
  const cart = C.loadCart();
  const pais = paisDe(code);
  if (cart.pais !== (pais ? code : '')) cart.envio = 'standard'; // al cambiar de país, vuelve al servicio por defecto
  cart.pais = pais ? code : '';
  let quitado = false;
  if (!pais || !pais.montaje) {
    cart.items.forEach(it => { if (it.montaje) { it.montaje = false; quitado = true; } });
  }
  C.saveCart(cart);
  if (quitado) C.toast(C.t('ped.montaje_quitado'));
  if (pais && (!prefijoTocado || !RE_PREFIJO.test($('f-prefijo').value.trim()))) { $('f-prefijo').value = pais.prefijo; prefijoTocado = false; }
  if (picker) picker.paint();
  document.dispatchEvent(new CustomEvent('sr:pais'));
  if (!$('pedido').hidden && !$('ped-main').hidden) {
    renderItems();
    renderPago();
    renderResumen();
  }
}

function renderPago() {
  const cart = C.loadCart();
  const pais = paisDe(cart.pais);
  if (document.activeElement !== $('f-pais')) picker.paint();
  if (pais && !prefijoTocado && !$('f-prefijo').value) $('f-prefijo').value = pais.prefijo;
  const modo = cart.modo === 'dos_partes' ? 'dos_partes' : 'completo';
  document.querySelectorAll('input[name="modo"]').forEach(r => { r.checked = r.value === modo; });
  // Enlace de pago enviado a mano (tarjeta; hoy Revolut, más adelante también Stripe) y, en la UE, también transferencia.
  $('pago-metodo').textContent = C.t('pago.metodo');
}

/** "Tipo de envío": solo en países con dos servicios (hoy, EE. UU.). Cada opción muestra su precio para este pedido. */
function renderEnvio() {
  const cart = C.loadCart();
  const base = paisBase(cart.pais);
  const box = $('envio-tipo');
  if (!base || !base.alternativa || base.envio_a_consultar) { box.hidden = true; box.innerHTML = ''; return; }
  const elegido = cart.envio === base.alternativa.id ? base.alternativa.id : 'standard';
  const opcion = (id, ayuda) => {
    const p = conEnvio(base, id);
    const tot = totales(cart.items, S.cat, p, S.ship);
    const precio = cart.items.length ? ' · ' + C.money(tot.envio) + (C.otraMoneda(tot.envio, base.code) ? ' (' + C.otraMoneda(tot.envio, base.code) + ')' : '') : '';
    return `
      <label class="choice">
        <input type="radio" name="envio" value="${C.esc(id)}" ${id === elegido ? 'checked' : ''}>
        <span><strong>${C.esc(p.servicio + precio)}</strong><span class="help">${C.esc(C.t(ayuda))}</span></span>
      </label>`;
  };
  box.innerHTML = `<legend class="block-title">${C.esc(C.t('envio.tipo_titulo'))}</legend>` +
    opcion('standard', 'envio.standard_ayuda') + opcion(base.alternativa.id, 'envio.premium_ayuda');
  box.hidden = false;
}

function paintLegalLabels() {
  $('l-condiciones').innerHTML = C.tHtml('res.acepto_condiciones', {
    enlace: `<a href="condiciones.html" target="_blank" rel="noopener">${C.esc(C.t('res.enlace_condiciones'))}</a>`
  });
  $('l-privacidad').innerHTML = C.tHtml('res.acepto_privacidad', {
    enlace: `<a href="privacidad.html" target="_blank" rel="noopener">${C.esc(C.t('res.enlace_privacidad'))}</a>`
  });
}

/** Versión elegida de un producto con variantes (Display Stand: Bolt o Las); null si no tiene. */
function varianteDe(it, prod) {
  const v = prod.variantes;
  if (!v || !(v.opciones || []).length) return null;
  return v.opciones.find(o => o.id === it.variante) || v.opciones.find(o => o.id === v.defecto) || v.opciones[0];
}

function textoColores(it, prod) {
  const v = varianteDe(it, prod);
  if (v) return `${C.t(prod.variantes.etiqueta)}: ${C.t(v.etiqueta)}`;
  if (!prod.partes.length) return C.t('cat.colores_serie');
  return prod.partes.map(part => `${C.t(part.etiqueta)}: ${C.colorName(colorElegido(part, it))}`).join(' · ');
}

function plazoTexto(horas) {
  const n = plazoDias(horas, S.remote, S.cfg);
  if (n === null) return C.t('res.plazo_defecto');
  const fecha = new Date(Date.now() + n * 86400000)
    .toLocaleDateString(C.locale(), { day: 'numeric', month: 'long' });
  return C.t('res.plazo', { n, fecha }) + ' ' + C.t('res.plazo_fijo');
}

/** Texto de un extra: "Cargador extra × 2". */
function textoExtra(e) {
  const nombre = C.t(S.cat.extras_def[e.tipo].etiqueta) + (e.opcion ? ` (${C.t(e.opcion.etiqueta)})` : '');
  return C.t('extra.linea', { nombre, n: e.cantidad });
}

/** ¿Esta unidad lleva un extra que exige explicarlo en las notas (Custom Badge)? */
function notaOblig(it, prod) {
  return extrasDe(it, prod, S.cat).some(e => S.cat.extras_def[e.tipo].nota_obligatoria);
}

/** Unidades con un extra que exige explicar en las notas (Custom Badge) y la nota vacía. */
function notasQueFaltan(cart) {
  return cart.items.filter(it => {
    const prod = prodDe(it.pid);
    return prod && !(it.nota || '').trim()
      && extrasDe(it, prod, S.cat).some(e => S.cat.extras_def[e.tipo].nota_obligatoria);
  });
}

/** "Correos Standard · 1 caja grande (5 kg) + 1 caja": cuántas cajas de cada tipo. */
function textoCajas(tot, pais) {
  const cuenta = { '1': 0, '2kg': 0, '4kg': 0, '5kg': 0 };
  tot.listaCajas.forEach(c => { cuenta[c.tipo]++; });
  const partes = [];
  if (cuenta['5kg']) partes.push(C.t('res.caja_5kg', { n: cuenta['5kg'] }));
  if (cuenta['4kg']) partes.push(C.t('res.caja_4kg', { n: cuenta['4kg'] }));
  if (cuenta['1']) partes.push(C.t('res.caja_1', { n: cuenta['1'] }));
  if (cuenta['2kg']) partes.push(C.t('res.caja_2kg', { n: cuenta['2kg'] }));
  return C.t('res.envio_detalle', { servicio: tot.servicio || pais.servicio, cajas: partes.join(' + ') });
}

function resumenHtml(cart, sinPago) {
  const pais = paisDe(cart.pais);
  const tot = totales(cart.items, S.cat, pais, S.ship);
  const row = (a, b, det, cls = '') => `
    <div class="sum-row${cls ? ' ' + cls : ''}">
      <div><span>${C.esc(a)}</span>${det ? `<span class="sum-det">${C.esc(det)}</span>` : ''}</div>
      <span class="sum-val">${C.esc(b)}</span>
    </div>`;

  const rows = [];
  cart.items.forEach((it, i) => {
    const p = prodDe(it.pid);
    const det = textoColores(it, p) + (it.montaje && pais && pais.montaje ? ' · ' + C.t('res.montaje') : '');
    rows.push(row(`${i + 1}. ${p.nombre}`, C.money(p.pvp), det));
    extrasDe(it, p, S.cat).forEach(e => rows.push(row('+ ' + textoExtra(e), C.money(e.importe), '', 'sum-extra')));
  });
  if (tot.montajeUds) {
    rows.push(row(C.t('res.montaje'), C.money(tot.montaje),
      C.t('res.montaje_detalle', { n: tot.montajeUds, precio: C.money(S.cat.montaje_pvp) })));
  }
  if (!pais) rows.push(row(C.t('res.envio'), '…', C.t('res.envio_pendiente')));
  else if (tot.consultar) rows.push(row(C.t('res.envio'), C.t('res.envio_consultar_val'), C.t('res.envio_consultar')));
  else rows.push(row(C.t('res.envio_aprox'), C.money(tot.envio), textoCajas(tot, pais) + ' · ' + C.t('res.envio_nota')));

  const modo = cart.modo === 'dos_partes' ? 'dos_partes' : 'completo';
  const tax = pais ? (pais.ue ? C.t('precio.ue') : C.t('precio.fuera_ue')) : '';
  // Lo que suele tardar el transporte con el servicio elegido (solo en los países donde lo hemos medido).
  const transito = pais && !tot.consultar ? transitoTexto(pais, S.cfg, C.t, pais.envioElegido || 'standard') : '';
  let pago = `${C.t('res.pago')}: ${C.t(modo === 'dos_partes' ? 'pago.dos_partes' : 'pago.completo')}`;
  if (modo === 'dos_partes') {
    const a = Math.ceil(tot.total / 2);
    pago += ' · ' + C.t('res.dos_partes_detalle', { a: C.money(a), b: C.money(tot.total - a) });
  }

  return `
    <div class="sum">
      ${rows.join('')}
      <div class="sum-total">
        <span>${C.esc(C.t(tot.consultar ? 'res.total_sin_envio' : 'res.total'))}</span>
        <span class="price">${C.esc(C.money(tot.total))}</span>
      </div>
      ${pais && C.otraMoneda(tot.total, pais.code) ? `<p class="sum-alt"><strong>${C.esc(C.otraMoneda(tot.total, pais.code))}</strong> · ${C.esc(C.notaMoneda(pais.code))}</p>` : ''}
      ${tax ? `<p class="tax">${C.esc(tax)}${pais && !pais.ue ? ' · ' + C.esc(C.t(pais.aranceles_origen ? 'precio.aduanas_origen' : 'precio.aduanas')) : ''}</p>` : ''}
      ${sinPago ? '' : `<p class="sum-note">${C.esc(pago)}</p>`}
      <p class="sum-note">${C.esc(plazoTexto(tot.horas))}</p>
      ${transito ? `<p class="sum-note">${C.esc(transito)}</p>` : ''}
    </div>`;
}

function renderResumen() {
  const html = resumenHtml(C.loadCart());
  $('resumen').innerHTML = html;
  $('resumen-1').innerHTML = resumenHtml(C.loadCart(), true);
  $('pago-metodo-1').textContent = C.t('pago.hoy_nada');
  etiquetaBoton();
  renderBarra();
  renderConfianza();
  renderEnvio(); // los precios de cada tipo de envío cambian con el número de réplicas
}

/** Texto plano para copiar y mandarnos por correo o Instagram si el envío falla. */
function resumenTexto() {
  const cart = C.loadCart();
  const pais = paisDe(cart.pais);
  const tot = totales(cart.items, S.cat, pais, S.ship);
  const v = id => $(id).value.trim();
  const lines = ['Soy Resinator', ''];
  cart.items.forEach((it, i) => {
    const p = prodDe(it.pid);
    lines.push(`${i + 1}. ${p.nombre} (${C.money(p.pvp)}) · ${textoColores(it, p)}${it.montaje ? ' · ' + C.t('res.montaje') : ''}`);
    extrasDe(it, p, S.cat).forEach(e => lines.push(`   + ${textoExtra(e)} (${C.money(e.importe)})`));
    if (it.nota.trim()) lines.push(`   ${C.t('ped.notas')}: ${it.nota.trim()}`);
  });
  lines.push('');
  if (tot.montajeUds) lines.push(`${C.t('res.montaje')}: ${C.money(tot.montaje)}`);
  if (pais && tot.consultar) lines.push(`${C.t('res.envio')}: ${C.t('res.envio_consultar')}`);
  else if (pais) lines.push(`${C.t('res.envio_aprox')}: ${C.money(tot.envio)} (${textoCajas(tot, pais)})`);
  lines.push(`${C.t(tot.consultar ? 'res.total_sin_envio' : 'res.total')}: ${C.money(tot.total)}`);
  lines.push(`${C.t('res.pago')}: ${C.t(cart.modo === 'dos_partes' ? 'pago.dos_partes' : 'pago.completo')}`);
  lines.push('');
  lines.push(`${C.t('datos.nombre')}: ${v('f-nombre')}`);
  lines.push(`${C.t('datos.email')}: ${v('f-email')}`);
  lines.push(`${C.t('datos.telefono')}: ${v('f-prefijo')} ${v('f-telefono')}`);
  lines.push(`${C.t('datos.direccion')}: ${v('f-direccion')}, ${v('f-cp')} ${v('f-ciudad')}, ${pais ? C.countryName(pais) : ''}`);
  if (v('f-instagram')) lines.push(`Instagram: ${v('f-instagram')}`);
  return lines.join('\n');
}

/* =================== Eventos =================== */

function wire() {
  const items = $('items');

  items.addEventListener('change', e => {
    const el = e.target;
    const uid = el.dataset.uid;
    if (!uid) return;
    const cart = C.loadCart();
    const it = cart.items.find(i => i.uid === uid);
    if (!it) return;
    const suyas = (el.dataset.uids || uid).split(',').map(u => cart.items.find(i => i.uid === u)).filter(Boolean);
    if (el.classList.contains('variante')) {
      suyas.forEach(x => { x.variante = el.value; });
      C.saveCart(cart);
      renderResumen();
    } else if (el.classList.contains('montaje')) {
      const pais = paisDe(cart.pais);
      it.montaje = el.checked && !!(pais && pais.montaje);
      suyas.forEach(x => { x.montaje = it.montaje; });
      el.checked = it.montaje;
      C.saveCart(cart);
      renderResumen();
    }
  });

  items.addEventListener('input', e => {
    const el = e.target;
    if (!el.classList.contains('nota')) return;
    const cnt = $(`nc-${el.dataset.uid}`);
    if (cnt) cnt.textContent = C.t(el.dataset.oblig ? 'ped.caracteres_oblig' : 'ped.caracteres', { n: S.cfg.nota_max - el.value.length });
    if (el.value.trim()) el.removeAttribute('aria-invalid');
    clearTimeout(notaTimer);
    notaTimer = setTimeout(flushNotas, 300);
  });

  items.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    flushNotas();
    const cart = C.loadCart();
    const idx = cart.items.findIndex(i => i.uid === b.dataset.uid);
    if (idx < 0) return;
    if (b.dataset.act === 'editar') { editar(b.dataset.uid); return; }
    if (b.dataset.act === 'sin-extra') {
      const it = cart.items[idx], tipo = b.dataset.tipo;
      (b.dataset.uids || it.uid).split(',').forEach(u => {
        const x = cart.items.find(i => i.uid === u);
        if (x) { delete x.extras[tipo]; if (x.extras_op) delete x.extras_op[tipo]; }
      });
      C.saveCart(cart);
      C.ev('extra', { pid: it.pid, tipo, n: 0 });
      renderItems(); renderResumen();
      document.querySelector(`[data-act="editar"][data-uid="${it.uid}"]`)?.focus({ preventScroll: true });
      return;
    }
    const nombre = prodDe(cart.items[idx].pid).nombre;
    if (b.dataset.act === 'del-todas') {   // la papelera quita la línea entera
      const fuera = b.dataset.uids.split(',');
      C.ev('quitar', { pid: cart.items[idx].pid, n: fuera.length });
      cart.items = cart.items.filter(i => !fuera.includes(i.uid));
      C.saveCart(cart); C.toast(C.t('ped.quitado', { nombre }));
      renderItems(); renderResumen();
      $('pedido-titulo').focus({ preventScroll: true });
      return;
    }
    C.ev(b.dataset.act === 'dup' ? 'duplicar' : 'quitar', { pid: cart.items[idx].pid });
    let focusId = null;
    if (b.dataset.act === 'dup') {
      const copia = JSON.parse(JSON.stringify(cart.items[idx]));
      copia.uid = C.uid();
      cart.items.splice(idx + 1, 0, copia);
      focusId = `u-${copia.uid}`;
      C.toast(C.t('ped.duplicado', { nombre }));
    } else {
      cart.items.splice(idx, 1);
      const next = cart.items[idx] || cart.items[idx - 1];
      focusId = next ? `u-${next.uid}` : 'pedido-titulo';
      C.toast(C.t('ped.quitado', { nombre }));
    }
    C.saveCart(cart);
    renderItems();
    renderResumen();
    const f = $(focusId);
    if (f) f.focus();
  });

  $('btn-paso-2').addEventListener('click', () => irPaso(2));
  // La barra del total se aparta cuando ya se ve el botón grande: un solo amarillo por pantalla.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(en => { $('barra-total').style.visibility = en[0].isIntersecting ? 'hidden' : ''; }, { rootMargin: '0px 0px -70px 0px' }).observe($('btn-paso-2'));
  }
  $('btn-barra').addEventListener('click', () => irPaso(2));
  $('btn-volver-1').addEventListener('click', () => irPaso(1));
  $('btn-compartir').addEventListener('click', compartir);
  // En vez de escribir el email dos veces: se enseña a dónde escribiremos y se avisa si el dominio parece mal escrito.
  $('f-email').addEventListener('input', () => { $('f-email-ok').textContent = ''; });
  $('f-email').addEventListener('change', revisarEmail);
  $('f-email-ok').addEventListener('click', e => {
    const b = e.target.closest('button[data-email]');
    if (!b) return;
    $('f-email').value = b.dataset.email;
    revisarEmail();
    $('f-telefono').focus();
  });

  $('f-prefijo').addEventListener('input', () => { prefijoTocado = true; });
  $('f-prefijo').addEventListener('change', arreglarTelefono);
  $('f-telefono').addEventListener('change', arreglarTelefono);

  $('envio-tipo').addEventListener('change', e => {
    if (e.target.name !== 'envio') return;
    const cart = C.loadCart();
    cart.envio = e.target.value === 'premium' ? 'premium' : 'standard';
    C.saveCart(cart);
    C.ev('envio', { tipo: cart.envio });
    $('resumen').innerHTML = $('resumen-1').innerHTML = resumenHtml(cart); // sin repintar las opciones, para no perder el foco
    renderBarra();
  });

  document.querySelectorAll('input[name="modo"]').forEach(r => r.addEventListener('change', () => {
    const cart = C.loadCart();
    cart.modo = r.value === 'dos_partes' ? 'dos_partes' : 'completo';
    C.saveCart(cart);
    C.ev('modo_pago', { modo: cart.modo });
    renderResumen();
  }));
  // Tarjeta (Stripe) o Revolut. ?metodo=revolut llega desde Mi pedido cuando el cliente no terminó el pago con tarjeta.
  if (new URLSearchParams(location.search).get('metodo') === 'revolut') { const c = C.loadCart(); c.metodo = 'revolut'; C.saveCart(c); }
  document.querySelectorAll('input[name="pagocomb"]').forEach(r => r.addEventListener('change', () => {
    const cart = C.loadCart();
    cart.metodo = r.value === 'revolut' ? 'revolut' : 'stripe';
    if (cart.metodo === 'stripe') cart.modo = r.value === 'stripe-dos_partes' ? 'dos_partes' : 'completo';
    C.saveCart(cart);
    C.ev('metodo_pago', { metodo: cart.metodo, modo: cart.modo === 'dos_partes' ? 'dos_partes' : 'completo' });
    renderResumen();   // repinta el resumen (un pago / dos partes) y el botón
  }));
  document.addEventListener('sr:lang', () => etiquetaBoton());

  // Al corregir un campo, quitamos su error.
  $('ped-form').addEventListener('input', e => clearErr(e.target));
  $('ped-form').addEventListener('change', e => clearErr(e.target));
  $('ped-form').addEventListener('submit', enviar);
  // Analítica: primera vez que tocan el formulario de datos (sin anotar nada de lo que escriben)
  $('ped-form').addEventListener('focusin', () => C.ev('form_inicio', { n: C.loadCart().items.length }), { once: true });
  // …y qué campos van tocando, una vez cada uno por visita: solo el nombre del campo, nunca su valor
  const campos = new Set();
  $('ped-form').addEventListener('focusin', e => {
    const el = e.target;
    if (!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || !el.id || campos.has(el.id)) return;
    campos.add(el.id);
    C.ev('form_campo', { campo: el.id.replace(/^[fn]-/, '').slice(0, 30), orden: campos.size });
  });
  // ¿Llegan a ver «Aquí no se cobra nada» y cómo se paga?
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entradas => {
      if (!entradas.some(en => en.intersectionRatio >= 0.6)) return;
      io.disconnect();
      C.ev('pago_visto', {});
    }, { threshold: 0.6 });
    io.observe($('pago-metodo-1'));
  }

  $('btn-copiar-resumen').addEventListener('click', async () => {
    flushNotas();
    if (await C.copyText(resumenTexto())) C.toast(C.t('err.copiado'));
  });
  $('btn-copiar-id').addEventListener('click', async () => {
    if (await C.copyText($('conf-id').textContent)) C.toast(C.t('conf.copiado'));
  });
}

const DOMINIOS = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmaill.com': 'gmail.com', 'gnail.com': 'gmail.com',
  'gamil.com': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com',
  'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'iclod.com': 'icloud.com', 'icloud.con': 'icloud.com' };
function revisarEmail() {
  const v = $('f-email').value.trim(), out = $('f-email-ok');
  if (!RE_EMAIL.test(v)) { out.textContent = ''; return; }
  const [u, d] = v.split('@'), bien = DOMINIOS[d.toLowerCase()];
  if (!bien) { out.textContent = C.t('datos.email_ok', { email: v }); return; }
  out.innerHTML = `${C.esc(C.t('datos.email_quiza'))} <button type="button" class="ver-todos" data-email="${C.esc(u + '@' + bien)}">${C.esc(u + '@' + bien)}</button>?`;
}

/* =================== Validación del formulario =================== */

function setErr(id, key) {
  const el = $(id);
  el.setAttribute('aria-invalid', 'true');
  $(`e-${id}`).textContent = C.t(key);
  return { id, msg: C.t(key) };
}
function clearErr(el) {
  if (!el || !el.id || el.getAttribute('aria-invalid') !== 'true') return;
  el.removeAttribute('aria-invalid');
  const e = $(`e-${el.id}`);
  if (e) e.textContent = '';
}

/** El prefijo no debe frenar a nadie: se acepta «34», «0034» o «+34 », y si falta o no vale se pone el del país.
 *  Si el teléfono viene con el prefijo delante (autorrelleno: «+34 600…»), se le quita. */
function arreglarTelefono() {
  const pre = $('f-prefijo'), tel = $('f-telefono'), pais = paisActual();
  let p = pre.value.replace(/[^\d+]/g, '').replace(/^00/, '+').replace(/(?!^)\+/g, '');
  if (/^\d{1,4}$/.test(p)) p = '+' + p;
  if (!RE_PREFIJO.test(p) && pais) { p = pais.prefijo; prefijoTocado = false; }
  if (pre.value !== p) { pre.value = p; clearErr(pre); }
  const t = tel.value.trim().replace(/^00/, '+');
  if (t.charAt(0) === '+' && RE_PREFIJO.test(p)) {
    const junto = t.replace(/[^\d+]/g, '');
    if (junto.indexOf(p) === 0 && junto.length > p.length + 5) { tel.value = junto.slice(p.length); clearErr(tel); }
  }
}

function validarFormulario() {
  document.querySelectorAll('#ped-form [aria-invalid="true"]').forEach(clearErr);
  const errs = [];
  const v = id => $(id).value.trim();
  arreglarTelefono();

  if (v('f-nombre').length < 2) errs.push(setErr('f-nombre', 'err.requerido'));
  if (!v('f-email')) errs.push(setErr('f-email', 'err.requerido'));
  else if (!RE_EMAIL.test(v('f-email'))) errs.push(setErr('f-email', 'err.email'));
  if (!RE_PREFIJO.test(v('f-prefijo'))) errs.push(setErr('f-prefijo', 'err.prefijo'));
  const digitos = v('f-telefono').replace(/[\s().-]/g, '');
  if (!digitos) errs.push(setErr('f-telefono', 'err.requerido'));
  else if (!/^\d{6,15}$/.test(digitos)) errs.push(setErr('f-telefono', 'err.telefono'));
  if (!paisActual()) errs.push(setErr('f-pais', 'err.pais'));
  if (!v('f-direccion')) errs.push(setErr('f-direccion', 'err.requerido'));
  if (!v('f-cp')) errs.push(setErr('f-cp', 'err.requerido'));
  if (!v('f-ciudad')) errs.push(setErr('f-ciudad', 'err.requerido'));
  if (!$('f-condiciones').checked) errs.push(setErr('f-condiciones', 'err.condiciones'));
  if (!$('f-privacidad').checked) errs.push(setErr('f-privacidad', 'err.privacidad'));
  return errs;
}

function mostrarErrores(errs) {
  const box = $('err-resumen');
  if (!errs.length) { box.hidden = true; return; }
  $('err-lista').innerHTML = errs.map(e => {
    const label = document.querySelector(`label[for="${e.id}"]`);
    const nombre = label && label.textContent.trim() && !['f-condiciones', 'f-privacidad'].includes(e.id)
      ? label.textContent.trim() + ': ' : '';
    return `<li><a href="#${e.id}">${C.esc(nombre + e.msg)}</a></li>`;
  }).join('');
  box.hidden = false;
  box.focus();
}

/* =================== Envío =================== */

function payload() {
  const cart = C.loadCart();
  const v = id => $(id).value.trim();
  return {
    accion: 'pedido',
    idioma: C.getLang(),
    web: $('f-web').value, // campo trampa: debe llegar vacío
    cliente: {
      nombre: v('f-nombre'),
      email: v('f-email').toLowerCase(),
      telefono: `${v('f-prefijo')} ${v('f-telefono')}`,
      direccion: v('f-direccion'),
      cp: v('f-cp'),
      ciudad: v('f-ciudad'),
      instagram: v('f-instagram')
    },
    pais: cart.pais,
    envio: (paisDe(cart.pais) || {}).envioElegido || 'standard',
    modo_pago: cart.modo === 'dos_partes' ? 'dos_partes' : 'completo',
    ...(stripeWeb() ? { metodo_pago: conTarjeta() ? 'stripe' : 'revolut' } : {}),
    items: cart.items.map(it => ({
      pid: it.pid,
      colores: prodDe(it.pid).partes.map(p => ({ grupo: p.grupo, color_id: it.colores[p.grupo] || p.de_serie })),
      extras: Object.fromEntries(extrasDe(it, prodDe(it.pid), S.cat).map(e => [e.tipo, e.cantidad])),
      extras_op: Object.fromEntries(extrasDe(it, prodDe(it.pid), S.cat).filter(e => e.opcion).map(e => [e.tipo, e.opcion.id])),
      ...(varianteDe(it, prodDe(it.pid)) ? { variante: varianteDe(it, prodDe(it.pid)).id } : {}),
      montaje: !!it.montaje,
      nota: (it.nota || '').trim().slice(0, S.cfg.nota_max)
    })),
    // Solo informativo: el servidor recalcula todo con catalog.json y shipping.json.
    total_cliente: totales(cart.items, S.cat, paisDe(cart.pais), S.ship).total,
    consentimiento: true
  };
}

async function enviar(e) {
  e.preventDefault();
  if (enviando) return;
  flushNotas();
  $('fallo').hidden = true;

  if (!C.loadCart().items.length) { C.toast(C.t('err.carrito_vacio')); return; }
  // Custom Badge sin explicar: llevamos al cliente a las notas de esa unidad.
  const sinNota = notasQueFaltan(C.loadCart());
  if (sinNota.length) { irPaso(1); avisarNota(sinNota[0]); return; }
  C.ev('form_intento', {});
  const errs = validarFormulario();
  mostrarErrores(errs);
  if (errs.length) { C.ev('form_error', { campos: errs.map(x => x.id.replace(/^f-/, '')).join(',') }); return; }
  if (!S.abiertos) { fallo('pedidos_cerrados'); return; }

  const body = payload();
  const btn = $('btn-enviar');
  enviando = true;
  btn.disabled = true;
  btn.textContent = C.t('res.enviando');

  // El mismo pedido lleva la misma clave aunque se reenvíe: el servidor no lo guarda dos veces.
  // Si el cliente cambia algo (carrito o datos), es otro pedido y otra clave.
  const huella = JSON.stringify(body);
  if (intento.huella !== huella) intento = { huella, clave: claveNueva() };
  body.intento = intento.clave;

  let res = null;
  try {
    if (!S.cfg.api_url) throw new Error('sin api_url');
    // El servidor a veces tarda o no contesta: se reintenta una vez solo antes de enseñar un error.
    for (let n = 0; n < 2 && !res; n++) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), n ? 40000 : 25000);
      try {
        // text/plain evita la petición previa de CORS que Apps Script no responde.
        const r = await fetch(S.cfg.api_url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(body),
          signal: ctl.signal
        });
        res = await r.json();
      } catch (err) {
        if (n) throw err;
      } finally {
        clearTimeout(timer);
      }
    }
  } catch (err) {
    res = { ok: false, error: 'envio_fallido' };
  } finally {
    enviando = false;
    btn.disabled = !S.abiertos;
    btn.textContent = C.t('res.enviar');
    etiquetaBoton();
  }

  // Nunca mostramos un ID que no venga del servidor.
  if (res && res.ok === true && typeof res.id === 'string' && RE_ID.test(res.id)) {
    // Con tarjeta no cuenta como pedido hasta que se paga: «pedido_pago» lo deja en espera y se anota al volver de Stripe.
    const aStripe = typeof res.pago_url === 'string' && /^https:\/\/checkout\.stripe\.com\//.test(res.pago_url);
    C.ev(aStripe ? 'pedido_pago' : 'pedido', { n: body.items.length, pids: body.items.map(i => i.pid).join(',').slice(0, 200), total: Math.round(body.total_cliente || 0),
      pais: body.pais, envio: body.envio, modo: body.modo_pago, ...(body.metodo_pago ? { metodo: body.metodo_pago } : {}) });
    // Con tarjeta: el pedido espera en el servidor y el cliente paga en Stripe. El carrito se vacía al volver pagado (Mi pedido).
    if (aStripe) {
      btn.disabled = true;
      btn.textContent = C.t('pago.yendo');
      location.href = res.pago_url;
      return;
    }
    confirmar(res, body);
    return;
  }
  const code = res && typeof res.error === 'string' ? res.error : 'servidor';
  if (code === 'pago_no_disponible') {
    // El pago con tarjeta no responde: pasamos a Revolut para que el pedido no se pierda.
    const cart = C.loadCart(); cart.metodo = 'revolut'; C.saveCart(cart);
    etiquetaBoton();
  }
  C.ev('pedido_error', { code: String(code).slice(0, 30) });
  if (code === 'pedidos_cerrados') {
    S.abiertos = false;
    C.avisoForja('ped-cerrado', true);
    btn.disabled = true;
  }
  if (code === 'color_no_disponible') {
    // Releemos COLORES y corregimos el carrito antes de que lo reintente.
    S.remote = await C.loadRemote(S.cfg, true);
    paso = 1;
    refresh();
    C.toast(C.t('err.color_no_disponible'));
    window.scrollTo(0, 0);
    return;
  }
  fallo(code);
}

function fallo(code) {
  const key = 'err.' + code;
  $('fallo-motivo').textContent = C.hasKey(key) ? C.t(key) : C.t('err.servidor');
  $('fallo').hidden = false;
  $('fallo').focus();
}

function confirmar(res, body) {
  const cart = C.loadCart();
  $('conf-resumen').innerHTML = resumenHtml(cart);
  $('conf-id').textContent = res.id;
  $('conf-email').textContent = C.t('conf.email', { email: body.cliente.email });
  // Enlace directo al área privada: con la clave que da el servidor no hace falta escribir el email.
  $('conf-seguir').href = 'pedido.html?id=' + encodeURIComponent(res.id) +
    (typeof res.acceso === 'string' && /^[0-9a-f]{24}$/.test(res.acceso) ? '&k=' + res.acceso : '');

  // Pedido enviado: vaciamos el carrito (guardamos país y modo de pago) y el formulario.
  cart.items = [];
  C.saveCart(cart);
  $('ped-form').reset();
  picker.paint();
  $('err-resumen').hidden = true;

  $('ped-main').hidden = true;
  $('barra-total').hidden = true;
  document.body.classList.remove('con-barra');
  $('confirmacion').hidden = false;
  window.scrollTo(0, 0);
  $('conf-titulo').focus({ preventScroll: true });
}
