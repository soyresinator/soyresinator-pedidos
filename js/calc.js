// Soy Resinator · cálculos del pedido.
// El Apps Script repite exactamente estas reglas en el servidor: si cambias algo aquí, cámbialo también en Code.gs.

/**
 * Extras elegidos de una unidad, como lista: [{ tipo, id_replica, cantidad, pvp, importe, horas, bandejas }].
 * `it.extras` es { tipo: cantidad }. Lo que no está en el catálogo del producto o es 0 no cuenta.
 */
/** Opción de un extra: { id, etiqueta, filamento? } o null si el extra no tiene opciones. */
export function opcionExtra(def, ex, pedida) {
  const ops = (def && def.opciones) || [];
  if (!ops.length) return null;
  return ops.find(o => o.id === pedida) || ops.find(o => o.id === ex.opcion_defecto) || ops[0];
}

export function extrasDe(it, prod, cat) {
  const elegidos = (it && it.extras) || {};
  const out = [];
  for (const ex of prod.extras || []) {
    const def = (cat.extras_def || {})[ex.tipo] || {};
    const n = Math.min(Math.max(Math.floor(Number(elegidos[ex.tipo]) || 0), 0), def.max || 0);
    if (!n) continue;
    // Las balas se imprimen en bandejas de `por_bandeja`: `horas` es por bandeja.
    const bandejas = def.por_bandeja ? Math.ceil(n / def.por_bandeja) : n;
    const e = { tipo: ex.tipo, id_replica: ex.id_replica, cantidad: n, pvp: ex.pvp, importe: n * ex.pvp,
      horas: bandejas * ex.horas, bandejas };
    // Extras con opciones (versión del soporte, color del badge): la elegida si es válida; si no, la de serie.
    const op = opcionExtra(def, ex, ((it && it.extras_op) || {})[ex.tipo]);
    if (op) e.opcion = op;
    out.push(e);
  }
  return out;
}

/**
 * Cajas de envío. Cada réplica ocupa `volumen`; se llenan cajas de hasta volumen_caja_5kg,
 * de la más grande a la más pequeña (primera caja donde quepa).
 * Una caja con un solo artículo paga precio_1; con más, precio_4kg si su volumen no pasa de
 * volumen_caja_4kg y precio_5kg si pasa. Los extras no suman volumen.
 * Devuelve [{ tipo: '1' | '4kg' | '5kg', volumen, n }].
 */
export function cajasEnvio(items, cat, ship) {
  const max5 = ship.volumen_caja_5kg;
  const vols = [];
  for (const it of items) {
    const p = cat.productos.find(x => x.id === it.pid);
    if (p) vols.push(Number(p.volumen) || 0);
  }
  vols.sort((a, b) => b - a);
  const cajas = [];
  for (const v of vols) {
    const c = cajas.find(x => x.volumen + v <= max5 + 1e-9);
    if (c) { c.volumen += v; c.n++; } else cajas.push({ volumen: v, n: 1 });
  }
  return cajas.map(c => ({ ...c, tipo: c.n === 1 ? '1' : (c.volumen <= ship.volumen_caja_4kg + 1e-9 ? '4kg' : '5kg') }));
}

/**
 * País con el servicio de envío elegido. Si el país tiene `alternativa` (hoy solo EE. UU.: Premium)
 * y el cliente la eligió (envio === alternativa.id), devuelve el país con su servicio y precios.
 */
export function conEnvio(pais, envio) {
  if (!pais || !pais.alternativa || envio !== pais.alternativa.id) return pais;
  const { id, ...precios } = pais.alternativa;
  return { ...pais, ...precios, envioElegido: id };
}

export function precioCaja(caja, pais) {
  if (caja.tipo === '2kg') return pais.precio_2kg;
  return caja.tipo === '1' ? pais.precio_1 : (caja.tipo === '4kg' ? pais.precio_4kg : pais.precio_5kg);
}

/**
 * Caja pequeña (hasta 2 kg): solo si TODO el pedido son artículos con `caja_2kg` en el catálogo
 * (la parte de una caja de 2 kg que ocupa cada uno: lanza y Las Pistol 1; asa, culata y tambor 0,33)
 * y el país tiene `precio_2kg`. Se llenan cajas hasta 1 y se paga precio_2kg por caja.
 * Devuelve la lista de cajas pequeñas o null si no se puede.
 */
export function cajasPequenas(items, cat, pais) {
  if (!pais || !(pais.precio_2kg > 0) || !items.length) return null;
  const partes = [];
  for (const it of items) {
    const p = cat.productos.find(x => x.id === it.pid);
    const f = p ? Number(p.caja_2kg) || 0 : 0;
    if (!(f > 0)) return null;
    partes.push(f);
  }
  partes.sort((a, b) => b - a);
  const cajas = [];
  for (const f of partes) {
    const c = cajas.find(x => x.volumen + f <= 1 + 1e-9);
    if (c) { c.volumen += f; c.n++; } else cajas.push({ volumen: f, n: 1 });
  }
  return cajas.map(c => ({ ...c, tipo: '2kg' }));
}

/** Totales del pedido. `pais` es la fila de shipping.json o null si aún no se ha elegido. */
export function totales(items, cat, pais, ship) {
  let subtotal = 0;
  let extras = 0;
  let horas = 0;
  for (const it of items) {
    const p = cat.productos.find(x => x.id === it.pid);
    if (!p) continue;
    subtotal += p.pvp;
    horas += p.horas;
    for (const e of extrasDe(it, p, cat)) { extras += e.importe; horas += e.horas; }
  }
  const montajeUds = pais && pais.montaje ? items.filter(i => i.montaje).length : 0;
  const montaje = montajeUds * cat.montaje_pvp;
  let lista = cajasEnvio(items, cat, ship);
  // Países sin tarifa (envio_a_consultar): no damos precio y el total va sin envío.
  const consultar = !!(pais && pais.envio_a_consultar);
  let envio = pais && !consultar ? lista.reduce((s, c) => s + precioCaja(c, pais), 0) : null;
  let servicio = pais ? pais.servicio : '';
  // Caja pequeña (hasta 2 kg) si sale más barata; puede ir por otro servicio (en Europa, Paq Light).
  const peq = pais && !consultar ? cajasPequenas(items, cat, pais) : null;
  if (peq && peq.length * pais.precio_2kg < envio) {
    lista = peq; envio = peq.length * pais.precio_2kg; servicio = pais.servicio_2kg || pais.servicio;
  }
  const total = subtotal + extras + montaje + (envio || 0);
  return { subtotal, extras, montajeUds, montaje, cajas: lista.length, listaCajas: lista, envio, consultar, total, horas, servicio };
}

/**
 * Días hasta el envío, contados desde el pago:
 * máx(cfg.plazo.dias_minimo (14), ⌈(HORAS_COLA + horas del pedido × 1,08) / HORAS_DIA⌉ + DIAS_PREPARACION).
 * Devuelve null si no hay datos de la cola (entonces se muestra "unas 2 semanas").
 */
export function plazoDias(horasPedido, remote, cfg) {
  if (!remote || !remote.ok) return null;
  const p = cfg.plazo;
  if (remote.horas_cola === null || remote.horas_cola === undefined || remote.horas_cola === '') return null;
  const cola = Number(remote.horas_cola);
  if (!Number.isFinite(cola)) return null;
  const hd = Number(remote.horas_dia) > 0 ? Number(remote.horas_dia) : p.horas_dia_defecto;
  const prepN = Number(remote.dias_preparacion);
  const prep = Number.isFinite(prepN) ? prepN : p.dias_preparacion_defecto;
  return Math.max(p.dias_minimo, Math.ceil((cola + horasPedido * p.factor_horas) / hd) + prep);
}

/**
 * Días de transporte orientativos [mín, máx] a un país, de cfg.transito (data/config.json; medidos en envíos reales).
 * Un país con dos servicios (EE. UU.) guarda un rango por servicio: { standard: [a, b], premium: [a, b] }.
 * Devuelve null si no hay dato: entonces no se dice nada del transporte (no se inventa un rango).
 */
export function transitoDias(pais, cfg, envio) {
  const d = pais && cfg && cfg.transito ? cfg.transito[pais.code] : null;
  const r = Array.isArray(d) ? d : (d ? d[envio || 'standard'] : null);
  return Array.isArray(r) && r.length === 2 && r[0] > 0 && r[1] >= r[0] ? r : null;
}

/**
 * Frase del transporte ("Usually 7 to 13 days in transit.") o '' si no hay dato. `t` es la función de textos (C.t).
 * Con `envio` (servicio ya elegido en el pedido), el rango de ese servicio. Sin él (fichas: el precio que se ve es
 * el del servicio de serie), el rango del servicio de serie y, entre paréntesis, el de la alternativa si la hay.
 */
export function transitoTexto(pais, cfg, t, envio) {
  const r = transitoDias(pais, cfg, envio);
  if (!r) return '';
  const alt = !envio && pais.alternativa ? transitoDias(pais, cfg, pais.alternativa.id) : null;
  return alt
    ? t('plazo.transito_alt', { min: r[0], max: r[1], min2: alt[0], max2: alt[1], servicio: pais.alternativa.servicio })
    : t('plazo.transito', { min: r[0], max: r[1] });
}
