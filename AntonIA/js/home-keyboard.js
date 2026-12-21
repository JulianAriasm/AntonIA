// AntonIA · home en móvil: al abrirse el teclado, el input queda a 24 px de él y el título sube a la par,
// así la distancia entre ambos no cambia. Al cerrarse el teclado, los dos vuelven a su lugar.
(() => {
  'use strict';
  const GAP = 24;
  const home = document.querySelector('#home'), input = document.querySelector('#message');
  const intro = home?.querySelector('.intro'), block = home?.querySelector('.interaction'), row = home?.querySelector('.composer-row');
  if (!home || !input || !intro || !block || !row) return;
  const view = window.visualViewport, mobile = matchMedia('(max-width: 760px)'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const parts = [intro, block];
  const height = () => view?.height ?? innerHeight, offset = () => view?.offsetTop ?? 0;
  // Clase para el CSS: con el teclado abierto se retira el difuminado inferior, que taparía el input.
  const mark = value => { on = value; home.classList.toggle('is-home-keyboard', value); };
  let full = height(), width = innerWidth, on = false, atTop = false, settleUntil = 0, motion = [], last = 0, space = 0;

  const measure = () => {
    if (Math.abs(innerWidth - width) > 80) { width = innerWidth; full = height(); } // Giro de pantalla.
    full = Math.max(full, height());
  };
  const keyboard = () => full - height() > 120;
  const inHome = () => mobile.matches && !home.classList.contains('is-chat') && !home.classList.contains('is-floating-composer');
  // Posición en pantalla, contando lo que el navegador haya desplazado la vista al enfocar.
  const screenTop = () => row.getBoundingClientRect().top - offset();
  const between = () => row.getBoundingClientRect().top - intro.getBoundingClientRect().bottom;
  const moving = () => motion.some(animation => animation.playState === 'running');
  function clear() {
    motion.forEach(animation => animation.cancel()); motion = [];
    parts.forEach(part => part.style.removeProperty('translate'));
  }
  // Mide el lugar natural del input, calcula cuánto debe moverse y anima desde donde se veía.
  function place(animate, from = screenTop()) {
    clear();
    const box = row.getBoundingClientRect(), shift = on ? Math.round(height() - GAP - (box.bottom - offset())) : 0;
    // Con poco alto la página aprieta sus espacios: el título compensa para conservar la distancia que tenía.
    const drift = space ? Math.round(between() - space) : 0, extra = on ? drift : 0;
    if (shift || extra) { block.style.translate = `0 ${shift}px`; intro.style.translate = `0 ${shift + extra}px`; }
    const start = from - (box.top - offset());
    if (animate && !reduced.matches && Math.abs(start - shift) > 1) {
      motion = parts.map(part => part.animate([{translate: `0 ${start + (part === intro ? drift : 0)}px`}, {translate: `0 ${shift + (part === intro ? extra : 0)}px`}], {duration: 420, easing: 'cubic-bezier(.32, .72, 0, 1)'}));
    }
    last = box.top - offset() + shift;
  }
  function sync() {
    measure();
    if (!inHome()) { if (on) { mark(false); clear(); } return; }
    const from = moving() ? screenTop() : last || screenTop();
    if (!on) {
      if (!atTop || document.activeElement !== input || !keyboard()) return;
      mark(true);
    } else if (!keyboard()) {
      mark(false); place(true, from); last = 0; return;
    }
    // El navegador desplaza la página al enfocar; aquí no hace falta, porque todo cabe sobre el teclado.
    if (offset() > 0 || scrollY > 0) window.scrollTo({top: 0, behavior: 'instant'});
    place(true, from);
  }
  input.addEventListener('focus', () => {
    if (on) return;
    measure();
    atTop = inHome() && scrollY <= 40;
    last = atTop ? screenTop() : 0;
    if (atTop && !moving()) space = between();
    settleUntil = performance.now() + 900;
    if (keyboard()) requestAnimationFrame(sync);
  });
  const resized = () => { settleUntil = Math.max(settleUntil, performance.now() + 300); sync(); };
  if (view) {
    view.addEventListener('resize', resized);
    // Solo mientras el teclado termina de abrir; después, el scroll es de la persona.
    view.addEventListener('scroll', () => { if (on && performance.now() < settleUntil && offset() > 0) sync(); });
  } else window.addEventListener('resize', resized);
  // Si el input crece con el texto, conserva los 24 px.
  new ResizeObserver(() => { if (on && inHome() && scrollY <= 40 && !moving()) place(false); }).observe(row);
  // Al entrar al chat o flotar por scroll, manda la posición de ese estado.
  new MutationObserver(() => { if (on && !inHome()) { mark(false); clear(); } }).observe(home, {attributes: true, attributeFilter: ['class']});
})();
