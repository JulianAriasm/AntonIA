// Superficie flotante reutilizable de AntonIA. Se crea una vez; cada flujo solo cambia el contenido.
(() => {
  'use strict';
  function create({parent = document.body, width = 496, label = 'Artifact', onClose = () => {}} = {}) {
    const element = document.createElement('section');
    element.className = 'float-island';
    element.setAttribute('aria-label', label);
    element.hidden = true;
    element.innerHTML = '<div class="float-island__surface"><div class="float-island__content"></div></div><button type="button" class="float-island__close" aria-label="Cerrar artifact"><img src="assets/modal-close.svg" width="16" height="16" alt=""></button>';
    const content = element.querySelector('.float-island__content');
    const closeButton = element.querySelector('.float-island__close');
    parent.append(element);
    let closeHandler = onClose;
    let morph = null;
    let reveal = null;
    let ghost = null;
    closeButton.addEventListener('click', () => closeHandler());
    function stopMorph() {
      morph?.cancel();
      reveal?.cancel();
      ghost?.remove();
      morph = reveal = ghost = null;
      element.style.opacity = '';
    }
    function animateMorph(from, to, opening) {
      stopMorph();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || !from?.width || !to?.width) return;
      ghost = document.createElement('div');
      ghost.className = 'float-island';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;transform:none;transform-origin:center top;z-index:22;pointer-events:none;border-radius:${opening ? '999px' : '32px'}`;
      ghost.innerHTML = '<div class="float-island__surface"></div>';
      const surface = ghost.firstElementChild;
      surface.style.height = '100%';
      surface.style.minHeight = '0';
      surface.style.padding = '0';
      // La silueta temporal conserva el fondo y la sombra; el contenido entra al finalizar la expansión.
      ghost.dataset.morphGhost = '';
      document.body.append(ghost);
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.top - from.top;
      const sx = to.width / from.width;
      const sy = to.height / from.height;
      // Resorte: 500 ms, rigidez 172, amortiguación 14.9 y masa 1.
      const duration = 500;
      const stiffness = 172, damping = 14.9, mass = 1;
      const omega = Math.sqrt(stiffness / mass);
      const decay = damping / (2 * mass);
      const frequency = Math.sqrt(omega * omega - decay * decay);
      const spring = seconds => 1 - Math.exp(-decay * seconds) *
        (Math.cos(frequency * seconds) + decay / frequency * Math.sin(frequency * seconds));
      const frames = Array.from({length: 49}, (_, index) => {
        const offset = index / 48;
        const progress = index === 48 ? 1 : spring(offset * duration / 1000);
        const radius = opening ? 999 - 967 * Math.min(1, Math.max(0, progress)) : 32 + 967 * Math.min(1, Math.max(0, progress));
        return {
          offset,
          transform:`translate(${dx * progress}px, ${dy * progress}px) scale(${1 + (sx - 1) * progress}, ${1 + (sy - 1) * progress})`,
          borderRadius:`${radius}px`,
          opacity:Math.max(0, Math.min(1, (0.75 - offset) / 0.45))
        };
      });
      morph = ghost.animate(frames, {duration, easing:'linear'});
      morph.onfinish = () => { ghost?.remove(); ghost = morph = null; };
      if (opening) {
        element.style.opacity = '0';
        reveal = element.animate([{opacity:0}, {opacity:1}], {duration:250, delay:180, fill:'forwards'});
        const currentReveal = reveal;
        reveal.onfinish = () => { element.style.opacity = ''; currentReveal.cancel(); if (reveal === currentReveal) reveal = null; };
      }
    }
    const api = {
      element,
      content,
      closeButton,
      setContent(markup) { content.innerHTML = markup; },
      setWidth(value) {
        const pixels = typeof value === 'number' ? `${value}px` : value;
        element.style.setProperty('--float-island-width', pixels);
      },
      setOpen(open) { element.hidden = !open; },
      animateMorph,
      setLabel(value) { element.setAttribute('aria-label', value); },
      onClose(handler) { closeHandler = handler; }
    };
    api.setWidth(width);
    return api;
  }
  window.AntoniaFloatIsland = Object.freeze({create});
})();
