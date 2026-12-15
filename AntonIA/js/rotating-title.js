// RotatingText adaptado a HTML/CSS/JS: flip ascendente, sin React ni dependencias.
(() => {
  'use strict';
  const title = document.querySelector('#page-title');
  const rotator = document.querySelector('#title-rotator');
  const intro = document.querySelector('.intro');
  const main = document.querySelector('#home');
  const input = document.querySelector('#message');
  const words = [...document.querySelector('#title-words').content.children].map(word => word.textContent);
  const prefix = document.querySelector('#title-prefix').textContent;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('es', {granularity: 'grapheme'}) : null;
  const hold = 2500, stagger = 31.5, enterDuration = 540, exitDuration = 288;
  let index = 0, timer = 0, due = 0, remaining = hold, running = false, swapping = false, generation = 0;
  let currentWord = words[0], lockedWord = null;
  let animations = [];

  // El contenido se toma del HTML; cada grafema se mueve de forma independiente.
  function renderWord() {
    const word = document.createElement('span'); word.className = 'title-word';
    const letters = segmenter ? [...segmenter.segment(currentWord)].map(part => part.segment) : Array.from(currentWord);
    for (const letter of letters) {
      const span = document.createElement('span'); span.className = 'title-letter'; span.textContent = letter; word.append(span);
    }
    rotator.replaceChildren(word);
    title.setAttribute('aria-label', prefix + currentWord);
    fitWidth();
  }

  // Se mide solo el contenido: al animar el ancho, la frase sigue centrada en cada fotograma.
  function fitWidth() {
    const word = rotator.firstElementChild;
    if (word) rotator.style.width = `${word.getBoundingClientRect().width}px`;
  }

  // Giro y stagger un 10% más rápidos que el adjunto; la pausa visible se calcula aparte.
  async function flip(entering) {
    animations = [...rotator.querySelectorAll('.title-letter')].map((letter, position) => letter.animate([
      {transform: `perspective(480px) rotateX(${entering ? -90 : 0}deg)`, opacity: entering ? 0 : 1},
      {transform: `perspective(480px) rotateX(${entering ? 0 : 90}deg)`, opacity: entering ? 1 : 0}
    ], {
      duration: entering ? enterDuration : exitDuration,
      delay: position * stagger,
      easing: entering ? 'cubic-bezier(0.34, 1.18, 0.64, 1)' : 'cubic-bezier(0.4, 0, 1, 1)',
      fill: 'both'
    }));
    const active = animations;
    if (!running) active.forEach(animation => animation.pause());
    await Promise.allSettled(active.map(animation => animation.finished));
    return active;
  }

  function schedule(delay = hold) {
    clearTimeout(timer); timer = 0; remaining = delay;
    if (!running || swapping || lockedWord) return;
    due = performance.now() + delay;
    timer = setTimeout(() => { timer = 0; void nextWord(); }, delay);
  }

  // Invalida transiciones anteriores: en clics rápidos siempre gana el último chip.
  function cancelSwap() {
    generation++; clearTimeout(timer); timer = 0;
    animations.forEach(animation => animation.cancel()); animations = [];
    swapping = false; remaining = hold;
  }

  // El giro del chip conserva el mismo movimiento, stagger y ajuste de ancho del ciclo.
  async function swapTo(word) {
    cancelSwap();
    const run = generation;
    if (word === currentWord || !running) {
      currentWord = word; renderWord(); schedule(); return;
    }
    swapping = true;
    const exited = await flip(false);
    if (run !== generation) return;
    exited.forEach(animation => animation.cancel());
    currentWord = word;
    renderWord();
    const entered = await flip(true);
    if (run !== generation) return;
    entered.forEach(animation => animation.cancel()); animations = [];
    swapping = false;
    // Mantiene la palabra completamente visible durante 2,5s después de terminar su entrada.
    schedule();
  }

  // Sin selección de chip se mantiene la secuencia original de palabras.
  function nextWord() {
    if (!running || swapping || lockedWord) return;
    index = (index + 1) % words.length;
    void swapTo(words[index]);
  }

  // El handler del compositor ya rellenó el input cuando el clic llega a document.
  document.addEventListener('click', event => {
    const chip = event.target.closest('#suggestions [data-title-word]');
    if (!chip || chip.disabled || !input.value.trim()) return;
    lockedWord = chip.dataset.titleWord;
    const selectedIndex = words.indexOf(lockedWord);
    if (selectedIndex >= 0) index = selectedIndex;
    void swapTo(lockedWord);
  });
  input.addEventListener('input', syncPlayback);

  // Pausa al entrar al chat o esconder la pestaña; no consume ciclos detrás de la conversación.
  function syncPlayback() {
    // Borrar el mensaje, enviarlo o volver al Home libera la palabra fijada.
    if (lockedWord && !input.value.trim()) {
      lockedWord = null; cancelSwap();
    }
    const visible = !document.hidden && !intro.hidden && !main.classList.contains('is-chat');
    const shouldRun = visible && !reduced.matches;
    if (shouldRun === running) {
      if (running && !swapping && !lockedWord && !timer) schedule(remaining);
      return;
    }
    running = shouldRun;
    if (!running) {
      if (timer) remaining = Math.max(0, due - performance.now());
      clearTimeout(timer); timer = 0;
      animations.forEach(animation => animation.pause());
    } else {
      animations.forEach(animation => animation.play());
      if (!swapping) schedule(remaining);
    }
  }

  // Movimiento reducido muestra una frase estable; al desactivarlo se reinicia el ciclo limpio.
  reduced.addEventListener('change', () => {
    cancelSwap(); running = false;
    currentWord = lockedWord || words[index];
    renderWord(); syncPlayback();
  });
  new MutationObserver(syncPlayback).observe(main, {attributes: true, attributeFilter: ['class']});
  new MutationObserver(syncPlayback).observe(intro, {attributes: true, attributeFilter: ['hidden']});
  document.addEventListener('visibilitychange', syncPlayback);
  window.addEventListener('resize', fitWidth, {passive: true});
  document.fonts.ready.then(fitWidth);
  renderWord(); syncPlayback();
})();
