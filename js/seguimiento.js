// Soy Resinator · "Mi pedido" (pedido.html)
// El ID puede venir en la URL (?id=SR-XXXXXX). El email nunca: se escribe y se envía por POST.
// Enlace directo del correo y de la confirmación: ?id=SR-XXXXXX&k=<clave firmada por el servidor>. Con la clave
// el área privada se abre sin escribir el email; la clave se quita de la barra de direcciones nada más leerla.
import * as C from './core.js?v=20261129';

const $ = id => document.getElementById(id);
const RE_ID = /^SR-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASOS = ['recibido', 'pendiente_pago', 'en_produccion', 'listo', 'enviado', 'entregado'];

let cfg = null;
let ultimo = null; // última respuesta, para repintar al cambiar de idioma
let consultando = false;
let clave = null;  // { id, k } del enlace directo
const RE_CLAVE = /^[0-9a-f]{24}$/;

async function main() {
  const [c] = await Promise.all([C.loadJSON('data/config.json'), C.initI18n()]);
  cfg = c;
  C.applyI18n();
  C.setupChrome(cfg);

  const qs = new URLSearchParams(location.search);
  const id = (qs.get('id') || '').trim().toUpperCase();
  const k = (qs.get('k') || '').trim().toLowerCase();
  if (RE_ID.test(id)) $('s-id').value = id;
  if (RE_ID.test(id) && RE_CLAVE.test(k)) {
    clave = { id, k };
    history.replaceState(null, '', location.pathname + '?id=' + encodeURIComponent(id) + location.hash);
  }

  $('seg-form').addEventListener('submit', consultar);
  ['s-id', 's-email'].forEach(x => $(x).addEventListener('input', () => setErr(x, '')));
  document.addEventListener('sr:lang', () => { if (ultimo) pintar(ultimo); if (cajaPago) caja(cajaPago); });
  $('seg-pago-btn').addEventListener('click', () => { if (accionPago) accionPago(); });

  if (await vueltaDePago(qs, id)) return;
  if (clave) consultar();
  else ($('s-id').value ? $('s-email') : $('s-id')).focus();
}

/* =================== Pago con tarjeta (Stripe) =================== */
// Stripe devuelve aquí: ?id=SR-…&kp=<llave de pago>&pago=cs_… (pagado) o &pago=cancelado. La llave la firmó el servidor.
let cajaPago = null;    // lo que enseña la caja, para repintar al cambiar de idioma
let accionPago = null;  // qué hace su botón
let emailConsulta = ''; // el email con el que se consultó (para pagar el 50 % restante)
const RE_SESION = /^cs_(test|live)_[A-Za-z0-9]+$/;
const RE_STRIPE = /^https:\/\/checkout\.stripe\.com\//;

async function post(body, ms = 30000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(cfg.api_url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl.signal });
    return await r.json();
  } catch (e) { return { ok: false, error: 'envio_fallido' }; } finally { clearTimeout(timer); }
}

/** Pinta la caja de pago. c = { sello, titulo, txt, vars, boton, alt, ok } (claves de i18n). */
function caja(c) {
  cajaPago = c;
  const box = $('seg-pago');
  $('seg-pago-sello').textContent = c.sello ? C.t(c.sello) : '';
  $('seg-pago-titulo').textContent = C.t(c.titulo, c.vars || {});
  $('seg-pago-txt').textContent = c.txt ? C.t(c.txt, c.vars || {}) : '';
  $('seg-pago-txt').hidden = !c.txt;
  const btn = $('seg-pago-btn');
  btn.hidden = !c.boton;
  if (c.boton) { btn.textContent = C.t(c.boton, c.vars || {}); btn.disabled = false; }
  $('seg-pago-alt').hidden = !c.alt;
  box.classList.toggle('notice-forge', !!c.ok);
  box.hidden = false;
}

/** Abre Stripe otra vez: reintento de un pedido sin pagar ({id,k}) o el 50 % restante ({id,email} o {id,acceso}). */
async function irAPagar(datos, btn) {
  const texto = btn.textContent;
  btn.disabled = true;
  btn.textContent = C.t('pago.yendo');
  let r = await post({ accion: 'pago', ...datos }, 20000);
  // El servidor de pago a veces tarda en contestar: un segundo intento solo, antes de enseñar el error.
  if (r && r.ok === false && (r.error === 'envio_fallido' || r.error === 'servidor')) r = await post({ accion: 'pago', ...datos });
  if (r && r.ok === true && typeof r.pago_url === 'string' && RE_STRIPE.test(r.pago_url)) {
    C.ev('pago_stripe_abrir', { parte: datos.k ? 'reintento' : 'resto' });
    location.href = r.pago_url;
    return;
  }
  btn.disabled = false;
  btn.textContent = texto;
  if (r && r.error === 'ya_pagado') { caja({ sello: 'pago.sello_ok', titulo: 'pago.ya_pagado', ok: true }); return; }
  caja({ ...(cajaPago || { sello: 'pago.sello_pendiente', titulo: 'pago.cancelado_titulo' }), txt: 'err.pago_no_disponible', alt: !!datos.k });
  $('seg-pago').focus();
}

/** true si la página se abrió al volver de Stripe (y ya se ha ocupado de todo). */
async function vueltaDePago(qs, id) {
  const pago = qs.get('pago') || '', kp = (qs.get('kp') || '').trim().toLowerCase();
  if (!pago || !RE_ID.test(id) || !RE_CLAVE.test(kp) || !cfg.api_url) return false;
  // Quitamos la llave de la barra de direcciones (se queda solo el ID), para que no se comparta sin querer.
  history.replaceState(null, '', location.pathname + '?id=' + encodeURIComponent(id));
  accionPago = () => irAPagar({ id, k: kp }, $('seg-pago-btn'));

  if (pago === 'cancelado') {
    C.ev('pago_stripe', { r: 'cancelado' });
    caja({ sello: 'pago.sello_pendiente', titulo: 'pago.cancelado_titulo', txt: 'pago.cancelado_txt', vars: { id }, boton: 'pago.reintentar', alt: true });
    return true;
  }
  if (!RE_SESION.test(pago)) return false;
  caja({ sello: 'pago.sello_pendiente', titulo: 'pago.comprobando', vars: { id } });
  // Stripe a veces tarda unos segundos en dar la sesión por pagada: dos intentos más.
  let r = null;
  for (let i = 0; i < 3; i++) {
    r = await post({ accion: 'pago_ok', id, k: kp, sesion: pago });
    if (r && r.ok === true && r.pagado) break;
    if (r && r.ok === false && r.error !== 'envio_fallido') break;
    await new Promise(res => setTimeout(res, 2500));
  }
  if (r && r.ok === true && r.pagado) {
    C.ev('pago_stripe', { r: 'ok', pago: String(r.pago || '') });
    // Ya está en la forja: vaciamos el carrito (se guardan país, modo y método para la próxima vez).
    const cart = C.loadCart();
    if (cart.items.length) { cart.items = []; C.saveCart(cart); }
    caja({ sello: 'pago.sello_ok', titulo: r.pago !== 'parcial' && r.parte === 'segunda' ? 'pago.recibido_titulo_resto' : 'pago.recibido_titulo', txt: r.pago === 'parcial' ? 'pago.recibido_mitad' : (r.parte === 'segunda' ? 'pago.recibido_resto' : 'pago.recibido_txt'), vars: { id }, ok: true });
    // Con la clave del área privada que da el servidor enseñamos el pedido sin pedir el email.
    if (typeof r.acceso === 'string' && RE_CLAVE.test(r.acceso)) { clave = { id, k: r.acceso }; await consultar(); }
    $('seg-pago').focus();
    return true;
  }
  // No consta como pagado (aún): se lo decimos sin alarmar; la tarea de cada hora lo recoge si al final entra.
  C.ev('pago_stripe', { r: 'sin_confirmar' });
  caja({ sello: 'pago.sello_pendiente', titulo: 'pago.sin_confirmar_titulo', txt: 'pago.sin_confirmar_txt', vars: { id }, boton: 'pago.reintentar' });
  return true;
}

function setErr(id, key) {
  $(`e-${id}`).textContent = key ? C.t(key) : '';
  if (key) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid');
}

function error(key) {
  $('seg-resultado').hidden = true;
  $('seg-error-txt').textContent = C.t(key);
  $('seg-error').hidden = false;
}

async function consultar(e) {
  if (e) e.preventDefault();
  if (consultando) return;
  $('seg-error').hidden = true;

  const id = $('s-id').value.trim().toUpperCase();
  const email = $('s-email').value.trim();
  $('s-id').value = id;
  // Con la clave del enlace directo no hace falta el email (mientras no cambien el ID).
  const conClave = !email && clave && clave.id === id;
  let mal = false;
  if (!RE_ID.test(id)) { setErr('s-id', 'seg.id_invalido'); mal = true; }
  if (!conClave && !RE_EMAIL.test(email)) { setErr('s-email', 'err.email'); mal = true; }
  if (mal) return;
  if (!cfg.api_url) { error('seg.sin_api'); return; }

  consultando = true;
  const btn = $('s-btn');
  btn.disabled = true;
  btn.textContent = C.t('seg.consultando');
  let res = null;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(cfg.api_url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(conClave ? { accion: 'estado', id, k: clave.k } : { accion: 'estado', id, email }),
        signal: ctl.signal
      });
      res = await r.json();
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    res = { ok: false, error: 'envio_fallido' };
  } finally {
    consultando = false;
    btn.disabled = false;
    btn.textContent = C.t('seg.consultar');
  }

  if (res && res.ok === true) {
    emailConsulta = conClave ? '' : email;
    ultimo = res;
    pintar(res);
    $('r-estado').focus();
  } else if (res && res.error === 'no_encontrado') {
    ultimo = null;
    error('err.no_encontrado');
  } else {
    ultimo = null;
    error(res && res.error === 'envio_fallido' ? 'seg.sin_api' : 'err.servidor');
  }
}

function fecha(s, conAnio = true) {
  if (!s) return '';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T12:00:00') : new Date(s);
  if (isNaN(d)) return String(s);
  return d.toLocaleDateString(C.locale(), conAnio ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' });
}

/** true si la fecha (AAAA-MM-DD) es anterior a hoy. */
function fechaPasada(s) {
  const hoy = new Date();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T23:59:59') : new Date(s);
  return !isNaN(d) && d < hoy;
}

function pintar(r) {
  $('seg-error').hidden = true;
  const estado = C.hasKey('estado.' + r.estado) ? r.estado : 'recibido';
  $('r-estado').textContent = C.t('estado.' + estado);
  $('r-id').textContent = r.id;

  const cancelado = estado === 'cancelado';
  $('r-cancelado').hidden = !cancelado;
  $('r-pasos').hidden = cancelado;
  const actual = PASOS.indexOf(estado);
  $('r-pasos').innerHTML = PASOS.map((p, i) => {
    const cls = i < actual ? 'done' : (i === actual ? 'current' : '');
    return `<li class="${cls}"${i === actual ? ' aria-current="step"' : ''}>${C.esc(C.t('estado.' + p))}</li>`;
  }).join('');

  const filas = [];
  const fila = (k, v) => filas.push(`<div><dt>${C.esc(C.t(k))}</dt><dd>${v}</dd></div>`);
  const pago = C.hasKey('pagoest.' + r.pago) ? r.pago : 'pendiente';
  fila('seg.pago', C.esc(C.t('pagoest.' + pago)));

  // Impreso y preparado, pero falta el segundo pago: se lo decimos claro.
  const aviso = !cancelado && estado === 'listo' && pago === 'parcial'
    ? `<p class="notice">${C.esc(C.t('seg.listo_segundo_pago'))}</p>` : '';

  if (!cancelado) {
    if (Number(r.placas_total) > 0) {
      const hechas = Math.min(Number(r.placas_hechas) || 0, Number(r.placas_total));
      fila('seg.placas', `<progress max="${Number(r.placas_total)}" value="${hechas}"></progress>
        <span>${C.esc(C.t('seg.placas_detalle', { hechas, total: Number(r.placas_total) }))}</span>`);
    }
    let f;
    if (pago === 'pendiente') f = C.t('seg.fecha_pendiente');
    else if (r.fecha_envio_estimada && !(fechaPasada(r.fecha_envio_estimada) && !['enviado', 'entregado'].includes(estado))) {
      f = fecha(r.fecha_envio_estimada);
    } else f = C.t('seg.fecha_sin'); // sin fecha, o ya pasada y aún sin salir
    fila('seg.fecha', C.esc(f));
    if (r.servicio) fila('seg.servicio', C.esc(r.servicio));
    if (r.tracking) {
      // Solo enviamos con Correos: el número enlaza a su localizador con el número ya puesto.
      const esCorreos = /correos/i.test(r.servicio || '') || /^[A-Z]{2}\d{9}ES$/i.test(r.tracking);
      const num = `<span class="mono">${C.esc(r.tracking)}</span>`;
      fila('seg.tracking', esCorreos
        ? `<a href="https://www.correos.es/es/es/herramientas/localizador/envios/detalle?tracking-number=${encodeURIComponent(r.tracking)}" target="_blank" rel="noopener">${num}</a>`
        : num);
    }
    // Manuales de montaje: el servidor solo los da cuando el pedido ya ha salido (enlace firmado que caduca).
    const mans = (Array.isArray(r.manuales) ? r.manuales : []).filter(x => x && /^[a-z0-9-]{1,40}$/.test(x.m) && /^\d+$/.test(String(x.e)) && /^[0-9a-f]{32}$/.test(x.k));
    if (mans.length) {
      // Cada manual en su fila: nombre de la réplica a la izquierda y su botón al lado, para que no se confundan.
      fila(mans.length > 1 ? 'seg.manuales' : 'seg.manual', '<ul class="manual-lista">' + mans.map(x => {
        const q = `?id=${encodeURIComponent(r.id)}&m=${encodeURIComponent(x.m)}&e=${x.e}&k=${x.k}`;
        const boton = (pagina, clase, txt) => `<a class="btn ${clase} btn-sm" href="${C.esc(pagina + q)}" target="_blank" rel="noopener" aria-label="${C.esc(C.t(txt) + ' · ' + nombre)}">${C.esc(C.t(txt))}</a>`;
        const nombre = C.hasKey('manual.nombre.' + x.m) ? C.t('manual.nombre.' + x.m) : x.m;
        return `<li><span class="manual-nombre">${C.esc(nombre)}</span>
          <span class="manual-botones">${boton('manual3d.html', 'btn-primary', 'manual.ver3d')}${boton('manual.html', 'btn-ghost', 'manual.fotos')}</span></li>`;
      }).join('') + `</ul><p class="help">${C.esc(C.t('manual.enlace_ayuda'))}</p>`);
    }
  }
  $('r-datos').innerHTML = aviso + filas.join('') +
    (r.actualizado ? `<p class="help">${C.esc(C.t('seg.actualizado', { fecha: fecha(r.actualizado) }))}</p>` : '');
  $('seg-resultado').hidden = false;

  // Botón de pago con tarjeta (el servidor dice si se puede con pago_tarjeta): el 50 % restante,
  // o el primer pago de un pedido que se hizo sin tarjeta y sigue sin cobrar.
  const viejo = $('r-resto');
  if (viejo) viejo.remove();
  const quien = emailConsulta ? { email: emailConsulta } : (clave && clave.id === r.id ? { acceso: clave.k } : null);
  if (!cancelado && (pago === 'parcial' || pago === 'pendiente') && r.pago_tarjeta === true && quien) {
    const b = document.createElement('button');
    b.id = 'r-resto'; b.type = 'button'; b.className = 'btn btn-primary btn-block btn-lg';
    b.textContent = C.t(pago === 'parcial' ? 'pago.pagar_resto' : 'pago.pagar_tarjeta');
    b.addEventListener('click', () => irAPagar({ id: r.id, ...quien }, b));
    $('r-datos').after(b);
  }
}

main();
