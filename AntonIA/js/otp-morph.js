// AntonIA · campos que se dividen en móvil: código OTP (seis casillas) y ciudades de origen y destino (dos campos).
// Entrada: un solo campo vacío se corta en piezas, de izquierda a derecha, con efecto líquido.
// Verificado: las casillas se vuelven a unir en un solo campo, los dígitos se funden en el centro y aparece el visto.
// Solo anima: al terminar quedan los campos reales, con su aspecto de siempre.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const K = .5523;
  // Medidas de cada componente: piezas, separación, radio, cuello del corte, trazo y color del borde en reposo.
  // Tiempos (ms): inicio, recorrido entre el primer y el último corte, duración de cada corte y cierre. glow: destello en el punto de corte.
  const OTP = {row: '.af-otp-digits', n: 6, gap: 8, r: 12, neck: 14, stroke: 1, line: [46, 48, 51], beam: 480, sweep: 540, cut: 380, rest: 40, glow: false};
  const ROUTE = {n: 2, gap: 12, r: 20, neck: 20, stroke: .5, line: [69, 72, 77], beam: 240, sweep: 60, cut: 340, rest: 60, glow: true};
  const ACCENT = [126, 79, 255], SUCCESS = [33, 166, 122];
  const clamp = v => Math.min(1, Math.max(0, v));
  const seg = (t, from, dur) => clamp((t - from) / dur);
  const lerp = (a, b, p) => a + (b - a) * p;
  const out = p => 1 - (1 - p) ** 3;
  const inOut = p => p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
  const mix = (a, b, p) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], p))).join(' ')})`;
  // Igual en móvil y escritorio: solo se omite con movimiento reducido o con la página oculta.
  const active = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.hidden;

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
    // shape.at: centro de cada corte cuando las piezas no miden lo mismo (chips); sin él, piezas iguales.
    const centers = shape.at || cuts.map((_, i) => (i + 1) * (w + GAP) - GAP / 2);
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
    const {n: N, gap: GAP} = shape;
    const row = shape.row ? form.querySelector(shape.row) : form;
    const W = row.offsetWidth, H = row.firstElementChild.offsetHeight, w = (W - GAP * (N - 1)) / N, id = `af-otp-${++uid}`;
    const svg = el('svg', {class: 'af-otp-fx', width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true'});
    const defs = el('defs', {}, svg);
    const blur = el('filter', {id: `${id}-b`, x: '-200%', y: '-50%', width: '500%', height: '200%'}, defs);
    el('feGaussianBlur', {stdDeviation: '4 5'}, blur);
    const path = el('path', {fill: 'none', 'stroke-width': shape.stroke}, svg);
    const glows = Array.from({length: N - 1}, (_, i) => el('ellipse', {cx: shape.at ? shape.at[i] : (i + 1) * (w + GAP) - GAP / 2, cy: H / 2, rx: 5, ry: H * .3, fill: mix(ACCENT, [255, 255, 255], .25), filter: `url(#${id}-b)`, opacity: 0}, svg));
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
    const passes = s.glows.map((_, i) => BEAM + SWEEP * ((i + 1) / shape.n) + 30);
    onCut?.(passes);
    await play(form, END, t => {
      // shape.join: el mismo corte al revés; las piezas se vuelven a unir por el cuello líquido.
      const cuts = passes.map(at => shape.join ? 1 - seg(t, at, CUT) : seg(t, at, CUT));
      const tone = seg(t, BEAM, 160) * (1 - seg(t, END - 220, 220));
      s.path.setAttribute('d', outline(W, H, cuts, shape));
      s.path.setAttribute('stroke', mix(shape.line, ACCENT, tone));
      s.path.setAttribute('stroke-width', lerp(shape.stroke, 1, tone));
      s.glows.forEach((g, i) => g.setAttribute('opacity', (shape.glow ? Math.sin(Math.PI * Math.sqrt(cuts[i])) * .85 : 0).toFixed(3)));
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
    await play(form, 1150, t => {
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

  // Tipo y tamaño: el input crece hacia arriba y, al pasar por cada opción, se corta en filas con el mismo cuello líquido.
  // panel: contenedor de las filas; pieces: filas y campo final, de arriba abajo; from: alto del input del que nace.
  const STACK = {gap: 12, r: 24, neck: 16, line: [40, 41, 44], grow: 460, cut: 380, rest: 140};
  async function stack(panel, pieces, from, stopOn) {
    if (!active() || !pieces.length) return;
    const boxes = () => { const base = panel.getBoundingClientRect(); return pieces.map(node => { const b = node.getBoundingClientRect(); return {top: b.top - base.top, bottom: b.bottom - base.top, left: b.left - base.left, w: b.width}; }); };
    const all = boxes(), end = all.at(-1).bottom, total = end - all[0].top, W = all[0].w;
    if (!W) return;
    panel.classList.add('is-stacking');
    const id = `af-stack-${++uid}`, svg = el('svg', {class: 'af-otp-fx', width: W, height: total, viewBox: `0 0 ${W} ${total}`, 'aria-hidden': 'true'});
    Object.assign(svg.style, {inset: 'auto', left: `${all[0].left}px`, top: `${all[0].top}px`, width: `${W}px`, height: `${total}px`});
    el('feGaussianBlur', {stdDeviation: '10 4'}, el('filter', {id: `${id}-b`, x: '-50%', y: '-200%', width: '200%', height: '500%'}, el('defs', {}, svg)));
    // El contorno se calcula acostado y se gira: crece desde abajo, donde estaba el input.
    const path = el('path', {fill: 'none', 'stroke-width': 1, transform: `matrix(0 -1 1 0 0 ${total})`}, svg);
    // Cortes de abajo hacia arriba, medidos desde el borde inferior.
    const at = all.slice(1).map((box, i) => end - (box.top + all[i].bottom) / 2).reverse();
    const glows = at.map(y => el('ellipse', {cx: W / 2, cy: total - y, rx: W * .16, ry: 4, fill: mix(ACCENT, [255, 255, 255], .25), filter: `url(#${id}-b)`, opacity: 0}, svg));
    const size = t => lerp(Math.min(from, total), total, inOut(seg(t, 0, STACK.grow)));
    // Cada corte empieza cuando el contorno ya pasó por completo sobre esa fila.
    const starts = at.map((y, i) => { let t = 0; const need = Math.min(total, (at[i + 1] ?? total) - 4); while (t < STACK.grow && size(t) < need) t += 10; return t + 20; });
    const END = Math.max(...starts) + STACK.cut + STACK.rest, shape = {...STACK, n: pieces.length, at};
    panel.append(svg);
    // El contenido de cada fila aparece al separarse, de abajo hacia arriba.
    const reveals = pieces.flatMap((node, i) => [...node.children].map(child => child.animate(
      [{opacity: 0, filter: 'blur(6px)', transform: 'translateY(8px)'}, {opacity: 1, filter: 'blur(0)', transform: 'none'}],
      {duration: 340, delay: starts[Math.min(starts.length - 1, pieces.length - 1 - i)] + 80, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'})));
    stopOn?.addEventListener('pointerdown', () => reveals.forEach(animation => animation.finish()), {once: true, capture: true});
    await play(stopOn || panel, END, t => {
      const cuts = starts.map(start => seg(t, start, STACK.cut)), tone = 1 - seg(t, END - 260, 260);
      path.setAttribute('d', outline(size(t), W, cuts, shape));
      path.setAttribute('stroke', mix(STACK.line, ACCENT, tone));
      glows.forEach((glow, i) => glow.setAttribute('opacity', (Math.sin(Math.PI * Math.sqrt(cuts[i])) * .7).toFixed(3)));
    }, 'pointerdown');
    svg.remove();
    panel.classList.remove('is-stacking');
  }

  // Distancia real entre los dos campos (la flecha va en medio).
  const between = row => {
    const [a, b] = row.querySelectorAll('.af-route-field');
    return b ? b.offsetLeft - a.offsetLeft - a.offsetWidth : 0;
  };

  // Ciudades: el campo único se divide en origen y destino, y cada texto aparece al separarse.
  function route(row) {
    // Toma separación, radio y borde del campo real, para que el trazo encaje al terminar.
    const look = getComputedStyle(row.querySelector('.af-route-field'));
    const gap = between(row) || ROUTE.gap, r = parseFloat(look.borderTopLeftRadius) || ROUTE.r;
    const line = (look.borderTopColor.match(/[\d.]+/g) || ROUTE.line).slice(0, 3).map(Number), stroke = parseFloat(look.borderTopWidth) || ROUTE.stroke;
    // Al tocar un campo la transición termina de una vez.
    let reveals = [];
    const done = split(row, {...ROUTE, gap, r, line, stroke}, 'pointerdown', ([cut]) => {
      reveals = [...row.querySelectorAll('.af-route-field')].flatMap((field, i) => [...field.children].map(node => node.animate(
        [{opacity: 0, filter: 'blur(6px)', transform: 'translateY(8px)'}, {opacity: 1, filter: 'blur(0)', transform: 'none'}],
        {duration: 320, delay: cut + i * 85, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'})));
      // La flecha aparece cuando el corte ya abrió el espacio.
      const arrow = row.querySelector('.af-route-arrow');
      if (arrow) reveals.push(arrow.animate([{opacity: 0, transform: 'scale(.6)'}, {opacity: 1, transform: 'none'}], {duration: 260, delay: cut + 190, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'}));
      row.addEventListener('pointerdown', () => reveals.forEach(animation => animation.finish()), {once: true, capture: true});
    });
    return done;
  }

  // Cambio de campo entre origen y destino: los dos se unen por el cuello líquido, el accent fluye hacia el otro lado
  // y se vuelven a separar con el mismo corte de la entrada. Se llama con el nuevo campo ya marcado como activo.
  const passing = new WeakMap();
  function pass(row, from, to) {
    passing.get(row)?.();
    const fields = [...row.querySelectorAll('.af-route-field')];
    if (from === to || !fields[from] || !fields[to] || document.hidden || row.classList.contains('is-morphing') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Sin transición se lee el borde en reposo, no un color a medio camino.
    fields[from].style.transition = 'none';
    const look = getComputedStyle(fields[from]), line = look.borderTopColor, stroke = parseFloat(look.borderTopWidth) || ROUTE.stroke;
    const shape = {...ROUTE, gap: between(row) || ROUTE.gap, r: parseFloat(look.borderTopLeftRadius) || ROUTE.r, stroke};
    fields[from].style.transition = '';
    const s = stage(row, shape), {W, H} = s;
    if (!W) { s.svg.remove(); return; }
    s.glows.forEach(glow => glow.remove());
    s.path.setAttribute('stroke', line);
    const grad = el('linearGradient', {id: `${s.id}-g`, gradientUnits: 'userSpaceOnUse', x1: 0, x2: W, y1: 0, y2: 0}, s.svg.querySelector('defs'));
    const stops = [0, 1, 1, 0].map(alpha => el('stop', {'stop-color': `rgb(${ACCENT.join(' ')})`, 'stop-opacity': alpha}, grad));
    const accent = el('path', {fill: 'none', 'stroke-width': 1, stroke: `url(#${s.id}-g)`}, s.svg);
    const back = to < from, mid = W / 2, near = shape.gap / 2;
    const draw = t => {
      const u = t < 230 ? 1 - inOut(seg(t, 0, 220)) : seg(t, 280, ROUTE.cut);
      const d = outline(W, H, [u], shape);
      s.path.setAttribute('d', d); accent.setAttribute('d', d);
      // El frente del accent sale primero y la cola lo sigue: por un momento abarca los dos campos.
      const head = inOut(seg(t, 70, 300)), tail = inOut(seg(t, 190, 300)), soft = lerp(near, 30, Math.sin(Math.PI * seg(t, 70, 420)));
      const a = lerp(-soft, mid, tail), b = lerp(mid, W + soft, head);
      const at = [a - soft, a + soft, b - soft, b + soft].map(x => clamp((back ? W - x : x) / W));
      if (back) at.reverse();
      if (at[1] > at[2]) at[1] = at[2] = (at[1] + at[2]) / 2;
      stops.forEach((stop, i) => stop.setAttribute('offset', at[i].toFixed(4)));
    };
    let frame = 0;
    const finish = () => {
      if (passing.get(row) !== finish) return;
      passing.delete(row);
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', finish);
      // El borde real aparece de una vez, justo donde terminó el trazo; solo el halo entra suave.
      row.classList.replace('is-passing', 'is-passed');
      s.svg.remove();
      requestAnimationFrame(() => requestAnimationFrame(() => { if (!passing.has(row)) row.classList.remove('is-passed'); }));
    };
    passing.set(row, finish);
    document.addEventListener('visibilitychange', finish);
    row.classList.remove('is-passed'); row.classList.add('is-passing');
    // La flecha cede el paso mientras los campos están unidos.
    row.querySelector('.af-route-arrow')?.animate([{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'scale(.6)', offset: .16}, {opacity: 0, transform: 'scale(.6)', offset: .68}, {opacity: 1, transform: 'none'}], {duration: 680, easing: 'linear'});
    // Abrir la lista de ciudades puede ocupar varios cuadros: el tiempo avanza como máximo 32 ms por cuadro para no saltarse nada.
    let t = 0, last = 0;
    const tick = now => {
      if (last) t += Math.min(32, now - last);
      last = now;
      if (t >= 640 || !row.isConnected) return finish();
      draw(t);
      frame = requestAnimationFrame(tick);
    };
    draw(0);
    frame = requestAnimationFrame(tick);
  }

  // El dígito entra subiendo con un desenfoque leve.
  function digit(input) {
    if (!active() || !input.value || !input.animate) return;
    input.animate([{paddingTop: '16px', color: 'transparent', textShadow: '0 0 6px rgb(254 254 254 / .6)'}, {paddingTop: '0px', color: '#fefefe', textShadow: '0 0 0 rgb(254 254 254 / 0)'}], {duration: 220, easing: 'cubic-bezier(.33, 1, .68, 1)'});
  }

  // Focus de un solo campo: el accent entra por la izquierda y recorre el borde hasta cerrarlo, con el mismo frente suave de
  // origen y destino. Al terminar queda el borde real (.is-lit) justo donde acabó el trazo, y el halo entra suave.
  // El trazo va en el contenedor, no dentro del campo: el campo recorta lo que se sale de su caja.
  // Si ya está encendido y cambia de dato, solo pasa el destello por el borde: el campo avisa que ahora pide otra cosa.
  const lighting = new WeakMap();
  function light(field) {
    if (lighting.has(field)) return;
    const host = field.offsetParent, again = field.classList.contains('is-lit');
    if (!active() || !host || !field.offsetWidth) { field.classList.add('is-lit'); return; }
    if (!again) field.classList.add('is-lighting');
    const id = `af-lit-${++uid}`, svg = el('svg', {class: 'af-otp-fx', 'aria-hidden': 'true'}), defs = el('defs', {}, svg);
    svg.style.inset = 'auto'; svg.style.zIndex = 3;
    el('feGaussianBlur', {stdDeviation: 5}, el('filter', {id: `${id}-b`, x: '-20%', y: '-100%', width: '140%', height: '300%'}, defs));
    const gradient = (name, alphas) => {
      const grad = el('linearGradient', {id: `${id}-${name}`, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, y2: 0}, defs);
      return {grad, stops: alphas.map(alpha => el('stop', {'stop-color': again ? mix(ACCENT, [255, 255, 255], .45) : `rgb(${ACCENT.join(' ')})`, 'stop-opacity': alpha}, grad))};
    };
    const line = gradient('g', again ? [0, 1, 0] : [1, 0]), front = gradient('f', [0, 1, 0]);
    const glow = el('path', {fill: 'none', 'stroke-width': 4, stroke: `url(#${id}-f)`, filter: `url(#${id}-b)`}, svg);
    const path = el('path', {fill: 'none', 'stroke-width': 1, stroke: `url(#${id}-g)`}, svg);
    const radius = parseFloat(getComputedStyle(field).borderTopLeftRadius) || 24;
    const put = (stops, at) => stops.forEach((stop, i) => stop.setAttribute('offset', clamp(at[i]).toFixed(4)));
    // El campo puede cambiar de alto mientras se enciende: sus medidas se leen en cada cuadro.
    const draw = t => {
      const W = field.offsetWidth, H = field.offsetHeight;
      if (!W) return;
      Object.assign(svg.style, {left: `${field.offsetLeft}px`, top: `${field.offsetTop}px`, width: `${W}px`, height: `${H}px`});
      const d = outline(W, H, [], {n: 1, gap: 0, r: Math.min(radius, H / 2)});
      path.setAttribute('d', d); glow.setAttribute('d', d);
      line.grad.setAttribute('x2', W); front.grad.setAttribute('x2', W);
      const p = inOut(seg(t, 0, 460)), soft = lerp(12, 48, Math.sin(Math.PI * p)), x = lerp(-soft, W + soft, p);
      const band = [(x - soft * 1.6) / W, x / W, (x + soft * 1.6) / W];
      put(line.stops, again ? band : [(x - soft) / W, (x + soft) / W]);
      put(front.stops, band);
      glow.setAttribute('opacity', (Math.sin(Math.PI * p) * .7).toFixed(3));
    };
    host.append(svg);
    let stopped = false;
    lighting.set(field, () => { stopped = true; svg.remove(); field.classList.remove('is-lighting'); lighting.delete(field); });
    draw(0);
    play(field, 480, t => { if (!stopped) draw(t); }).then(() => {
      if (stopped) return;
      lighting.delete(field);
      field.classList.remove('is-lighting');
      field.classList.add('is-lit', 'is-lit-now');
      svg.remove();
      requestAnimationFrame(() => requestAnimationFrame(() => field.classList.remove('is-lit-now')));
    });
  }
  function unlight(field) { lighting.get(field)?.(); field.classList.remove('is-lit', 'is-lit-now'); }

  window.AntoniaOtp = {split, merge, digit, route, pass, stack, light, unlight};
})();
