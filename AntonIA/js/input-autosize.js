// Móvil · input de una sola fila (Figma 4463:16721): crece con el texto hasta cinco líneas y vuelve a su alto al vaciarse.
(() => {
  'use strict';
  const field = document.querySelector('#message-field'), input = document.querySelector('#message');
  if (!field || !input) return;
  const mobile = matchMedia('(max-width: 760px)');
  let last = '';
  function fit() {
    let next = '';
    if (mobile.matches && input.value) {
      const height = input.style.height;
      input.style.height = '0px';
      next = `${Math.max(58, Math.min(138, input.scrollHeight + 2))}px`;
      input.style.height = height;
    }
    if (next === last) return;
    last = next;
    if (next) field.style.setProperty('--field-h', next); else field.style.removeProperty('--field-h');
  }
  input.addEventListener('input', fit);
  mobile.addEventListener?.('change', fit);
  addEventListener('resize', fit);
  // El envío vacía el campo por código: el cambio de estado «filled» avisa.
  new MutationObserver(fit).observe(field, {attributes: true, attributeFilter: ['class']});
})();
