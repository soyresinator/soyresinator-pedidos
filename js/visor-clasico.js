// Soy Resinator · visor 3D dentro de la web clásica (ficha del catálogo y unidad del pedido).
// La foto va primero: el 3D solo se carga al pedirlo, encima de la foto, y si falla vuelve la foto.
// Mismo visor que la página de la réplica: visor3d/visor.html en modo escena, hablando por postMessage.
import * as C from './core.js?v=20261129';

let lista = null;
/** visor3d/visores.json (una vez). Sin fichero o sin WebGL: {} y no se ofrece el 3D. */
export function visores() {
  if (!lista) lista = puede3d() ? fetch('visor3d/visores.json?v=20270115').then(r => r.json()).catch(() => ({})) : Promise.resolve({});
  return lista;
}
function puede3d() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

const vivos = new Map();   // caja → { marco, listo, cola, espera, pid, donde, inicial }
const limpiar = () => vivos.forEach((v, caja) => { if (!caja.isConnected) { clearTimeout(v.espera); vivos.delete(caja); } });

export const tiene3d = caja => vivos.has(caja);

/** Manda un mensaje al visor de esa caja (si aún carga, se guarda; al estar listo se manda el estado entero). */
export function enviar3d(caja, m) {
  const v = vivos.get(caja);
  if (!v) return;
  if (v.listo) v.marco.contentWindow.postMessage(m, location.origin);
}

/** Abre el 3D sobre la foto de `caja`. `inicial()` devuelve { colores: {grupo: id}, extras: {tipo: bool} } en ese momento. */
export function abrir3d(caja, prod, inicial, donde) {
  limpiar();
  if (vivos.has(caja)) return;
  const marco = document.createElement('iframe');
  marco.className = 'v3d-marco';
  marco.title = C.t('vit.visor_titulo', { nombre: prod.nombre });
  marco.src = `visor3d/visor.html?p=${encodeURIComponent(prod.id)}&escena=1&v=20270115`;
  const capa = document.createElement('div');
  capa.className = 'v3d-capa';
  capa.innerHTML = `
    <div class="v3d-carga" role="status"><span>${C.esc(C.t('v3d.cargando'))}</span><div class="v3d-barra"><i></i></div></div>
    <p class="v3d-nota" hidden>${C.esc(C.t('forja.render3d'))}</p>
    <p class="v3d-pista" hidden>${C.esc(C.t('v3d.pista'))}</p>
    <div class="v3d-zoom" hidden>
      <button type="button" class="v3d-btn v3d-mas" aria-label="${C.esc(C.t('v3d.acercar'))}">+</button>
      <button type="button" class="v3d-btn v3d-menos" aria-label="${C.esc(C.t('v3d.alejar'))}">−</button>
    </div>
    <button type="button" class="v3d-btn v3d-reset" hidden>${C.esc(C.t('forja.vista_inicial'))}</button>
    <button type="button" class="v3d-btn v3d-foto">${C.esc(C.t('v3d.foto'))}</button>`;
  caja.append(marco, capa);
  caja.classList.add('en-3d', 'cargando');
  const v = { marco, capa, listo: false, pid: prod.id, donde, inicial,
    espera: setTimeout(() => fallo(caja), 20000) };   // si no llega a estar listo, vuelve la foto
  vivos.set(caja, v);
  capa.querySelector('.v3d-foto').addEventListener('click', () => { cerrar3d(caja); caja.querySelector('.ver-3d')?.focus(); });
  const zoom = f => { enviar3d(caja, { tipo: 'visor-zoom', f }); capa.querySelector('.v3d-reset').hidden = false; capa.querySelector('.v3d-pista').hidden = true; if (!v.zoom) { v.zoom = true; C.ev('visor3d', { pid: v.pid, a: 'zoom', donde }); } };
  capa.querySelector('.v3d-mas').addEventListener('click', () => zoom(0.6));
  capa.querySelector('.v3d-menos').addEventListener('click', () => zoom(1 / 0.6));
  capa.querySelector('.v3d-reset').addEventListener('click', () => { enviar3d(caja, { tipo: 'visor-reset' }); C.ev('visor3d', { pid: v.pid, a: 'reset', donde }); });
}

/** Quita el visor y deja la foto. */
export function cerrar3d(caja) {
  const v = vivos.get(caja);
  if (!v) return;
  clearTimeout(v.espera);
  v.marco.remove(); v.capa.remove();
  caja.classList.remove('en-3d', 'cargando', 'listo');
  vivos.delete(caja);
}

/** El modelo no cargó o el móvil no puede con él: queda la foto y no se vuelve a ofrecer en esa caja. */
function fallo(caja) {
  const v = vivos.get(caja);
  if (!v) return;
  C.ev('visor3d', { pid: v.pid, a: 'fallo', donde: v.donde });
  cerrar3d(caja);
  const b = caja.querySelector('.ver-3d');
  if (b) b.hidden = true;
}

window.addEventListener('message', ev => {
  if (ev.origin !== location.origin || !ev.data) return;
  let caja = null, v = null;
  vivos.forEach((x, c) => { if (x.marco.contentWindow === ev.source) { caja = c; v = x; } });
  if (!v) return;
  if (ev.data.tipo === 'visor-error') { fallo(caja); return; }
  if (ev.data.tipo === 'visor-progreso') {   // la barra pasa de «en marcha» a medir la descarga real
    const b = v.capa.querySelector('.v3d-barra');
    b.classList.add('medida'); b.firstElementChild.style.width = Math.round(Math.min(1, Number(ev.data.f) || 0) * 100) + '%';
    return;
  }
  if (ev.data.tipo === 'visor-zoom') {
    v.capa.querySelector('.v3d-pista').hidden = true; v.capa.querySelector('.v3d-reset').hidden = false;
    if (!v.zoom) { v.zoom = true; C.ev('visor3d', { pid: v.pid, a: 'zoom', donde: v.donde }); }
    return;
  }
  if (ev.data.tipo === 'visor-giro') {
    C.ev('visor3d', { pid: v.pid, a: 'girar', donde: v.donde });
    v.capa.querySelector('.v3d-pista').hidden = true;
    v.capa.querySelector('.v3d-reset').hidden = false;
    return;
  }
  if (ev.data.tipo !== 'visor-listo') return;
  clearTimeout(v.espera);
  v.listo = true;
  caja.classList.remove('cargando'); caja.classList.add('listo');
  v.capa.querySelector('.v3d-nota').hidden = false; v.capa.querySelector('.v3d-zoom').hidden = false;
  const pista = v.capa.querySelector('.v3d-pista');
  pista.hidden = false;
  setTimeout(() => { pista.hidden = true; }, 6000);
  C.ev('visor3d', { pid: v.pid, a: 'abrir', donde: v.donde });
  const e = v.inicial() || {};
  Object.entries(e.colores || {}).forEach(([grupo, color]) => enviar3d(caja, { tipo: 'visor-color', grupo, color }));
  Object.entries(e.extras || {}).forEach(([extra, on]) => { if (on) enviar3d(caja, { tipo: 'visor-extra', extra, on: true }); });
});
