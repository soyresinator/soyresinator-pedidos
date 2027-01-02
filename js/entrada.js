// Soy Resinator · entrada de la forja (portada).
// Puertas de hierro que se abren cuando el modelo ha llegado, y la réplica colgada de cadenas forjándose capa a capa.
// Al cambiar de color, una ola de calor la recorre y se enfría en el color nuevo.
// Todo es opcional: sin WebGL, con ahorro de datos o si algo falla, queda la nave de fondo y el carrusel de fotos de siempre.
import * as C from './core.js?v=20261129';

const V = '20270112';
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FIJOS = {   // piezas que no elige el cliente (los mismos tonos que visor3d/visor.html)
  acero: ['#b8bcc2', .9, .3], pavonado: ['#3a3c40', .8, .4], canon: ['#2a2a2e', .7, .4], laton: ['#d9a441', 1, .25], bronce: ['#8c6a3a', .85, .38],
  hueso: ['#d8ccb0', 0, .7], 'marron-oscuro': ['#4a3324', 0, .6], 'rojo-gema': ['#a01010', .2, .2], metal: ['#898989', .6, .35], tornillo: ['#141414', .6, .45], 'negro-caos': ['#161616', 0, .6]
};

/** S = estado del catálogo; pedir(pid, colores) añade la réplica con esos colores y abre el pedido. */
export async function entrada(S, pedir) {
  const caja = document.getElementById('entrada');
  if (!caja) return;
  const abrir = () => caja.classList.add('abierta');
  const conFotos = () => { caja.classList.add('con-fotos'); caja.classList.remove('con-3d'); abrir(); };
  const ahorro = navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''));
  if (ahorro || !puede3d()) return conFotos();
  const tope = setTimeout(conFotos, 15000);   // red lenta: se abre con las fotos; si el modelo llega después, entra solo
  try {
    const [T, visores, tonos] = await Promise.all([
      import('./lib/forja-three.js?v=' + V),
      fetch('visor3d/visores.json?v=20270115').then(r => r.json()),
      fetch('visor3d/tonos.json').then(r => r.json())
    ]);
    const forja = montar(T, caja, S, visores, tonos);
    const panel = panelReplica(caja, S, forja, pedir);
    // mientras la placa está a la vista, el botón flotante «Ver pedido» no tapa «Personalizar y pedir» (el pedido sigue en la cabecera)
    new IntersectionObserver(es => document.body.classList.toggle('en-placa', es[0].isIntersecting)).observe(document.getElementById('placa'));
    await forja.poner(panel.actual(), f => caja.style.setProperty('--carga', f));
    clearTimeout(tope);
    caja.classList.remove('con-fotos'); caja.classList.add('con-3d');
    abrir();
    forja.forjar();
  } catch (e) { console.error(e); clearTimeout(tope); conFotos(); }
}

function puede3d() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}

/* ---------- Placa con nombre, precio, colores y botón ---------- */
function panelReplica(caja, S, forja, pedir) {
  const lista = (S.cat.portada || []).map(id => S.cat.productos.find(p => p.id === id)).filter(Boolean);
  const placa = document.getElementById('placa');
  const eleccion = {};   // pid → { grupo: color }
  let i = 0, parte = 0;
  const coloresDe = pt => C.coloresParaParte(pt, S.remote, S.serie, S.cfg.stock_minimo_g);
  const elegidos = p => (eleccion[p.id] = eleccion[p.id] || Object.fromEntries(p.partes.map(pt => [pt.grupo, pt.de_serie])));

  function pintar() {
    const p = lista[i], el = elegidos(p);
    parte = Math.min(parte, Math.max(0, p.partes.length - 1));
    const pt = p.partes[parte], alt = C.otraMoneda(p.pvp, C.loadCart().pais);
    const cs = pt ? coloresDe(pt) : [];
    const sel = cs.find(c => c.id === el[pt && pt.grupo]) || cs[0];
    placa.innerHTML = `
      <div class="pl-cab">
        <button type="button" class="pl-ir" data-ir="-1" aria-label="${C.esc(C.t('cat.foto_ant'))}">‹</button>
        <div class="pl-nom" aria-live="polite"><h2><a href="${p.id}.html">${C.esc(p.nombre)}</a></h2>
          <p><strong>${C.esc(C.money(p.pvp))}</strong>${alt ? ` <span>${C.esc(alt)}</span>` : ''}</p></div>
        <button type="button" class="pl-ir" data-ir="1" aria-label="${C.esc(C.t('cat.foto_sig'))}">›</button>
      </div>
      <div class="pl-col">${pt ? `
        <div class="pl-partes">${p.partes.map((x, k) => p.partes.length > 1
          ? `<button type="button" data-parte="${k}" aria-pressed="${k === parte}">${C.esc(C.t(x.etiqueta))}</button>`
          : `<span>${C.esc(C.t(x.etiqueta))}</span>`).join('')}<em>${C.esc(C.colorName(sel))}</em></div>
        <div class="pl-sw" role="group" aria-label="${C.esc(C.t(pt.etiqueta))}">${cs.map(c =>
          `<button type="button" data-color="${C.esc(c.id)}" aria-pressed="${c === sel}" aria-label="${C.esc(C.colorName(c))}" title="${C.esc(C.colorName(c))}"><i style="background:${C.esc(forja.tono(c.id, c.hex))}"></i></button>`).join('')}</div>`
        : `<div class="pl-partes"><span>${C.esc(C.t('cat.colores_serie'))}</span></div>`}
      </div>
      <div class="pl-bot"><a class="btn pl-det" href="${p.id}.html" data-det="${p.id}">${C.esc(C.t('portada.detalles'))}</a>
        ${S.abiertos ? `<button type="button" class="btn pl-cta"><svg class="ico-carro" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2.5l2.2 11h10.6l1.9-8H7"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>${C.esc(C.t('cat.anadir'))}</button>` : ''}</div>
      ${S.abiertos ? '' : `<p class="closed-inline">${C.esc(C.t('cerrado.texto'))}</p>`}
      <a class="pl-todas" href="#catalogo">${C.esc(C.t('forja.arsenal'))}</a>
      <p class="render-nota">${C.esc(C.t('forja.render3d'))}</p>`;
  }
  pintar();

  async function ir(d) {
    i = (i + d + lista.length) % lista.length; parte = 0; pintar();
    const p = lista[i];
    C.ev('portada', { pid: p.id, pos: i + 1 });
    caja.classList.add('cambiando');
    try { await forja.poner(p, () => {}); if (lista[i] === p) { Object.entries(elegidos(p)).forEach(([g, c]) => forja.color(g, c, false)); forja.forjar(); } } catch (e) { console.error(e); }
    caja.classList.remove('cambiando');
  }
  placa.addEventListener('click', e => {
    const b = e.target.closest('button'), p = lista[i];
    if (e.target.closest('.pl-det')) C.ev('portada_detalles', { pid: p.id, pos: i + 1 });
    if (!b) return;
    if (b.dataset.ir) { const d = Number(b.dataset.ir); ir(d).then(() => 0); placa.querySelector(`[data-ir="${d}"]`).focus({ preventScroll: true }); }
    else if (b.dataset.parte) { parte = Number(b.dataset.parte); pintar(); placa.querySelector(`[data-parte="${parte}"]`).focus({ preventScroll: true }); }
    else if (b.dataset.color) {
      const g = p.partes[parte].grupo, c = b.dataset.color, sc = placa.querySelector('.pl-sw').scrollLeft;
      if (elegidos(p)[g] === c) return;
      elegidos(p)[g] = c; forja.color(g, c, true);
      C.ev('color', { pid: p.id, parte: g, color: c, donde: 'portada' });
      pintar(); placa.querySelector('.pl-sw').scrollLeft = sc; placa.querySelector(`[data-color="${CSS.escape(c)}"]`).focus({ preventScroll: true });
    } else if (b.classList.contains('pl-cta')) {
      C.ev('portada_custom', { pid: p.id, pos: i + 1 });
      pedir(p.id, { ...elegidos(p) });
    }
  });
  ['sr:lang', 'sr:pais', 'sr:remoto'].forEach(n => document.addEventListener(n, pintar));
  return { actual: () => lista[i] };
}

/* ---------- Escena ---------- */
function montar(T, caja, S, visores, tonos) {
  const lienzo = document.getElementById('entrada-gl');
  const R = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
  R.autoClear = false; R.toneMapping = T.NeutralToneMapping; R.outputColorSpace = T.SRGBColorSpace;
  const escena = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, .1, 50);
  const pm = new T.PMREMGenerator(R);
  escena.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; escena.environmentIntensity = .5;
  const fria = new T.DirectionalLight(0xdcebff, 1.25); fria.position.set(-2.4, 4, 3); escena.add(fria);
  const brasa = new T.DirectionalLight(0xff6a22, .75); brasa.position.set(.6, -3, -1.6); escena.add(brasa);
  const horno = new T.DirectionalLight(0xff8a3a, 1.5); horno.position.set(0, .4, -4); escena.add(horno);
  const punta = new T.PointLight(0xff7a2a, 0, 2.2, 1.6); escena.add(punta);

  // Uniformes comunes a todas las piezas: altura del frente de calor (0 abajo, 1 arriba)
  const U = { uFrente: { value: 0 }, uForja: { value: 1 }, uY0: { value: -1 }, uAlto: { value: 2 }, uT: { value: 0 } };
  const CALOR = `
    uniform float uFrente, uForja, uY0, uAlto, uT; uniform vec3 uNuevo; varying float vAlto;
    vec3 brasa(float t){ vec3 c = mix(vec3(.55,.02,.0), vec3(1.,.17,.0), smoothstep(.05,.4,t)); c = mix(c, vec3(1.25,.50,.03), smoothstep(.35,.8,t)); c = mix(c, vec3(1.7,1.25,.55), smoothstep(.84,1.,t)); return c*smoothstep(0.,.22,t); }`;
  function material(clave) {
    const m = new T.MeshStandardMaterial();
    m.userData.nuevo = { value: new T.Color() };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { uNuevo: m.userData.nuevo });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlto; uniform float uY0, uAlto;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvAlto = ((modelMatrix * vec4(transformed,1.)).y - uY0) / uAlto;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + CALOR)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float capa = floor(vAlto * 130.) / 130.;
          if (uForja > .5 && capa > uFrente) discard;
          if (capa < uFrente) diffuseColor.rgb = uNuevo;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float d = uFrente - capa, cal = d >= 0. ? exp(-d * 5.5) : (uForja > .5 ? 0. : exp(d * 26.));
          cal *= smoothstep(1.9, 1.05, uFrente);
          float raya = .82 + .18 * sin(vAlto * 816.);
          totalEmissiveRadiance += brasa(cal * mix(1., raya, smoothstep(.1,.5,cal)));
          diffuseColor.rgb *= 1. - .97 * smoothstep(.05,.45,cal);`);
    };
    pintar(m, clave, true);
    return m;
  }
  const paleta = Object.fromEntries((S.serie || []).map(c => [c.id, c.hex]));
  const receta = id => {
    const t = (tonos.colores || {})[id] || (tonos.nuevos || {})[id];
    if (t) return [t.hex, t.m || 0, t.r === undefined ? .75 : t.r];
    if (FIJOS[id]) return FIJOS[id];
    const vivo = ((S.remote && S.remote.colores) || []).find(c => c.id === id);
    return [(vivo && vivo.hex) || paleta[id] || '#5F6367', 0, .75];
  };
  function pintar(m, id, ya) {
    const [c, me, ro] = receta(id);
    if (ya) m.color.set(c); else m.color.copy(m.userData.nuevo.value);
    m.userData.nuevo.value.set(c); m.metalness = me; m.roughness = ro;
  }

  // Fondo: la nave renderizada, con el metal fundido en movimiento y el aire temblando por el calor
  const fondo = new T.Scene(), camF = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const matF = new T.ShaderMaterial({ depthTest: false, depthWrite: false,
    uniforms: { uImg: { value: null }, uT: U.uT, uEsc: { value: new T.Vector2(1, 1) }, uDes: { value: new T.Vector2() }, uGolpe: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D uImg; uniform float uT, uGolpe; uniform vec2 uEsc, uDes; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 u = (vUv-.5)*uEsc+.5+uDes; vec3 c0 = texture2D(uImg,u).rgb;
        float fuego = smoothstep(.45,.95,c0.r) * smoothstep(.12,.45,c0.r-c0.b);
        float persp = .25 + 1.6*abs(u.y-.43);
        vec2 q = vec2((u.x-.5)/persp*9., (u.y<.4 ? 1./(.46-u.y) : u.y*10.) - uT*.55);
        vec2 dd = vec2(n(q*1.7)-.5, n(q*1.7+9.)-.5);
        float aire = smoothstep(.75,.2,distance(u,vec2(.5,.42)));
        vec2 tiembla = vec2(sin(u.y*130.+uT*3.1)+sin(u.y*71.-uT*2.3), 0.)*.0007*aire;
        vec3 c = texture2D(uImg, u + dd*.006*fuego + tiembla).rgb;
        float lum = .86 + .26*n(vec2(uT*1.3, 3.)) + uGolpe*.35;
        c *= mix(1., lum + .35*(n(q)-.5), fuego); c *= 1. + aire*(lum-1.)*.35;
        gl_FragColor = vec4(c, 1.);
      }` });
  const pl = new T.Mesh(new T.PlaneGeometry(2, 2), matF); pl.frustumCulled = false; fondo.add(pl);
  let imgN = null, imgActual = '';
  function ponerFondo(w, h) {
    const f = w / h < .8 ? 'img/forja/nave-v.webp' : 'img/forja/nave-h.webp';
    const cuadra = () => { if (!imgN) return; const a = imgN.width / imgN.height, b = w / h; matF.uniforms.uEsc.value.set(b < a ? b / a : 1, b < a ? 1 : a / b); };
    if (f === imgActual) return cuadra();
    imgActual = f;
    new T.TextureLoader().load(f + '?v=' + V, t => { t.minFilter = T.LinearFilter; t.generateMipmaps = false; imgN = t.image; matF.uniforms.uImg.value = t; cuadra(); });
  }

  // Pavesas
  const N = 150, pos = new Float32Array(N * 3), az = new Float32Array(N * 2);
  for (let k = 0; k < N; k++) { pos[k * 3] = Math.random() * 2 - 1; pos[k * 3 + 1] = Math.random(); pos[k * 3 + 2] = Math.random(); az[k * 2] = Math.random(); az[k * 2 + 1] = Math.random(); }
  const gp = new T.BufferGeometry(); gp.setAttribute('position', new T.BufferAttribute(pos, 3)); gp.setAttribute('az', new T.BufferAttribute(az, 2));
  const matP = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: U.uT, uPx: { value: 1 } },
    vertexShader: `attribute vec2 az; uniform float uT, uPx; varying float vA;
      void main(){ float v = .05+.11*az.x, y = fract(position.y + uT*v); float x = position.x*(.35+.75*y) + .07*sin(uT*(.6+az.y)+az.x*40.+y*7.);
        gl_Position = vec4(x, y*2.1-1.05, 0., 1.); gl_PointSize = uPx*(1.2+3.2*az.y*az.y)*(1.-.5*y);
        vA = smoothstep(0.,.08,y)*smoothstep(1.,.45,y)*(.55+.45*sin(uT*9.*az.y+az.x*20.)); }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord-.5)*2.; float a = smoothstep(1.,.0,d); gl_FragColor = vec4(mix(vec3(1.,.28,.05),vec3(1.,.8,.4),a*a)*a*vA, a*vA); }` });
  const pavesas = new T.Points(gp, matP); pavesas.frustumCulled = false; pavesas.renderOrder = 9; escena.add(pavesas);

  // Chispas que saltan del frente mientras se forja
  const NC = 90, cp = new Float32Array(NC * 3), cv = [], ca = new Float32Array(NC);
  for (let k = 0; k < NC; k++) cv.push({ x: 0, y: 0, z: 0, v: 0 });
  const gc = new T.BufferGeometry(); gc.setAttribute('position', new T.BufferAttribute(cp, 3)); gc.setAttribute('a', new T.BufferAttribute(ca, 1));
  const matC = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uPx: matP.uniforms.uPx },
    vertexShader: 'attribute float a; uniform float uPx; varying float vA; void main(){ vA=a; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize = uPx*(1.+2.6*a); }',
    fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.1,d)*vA; gl_FragColor=vec4(vec3(1.,.62,.22)*a*1.6,a); }' });
  const chispas = new T.Points(gc, matC); chispas.frustumCulled = false; escena.add(chispas);

  // Réplica y cadenas
  const percha = new T.Group(); escena.add(percha);      // gira al arrastrar
  const matCad = new T.MeshStandardMaterial({ color: 0x33393c, metalness: .9, roughness: .42 });
  let cadenas = null, modelo = null, mats = {}, cfg = null, largoU = null, pidPuesto = null, turno = 0;
  const cache = {};
  const cargador = new T.GLTFLoader().setDRACOLoader(new T.DRACOLoader().setDecoderPath(new URL('./lib/draco/', import.meta.url).href));
  const pieza = id => id.split('__').pop(), grupoDe = id => id.includes('__') ? id.split('__')[0] : id;

  async function poner(p, avance) {
    const mio = ++turno;
    const v = visores[p.id];
    if (!v) throw new Error('sin modelo: ' + p.id);
    if (!cache[p.id]) cache[p.id] = new Promise((ok, mal) => cargador.load('visor3d/' + v.glb + '?v=20270115', ok,
      e => avance(e.total ? Math.min(1, e.loaded / e.total) : Math.min(.9, e.loaded / 1.4e6)), mal)).catch(e => { delete cache[p.id]; throw e; });
    const gltf = await cache[p.id];
    if (mio !== turno) return;
    if (modelo) percha.remove(modelo);
    cfg = v; mats = {}; pidPuesto = p.id;
    const dentro = gltf.scene, ocultos = (v.extras || []).flatMap(x => [].concat(x.malla || []));
    const deParte = {};
    (p.partes || []).forEach(pt => ((v.partes || {})[pt.grupo] || []).forEach(m => { deParte[m] = pt; }));
    dentro.traverse(o => {
      if (!o.isMesh) return;
      const id = o.name || o.parent.name, z = pieza(id);
      if (!o.userData.liso) { o.geometry = T.toCreasedNormals(o.geometry, Math.PI / 6); o.userData.liso = true; }
      const clave = deParte[z] ? deParte[z].de_serie : (v.serie || {})[z] || 'gris-titan';
      const k = deParte[z] ? 'p:' + deParte[z].grupo : 'f:' + clave;
      o.material = mats[k] = mats[k] || material(clave);
      o.visible = !ocultos.includes(grupoDe(id));
    });
    // a lo ancho de la pantalla, centrada y con lado 1
    const giro = new T.Group(); giro.add(dentro); dentro.position.set(0, 0, 0);
    const c0 = new T.Box3(); giro.rotation.set(0, 0, 0); giro.updateMatrixWorld(true);
    dentro.traverse(o => { if (o.isMesh && o.visible) c0.expandByObject(o); });
    const t0 = c0.getSize(new T.Vector3());
    dentro.position.copy(c0.getCenter(new T.Vector3()).multiplyScalar(-1));
    giro.rotation.y = (t0.z > t0.x ? Math.PI / 2 : Math.PI) + (/^(founders-bolt($|-wolf|-black)|trooper|las-pistol|cavalry|renegade|pulse|plague)/.test(p.id) ? Math.PI : 0);   // como en las fotos: culata a la izquierda
    const L = Math.max(t0.x, t0.z); giro.scale.setScalar(1 / L);
    largoU = { alto: t0.y / L, fondo: Math.min(t0.x, t0.z) / L };
    modelo = new T.Group(); modelo.add(giro); percha.add(modelo);
    encajar();
  }

  let W = 1, H = 1, zona = { cx: 0, cy: 0, w: 1, h: 1 };
  function encajar() {
    if (!modelo) return;
    // hueco libre entre el título y la placa, en unidades de escena (cámara a 6, plano z=0)
    const vh = 2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2)) * 6, vw = vh * cam.aspect;
    const r = caja.getBoundingClientRect(), a = document.getElementById('entrada-tit').getBoundingClientRect(), b = document.getElementById('placa').getBoundingClientRect();
    const y1 = (a.bottom - r.top) / r.height, y2 = Math.max(y1 + .2, (b.top - r.top) / r.height);
    const w = vw * (cam.aspect < .8 ? .93 : .74), h = vh * (y2 - y1) * .9, cy = vh * (.5 - (y1 + y2) / 2);
    // en pantallas altas cuelga en diagonal: la réplica se ve mucho más grande
    const s = largoU.alto; let mejor = { l: 0, a: 0 };
    for (let g = 0; g <= (cam.aspect < .8 ? 56 : 9); g++) {
      const q = g * Math.PI / 180, l = Math.min(w / (Math.cos(q) + s * Math.sin(q)), h / (Math.sin(q) + s * Math.cos(q)));
      if (l > mejor.l * 1.004) mejor = { l, a: q };
    }
    modelo.rotation.z = mejor.a; modelo.scale.setScalar(mejor.l);
    percha.position.set(0, cy, 0); percha.rotation.set(0, 0, 0); percha.updateMatrixWorld(true);
    const caj = new T.Box3(); modelo.traverse(o => { if (o.isMesh && o.visible) caj.expandByObject(o); });
    U.uY0.value = caj.min.y - .004; U.uAlto.value = caj.max.y - caj.min.y + .008;
    colgar(caj, vh);
  }
  function colgar(caj, vh) {
    if (cadenas) { percha.remove(cadenas); cadenas.dispose(); }
    const ms = []; modelo.traverse(o => { if (o.isMesh && o.visible) ms.push(o); });
    const ray = new T.Raycaster(), an = caj.max.x - caj.min.x, tr = [];
    const es = .042, paso = es * 1.62;
    [.2, .24, .16, .28].concat([.74, .7, .78, .66]).forEach((f, k) => {
      if (tr.length > (k < 4 ? 0 : 1)) return;
      const x = caj.min.x + an * f;
      ray.set(new T.Vector3(x, caj.max.y + 1, 0), new T.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(ms, false)[0];
      if (hit) tr.push([x, hit.point.y, 0]);
    });
    const M = [], q1 = new T.Quaternion(), q2 = new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI / 2, 0)), e = new T.Vector3(.72, 1.22, 1);
    tr.forEach(([x, y]) => { for (let k = 0, yy = y + es * .3; yy < vh / 2 + .4; k++, yy += paso) M.push(new T.Matrix4().compose(new T.Vector3(x, yy - percha.position.y, 0), k % 2 ? q2 : q1, e)); });
    cadenas = new T.InstancedMesh(colgar.g = colgar.g || new T.TorusGeometry(es * .72, es * .2, 8, 18), matCad, Math.max(1, M.length));
    cadenas.count = M.length; M.forEach((m, k) => cadenas.setMatrixAt(k, m)); percha.add(cadenas);
  }

  function medir() {
    W = caja.clientWidth; H = caja.clientHeight;
    const px = Math.min(devicePixelRatio || 1, W < 700 ? 2 : 1.5);
    R.setPixelRatio(px); R.setSize(W, H, false); cam.aspect = W / H; cam.position.set(0, 0, 6); cam.updateProjectionMatrix();
    matP.uniforms.uPx.value = px * 1.5; ponerFondo(W, H); encajar();
  }
  new ResizeObserver(() => { if (caja.clientWidth !== W || Math.abs(caja.clientHeight - H) > 1) { medir(); if (!activo) dibujar(); } }).observe(caja);
  medir();

  // Tiempo
  let activo = false, t0 = 0, ola = null, gira = 0, giraV = 0, golpe = 0, toque = null;
  const suave = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
  function forjar() {
    Object.values(mats).forEach(m => m.color.copy(m.userData.nuevo.value));
    U.uForja.value = 1;
    if (quieto) { U.uFrente.value = 2; dibujar(); return; }
    ola = { t: 0, dur: 2.6, tipo: 'forja' }; U.uFrente.value = 0; golpe = 1; arrancar();
  }
  function color(grupo, id, conOla) {
    const m = mats['p:' + grupo];
    if (!m) return;
    if (!conOla || quieto) { pintar(m, id, true); if (quieto) dibujar(); return; }
    Object.values(mats).forEach(x => x.color.copy(x.userData.nuevo.value));
    pintar(m, id, false);
    U.uForja.value = 0; ola = { t: 0, dur: 1.15, tipo: 'color' }; U.uFrente.value = -.15; golpe = .8; arrancar();
  }
  function paso(dt) {
    U.uT.value += dt; golpe *= Math.exp(-dt * 2.4); matF.uniforms.uGolpe.value = golpe;
    if (ola) {
      ola.t += dt; const f = ola.t / ola.dur;
      U.uFrente.value = f < 1 ? (ola.tipo === 'forja' ? f * 1.02 : -.15 + 1.2 * suave(f)) : 1.03 + (ola.t - ola.dur) * .55;
      if (U.uFrente.value >= 1.95) { ola = null; U.uFrente.value = 2; U.uForja.value = 1; Object.values(mats).forEach(m => m.color.copy(m.userData.nuevo.value)); }
    }
    const vivo = ola && U.uFrente.value < 1.02 && U.uFrente.value > 0;
    punta.intensity += ((vivo ? 7 : 0) - punta.intensity) * Math.min(1, dt * 6);
    punta.position.set(Math.sin(U.uT.value * 5) * .5, U.uY0.value + U.uAlto.value * Math.min(1, U.uFrente.value), .8);
    for (let k = 0; k < NC; k++) {
      const c = cv[k];
      if (c.v <= 0 && vivo && Math.random() < dt * 5) { c.v = 1; c.x = (Math.random() - .5) * 1.8; c.y = Math.random() * 1.3; c.z = Math.random(); cp[k * 3] = c.x * .55 * (modelo ? modelo.scale.x : 1) * .8; cp[k * 3 + 1] = punta.position.y; cp[k * 3 + 2] = .15; }
      if (c.v > 0) { c.v -= dt * 1.25; c.y -= dt * 3.4; cp[k * 3] += c.x * dt; cp[k * 3 + 1] += c.y * dt; cp[k * 3 + 2] += c.z * dt; }
      ca[k] = Math.max(0, c.v);
    }
    gc.attributes.position.needsUpdate = gc.attributes.a.needsUpdate = true;
    if (!toque) { gira += giraV * dt; giraV *= Math.exp(-dt * 3); gira *= Math.exp(-dt * .5); }
    percha.rotation.y = gira + Math.sin(U.uT.value * .45) * .16;
    percha.rotation.z = Math.sin(U.uT.value * .62) * .006;
    const baja = Math.min(1, Math.max(0, scrollY / Math.max(1, H)));
    matF.uniforms.uDes.value.set(0, 0); percha.position.z = -baja * .8;
    pl.scale.setScalar(1);
  }
  function dibujar() { if (!modelo) return; R.clear(); if (matF.uniforms.uImg.value) R.render(fondo, camF); R.render(escena, cam); }
  function bucle(t) {
    if (!activo) return;
    const dt = Math.min(.05, (t - t0) / 1000 || .016); t0 = t;
    paso(dt); dibujar(); requestAnimationFrame(bucle);
  }
  let vista = true;
  function arrancar() { if (activo || quieto || !vista || document.hidden || document.documentElement.classList.contains('con-editor') || window.__forjaPara) return; activo = true; t0 = performance.now(); requestAnimationFrame(bucle); }
  new IntersectionObserver(es => { vista = es[0].isIntersecting; if (vista) arrancar(); else activo = false; }).observe(caja);
  document.addEventListener('visibilitychange', () => { if (document.hidden) activo = false; else arrancar(); });
  document.addEventListener('sr:editor', () => { if (document.documentElement.classList.contains('con-editor')) activo = false; else arrancar(); });   // un solo 3D a la vez

  // Girar arrastrando en horizontal (en vertical, la página sigue bajando)
  const zonaG = document.getElementById('entrada-gira');
  zonaG.addEventListener('pointerdown', e => { toque = { x: e.clientX, g: gira, t: performance.now() }; zonaG.setPointerCapture(e.pointerId); });
  zonaG.addEventListener('pointermove', e => { if (!toque) return; const n = toque.g + (e.clientX - toque.x) * .009; giraV = (n - gira) * 30; gira = n; if (quieto) { percha.rotation.y = gira; dibujar(); } });
  ['pointerup', 'pointercancel'].forEach(n => zonaG.addEventListener(n, () => { if (toque && Math.abs(gira - toque.g) > .1) C.ev('visor3d', { pid: pidPuesto, a: 'girar', donde: 'portada' }); toque = null; }));

  const api = { poner, forjar, color, tono: (id, hex) => { const t = (tonos.colores || {})[id] || (tonos.nuevos || {})[id]; return t ? t.hex : hex; },
    _prueba: { paso, dibujar, U, medir, set gira(g) { gira = g; } } };
  if (window.__forjaPara) window.__forja = api;
  return api;
}
