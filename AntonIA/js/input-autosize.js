// El input crece con el texto (hasta 80 px sobre su alto) y vuelve al de reposo al vaciarse: 58 px en el chat, en celular y web,
// y 118 px en el home del celular. El home web conserva su alto fijo.
(() => {
  'use strict';
  const field = document.querySelector('#message-field'), input = document.querySelector('#message');
  if (!field || !input) return;
  const mobile = matchMedia('(max-width: 760px)');
  const home = document.querySelector('#home');
  let last = '';
  function fit() {
    let next = '';
    if ((mobile.matches || home?.classList.contains('is-chat')) && input.value) {
      const rest = parseFloat(getComputedStyle(field).getPropertyValue('--field-rest')) || 58;
      const height = input.style.height;
      input.style.height = '0px';
      next = `${Math.max(rest, Math.min(rest + 80, input.scrollHeight + 2))}px`;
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
  const watch = new MutationObserver(fit);
  for (const el of [field, home]) if (el) watch.observe(el, {attributes: true, attributeFilter: ['class']});
})();
