// Soy Resinator · página de accesorios (accesorios.html). Los que se venden sueltos, para quien ya tiene su réplica.
// Al montar una réplica nueva se añaden desde su propia página o en el editor 3D.
import * as C from './core.js?v=20261129';

const TXT = {
  en: { t: 'Accessories', p: 'Already have your replica? Order these on their own and fit them yourself. Building a new one? Add them from its page while you choose your colors.', volver: 'Home', ver: 'View cart', en_pedido: 'In your cart' },
  es: { t: 'Accesorios', p: '¿Ya tienes tu réplica? Pide estos sueltos y móntalos tú. ¿Vas a pedir una nueva? Añádelos desde su página mientras eliges los colores.', volver: 'Inicio', ver: 'Ver carrito', en_pedido: 'En tu carrito' },
  pt: { t: 'Acessórios', p: 'Já tem a sua réplica? Peça estes avulsos e monte você mesmo. Vai pedir uma nova? Adicione-os na página dela enquanto escolhe as cores.', volver: 'Início', ver: 'Ver carrinho', en_pedido: 'No seu carrinho' },
  de: { t: 'Zubehör', p: 'Du hast deine Replik schon? Bestelle diese Teile einzeln und montiere sie selbst. Du bestellst eine neue? Füge sie auf ihrer Seite hinzu, während du die Farben wählst.', volver: 'Start', ver: 'Warenkorb ansehen', en_pedido: 'In deinem Warenkorb' },
  fr: { t: 'Accessoires', p: 'Vous avez déjà votre réplique ? Commandez-les seuls et montez-les vous-même. Vous en commandez une nouvelle ? Ajoutez-les depuis sa page en choisissant vos couleurs.', volver: 'Accueil', ver: 'Voir le panier', en_pedido: 'Dans votre panier' },
  it: { t: 'Accessori', p: 'Hai già la tua replica? Ordinali da soli e montali tu. Ne ordini una nuova? Aggiungili dalla sua pagina mentre scegli i colori.', volver: 'Home', ver: 'Vedi carrello', en_pedido: 'Nel tuo carrello' }
};
const tx = k => (TXT[C.getLang()] || TXT.en)[k];
const e = C.esc, t = C.t, $ = id => document.getElementById(id);
let cat = null, abiertos = true;

async function main() {
  let cfg;
  try {
    [cfg, cat] = await Promise.all([C.loadJSON('data/config.json'), C.loadJSON('data/catalog.json'), C.initI18n()]);
  } catch (err) { location.replace('./#catalogo'); return; }
  C.applyI18n();
  C.setupChrome(cfg);
  pintar();
  document.addEventListener('sr:lang', pintar);
  document.addEventListener('sr:cart', barra);
  window.addEventListener('storage', barra);
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-add]');
    if (!b || !abiertos) return;
    const p = cat.productos.find(x => x.id === b.dataset.add);
    if (!p) return;
    const cart = C.loadCart();
    cart.items.push(C.newItem(p));
    C.saveCart(cart);
    C.ev('carrito', { pid: p.id, pvp: p.pvp, n: cart.items.length, donde: 'accesorios' });
    C.toast(t('cat.anadido', { nombre: p.nombre }));
  });
  const remoto = await C.loadRemote(cfg);
  if (remoto.ok) { abiertos = !(remoto.pedidos_abiertos === false || remoto.pedidos_abiertos === 'no'); pintar(); }
}

function pintar() {
  const lista = cat.productos.filter(p => p.accesorio && !p.oculto);
  document.title = `${tx('t')} · Soy Resinator`;
  const nav = document.querySelector('.rp-miga');
  if (nav) nav.innerHTML = `<ol><li><a href="./">${e(tx('volver'))}</a></li><li aria-current="page">${e(tx('t'))}</li></ol>`;
  $('rp').innerHTML = `<div class="wrap rp-col">
    <header class="rp-cab"><h1>${e(tx('t'))}</h1><p class="rp-desc">${e(tx('p'))}</p></header>
    ${abiertos ? '' : `<p class="closed-inline">${e(t('cerrado.texto'))}</p>`}
    <ul class="rp-cuadros rp-cuadros-acc">${lista.map(p => `
      <li id="p-${p.id}">
        <img src="img/${p.id}-1.webp" alt="" width="1200" height="675" loading="lazy" decoding="async">
        <h3>${e(p.nombre)}</h3>
        <p>${e(C.money(p.pvp))}</p>
        ${p.compatible ? `<p class="rp-compat">${e(t(p.compatible))}</p>` : ''}
        ${C.hasKey('desc.' + p.id) ? `<p class="rp-compat">${e(t('desc.' + p.id))}</p>` : ''}
        ${abiertos ? `<button type="button" class="btn btn-sm btn-serie" data-add="${p.id}" aria-label="${e(t('cat.anadir') + ': ' + p.nombre)}"><svg class="ico-carro" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2.5l2.2 11h10.6l1.9-8H7"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>${e(t('cat.anadir'))}</button>` : ''}
      </li>`).join('')}</ul>
  </div>`;
  barra();
}

function barra() {
  const el = $('rp-barra'), items = C.loadCart().items;
  if (!el || !cat) return;
  const primera = items.length ? (cat.productos.find(p => p.id === items[0].pid) || {}).nombre || '' : '';
  el.innerHTML = items.length ? `<p><b>${e(tx('en_pedido'))}</b><span>${e(primera + (items.length > 1 ? ' +' + (items.length - 1) : ''))}</span></p>
    <a class="btn rp-cta" href="./#pedido">${e(tx('ver'))}</a>` : '';
  el.hidden = !items.length;
  document.body.classList.toggle('con-rp-barra', !el.hidden);
}

main();
