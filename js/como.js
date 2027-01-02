// Soy Resinator · página «Cómo trabajamos» (how-we-work.html): texto fijo traducido con data-i18n.
import * as C from './core.js?v=20261129';

async function main() {
  const [cfg] = await Promise.all([C.loadJSON('data/config.json'), C.initI18n()]);
  C.applyI18n();
  C.setupChrome(cfg);
  document.title = C.t('como.titulo') + ' · Soy Resinator';
  document.addEventListener('sr:lang', () => { document.title = C.t('como.titulo') + ' · Soy Resinator'; });
}
main();
