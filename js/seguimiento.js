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
  document.addEventListener('sr:lang', () => { if (ultimo) pintar(ultimo); });

  if (clave) consultar();
  else ($('s-id').value ? $('s-email') : $('s-id')).focus();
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
    if (r.tracking) fila('seg.tracking', `<span class="mono">${C.esc(r.tracking)}</span>`);
    // Manuales de montaje: el servidor solo los da cuando el pedido ya ha salido (enlace firmado que caduca).
    const mans = (Array.isArray(r.manuales) ? r.manuales : []).filter(x => x && /^[a-z0-9-]{1,40}$/.test(x.m) && /^\d+$/.test(String(x.e)) && /^[0-9a-f]{32}$/.test(x.k));
    if (mans.length) {
      // Cada manual en su fila: nombre de la réplica a la izquierda y su botón al lado, para que no se confundan.
      fila(mans.length > 1 ? 'seg.manuales' : 'seg.manual', '<ul class="manual-lista">' + mans.map(x => {
        const href = `manual.html?id=${encodeURIComponent(r.id)}&m=${encodeURIComponent(x.m)}&e=${x.e}&k=${x.k}`;
        const nombre = C.hasKey('manual.nombre.' + x.m) ? C.t('manual.nombre.' + x.m) : x.m;
        return `<li><span class="manual-nombre">${C.esc(nombre)}</span>
          <a class="btn btn-ghost btn-sm" href="${C.esc(href)}" target="_blank" rel="noopener" aria-label="${C.esc(C.t('manual.ver') + ' · ' + nombre)}">${C.esc(C.t('manual.ver'))}</a></li>`;
      }).join('') + `</ul><p class="help">${C.esc(C.t('manual.enlace_ayuda'))}</p>`);
    }
  }
  $('r-datos').innerHTML = aviso + filas.join('') +
    (r.actualizado ? `<p class="help">${C.esc(C.t('seg.actualizado', { fecha: fecha(r.actualizado) }))}</p>` : '');
  $('seg-resultado').hidden = false;
}

main();
