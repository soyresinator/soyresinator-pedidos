// Soy Resinator · editor de la réplica: 3D grande, todos los colores y todos los accesorios en una ventana.
// Trabaja sobre un BORRADOR: probar no toca el pedido. Solo se guarda al confirmar, y si hay accesorios
// se enseña antes la lista con sus precios y la salida «solo la réplica».
import * as C from './core.js?v=20261129';
import { extrasDe, opcionExtra } from './calc.js?v=20270111';
import { visores, abrir3d, cerrar3d, enviar3d } from './visor-clasico.js?v=20270115';

let d = null;        // <dialog>
let E = null;        // sesión abierta: { S, prod, it, uid, antes, vista, parte, revisa }
let v3d = {}, tonos = {};
const coloresVistos = {};   // pid → colores del último borrador sin confirmar (los accesorios no se recuerdan)
const datos = Promise.all([visores().then(j => { v3d = j || {}; }), fetch('visor3d/tonos.json').then(r => r.json()).then(j => { tonos = j; }).catch(() => {})]);

export const editable = prod => !!prod && !prod.accesorio && ((prod.partes || []).length > 0 || (prod.extras || []).length > 0);
/** Texto del botón que abre el editor, según lo que se pueda elegir. */
export const textoAbrir = prod => C.t(prod.partes.length ? 'ed.abrir' : 'ed.abrir_fijo');

const e = C.esc, t = C.t;
const tono = c => ((tonos.colores || {})[c.id] || {}).hex || c.hex;
const coloresDe = pt => C.coloresParaParte(pt, E.S.remote, E.S.serie, E.S.cfg.stock_minimo_g);
const elegido = pt => { const l = coloresDe(pt); return l.find(c => c.id === E.it.colores[pt.grupo]) || l[0]; };
const extras = () => extrasDe(E.it, E.prod, E.S.cat);
const suma = () => extras().reduce((s, x) => s + x.importe, 0);
const def = tipo => E.S.cat.extras_def[tipo] || {};
const enVisor = tipo => ((v3d[E.prod.id] || {}).extras || []).some(x => x.tipo === tipo);
const escena = () => d.querySelector('.ed-escena');

/**
 * Abre el editor. Réplica nueva: { S, pid, colores }. Unidad que ya está en el pedido: { S, pid, uid }.
 * `hecho(uid)` se llama al confirmar, con el pedido ya guardado y la ventana cerrada.
 */
export async function abrirEditor({ S, pid, colores, uid, hecho, extras, vista }) {
  if (E) return;
  const prod = S.cat.productos.find(p => p.id === pid);
  if (!editable(prod)) return;
  const guardada = uid && C.loadCart().items.find(i => i.uid === uid);
  const it = guardada ? JSON.parse(JSON.stringify(guardada)) : C.newItem(prod);
  if (!guardada) Object.assign(it.colores, coloresVistos[pid] || {}, colores || {});
  it.extras = it.extras || {}; it.extras_op = it.extras_op || {};
  if (extras) Object.assign(it.extras, extras);   // accesorios elegidos antes de abrir (página de la réplica)
  E = { S, prod, it, uid: guardada ? uid : null, vista: vista || (prod.partes.length ? 'colores' : 'accesorios'), parte: 0, revisa: false, hecho, origen: document.activeElement };
  E.antes = huella();
  crear();
  d.showModal();
  document.documentElement.classList.add('con-editor');
  document.dispatchEvent(new CustomEvent('sr:editor'));
  history.pushState({ ...(history.state || {}), editor: 1 }, '');   // el botón «atrás» del móvil cierra el editor, no la web
  pintar();
  C.ev('seccion', { id: 'editor', pid });
  await datos;
  if (!E || E.prod !== prod) return;
  pintar();
  if (v3d[pid]) abrir3d(escena(), prod, () => ({ colores: E.it.colores, extras: Object.fromEntries(Object.keys(E.it.extras).map(k => [k, true])) }), 'editor');
}

const huella = () => JSON.stringify([E.it.colores, E.it.extras, E.it.extras_op, E.it.nota]);

function crear() {
  if (!d) {
    d = document.createElement('dialog');
    d.className = 'editor'; d.setAttribute('aria-labelledby', 'ed-tit');
    document.body.appendChild(d);
    d.addEventListener('click', clic);
    d.addEventListener('change', cambio);
    d.addEventListener('input', ev => { if (ev.target.id === 'ed-nota') { E.it.nota = ev.target.value.slice(0, E.S.cfg.nota_max); ev.target.removeAttribute('aria-invalid'); } });
    d.addEventListener('cancel', ev => { ev.preventDefault(); salir(); });      // Esc
    d.addEventListener('close', () => { if (E) fin(); });
    window.addEventListener('popstate', () => { if (E) fin(); });               // «atrás»
    document.addEventListener('sr:remoto', () => { if (E) pintar(); });
    window.addEventListener('message', ev => {   // tocar una pieza en el 3D enseña sus colores
      if (!E || ev.origin !== location.origin || !ev.data || ev.data.tipo !== 'visor-parte') return;
      const i = E.prod.partes.findIndex(p => p.grupo === ev.data.grupo);
      if (i >= 0 && !E.revisa) { E.vista = 'colores'; E.parte = i; pintar(); }
    });
  }
  d.innerHTML = `
    <header class="ed-cab"><h2 id="ed-tit" tabindex="-1">${e(E.prod.nombre)}</h2>
      <button type="button" class="ed-x" data-ed="salir" aria-label="${e(t('ed.cerrar'))}">×</button></header>
    <div class="ed-escena"><img src="img/${e(E.prod.id)}-1.webp" alt="${e(E.prod.nombre)}" width="1200" height="675"></div>
    <div class="ed-panel"></div>`;
}

/* ---------- Pintar ---------- */
function pintar() {
  const p = d.querySelector('.ed-panel'), cuerpo = p.querySelector('.ed-cuerpo'), y = cuerpo ? cuerpo.scrollTop : 0;
  p.innerHTML = E.revisa ? revision() : `${pestanas()}<div class="ed-cuerpo">${bloqueColores()}${bloqueAcc()}</div>${pie()}`;
  d.dataset.vista = E.revisa ? 'revisa' : E.vista;
  const c = p.querySelector('.ed-cuerpo'); if (c) c.scrollTop = y;
}

function pestanas() {
  const n = extras().length, hayC = E.prod.partes.length > 0, hayA = (E.prod.extras || []).length > 0;
  const b = (id, txt) => `<button type="button" data-ed="vista" data-v="${id}" aria-pressed="${E.vista === id}">${txt}</button>`;
  return hayC && hayA ? `<div class="ed-tabs">${b('colores', e(t('ed.colores')))}${b('accesorios', `${e(t('ed.accesorios'))}${n ? ` <b>${n}</b>` : ''}`)}</div>` : '';
}

function bloqueColores() {
  const ps = E.prod.partes;
  if (!ps.length) return '';
  E.parte = Math.min(E.parte, ps.length - 1);
  const pt = ps[E.parte], cs = coloresDe(pt), sel = elegido(pt);
  return `<section class="ed-sec ed-sec-colores">
    ${ps.length > 1 ? `<div class="ed-partes">${ps.map((x, i) => `<button type="button" data-ed="parte" data-i="${i}" aria-pressed="${i === E.parte}"><i style="background:${e(tono(elegido(x)))}"></i>${e(t(x.etiqueta))}</button>`).join('')}</div>` : ''}
    <p class="ed-sel" aria-live="polite">${ps.length > 1 ? '' : e(t(pt.etiqueta)) + ': '}<strong>${e(C.colorName(sel))}</strong>${sel.de_serie ? ` (${e(t('cat.de_serie'))})` : ''}</p>
    <div class="ed-sw" role="group" aria-label="${e(t(pt.etiqueta))}">${cs.map(c => `<button type="button" data-ed="color" data-c="${e(c.id)}" aria-pressed="${c.id === sel.id}" aria-label="${e(C.colorName(c))}" title="${e(C.colorName(c))}"><i style="background:${e(tono(c))}"></i></button>`).join('')}</div>
    ${E.S.remote.ok ? '' : `<p class="ed-nota">${e(t('colores.nota_offline'))}</p>`}
  </section>`;
}

function bloqueAcc() {
  const xs = E.prod.extras || [];
  if (!xs.length) return '';
  return `<section class="ed-sec ed-sec-accesorios">
    <p class="ed-aviso">${e(t('ed.aviso'))}</p>
    ${xs.map(x => {
      const f = def(x.tipo), n = Number(E.it.extras[x.tipo]) || 0, nombre = t(f.etiqueta), max = f.max || 0;
      const op = opcionExtra(f, x, E.it.extras_op[x.tipo]);
      const mando = max > 1 && n
        ? `<span class="ed-paso" role="group" aria-label="${e(nombre)}"><button type="button" data-ed="extra" data-x="${x.tipo}" data-n="${n - 1}" aria-label="${e(t('extra.menos', { nombre }))}">−</button><output>${n}</output><button type="button" data-ed="extra" data-x="${x.tipo}" data-n="${n + 1}" ${n >= max ? 'disabled' : ''} aria-label="${e(t('extra.mas', { nombre }))}">+</button></span>`
        : `<button type="button" class="${n ? 'ed-quita' : 'ed-pon'}" data-ed="extra" data-x="${x.tipo}" data-n="${n ? 0 : 1}" aria-label="${e((n ? t('ped.quitar') : t('ed.poner')) + ': ' + nombre)}">${e(n ? t('ped.quitar') : t('ed.poner'))}</button>`;
      return `<div class="ed-acc${n ? ' puesto' : ''}"><div class="ed-acc-f"><p><strong>${e(nombre)}</strong>
          <span>+${e(C.money(x.pvp * Math.max(1, n)))}${n ? ` · <em>${e(t('ed.en_pedido'))}</em>` : v3d[E.prod.id] && !enVisor(x.tipo) ? ` · ${e(t('ed.sin_3d'))}` : ''}</span></p>${mando}</div>
        ${n && f.ayuda ? `<p class="ed-nota">${e(t(f.ayuda))}</p>` : ''}
        ${n && x.tipo === 'badge' && op ? `<label class="ed-op">${e(t('extra.op_color'))} <select class="select" data-op="badge">${f.opciones.map(o => `<option value="${e(o.id)}"${o.id === op.id ? ' selected' : ''}>${e(t(o.etiqueta))}</option>`).join('')}</select></label>` : ''}
        ${n && f.nota_obligatoria ? `<label class="ed-op ed-op-nota" for="ed-nota">${e(t('ed.badge'))}</label><textarea id="ed-nota" rows="2" maxlength="${E.S.cfg.nota_max}">${e(E.it.nota)}</textarea>` : ''}
      </div>`;
    }).join('')}
  </section>`;
}

const desglose = () => `<p class="ed-total"><strong>${e(C.money(E.prod.pvp + suma()))}</strong> <span>${e(suma() ? t('ed.desglose', { a: C.money(E.prod.pvp), b: C.money(suma()) }) : C.otraMoneda(E.prod.pvp, C.loadCart().pais) || t('vit.total_sin_envio'))}</span></p>`;

function pie() {
  const txt = extras().length ? t('ed.revisar') : t(E.uid ? 'ed.guardar' : 'cat.anadir');
  return `<footer class="ed-pie">${desglose()}<button type="button" class="btn ed-ok" data-ed="ok">${e(txt)}</button></footer>`;
}

/** Antes de guardar con accesorios: qué lleva, cuánto suma cada cosa y la salida sin ellos. */
function revision() {
  const cols = E.prod.partes.map(pt => `<i style="background:${e(tono(elegido(pt)))}"></i>${e(C.colorName(elegido(pt)))}`).join(' ');
  return `<div class="ed-cuerpo ed-rev"><h3 id="ed-rev-t" tabindex="-1">${e(t('ed.revisa_t'))}</h3>
      <div class="ed-lin"><p><strong>${e(E.prod.nombre)}</strong><span class="ed-cols">${cols || e(t('cat.colores_serie'))}</span></p><b>${e(C.money(E.prod.pvp))}</b></div>
      ${extras().map(x => `<div class="ed-lin"><p><strong>${e(t(def(x.tipo).etiqueta))}${x.cantidad > 1 ? ' × ' + x.cantidad : ''}</strong></p><b>+${e(C.money(x.importe))}</b><button type="button" class="ed-quita" data-ed="extra" data-x="${x.tipo}" data-n="0" aria-label="${e(t('ped.quitar') + ': ' + t(def(x.tipo).etiqueta))}">${e(t('ped.quitar'))}</button></div>`).join('')}
      <button type="button" class="ed-volver" data-ed="volver">${e(t('ed.seguir'))}</button></div>
    <footer class="ed-pie ed-pie-rev"><button type="button" class="btn ed-ok" data-ed="confirmar">${e(t('ed.con', { precio: C.money(E.prod.pvp + suma()) }))}</button>
      <button type="button" class="btn ed-solo" data-ed="solo">${e(t('ed.sin', { precio: C.money(E.prod.pvp) }))}</button></footer>`;
}

/* ---------- Acciones ---------- */
function ponExtra(tipo, n) {
  n = Math.min(Math.max(n, 0), def(tipo).max || 0);
  if (n) E.it.extras[tipo] = n; else { delete E.it.extras[tipo]; delete E.it.extras_op[tipo]; }
  enviar3d(escena(), { tipo: 'visor-extra', extra: tipo, on: n > 0 });
  C.ev('extra', { pid: E.prod.id, tipo, n, donde: 'editor' });
}

function clic(ev) {
  const b = ev.target.closest('button[data-ed]');
  if (!b || !E) return;
  const a = b.dataset.ed, foco = sel => { const x = d.querySelector(sel); if (x) x.focus({ preventScroll: true }); };
  if (a === 'salir') return salir();
  if (a === 'vista') { E.vista = b.dataset.v; pintar(); d.querySelector('.ed-cuerpo').scrollTop = 0; foco(`[data-v="${E.vista}"]`); }
  else if (a === 'parte') { E.parte = Number(b.dataset.i); pintar(); const pt = E.prod.partes[E.parte]; enviar3d(escena(), { tipo: 'visor-color', grupo: pt.grupo, color: elegido(pt).id }); foco(`[data-i="${E.parte}"]`); }   // la pieza parpadea: se ve cuál es
  else if (a === 'color') {
    const pt = E.prod.partes[E.parte], c = coloresDe(pt).find(x => x.id === b.dataset.c);
    if (!c) return;
    E.it.colores[pt.grupo] = c.id;
    (E.it.snap = E.it.snap || {})[pt.grupo] = { hex: c.hex, nombres: c.nombres };
    enviar3d(escena(), { tipo: 'visor-color', grupo: pt.grupo, color: c.id });
    C.ev('color', { pid: E.prod.id, grupo: pt.grupo, color: c.id, donde: 'editor' });
    pintar(); foco(`[data-c="${CSS.escape(c.id)}"]`);
  } else if (a === 'extra') {
    ponExtra(b.dataset.x, Number(b.dataset.n));
    if (E.revisa && !extras().length) E.revisa = false;
    pintar(); foco(`[data-ed="extra"][data-x="${b.dataset.x}"]`);
  } else if (a === 'ok') {
    if (!notaBien()) return;
    if (!extras().length) return confirmar();
    E.revisa = true; pintar(); d.querySelector('.ed-cuerpo').scrollTop = 0; foco('#ed-rev-t'); C.ev('seccion', { id: 'editor-revisa', pid: E.prod.id });
  } else if (a === 'volver') { E.revisa = false; E.vista = 'accesorios'; pintar(); foco('[data-v="accesorios"]'); }
  else if (a === 'solo') { Object.keys(E.it.extras).forEach(x => ponExtra(x, 0)); confirmar(); }
  else if (a === 'confirmar') confirmar();
}

function cambio(ev) { if (E && ev.target.dataset.op) E.it.extras_op[ev.target.dataset.op] = ev.target.value; }

/** El badge personalizado no se puede fabricar sin saber cuál es. */
function notaBien() {
  if (!extras().some(x => def(x.tipo).nota_obligatoria) || E.it.nota.trim()) return true;
  E.vista = 'accesorios'; pintar();
  const ta = d.querySelector('#ed-nota');
  if (ta) { ta.setAttribute('aria-invalid', 'true'); ta.scrollIntoView({ block: 'center' }); ta.focus(); }
  aviso(t('ed.badge_falta'));
  return false;
}

/** El aviso general queda debajo de la ventana: se enseña dentro. */
function aviso(txt) {
  let p = d.querySelector('.ed-toast'); if (p) p.remove();
  p = document.createElement('p'); p.className = 'ed-toast'; p.setAttribute('role', 'alert'); p.textContent = txt;
  d.appendChild(p); setTimeout(() => p.remove(), 3500);
}

async function confirmar() {
  if (E.listo) return;
  E.listo = true;
  const { it, prod, hecho } = E;
  await hacerFoto(it);
  if (!E) return;
  const cart = C.loadCart();
  extras().forEach(x => { if (x.opcion) it.extras_op[x.tipo] = x.opcion.id; });
  const i = E.uid ? cart.items.findIndex(z => z.uid === E.uid) : -1;
  if (i >= 0) cart.items[i] = it; else cart.items.push(it);
  C.saveCart(cart);
  delete coloresVistos[prod.id];
  if (i < 0) { C.ev('carrito', { pid: prod.id, pvp: prod.pvp, n: cart.items.length, extras: Object.keys(it.extras).join(','), donde: 'editor' }); C.toast(t('cat.anadido', { nombre: prod.nombre })); }
  else C.toast(t('ed.guardado'));
  cerrar(() => hecho && hecho(it.uid));
}

/** Salir sin confirmar: el pedido se queda como estaba y se dice. */
function salir() { cerrar(); }

/* ---------- Foto de la réplica elegida (solo en esta sesión del navegador) ---------- */
const firma = it => JSON.stringify([it.pid, it.colores, Object.keys(it.extras || {}).sort()]);
/** Imagen 3D guardada de una unidad, si sigue siendo la de sus colores y accesorios. */
export function fotoDe(it) {
  try { const f = JSON.parse(sessionStorage.getItem('sr_foto_' + it.uid)); return f && f.firma === firma(it) ? f.url : ''; } catch (err) { return ''; }
}
function hacerFoto(it) {
  if (!escena().classList.contains('listo')) return Promise.resolve();
  return new Promise(ok => {
    const fin1 = () => { window.removeEventListener('message', oye); clearTimeout(tope); ok(); };
    const oye = ev => {
      if (ev.origin !== location.origin || !ev.data || ev.data.tipo !== 'visor-foto') return;
      if (/^data:image\//.test(ev.data.url)) try { sessionStorage.setItem('sr_foto_' + it.uid, JSON.stringify({ firma: firma(it), url: ev.data.url })); } catch (err) { /* sin sitio: queda la foto del catálogo */ }
      fin1();
    };
    const tope = setTimeout(fin1, 1200);
    window.addEventListener('message', oye);
    enviar3d(escena(), { tipo: 'visor-foto' });
  });
}

let despues = null;
function cerrar(f) { despues = f || null; if (history.state && history.state.editor) history.back(); else fin(); }
function fin() {
  const o = E.origen, f = despues; despues = null;
  if (!E.listo && huella() !== E.antes) {
    if (!E.uid) coloresVistos[E.prod.id] = { ...E.it.colores };
    C.toast(t(E.uid ? 'ed.igual' : 'ed.nada'));
  }
  cerrar3d(escena());
  E = null;
  if (d.open) d.close();
  d.innerHTML = '';
  document.documentElement.classList.remove('con-editor');
  document.dispatchEvent(new CustomEvent('sr:editor'));
  if (f) f(); else if (o && o.isConnected) o.focus({ preventScroll: true });
}
