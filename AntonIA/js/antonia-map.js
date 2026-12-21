// AntonIA · mapa del seguimiento. El mapa es el contenedor de la tarjeta y la información flota encima.
// Vista picada (perspectiva), ruta con resplandor y un destello que la recorre de origen a destino en bucle.
(() => {
  // Ruta de ejemplo por defecto; cada mapa usa la de su guía (data-route → window.ANTONIA_ROUTES).
  const routeOf = el => window.ANTONIA_ROUTES?.[el?.dataset.route] || window.ANTONIA_ROUTES?.['med-abe'] || [[-75.5812, 6.2442], [-75.4283, 5.7894]];
  // Avance del envío sobre la ruta (0 = origen, 1 = destino), según su estado (data-progress).
  const progressOf = el => { const v = parseFloat(el?.dataset.progress); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1; };
  // Punto de la ruta a una fracción de su largo (aproximación plana, suficiente a esta escala).
  function pointAt(route, f) {
    if (f <= 0) return route[0];
    if (f >= 1) return route.at(-1);
    const seg = [], kx = Math.cos(route[0][1] * Math.PI / 180);
    let total = 0;
    for (let i = 1; i < route.length; i++) { const d = Math.hypot((route[i][0] - route[i - 1][0]) * kx, route[i][1] - route[i - 1][1]); seg.push(d); total += d; }
    let goal = total * f;
    for (let i = 0; i < seg.length; i++) {
      if (goal <= seg[i]) { const t = seg[i] ? goal / seg[i] : 0; return [route[i][0] + (route[i + 1][0] - route[i][0]) * t, route[i][1] + (route[i + 1][1] - route[i][1]) * t]; }
      goal -= seg[i];
    }
    return route.at(-1);
  }
  // Vista inclinada pero con el norte hacia arriba: las ciudades y las rutas entre ellas se leen derechas.
  // La entrada parte de una vista plana y levemente girada (ENTRY_BEARING) y se endereza mientras se inclina.
  // Tramo ya recorrido: desde el origen hasta la ubicación actual del envío.
  function sliceRoute(route, f) {
    if (f >= 1) return route;
    const here = pointAt(route, f), kx = Math.cos(route[0][1] * Math.PI / 180), out = [route[0]];
    let total = 0; const seg = [];
    for (let i = 1; i < route.length; i++) { const d = Math.hypot((route[i][0] - route[i - 1][0]) * kx, route[i][1] - route[i - 1][1]); seg.push(d); total += d; }
    let goal = total * f;
    for (let i = 0; i < seg.length && goal > seg[i]; i++) { out.push(route[i + 1]); goal -= seg[i]; }
    out.push(here);
    return out;
  }
  // Últimos kilómetros del tramo recorrido, hasta la ubicación actual: es lo que se ve de cerca. El resplandor y el pulso
  // se dibujan solo ahí (los puntos lejanos, más allá del horizonte de la vista inclinada, se proyectan mal en pantalla).
  function nearTail(line, km = 2.5) {
    const kx = Math.cos(line.at(-1)[1] * Math.PI / 180), limit = km / 111.32;
    let total = 0, i = line.length - 1;
    while (i > 0 && total < limit) { total += Math.hypot((line[i][0] - line[i - 1][0]) * kx, line[i][1] - line[i - 1][1]); i--; }
    return line.slice(i);
  }
  // Vista como la referencia (prueba-web-olive): cerca, a nivel de calles, inclinada y girada; centrada en la ubicación actual de la guía.
  const PITCH = 58, BEARING = 48, ENTRY_BEARING = 0, NEAR_ZOOM = 14.6;
  // Pulso como en antonia2.vercel.app: viaje a velocidad constante, pausa, cola larga y frente corto (fracción del tramo).
  const TRAVEL = 2600, REST = 700, TAIL = .4, FRONT = .035;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // El mapa sigue el tema: base oscura con ruta blanca, o base clara con ruta oscura.
  const light = () => document.documentElement.dataset.theme === 'light';
  const styleUrl = () => `https://tiles.openfreemap.org/styles/${light() ? 'positron' : 'dark'}`;
  // Marker CAOS «inicial/final · corto» (Figma CAOS 30433:16543), con borde blanco de 1 px y sombra accent, montado como
  // «Map / Pin» (Figma CAOS 30433:16427): la cabeza flota sobre un punto accent y un halo en el suelo; la punta marca el lugar.
  // label: etiqueta opcional sobre la cabeza (puntos Inter).
  const PIN_BODY = 'M24 12C24 15.3 22.67 18.28 20.51 20.46L20.29 20.68L13.45 27.54C12.63 28.16 11.5 28.16 10.67 27.54L3.93 20.89L3.82 20.78L3.49 20.46C1.33 18.28 0 15.3 0 12C0 5.38 5.37 0 12 0C18.63 0 24 5.38 24 12Z';
  const PIN_HEAD = `<svg class="af-cpin-head" width="24" height="28" viewBox="0 0 24 28.005" fill="none" aria-hidden="true"><defs><clipPath id="af-cpin-clip"><path d="${PIN_BODY}"/></clipPath></defs><path d="${PIN_BODY}" fill="#0C0C0D"/><path d="${PIN_BODY}" stroke="#FDFEFF" stroke-width="2" clip-path="url(#af-cpin-clip)"/><g fill="#FDFEFF"><path transform="translate(12.86 6.18)" d="M1.29036 2.67566C2.00288 2.67566 2.58071 2.07657 2.58071 1.33783C2.58071 0.599084 2.00288 0 1.29036 0C0.577826 0 0 0.599084 0 1.33783C0 2.07657 0.577826 2.67566 1.29036 2.67566Z"/><path transform="translate(8 9.03)" d="M7.04228 3.5067C6.85606 3.5067 6.66909 3.43725 6.5204 3.29683C5.47148 2.307 4.23118 1.74684 2.83262 1.6316C1.76383 1.54384 0.996825 1.76134 0.988728 1.76363C0.577257 1.8865 0.148856 1.64 0.0303469 1.21339C-0.0881626 0.78678 0.151065 0.340328 0.562536 0.217459C0.71785 0.170906 4.3968 -0.883024 7.5649 2.10782C7.88142 2.40698 7.90424 2.91525 7.61643 3.24341C7.46333 3.41741 7.25354 3.50594 7.04302 3.50594L7.04228 3.5067Z"/><path transform="translate(9.99 11.71)" d="M5.23651 6.29229C4.84786 6.29229 4.51294 5.99008 4.4673 5.58026C4.28328 3.93259 3.62081 2.768 2.49681 2.12007C1.6297 1.61944 0.785412 1.60799 0.777315 1.60799C0.351123 1.60875 0.00221872 1.25235 1.04686e-05 0.808191C-0.00219778 0.364029 0.345234 0.00228949 0.773635 0C0.823688 0 1.9683 0.00152629 3.17695 0.673111C4.29727 1.29585 5.69804 2.61994 6.00793 5.39557C6.05725 5.83668 5.75177 6.23582 5.32631 6.28695C5.29614 6.29077 5.26596 6.29229 5.23651 6.29229Z"/><path transform="translate(8.46 14.28)" d="M3.65856 0.652506C3.08294 0.238108 2.36526 0 1.68954 0C1.18385 0 0.724531 0.125922 0.324101 0.373951C0.058375 0.538031 -0.055718 0.831086 0.0259873 1.13788C0.112109 1.4607 0.374891 1.68583 0.665644 1.68583C0.78121 1.68583 0.895303 1.65073 1.00645 1.58204C1.03369 1.56525 1.08816 1.54236 1.11098 1.5332C1.11466 1.53167 1.11907 1.53015 1.12422 1.52709C1.29941 1.46909 1.43264 1.43093 1.49963 1.4172C1.51509 1.41643 1.54821 1.41262 1.57618 1.41033C1.59458 1.4088 1.61078 1.40651 1.61593 1.40651C1.6623 1.40346 1.70941 1.40193 1.75652 1.40193C1.77345 1.40193 1.79112 1.40193 1.80805 1.40193C1.92803 1.40499 2.0009 1.41338 2.1069 1.4378C2.3925 1.50343 2.65822 1.63241 2.96664 1.85449C3.05939 1.92165 3.17201 1.95675 3.29273 1.95675C3.5349 1.95675 3.77781 1.81633 3.89558 1.60646C4.07739 1.28364 3.97802 0.882218 3.65783 0.651743L3.65856 0.652506Z"/></g></svg>`;
  const PIN = (label = '') => `<span class="af-cpin"><span class="af-cpin-ground" aria-hidden="true"><i class="af-cpin-halo"></i><i class="af-cpin-dot"></i></span><span class="af-cpin-float">${label}${PIN_HEAD}</span></span>`;
  // Presionar (o mover el mapa) levanta la cabeza y abre el halo, como el estado «Dragging»; al soltar se asienta.
  function liftOnPress(pin) {
    const up = () => pin.classList.add('is-lifted'), down = () => pin.classList.remove('is-lifted');
    pin.addEventListener('pointerdown', up);
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) pin.addEventListener(type, down);
  }

  // Grosores que escalan con el zoom: de cerca la ruta brilla ancha; de lejos (rutas entre ciudades) se afina y no se ve borrosa.
  const byZoom = (far, mid, near) => ['interpolate', ['linear'], ['zoom'], 6, far, 10, mid, 14, near];
  // Recorrido hecho: línea encendida hasta donde va el envío. Lo que falta: línea punteada tenue (deshabilitada).
  function traveledGradient(ink, cut) {
    if (cut >= 1) return ['interpolate', ['linear'], ['line-progress'], 0, `rgba(${ink},.62)`, 1, `rgba(${ink},.48)`];
    const c = Math.max(.0005, cut);
    return ['interpolate', ['linear'], ['line-progress'], 0, `rgba(${ink},.62)`, c, `rgba(${ink},.5)`, Math.min(1, c + .0005), `rgba(${ink},0)`, 1, `rgba(${ink},0)`];
  }
  function drawRoute(map, route, cut = 1) {
    if (map.getSource('ruta-ejemplo')) return;
    const ink = light() ? '29,28,28' : '254,254,254';
    const layer = (id, paint, layout = {}) => map.addLayer({id, type: 'line', source: 'ruta-ejemplo', layout: {'line-cap': 'round', 'line-join': 'round', ...layout}, paint});
    map.addSource('ruta-ejemplo', {type: 'geojson', lineMetrics: true, data: {type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: route}}});
    layer('ruta-pendiente', {'line-color': `rgba(${ink},.62)`, 'line-width': byZoom(2.5, 3, 4), 'line-dasharray': [1.6, 1.6]}, {'line-cap': 'butt'});
    layer('ruta', {'line-gradient': traveledGradient(ink, cut), 'line-width': byZoom(2.5, 3.5, 5)});
  }
  function setProgress(map, cut) {
    if (!map.getLayer('ruta')) return;
    map.setPaintProperty('ruta', 'line-gradient', traveledGradient(light() ? '29,28,28' : '254,254,254', cut), {validate: false});
  }

  // Resplandor y pulso como en antonia2.vercel.app: se dibujan aparte, calcando en pantalla el tramo recorrido
  // (las líneas anchas con blur de MapLibre se pliegan en las curvas cerradas y dejan rayos fuera del trazo).
  function drawGlow(map, traveled) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'af-map-glow'); svg.setAttribute('aria-hidden', 'true');
    const paths = ['wide', 'near'].map(name => { const path = document.createElementNS(NS, 'path'); path.setAttribute('class', name); svg.append(path); return path; });
    map.getCanvas().after(svg);
    const layers = [['halo', 1], ['core', Math.min(2, devicePixelRatio || 1)]].map(([name, ratio]) => {
      const canvas = document.createElement('canvas');
      canvas.className = `af-map-spark ${name}`; canvas.setAttribute('aria-hidden', 'true'); svg.after(canvas);
      return {name, ratio, canvas, ctx: canvas.getContext('2d')};
    });
    let line = [], stops = [];
    const measure = () => {
      line = traveled();
      const flat = line.map(point => maplibregl.MercatorCoordinate.fromLngLat(point)), at = [0];
      for (let i = 1; i < flat.length; i++) at.push(at[i - 1] + Math.hypot(flat[i].x - flat[i - 1].x, flat[i].y - flat[i - 1].y));
      stops = at.map(d => d / (at.at(-1) || 1));
    };
    const trace = () => {
      const d = line.length > 1 ? 'M' + line.map(point => { const p = map.project(point); return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join('L') : '';
      paths.forEach(path => path.setAttribute('d', d));
    };
    measure();
    map.on('move', trace); map.on('resize', trace); trace();
    // Destello: un solo trazo que sigue el tramo, con la intensidad acumulada en pasos pequeños para que la cola se degrade sin cortes.
    const STEPS = 28;
    const spark = head => {
      const box = map.getContainer(), w = box.clientWidth, h = box.clientHeight, dark = !light(), on = head > 0 && head - TAIL < 1 && line.length > 1;
      const points = on ? line.map(point => map.project(point)) : [];
      const spot = t => {
        const i = Math.max(1, stops.findIndex(stop => stop >= t)), k = (t - stops[i - 1]) / (stops[i] - stops[i - 1] || 1);
        return [points[i - 1].x + (points[i].x - points[i - 1].x) * k, points[i - 1].y + (points[i].y - points[i - 1].y) * k];
      };
      for (const {name, ratio, canvas, ctx} of layers) {
        if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, w, h);
        if (!on) continue;
        const core = name === 'core', peak = core ? 1 : dark ? .8 : .4;
        ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = core ? (dark ? 4.5 : 3) : 9;
        ctx.strokeStyle = core || dark ? '#fff' : '#1d1c1c';
        let before = 0;
        for (let n = 1; n <= STEPS; n++) {
          const k = n / STEPS, level = Math.min(.995, peak * k * k), from = Math.max(0, head - TAIL * (1 - k)), to = Math.min(1, head + FRONT * (1 - k));
          const alpha = 1 - (1 - level) / (1 - before); before = level;
          if (from >= 1 || to <= from) continue;
          ctx.globalAlpha = alpha; ctx.beginPath(); ctx.moveTo(...spot(from));
          stops.forEach((stop, i) => { if (stop > from && stop < to) ctx.lineTo(points[i].x, points[i].y); });
          ctx.lineTo(...spot(to)); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    };
    return {spark, refresh: () => { measure(); trace(); }};
  }

  function animateRoute(map, el, glow, arrive) {
    let raf = 0, visible = false, start = 0, arrived = false;
    const active = () => visible && !document.hidden && !calm.matches && !el.closest('.is-past');
    function frame(now) {
      raf = 0;
      if (!active() || !el.isConnected) { start = 0; return glow.spark(-1); }
      start ||= now;
      // Velocidad constante; al llegar a la ubicación actual, la cola termina de entrar al mismo ritmo.
      const head = ((now - start) % (TRAVEL * (1 + TAIL) + REST)) / TRAVEL;
      glow.spark(head);
      if (head < 1) arrived = false; else if (!arrived) { arrived = true; arrive(); }
      raf = requestAnimationFrame(frame);
    }
    const wake = () => { if (!raf && active()) raf = requestAnimationFrame(frame); };
    new IntersectionObserver(entries => { visible = entries.at(-1).isIntersecting; wake(); }, {threshold: .05}).observe(el);
    document.addEventListener('visibilitychange', wake); calm.addEventListener('change', wake);
    map.on('style.load', wake);
    wake();
    return () => { start = 0; arrived = false; wake(); };
  }

  // Deja la ruta en la zona que el panel no tapa: a su derecha en escritorio, encima en móvil.
  function framing(el) {
    const panel = el.closest('.af-trk')?.querySelector('.af-trk-panel'), wide = el.clientWidth >= 620;
    if (!panel) return {top: 40, right: 40, bottom: 40, left: 40};
    return wide ? {top: 84, right: 84, bottom: 64, left: Math.min(panel.offsetWidth + 56, el.clientWidth * .6)}
      : {top: 72, right: 40, bottom: Math.min(panel.offsetHeight + 36, el.clientHeight * .62), left: 40};
  }
  function frameRoute(map, el, duration) {
    // La cámara se acerca a donde va el envío (no a toda la ruta): así el mapa se lee derecho, con calles y la ruta cercana.
    const here = pointAt(routeOf(el), progressOf(el));
    map.easeTo({center: here, zoom: NEAR_ZOOM, pitch: PITCH, bearing: BEARING, padding: framing(el), duration: calm.matches ? 0 : duration, easing: t => 1 - Math.pow(1 - t, 3)});
  }


  function initialize() {
    document.querySelectorAll('.af-map[data-map]:not([data-ready])').forEach(el => {
      if (!window.maplibregl) return;
      el.dataset.ready = 'true';
      // Gestos cooperativos: la rueda y un dedo siguen moviendo el chat; para el mapa, Cmd/Ctrl + rueda o dos dedos.
      let route = routeOf(el);
      let glow = null;
      const map = new maplibregl.Map({container: el, style: styleUrl(), center: pointAt(route, progressOf(el)), zoom: calm.matches ? NEAR_ZOOM : 10, pitch: calm.matches ? PITCH : 20, bearing: calm.matches ? BEARING : ENTRY_BEARING, maxPitch: 70, cooperativeGestures: true, attributionControl: false});
      map.addControl(new maplibregl.AttributionControl({compact: true}), 'bottom-right');
      const controls = document.createElement('div');
      controls.className = 'af-map-controls';
      controls.setAttribute('role', 'group');
      controls.setAttribute('aria-label', 'Controles del mapa');
      const status = document.createElement('span');
      status.className = 'af-map-control-status';
      status.setAttribute('role', 'status');
      let touched = false, ready = false;
      map.on('dragstart', event => { if (event.originalEvent) touched = true; });
      const actions = [
        ['add', 'Acercar mapa', () => { touched = true; map.zoomIn(); }],
        ['minus', 'Alejar mapa', () => { touched = true; map.zoomOut(); }],
        ['gps', 'Centrar la ruta', () => { touched = false; frameRoute(map, el, 900); }]
      ];
      actions.forEach(([icon, label, action]) => {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'af-map-control';
        button.setAttribute('aria-label', label); button.title = label;
        const image = document.createElement('img');
        image.src = `assets/map-controls/${icon}.svg`; image.alt = ''; image.width = 20; image.height = 20;
        button.append(image); button.addEventListener('click', action); controls.append(button);
      });
      el.append(controls, status);
      const marker = (type, label, html, options) => {
        const pin = document.createElement('span');
        pin.className = `af-map-pin ${type}`; pin.innerHTML = html; pin.setAttribute('aria-label', label);
        const handle = new maplibregl.Marker({element: pin, ...options}).setLngLat(route[0]).addTo(map);
        markerHandles.push([type, handle, pin]);
        return pin;
      };
      const markerHandles = [];
      // Origen, final de la ruta (anillo tenue si aún no llega) y el pin con la ubicación actual de la guía.
      const placeMarkers = () => {
        const cut = progressOf(el), here = pointAt(route, cut);
        markerHandles.forEach(([type, handle, pin]) => {
          handle.setLngLat(type === 'origin' ? route[0] : type === 'end' ? route.at(-1) : here);
          if (type === 'end') pin.hidden = cut >= 1;
        });
      };
      marker('origin', 'Origen', '<span></span>', {anchor: 'center', pitchAlignment: 'map', rotationAlignment: 'map'});
      marker('end', 'Destino', '<span></span>', {anchor: 'center', pitchAlignment: 'map', rotationAlignment: 'map'});
      const ripple = marker('ripple', '', '<span></span>', {anchor: 'center', pitchAlignment: 'map', rotationAlignment: 'map'}).firstElementChild;
      ripple.parentElement.removeAttribute('aria-label'); ripple.parentElement.setAttribute('aria-hidden', 'true');
      const here = marker('destination', 'Ubicación actual del envío', PIN(), {anchor: 'bottom'});
      // Mientras la persona mueve el mapa, el pin flota; al soltarlo, se asienta sobre la ubicación.
      map.on('movestart', event => { if (event.originalEvent) here.classList.add('is-lifted'); });
      map.on('moveend', () => here.classList.remove('is-lifted'));
      placeMarkers();
      map.on('style.load', () => drawRoute(map, route, progressOf(el)));
      document.addEventListener('antonia:theme', () => { if (el.isConnected) map.setStyle(styleUrl(), {diff: false}); });
      map.once('load', () => {
        ready = true;
        el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        frameRoute(map, el, 1600);
        glow = drawGlow(map, () => nearTail(sliceRoute(route, progressOf(el))));
        el.__restartRoute = animateRoute(map, el, glow, () => ripple.animate([{transform: 'scale(.3)', opacity: .7}, {transform: 'scale(1)', opacity: 0}], {duration: 900, easing: 'cubic-bezier(.2, .7, .3, 1)'}));
      });
      map.on('error', () => { el.dataset.mapError = 'true'; });
      el.addEventListener('antonia:panel', () => { if (!touched && ready) frameRoute(map, el, 600); });
      // Cambio de guía: nueva ruta con la misma transición de entrada (vista baja que se abre hasta la ruta completa).
      el.addEventListener('antonia:route', event => {
        const detail = typeof event.detail === 'string' ? {route: event.detail} : event.detail || {};
        if (!detail.route || (detail.route === el.dataset.route && String(detail.progress) === el.dataset.progress)) return;
        el.dataset.route = detail.route;
        if (detail.progress != null) el.dataset.progress = detail.progress;
        route = routeOf(el);
        map.getSource('ruta-ejemplo')?.setData({type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: route}});
        setProgress(map, progressOf(el));
        placeMarkers();
        glow?.refresh();
        touched = false;
        if (!ready) return;
        if (!calm.matches) map.jumpTo({center: pointAt(route, progressOf(el)), zoom: 10, pitch: 20, bearing: ENTRY_BEARING});
        frameRoute(map, el, 1600);
        el.__restartRoute?.();
      });
      let width = el.clientWidth;
      if ('ResizeObserver' in window) new ResizeObserver(() => {
        map.resize();
        if (el.clientWidth !== width) { width = el.clientWidth; if (!touched && ready) frameRoute(map, el, 0); }
      }).observe(el);
    });
  }

  // Mapa para elegir un punto Inter cercano (cambio «Recoger en punto Inter»). Misma base y controles que el seguimiento.
  window.AntoniaPointsMap = {
    create(el, points, onSelect) {
      let map = null, selected = '', markers = new Map(), userMarker = null;
      const pinHTML = name => PIN(`<span class="af-point-label">${name.replace(/^Punto Inter\s*/i, '').replace(/^·\s*/, '')}</span>`);
      function paint() { markers.forEach((pin, name) => { const on = name === selected; pin.classList.toggle('is-selected', on); pin.setAttribute('aria-pressed', String(on)); }); }
      // Si un panel flota sobre el mapa (cambio con punto Inter), los puntos se encuadran en el espacio libre a su derecha.
      function panelInset() {
        const panel = el.closest('.af-chg-map')?.querySelector('.af-chg-panel');
        if (!panel) return 0;
        const box = el.getBoundingClientRect(), pr = panel.getBoundingClientRect();
        return pr.width && pr.right > box.left ? Math.min(Math.round(pr.right - box.left), Math.round(box.width * .6)) : 0;
      }
      function fitAll(duration) {
        if (!map) return;
        const bounds = points.reduce((b, p) => b.extend(p.at), new maplibregl.LngLatBounds(points[0].at, points[0].at));
        if (userMarker) bounds.extend(userMarker.getLngLat());
        map.fitBounds(bounds, {padding: {top: 70, right: 70, bottom: 50, left: 50 + panelInset()}, maxZoom: 16, duration: calm.matches ? 0 : duration});
      }
      function build() {
        if (map || !window.maplibregl || !el.isConnected || !el.clientWidth) return;
        map = new maplibregl.Map({container: el, style: styleUrl(), center: points[0].at, zoom: 15, pitch: 40, bearing: 0, cooperativeGestures: true, attributionControl: false});
        map.addControl(new maplibregl.AttributionControl({compact: true}), 'bottom-right');
        const controls = document.createElement('div');
        controls.className = 'af-map-controls';
        controls.setAttribute('role', 'group'); controls.setAttribute('aria-label', 'Controles del mapa');
        [['add', 'Acercar mapa', () => map.zoomIn()], ['minus', 'Alejar mapa', () => map.zoomOut()], ['gps', 'Ver puntos cerca de mí', () => {
          if (!navigator.geolocation) return fitAll(700);
          navigator.geolocation.getCurrentPosition(position => {
            const at = [position.coords.longitude, position.coords.latitude];
            if (!userMarker) { const me = document.createElement('span'); me.className = 'af-map-pin origin af-point-me'; me.innerHTML = '<span></span>'; me.setAttribute('aria-label', 'Tu ubicación'); userMarker = new maplibregl.Marker({element: me, anchor: 'center'}).setLngLat(at).addTo(map); }
            else userMarker.setLngLat(at);
            fitAll(900);
          }, () => fitAll(700), {timeout: 8000});
        }]].forEach(([icon, label, action]) => {
          const button = document.createElement('button');
          button.type = 'button'; button.className = 'af-map-control'; button.setAttribute('aria-label', label); button.title = label;
          button.innerHTML = `<img src="assets/map-controls/${icon}.svg" alt="" width="20" height="20">`;
          button.addEventListener('click', action); controls.append(button);
        });
        el.append(controls);
        points.forEach(point => {
          const pin = document.createElement('button');
          pin.type = 'button'; pin.className = 'af-map-pin destination af-point-pin';
          pin.innerHTML = pinHTML(point.name); pin.setAttribute('aria-label', `Elegir ${point.name}`);
          pin.addEventListener('click', event => { event.stopPropagation(); onSelect?.(point.name); });
          liftOnPress(pin);
          markers.set(point.name, pin);
          new maplibregl.Marker({element: pin, anchor: 'bottom'}).setLngLat(point.at).addTo(map);
        });
        paint();
        map.once('load', () => { el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); fitAll(0); });
        if ('ResizeObserver' in window) new ResizeObserver(() => map.resize()).observe(el);
      }
      return {
        el,
        mount() { requestAnimationFrame(() => { build(); map?.resize(); }); },
        setSelected(name) {
          const changed = name !== selected;
          selected = name || ''; paint();
          const point = points.find(p => p.name === selected);
          if (map && point && changed) map.easeTo({center: point.at, padding: {top: 0, right: 0, bottom: 0, left: panelInset()}, zoom: Math.max(map.getZoom(), 16), duration: calm.matches ? 0 : 700, easing: t => 1 - Math.pow(1 - t, 3)});
        }
      };
    }
  };
  new MutationObserver(initialize).observe(document.documentElement, {childList: true, subtree: true});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize); else initialize();
})();
