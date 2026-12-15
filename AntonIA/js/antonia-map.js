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
  // Vista como la referencia (prueba-web-olive): cerca, a nivel de calles, inclinada y girada; centrada en la ubicación actual de la guía.
  const PITCH = 58, BEARING = 48, ENTRY_BEARING = 0, NEAR_ZOOM = 11.8;
  const LOOP = 3400, TRAVEL = .74, TAIL = .34; // Duración del bucle, parte que dura el viaje y largo de la estela (fracción de la ruta).
  const ACCENT = '126,79,255'; // El destello que recorre el tramo hecho usa el color accent (#7e4fff).
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // El mapa sigue el tema: base oscura con ruta blanca, o base clara con ruta oscura.
  const light = () => document.documentElement.dataset.theme === 'light';
  const styleUrl = () => `https://tiles.openfreemap.org/styles/${light() ? 'positron' : 'dark'}`;
  const PIN = '<svg width="36" height="46" viewBox="0 0 36 46" aria-hidden="true"><path class="pin-body" d="M18 1.5c9.1 0 16.5 7.2 16.5 16.2 0 9.5-8.4 14.2-13.6 22.9-.9 1.6-1.6 3.9-2.9 3.9s-2-2.3-2.9-3.9C9.9 31.900 1.5 27.2 1.5 17.700 1.5 8.700 8.900 1.500 18 1.500Z"/></svg><img src="assets/logo.svg" width="11" height="16" alt="">';

  // Intensidad de la estela a una distancia d del frente: corte rápido adelante y cola larga atrás.
  const trail = d => d > 0 ? Math.max(0, 1 - d / .012) : Math.pow(Math.max(0, 1 + d / TAIL), 2.4);
  function gradient(head, rgb, peak, cut = 1) {
    const stops = [...new Set([0, ...[-1, -.8, -.62, -.46, -.32, -.2, -.1, -.04].map(k => head + k * TAIL * cut), head, head + .012, cut, Math.min(1, cut + .0005), 1].filter(x => x >= 0 && x <= 1).map(x => Math.round(x * 1e4) / 1e4))].sort((a, b) => a - b);
    return ['interpolate', ['linear'], ['line-progress'], ...stops.flatMap(x => [x, `rgba(${rgb},${(x > cut ? 0 : trail((x - head) / Math.max(cut, .05)) * peak).toFixed(3)})`])];
  }
  // Grosores que escalan con el zoom: de cerca la ruta brilla ancha; de lejos (rutas entre ciudades) se afina y no se ve borrosa.
  const byZoom = (far, mid, near) => ['interpolate', ['linear'], ['zoom'], 6, far, 10, mid, 14, near];
  // Recorrido hecho: línea encendida hasta donde va el envío. Lo que falta: línea punteada tenue (deshabilitada).
  function traveledGradient(ink, cut) {
    if (cut >= 1) return ['interpolate', ['linear'], ['line-progress'], 0, `rgba(${ink},.95)`, 1, `rgba(${ink},.75)`];
    const c = Math.max(.0005, cut);
    return ['interpolate', ['linear'], ['line-progress'], 0, `rgba(${ink},.95)`, c, `rgba(${ink},.8)`, Math.min(1, c + .0005), `rgba(${ink},0)`, 1, `rgba(${ink},0)`];
  }
  function drawRoute(map, route, cut = 1) {
    if (map.getSource('ruta-ejemplo')) return;
    const ink = light() ? '29,28,28' : '254,254,254';
    const layer = (id, paint, layout = {}) => map.addLayer({id, type: 'line', source: 'ruta-ejemplo', layout: {'line-cap': 'round', 'line-join': 'round', ...layout}, paint});
    map.addSource('ruta-ejemplo', {type: 'geojson', lineMetrics: true, data: {type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: route}}});
    layer('ruta-pendiente', {'line-color': `rgba(${ink},.62)`, 'line-width': byZoom(2.5, 3, 4), 'line-dasharray': [1.6, 1.6]}, {'line-cap': 'butt'});
    layer('ruta', {'line-gradient': traveledGradient(ink, cut), 'line-width': byZoom(2.5, 3.5, 5)});
    layer('destello', {'line-gradient': gradient(-1, ACCENT, 0, cut), 'line-width': byZoom(2.5, 3.5, 5), 'line-blur': 0});
  }
  function setProgress(map, cut) {
    if (!map.getLayer('ruta')) return;
    map.setPaintProperty('ruta', 'line-gradient', traveledGradient(light() ? '29,28,28' : '254,254,254', cut), {validate: false});
  }

  function animateRoute(map, el, arrive) {
    let raf = 0, visible = false, start = 0, arrived = false;
    const active = () => visible && !document.hidden && !calm.matches && !el.closest('.is-past');
    function frame(now) {
      raf = 0;
      if (!active() || !el.isConnected) { start = 0; return paint(-1); }
      start ||= now;
      const t = ((now - start) % LOOP) / LOOP, k = Math.min(1, t / TRAVEL);
      // Arranca y llega suave; al llegar, la estela termina de entrar en el destino.
      const eased = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const out = Math.max(0, (t - TRAVEL) / (1 - TRAVEL));
      const cut = progressOf(el);
      paint((eased + out * TAIL) * cut, 1 - out, cut);
      if (k < 1) arrived = false; else if (!arrived) { arrived = true; arrive(); }
      raf = requestAnimationFrame(frame);
    }
    function paint(head, power = 1, cut = progressOf(el)) {
      if (!map.getLayer('destello')) return;
      map.setPaintProperty('destello', 'line-gradient', gradient(head, ACCENT, power, cut), {validate: false});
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
      marker('destination', 'Ubicación actual del envío', PIN, {anchor: 'bottom', offset: [0, 2]});
      placeMarkers();
      map.on('style.load', () => drawRoute(map, route, progressOf(el)));
      document.addEventListener('antonia:theme', () => { if (el.isConnected) map.setStyle(styleUrl(), {diff: false}); });
      map.once('load', () => {
        ready = true;
        el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        frameRoute(map, el, 1600);
        el.__restartRoute = animateRoute(map, el, () => ripple.animate([{transform: 'scale(.3)', opacity: .7}, {transform: 'scale(1)', opacity: 0}], {duration: 900, easing: 'cubic-bezier(.2, .7, .3, 1)'}));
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
      const pinHTML = name => `${PIN}<span class="af-point-label">${name.replace(/^Punto Inter\s*/i, '').replace(/^·\s*/, '')}</span>`;
      function paint() { markers.forEach((pin, name) => { const on = name === selected; pin.classList.toggle('is-selected', on); pin.setAttribute('aria-pressed', String(on)); }); }
      function fitAll(duration) {
        if (!map) return;
        const bounds = points.reduce((b, p) => b.extend(p.at), new maplibregl.LngLatBounds(points[0].at, points[0].at));
        if (userMarker) bounds.extend(userMarker.getLngLat());
        map.fitBounds(bounds, {padding: {top: 70, right: 70, bottom: 50, left: 50}, maxZoom: 16, duration: calm.matches ? 0 : duration});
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
          if (map && point && changed) map.easeTo({center: point.at, zoom: Math.max(map.getZoom(), 16), duration: calm.matches ? 0 : 700, easing: t => 1 - Math.pow(1 - t, 3)});
        }
      };
    }
  };
  new MutationObserver(initialize).observe(document.documentElement, {childList: true, subtree: true});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize); else initialize();
})();
