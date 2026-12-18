// Home · label del input que se "digita" solo (Figma 4893:69933).
// En gris deshabilitado; el input sigue usable. Se detiene al enfocar o escribir y se retoma al salir vacío.
(() => {
  'use strict';
  const home = document.querySelector('#home');
  const input = document.querySelector('#message');
  const label = document.querySelector('#message-label');
  if (!home || !input || !label) return;
  // En móvil, el input compacto usa la pregunta de Figma 4463:16721.
  const BASE = matchMedia('(max-width: 760px)').matches ? '¿En qué te ayudamos?' : '¿Qué quieres hacer hoy?';
  const PHRASES = [BASE, 'Quiero hacer un envío', 'Quiero cotizar un envío', 'Quiero que recojan un paquete'];
  const TYPE = 55, ERASE = 28, HOLD = 2000, GAP = 320;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0, timer = 0, running = false;

  const shouldRun = () => !home.classList.contains('is-chat') && !input.value && document.activeElement !== input && !document.hidden;
  const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
  const show = text => { label.textContent = text; };

  function type(text, i = 0) {
    if (!running) return;
    show(text.slice(0, i));
    if (i < text.length) return later(() => type(text, i + 1), TYPE);
    later(() => erase(text, text.length), HOLD);
  }
  function erase(text, i) {
    if (!running) return;
    show(text.slice(0, i));
    if (i > 0) return later(() => erase(text, i - 1), ERASE);
    index = (index + 1) % PHRASES.length;
    later(() => type(PHRASES[index]), GAP);
  }
  function start() {
    if (running) return;
    running = true;
    label.classList.add('is-typing');
    label.setAttribute('aria-live', 'off');
    input.setAttribute('aria-label', BASE);
    if (reduced.matches) { show(BASE); return; }
    index = 0;
    type(PHRASES[0]);
  }
  function stop() {
    if (!running) return;
    running = false;
    clearTimeout(timer);
    label.classList.remove('is-typing');
    label.setAttribute('aria-live', 'polite');
    // En el Home, al enfocar o escribir, queda la pregunta inicial completa; en el chat manda antonia-flujos.
    if (!home.classList.contains('is-chat')) show(BASE);
  }
  const sync = () => (shouldRun() ? start() : stop());

  input.addEventListener('focus', sync);
  input.addEventListener('blur', () => setTimeout(sync, 0));
  input.addEventListener('input', sync);
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(sync).observe(home, {attributes: true, attributeFilter: ['class']});
  sync();
})();
