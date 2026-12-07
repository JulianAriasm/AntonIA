// Superficie flotante reutilizable de AntonIA. Se crea una vez; cada flujo solo cambia el contenido.
(() => {
  'use strict';
  function create({parent = document.body, width = 496, label = 'Artifact', onClose = () => {}} = {}) {
    const element = document.createElement('section');
    element.className = 'float-island';
    element.setAttribute('aria-label', label);
    element.hidden = true;
    element.innerHTML = '<div class="float-island__surface"><div class="float-island__content"></div><svg class="float-island__frame" aria-hidden="true"><path class="float-island__frame-stroke" fill="none" stroke="currentColor" stroke-width="1"/></svg></div><button type="button" class="float-island__close" aria-label="Cerrar artifact"><img src="assets/modal-close.svg" width="16" height="16" alt=""></button>';
    const surface = element.querySelector('.float-island__surface');
    const frameSvg = element.querySelector('.float-island__frame');
    const framePath = element.querySelector('.float-island__frame-stroke');
    const content = element.querySelector('.float-island__content');
    const closeButton = element.querySelector('.float-island__close');
    parent.append(element);
    function buildNotchPath(w, h, inset = 0) {
      const l = inset, t = inset, r = w - inset, b = h - inset;
      const rl = Math.max(4, Math.min(32 - inset, (b - t) / 2));
      const c1 = Math.max(1, 24 - inset);
      const c2 = 24 + inset;
      const x1 = w - 72;
      const yMid = 24;
      const xNotchEnd = w - 24;
      const yNotchBottom = 48 + inset;
      const rem = b - yNotchBottom;
      let rightTail = '';
      if (rem >= 56 - 2 * inset) {
        const y3End = 72;
        rightTail = `A${c1} ${c1} 0 0 1 ${r} ${y3End}L${r} ${b - rl}A${rl} ${rl} 0 0 1 ${r - rl} ${b}`;
      } else {
        const lipR = Math.max(2, rem / 2);
        rightTail = `L${r - lipR} ${yNotchBottom}A${lipR} ${lipR} 0 0 1 ${r - lipR} ${b}`;
      }
      return `M${l + rl} ${t}L${x1} ${t}A${c1} ${c1} 0 0 1 ${x1 + c1} ${yMid}A${c2} ${c2} 0 0 0 ${xNotchEnd} ${yNotchBottom}${rightTail}L${l + rl} ${b}A${rl} ${rl} 0 0 1 ${l} ${b - rl}L${l} ${t + rl}A${rl} ${rl} 0 0 1 ${l + rl} ${t}Z`;
    }
    function syncNotchFrame() {
      if (element.hidden) return;
      const w = surface.offsetWidth, h = surface.offsetHeight;
      const minH = element.dataset.morphing ? 104 : 52;
      if (w < 100 || h < minH) {
        delete element.dataset.notchReady;
        surface.style.removeProperty('--island-clip');
        framePath.removeAttribute('d');
        return;
      }
      element.dataset.notchReady = '1';
      frameSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      surface.style.setProperty('--island-clip', `path('${buildNotchPath(w, h, 0)}')`);
      framePath.setAttribute('d', buildNotchPath(w, h, 0.5));
    }
    let notchRaf = 0;
    function pumpNotchFrame() {
      syncNotchFrame();
      if (!element.hidden && (element.dataset.morphing || element.dataset.resizing)) {
        notchRaf = requestAnimationFrame(pumpNotchFrame);
      } else {
        notchRaf = 0;
      }
    }
    function startNotchPump() {
      if (!notchRaf) notchRaf = requestAnimationFrame(pumpNotchFrame);
    }
    if ('ResizeObserver' in window) {
      new ResizeObserver(syncNotchFrame).observe(surface);
    }
    let closeHandler = onClose;
    let morph = null;
    let surfaceMorph = null;
    let contentAnim = null;
    let closeBtnAnim = null;
    let resizeAnim = null;
    let targetBottom = 0;
    closeButton.addEventListener('click', () => closeHandler());
    function stopMorph() {
      morph?.cancel();
      surfaceMorph?.cancel();
      contentAnim?.cancel();
      closeBtnAnim?.cancel();
      resizeAnim?.cancel();
      morph = surfaceMorph = contentAnim = closeBtnAnim = resizeAnim = null;
      cancelAnimationFrame(notchRaf);
      notchRaf = 0;
      delete element.dataset.morphing;
      delete element.dataset.resizing;
      element.style.opacity = '';
      element.style.width = '';
      element.style.height = '';
      element.style.borderRadius = '';
      element.style.transform = '';
      surface.style.borderRadius = '';
      content.style.opacity = '';
      content.style.transform = '';
      content.style.filter = '';
      closeButton.style.opacity = '';
      closeButton.style.transform = '';
    }
    function sampleSpring(stiffness, damping, durationMs, steps = 48) {
      const omega = Math.sqrt(stiffness);
      const decay = damping / 2;
      const frequency = Math.sqrt(omega * omega - decay * decay);
      return Array.from({length: steps + 1}, (_, index) => {
        const offset = index / steps;
        if (index === steps) return {offset, progress: 1};
        const t = (offset * durationMs) / 1000;
        const progress = 1 - Math.exp(-decay * t) * (Math.cos(frequency * t) + (decay / frequency) * Math.sin(frequency * t));
        return {offset, progress};
      });
    }
    function animateMorph(from, to, opening) {
      stopMorph();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || !from?.width || !to?.width) {
        element.hidden = !opening;
        return;
      }
      element.hidden = false;
      element.dataset.morphing = opening ? 'open' : 'close';
      const dx = (from.left + from.width / 2) - (to.left + to.width / 2);
      const dy = from.top - to.top;
      const duration = opening ? 620 : 480;
      const samples = sampleSpring(opening ? 280 : 260, opening ? 13.0 : 15.5, duration);
      const pillRadius = (opening ? Math.min(from.width, from.height) : Math.min(to.width, to.height)) / 2;
      const frames = samples.map(({offset, progress}) => {
        const p = 1 - progress;
        const width = to.width + (from.width - to.width) * p;
        const height = to.height + (from.height - to.height) * p;
        const radius = Math.max(16, 32 + (pillRadius - 32) * p);
        const tx = dx * p;
        const ty = dy * p;
        const frame = {
          offset,
          width: `${Math.max(36, width)}px`,
          height: `${Math.max(36, height)}px`,
          borderRadius: `${radius}px`,
          transform: `translate(calc(-50% + ${tx}px), ${ty}px)`
        };
        if (!opening) {
          frame.opacity = offset < 0.85 ? 1 : Math.max(0, 1 - (offset - 0.85) / 0.15);
        }
        return frame;
      });
      const radiusFrames = frames.map(({offset, borderRadius}) => {
        const alpha = opening ? Math.min(1, offset / 0.6) * 0.16 : Math.max(0, 1 - offset / 0.65) * 0.16;
        return {offset, borderRadius, borderColor: `rgba(255, 255, 255, ${alpha.toFixed(3)})`};
      });
      const currentMorph = element.animate(frames, {duration, easing: 'linear'});
      surfaceMorph = surface.animate(radiusFrames, {duration, easing: 'linear'});
      morph = currentMorph;
      startNotchPump();
      currentMorph.onfinish = () => {
        if (morph !== currentMorph) return;
        morph = surfaceMorph = null;
        delete element.dataset.morphing;
        if (!opening) element.hidden = true;
        else syncNotchFrame();
      };
      if (opening) {
        contentAnim = content.animate(
          [
            {opacity: 0, transform: 'translateY(-4px) scale(0.92)', filter: 'blur(6px)'},
            {opacity: 1, transform: 'translateY(0) scale(1)', filter: 'blur(0px)'}
          ],
          {duration: 300, delay: 110, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards'}
        );
        closeBtnAnim = closeButton.animate(
          [
            {opacity: 0, transform: 'scale(0.65)'},
            {opacity: 1, transform: 'scale(1)'}
          ],
          {duration: 240, delay: 180, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)', fill: 'backwards'}
        );
      } else {
        contentAnim = content.animate(
          [
            {opacity: 1, transform: 'scale(1)'},
            {opacity: 0, transform: 'scale(0.95)'}
          ],
          {duration: 130, easing: 'ease-out', fill: 'forwards'}
        );
        closeBtnAnim = closeButton.animate(
          [
            {opacity: 1, transform: 'scale(1)'},
            {opacity: 0, transform: 'scale(0.65)'}
          ],
          {duration: 110, easing: 'ease-out', fill: 'forwards'}
        );
      }
    }
    const api = {
      element,
      content,
      closeButton,
      setContent(markup, {animate = false} = {}) {
        const shouldResize = animate && !element.hidden && !element.dataset.morphing && !matchMedia('(prefers-reduced-motion: reduce)').matches;
        const prevRect = shouldResize ? element.getBoundingClientRect() : null;
        if (resizeAnim) {
          resizeAnim.cancel();
          resizeAnim = null;
          delete element.dataset.resizing;
        }
        content.innerHTML = markup;
        syncNotchFrame();
        const nextRect = element.hidden ? null : element.getBoundingClientRect();
        targetBottom = nextRect ? nextRect.bottom : 0;
        if (!shouldResize) return;
        if (Math.abs(nextRect.width - prevRect.width) < 3 && Math.abs(nextRect.height - prevRect.height) < 3) return;
        element.dataset.resizing = '1';
        const resizeDuration = 560;
        const resizeSamples = sampleSpring(280, 13.2, resizeDuration);
        const resizeFrames = resizeSamples.map(({offset, progress}) => {
          const p = 1 - progress;
          const width = nextRect.width + (prevRect.width - nextRect.width) * p;
          const height = nextRect.height + (prevRect.height - nextRect.height) * p;
          return {
            offset,
            width: `${Math.max(36, width)}px`,
            height: `${Math.max(36, height)}px`,
            borderRadius: '32px'
          };
        });
        const currentResize = element.animate(resizeFrames, {duration: resizeDuration, easing: 'linear'});
        resizeAnim = currentResize;
        startNotchPump();
        currentResize.onfinish = () => {
          if (resizeAnim !== currentResize) return;
          resizeAnim = null;
          delete element.dataset.resizing;
          syncNotchFrame();
        };
        content.animate(
          [
            {opacity: 0.25, transform: 'scale(0.96)', filter: 'blur(3px)'},
            {opacity: 1, transform: 'scale(1)', filter: 'blur(0px)'}
          ],
          {duration: 240, delay: 40, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards'}
        );
      },
      setWidth(value) {
        const pixels = typeof value === 'number' ? `${value}px` : value;
        element.style.setProperty('--float-island-width', pixels);
      },
      setOpen(open) {
        if (open) {
          if (element.dataset.morphing === 'close') stopMorph();
          element.hidden = false;
        } else {
          targetBottom = 0;
          if (!element.dataset.morphing) element.hidden = true;
        }
      },
      getTargetBottom() { return targetBottom || element.getBoundingClientRect().bottom; },
      animateMorph,
      setLabel(value) { element.setAttribute('aria-label', value); },
      onClose(handler) { closeHandler = handler; }
    };
    api.setWidth(width);
    return api;
  }
  window.AntoniaFloatIsland = Object.freeze({create});
})();
