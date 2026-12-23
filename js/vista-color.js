// Soy Resinator · vista de color: tiñe la foto real de la réplica con los colores elegidos.
// No genera ninguna imagen nueva: conserva luces, sombras y detalles de la foto y solo cambia el tono de la zona
// de cada parte (data/vista-color.json). Con el color de serie se ve la foto original, sin tocar.
const MAX_ANCHO = 900;
const fotos = new Map();   // pid → Promise<{ w, h, orig, zonas }>

const rgb = hex => { const n = parseInt(String(hex).replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };

function tono(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return [0, 0, mx / 255];
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60; if (h < 0) h += 360;
  return [h, d / mx, mx / 255];
}
const dentro = (h, [a, b]) => (a <= b ? h >= a && h <= b : h >= a || h <= b);

function cargar(pid, reglas) {
  if (!fotos.has(pid)) {
    fotos.set(pid, new Promise((ok, mal) => {
      const im = new Image();
      im.onload = () => {
        const w = Math.min(MAX_ANCHO, im.naturalWidth), h = Math.round(w * im.naturalHeight / im.naturalWidth);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, w, h);
        const orig = x.getImageData(0, 0, w, h), d = orig.data, zonas = {}, usado = new Uint8Array(w * h);
        for (const [grupo, z] of Object.entries(reglas)) {
          const px = [], [x0, y0, x1, y1] = z.caja;
          let suma = 0;
          for (let j = Math.floor(y0 * h); j < y1 * h; j++) for (let i = Math.floor(x0 * w); i < x1 * w; i++) {
            const k = j * w + i, o = k * 4;
            if (usado[k]) continue;
            const [t, s, v] = tono(d[o], d[o + 1], d[o + 2]);
            if (s < z.s || v < z.v || !dentro(t, z.h)) continue;
            usado[k] = 1; px.push(k);
            suma += (d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11);
          }
          zonas[grupo] = { px, media: px.length ? suma / px.length : 1 };
        }
        ok({ w, h, orig, zonas });
      };
      im.onerror = mal;
      im.src = `img/${pid}-1.webp`;
    }));
    fotos.get(pid).catch(() => fotos.delete(pid));
  }
  return fotos.get(pid);
}

/** Pinta en `canvas` la foto con los colores { grupo: hex }. Devuelve true si se ha teñido alguna zona. */
export async function pintarColor(canvas, pid, reglas, colores) {
  const turno = canvas._turno = (canvas._turno || 0) + 1;
  const f = await cargar(pid, reglas);
  if (canvas._turno !== turno) return true;   // llegó otra elección mientras cargaba
  const out = new ImageData(new Uint8ClampedArray(f.orig.data), f.w, f.h), d = out.data;
  let algo = false;
  for (const [grupo, hex] of Object.entries(colores)) {
    const z = f.zonas[grupo];
    if (!z || !z.px.length) continue;
    algo = true;
    const c = rgb(hex);
    for (const k of z.px) {
      const o = k * 4, l = (d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11) / z.media;
      // sombras: multiplica el color; brillos: lo acerca al blanco para no perder el relieve
      const m = Math.min(l, 1.12), brillo = Math.max(0, Math.min(1, (l - 1.12) / 1.6)) * 0.75;
      for (let q = 0; q < 3; q++) { const v = Math.min(255, c[q] * m); d[o + q] = v + (255 - v) * brillo; }
    }
  }
  canvas.width = f.w; canvas.height = f.h;
  canvas.getContext('2d').putImageData(out, 0, 0);
  return algo;
}
