// AntonIA · campos que se dividen en móvil: código OTP (seis casillas) y ciudades de origen y destino (dos campos).
// Entrada: un solo campo vacío; un haz lo recorre y lo corta en piezas con efecto líquido.
// Verificado: las casillas se vuelven a unir en un solo campo, los dígitos se funden en el centro y aparece el visto.
// Solo anima: al terminar quedan los campos reales, con su aspecto de siempre.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const K = .5523;
  // Medidas de cada componente: piezas, separación, radio, cuello del corte, trazo y color del borde en reposo.
  // Tiempos (ms): inicio del haz, recorrido, duración de cada corte y cierre. light: si el haz se ve al recorrer el campo (ciudades se divide sin él).
  const OTP = {row: '.af-otp-digits', n: 6, gap: 8, r: 12, neck: 14, stroke: 1, line: [46, 48, 51], beam: 480, sweep: 540, cut: 380, rest: 40, light: true};
  const ROUTE = {n: 2, gap: 12, r: 20, neck: 20, stroke: .5, line: [69, 72, 77], beam: 240, sweep: 60, cut: 340, rest: 60, light: false};
  const ACCENT = [126, 79, 255], SUCCESS = [33, 166, 122];
  const clamp = v => Math.min(1, Math.max(0, v));
  const seg = (t, from, dur) => clamp((t - from) / dur);
  const lerp = (a, b, p) => a + (b - a) * p;
  const out = p => 1 - (1 - p) ** 3;
  const inOut = p => p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
  const mix = (a, b, p) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], p))).join(' ')})`;
  const active = () => matchMedia('(max-width: 760px)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.hidden;

  function el(name, attrs, parent) {
    const node = document.createElementNS(NS, name);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    parent?.append(node);
    return node;
  }

  // Medio lado de un corte. u: 0 = campo unido · .35 = se toca en el centro · 1 = esquina redondeada y separación completa.
  // Devuelve los puntos desde el borde superior hasta el costado; dir −1 = lado izquierdo del corte, 1 = derecho.
  function side(c, u, H, dir, {gap: GAP, r: R, neck: NECK}) {
    if (u < .35) {
      const d = (H / 2 - .5) * (u / .35) ** 1.6;
      return {d, p0: c + dir * NECK, c1: c + dir * NECK * .45, c2: c + dir * NECK * .4};
    }
    const p = out((u - .35) / .65), e = c + dir * lerp(0, GAP / 2, p), m = lerp(H / 2, R, p);
    return {
      open: true, e, m,
      p0: c + dir * lerp(NECK, GAP / 2 + R, p),
      c1: c + dir * lerp(NECK * .45, GAP / 2 + R * (1 - K), p), c1y: 0,
      c2: c + dir * lerp(NECK * .4, GAP / 2, p), c2y: lerp(H / 2, R * (1 - K), p),
    };
  }

  // Contorno completo: un trazo por cada pieza ya separada, con los cuellos líquidos de los cortes en curso.
  function outline(W, H, cuts, shape) {
    const {n: N, gap: GAP, r: R} = shape;
    const x0 = .5, x1 = W - .5, y0 = .5, h = H - 1, w = (W - GAP * (N - 1)) / N, Y = y => (y0 + y).toFixed(2), B = y => (y0 + h - y).toFixed(2), X = x => x.toFixed(2);
    const centers = cuts.map((_, i) => (i + 1) * (w + GAP) - GAP / 2);
    let top = [], bottom = [], d = '';
    const start = L => {
      top = []; bottom = [];
      const a = L || {e: x0, m: R, p0: x0 + R, c1: x0 + R * (1 - K), c1y: 0, c2: x0, c2y: R * (1 - K)};
      d += `M${X(a.e)} ${B(a.m)}L${X(a.e)} ${Y(a.m)}C${X(a.c2)} ${Y(a.c2y)} ${X(a.c1)} ${Y(a.c1y)} ${X(a.p0)} ${Y(0)}`;
      bottom.push(`L${X(a.p0)} ${B(0)}C${X(a.c1)} ${B(a.c1y)} ${X(a.c2)} ${B(a.c2y)} ${X(a.e)} ${B(a.m)}Z`);
    };
    const end = Rr => {
      const a = Rr || {e: x1, m: R, p0: x1 - R, c1: x1 - R * (1 - K), c1y: 0, c2: x1, c2y: R * (1 - K)};
      d += top.join('') + `L${X(a.p0)} ${Y(0)}C${X(a.c1)} ${Y(a.c1y)} ${X(a.c2)} ${Y(a.c2y)} ${X(a.e)} ${Y(a.m)}L${X(a.e)} ${B(a.m)}C${X(a.c2)} ${B(a.c2y)} ${X(a.c1)} ${B(a.c1y)} ${X(a.p0)} ${B(0)}`;
      d += bottom.reverse().join('');
    };
    start(null);
    cuts.forEach((u, i) => {
      const c = centers[i];
      if (u <= 0) return;
      const l = side(c, u, h, -1, shape), r = side(c, u, h, 1, shape);
      if (!l.open) {
        top.push(`L${X(l.p0)} ${Y(0)}C${X(l.c1)} ${Y(0)} ${X(l.c2)} ${Y(l.d)} ${X(c)} ${Y(l.d)}C${X(r.c2)} ${Y(l.d)} ${X(r.c1)} ${Y(0)} ${X(r.p0)} ${Y(0)}`);
        bottom.push(`L${X(r.p0)} ${B(0)}C${X(r.c1)} ${B(0)} ${X(r.c2)} ${B(l.d)} ${X(c)} ${B(l.d)}C${X(l.c2)} ${B(l.d)} ${X(l.c1)} ${B(0)} ${X(l.p0)} ${B(0)}`);
        return;
      }
      end(l); start(r);
    });
    end(null);
    return d;
  }

  let uid = 0;
  function stage(form, shape) {
    const {n: N, gap: GAP, r: R} = shape;
    const row = shape.row ? form.querySelector(shape.row) : form;
    const W = row.offsetWidth, H = row.firstElementChild.offsetHeight, w = (W - GAP * (N - 1)) / N, id = `af-otp-${++uid}`;
    const svg = el('svg', {class: 'af-otp-fx', width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true'});
    const defs = el('defs', {}, svg);
    const blur = el('filter', {id: `${id}-b`, x: '-200%', y: '-50%', width: '500%', height: '200%'}, defs);
    el('feGaussianBlur', {stdDeviation: '4 5'}, blur);
    const trail = el('linearGradient', {id: `${id}-t`}, defs);
    el('stop', {offset: 0, 'stop-color': mix(ACCENT, ACCENT, 0), 'stop-opacity': 0}, trail);
    el('stop', {offset: 1, 'stop-color': mix(ACCENT, ACCENT, 0), 'stop-opacity': .5}, trail);
    const clip = el('clipPath', {id: `${id}-c`}, defs);
    el('rect', {width: W, height: H, rx: R}, clip);
    const path = el('path', {fill: 'none', 'stroke-width': shape.stroke}, svg);
    const glows = Array.from({length: N - 1}, (_, i) => el('ellipse', {cx: (i + 1) * (w + GAP) - GAP / 2, cy: H / 2, rx: 5, ry: H * .3, fill: mix(ACCENT, [255, 255, 255], .25), filter: `url(#${id}-b)`, opacity: 0}, svg));
    row.append(svg);
    return {row, svg, path, glows, W, H, w, id, box: i => i * (w + GAP) + w / 2};
  }

  // Reproduce draw(ms) hasta dur; termina antes si la tarjeta sale, se oculta la página o stopOn lo pide.
  function play(form, dur, draw, stopOn) {
    return new Promise(resolve => {
      const t0 = performance.now();
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        document.removeEventListener('visibilitychange', finish);
        if (stopOn) form.removeEventListener(stopOn, finish, true);
        resolve();
      };
      document.addEventListener('visibilitychange', finish);
      if (stopOn) form.addEventListener(stopOn, finish, true);
      const tick = () => {
        if (done) return;
        const t = performance.now() - t0;
        if (t >= dur || !form.isConnected) return finish();
        draw(Math.max(0, t));
        requestAnimationFrame(tick);
      };
      draw(0);
      requestAnimationFrame(tick);
    });
  }

  async function split(form, shape = OTP, stopOn = 'input', onCut) {
    if (!active()) return;
    form.classList.add('is-morphing');
    const s = stage(form, shape), {W, H} = s;
    if (!W) { s.svg.remove(); form.classList.remove('is-morphing'); return; }
    const BEAM = shape.beam, SWEEP = shape.sweep, CUT = shape.cut, END = BEAM + SWEEP + CUT + shape.rest;
    const beamBox = el('g', {'clip-path': `url(#${s.id}-c)`}, s.svg);
    const tail = el('rect', {y: 0, width: 22, height: H, fill: `url(#${s.id}-t)`, opacity: 0}, beamBox);
    const beam = el('rect', {y: 0, width: 2, height: H, fill: mix(ACCENT, [255, 255, 255], .3), opacity: 0}, beamBox);
    const passes = s.glows.map((_, i) => BEAM + SWEEP * ((i + 1) / shape.n) + 30);
    onCut?.(passes);
    await play(form, END, t => {
      const b = seg(t, BEAM, SWEEP), x = b * W, on = shape.light && b > 0 && b < 1 ? Math.min(1, b * 12, (1 - b) * 12) : 0;
      beam.setAttribute('x', x - 1); beam.setAttribute('opacity', on);
      tail.setAttribute('x', x - 22); tail.setAttribute('opacity', on);
      const cuts = passes.map(at => seg(t, at, CUT));
      const tone = seg(t, BEAM, 160) * (1 - seg(t, END - 220, 220));
      s.path.setAttribute('d', outline(W, H, cuts, shape));
      s.path.setAttribute('stroke', mix(shape.line, ACCENT, tone));
      s.path.setAttribute('stroke-width', lerp(shape.stroke, 1, tone));
      s.glows.forEach((g, i) => g.setAttribute('opacity', (Math.sin(Math.PI * Math.sqrt(cuts[i])) * .85).toFixed(3)));
    }, stopOn);
    s.svg.remove();
    form.classList.remove('is-morphing');
  }

  async function merge(form) {
    if (!active()) return;
    const inputs = [...form.querySelectorAll('[data-otp-digit]')];
    const s = stage(form, OTP), {W, H} = s;
    if (!W) { s.svg.remove(); return; }
    form.classList.add('is-morphing');
    s.glows.forEach(g => g.remove());
    const digits = inputs.map(input => {
      const text = el('text', {y: H / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#fefefe'}, s.svg);
      text.textContent = input.value;
      return text;
    });
    const starts = [320, 365, 420, 365, 320];
    let ok = null;
    await play(form, 1500, t => {
      const cuts = starts.map(at => 1 - inOut(seg(t, at, 220)));
      const tone = seg(t, 240, 200);
      s.path.setAttribute('d', outline(W, H, cuts, OTP));
      s.path.setAttribute('stroke', mix(OTP.line, SUCCESS, tone));
      s.path.setAttribute('fill', `rgb(${SUCCESS.join(' ')} / ${(tone * .12).toFixed(3)})`);
      const join = inOut(seg(t, 400, 300));
      digits.forEach((text, i) => {
        text.setAttribute('x', lerp(s.box(i), W / 2 + (i - 2.5) * 3, join).toFixed(2));
        // Primero una ola de revisión atenúa cada dígito; luego se funden en el centro.
        text.setAttribute('opacity', (lerp(1, .45, seg(t, i * 45, 160)) * (1 - seg(t, 540, 150))).toFixed(3));
        text.style.filter = join > 0 ? `blur(${(join * 4).toFixed(2)}px)` : '';
      });
      if (t > 600 && !ok) {
        ok = document.createElement('div');
        ok.className = 'af-otp-ok is-entering';
        ok.setAttribute('role', 'status');
        ok.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 8.4l3 3 6-6.4" pathLength="1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Verificado</span>';
        s.row.append(ok);
      }
      if (ok) s.svg.style.opacity = 1 - seg(t, 600, 200);
    });
    s.svg.remove();
    // Si se interrumpió antes del visto, quedan las casillas de siempre.
    if (!ok) form.classList.remove('is-morphing');
  }

  // Ciudades: el campo único se divide en origen y destino, y cada texto aparece al separarse.
  function route(row) {
    // Toma separación, radio y borde del campo real, para que el trazo encaje al terminar.
    const look = getComputedStyle(row.querySelector('.af-route-field'));
    const gap = parseFloat(getComputedStyle(row).columnGap) || ROUTE.gap, r = parseFloat(look.borderTopLeftRadius) || ROUTE.r;
    const line = (look.borderTopColor.match(/[\d.]+/g) || ROUTE.line).slice(0, 3).map(Number), stroke = parseFloat(look.borderTopWidth) || ROUTE.stroke;
    // Al tocar un campo la transición termina de una vez.
    let reveals = [];
    const done = split(row, {...ROUTE, gap, r, line, stroke}, 'pointerdown', ([cut]) => {
      reveals = [...row.querySelectorAll('.af-route-field')].flatMap((field, i) => [...field.children].map(node => node.animate(
        [{opacity: 0, filter: 'blur(6px)', transform: 'translateY(8px)'}, {opacity: 1, filter: 'blur(0)', transform: 'none'}],
        {duration: 320, delay: cut + i * 85, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'})));
      row.addEventListener('pointerdown', () => reveals.forEach(animation => animation.finish()), {once: true, capture: true});
    });
    return done;
  }

  // El dígito entra subiendo con un desenfoque leve.
  function digit(input) {
    if (!active() || !input.value || !input.animate) return;
    input.animate([{paddingTop: '16px', color: 'transparent', textShadow: '0 0 6px rgb(254 254 254 / .6)'}, {paddingTop: '0px', color: '#fefefe', textShadow: '0 0 0 rgb(254 254 254 / 0)'}], {duration: 220, easing: 'cubic-bezier(.33, 1, .68, 1)'});
  }

  window.AntoniaOtp = {split, merge, digit, route};
})();
