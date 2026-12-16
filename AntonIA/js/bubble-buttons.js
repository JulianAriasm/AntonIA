// Botones que brotan como las burbujas del Spotlight de macOS (la misma animación del chip «+» de las guías):
// cada botón nace pequeño y desenfocado desde el anterior, se desliza, crece un poco de más y se asienta.
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const EASE = 'cubic-bezier(.32, .72, 0, 1)';
  const bubble = (el, fromX, delay) => el.animate([
    {opacity: 0, transform: `translateX(${fromX}px) scale(.35)`, filter: 'blur(6px)'},
    {opacity: 1, transform: `translateX(${fromX > 0 ? -2 : 2}px) scale(1.08)`, filter: 'blur(0)', offset: .62},
    {opacity: 1, transform: 'translateX(0) scale(.98)', offset: .82},
    {opacity: 1, transform: 'none', filter: 'blur(0)'}
  ], {duration: 620, delay, easing: EASE, fill: 'backwards'});

  // Adjuntos: imagen, documento y cámara brotan uno tras otro desde el botón de adjuntar hacia la izquierda.
  const field = document.querySelector('#message-field');
  const menu = document.querySelector('#attachment-menu');
  if (field && menu) {
    let open = field.classList.contains('is-attaching');
    new MutationObserver(() => {
      const now = field.classList.contains('is-attaching');
      if (now && !open && !reduced.matches) {
        // El menú se despliega hacia la izquierda: el primero brota del botón de adjuntar (a su derecha)
        // y cada uno de los siguientes brota del anterior.
        const items = [...menu.querySelectorAll(':scope > button')];
        const gaps = items.map((button, i) => (i ? items[i - 1].offsetLeft - button.offsetLeft : button.offsetWidth + 5));
        items.forEach((button, i) => bubble(button, gaps[i], i * 70));
      }
      open = now;
    }).observe(field, {attributes: true, attributeFilter: ['class']});
  }

  // Voz: el micrófono brota desde la «×» y el parlante desde el micrófono, hacia la izquierda.
  const voice = document.querySelector('#voice-capture');
  if (voice) {
    let shown = !voice.hidden;
    new MutationObserver(() => {
      const now = !voice.hidden;
      if (now && !shown && !reduced.matches) {
        const chain = ['#voice-pause', '#voice-delete'].map(id => voice.querySelector(id)).filter(el => el && el.getClientRects().length);
        // Distancias medidas antes de animar (sin transformaciones de por medio).
        const gaps = chain.map((button, i) => (i ? chain[i - 1].offsetLeft - button.offsetLeft : 52));
        chain.forEach((button, i) => bubble(button, gaps[i], i * 70));
      }
      shown = now;
    }).observe(voice, {attributes: true, attributeFilter: ['hidden']});
  }
})();
