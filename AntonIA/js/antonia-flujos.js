// AntonIA · flujos de conversación (cotizador, Sigue tu envío, cambios con validación OTP).
// Se conecta al chat del home sin modificarlo: el home publica la burbuja del usuario en #conversation
// y este módulo responde debajo con mensajes, tarjetas, carruseles y formularios.
// Fuentes: Figma AntonIA (6wbKosNz4o1MMZOrJ9OTEi), portal de cambios y «Matriz Cambios Q2-2026».
(() => {
  'use strict';
  const form = document.querySelector('#composer');
  const input = document.querySelector('#message');
  const conv = document.querySelector('#conversation');
  const home = document.querySelector('#home');
  if (!form || !input || !conv || !home) return;
  const A = 'assets/flujos/';

  /* ======== Utilidades ======== */
  const fmt = n => '$' + Math.round(n).toLocaleString('es-CO');
  const hhmm = () => new Intl.DateTimeFormat('es-CO', {hour: '2-digit', minute: '2-digit', hour12: false}).format(new Date());
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const cap = s => s.trim().replace(/^\p{L}/u, c => c.toUpperCase());
  const norm = x => String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ======== Datos del cotizador ======== */
  const SERVICES = [
    {name: 'Mensajería expresa', days: '1 Dia hábil', base: 18000, kg: 2000},
    {name: 'Mensajería estándar', days: '2 Días hábiles', base: 12000, kg: 1450},
    {name: 'Paquete nacional', days: '3 Días hábiles', base: 10500, kg: 1200},
    {name: 'Carga terrestre', days: '4 Días hábiles', base: 9000, kg: 980},
    {name: 'Carga económica', days: '6 Días hábiles', base: 7500, kg: 820}
  ];

  /* ======== Cambios de envío · portal de cambios + Matriz Cambios Q2-2026 ======== */
  const CAMBIOS = {dir: 'Cambiar dirección', ciudad: 'Cambiar ciudad', reprog: 'Reprogramar entrega', nuevo: 'Nuevo intento de entrega', dest: 'Cambiar destinatario', vecino: 'Entregar a un vecino', punto: 'Recoger en punto Inter', tercero: 'Autorizar recogida en punto Inter', factura: 'Modificar factura electrónica', origen: 'Devolver envío al remitente', pago: 'Hacer pago anticipado', valor: 'Modificar valor a cobrar', retener: 'Retener entrega'};
  const DESC = {valor: 'Ajusta el monto a recaudar', dir: 'Envía el paquete a otro destino', ciudad: 'Envía el paquete a otra ciudad', reprog: 'Elige una nueva fecha', nuevo: 'Pide una nueva visita', dest: 'Cambia datos de quien recibe', vecino: 'Autoriza a alguien cercano', punto: 'Reclámalo en nuestra oficina', tercero: 'Autoriza a alguien a recogerlo', factura: 'Cambia datos de facturación', origen: 'Regresa el paquete al origen', pago: 'Paga en línea antes de recibir', retener: 'Guárdalo hasta que puedas recibirlo'};
  const ORDEN = ['reprog', 'dir', 'pago', 'punto', 'nuevo', 'vecino', 'tercero', 'ciudad', 'dest', 'factura', 'origen'];
  const ORDEN_REM = ['dir', 'dest', 'valor', 'reprog', 'ciudad', 'retener', 'vecino', 'punto', 'tercero', 'nuevo', 'pago', 'factura', 'origen'];
  const COBRO = false; // La guía de ejemplo es «Entrega en dirección ・ Sin cobro».
  // Hoja «Cambios por estado logístico»: ciudad, dir, vecino, punto, tercero, origen, dest, valor, nuevo, reprog, retener, pago.
  const MCOLS = ['ciudad', 'dir', 'vecino', 'punto', 'tercero', 'origen', 'dest', 'valor', 'nuevo', 'reprog', 'retener', 'pago'];
  const ESTADOS = [
    ['En alistamiento', '111110110111'], ['Recibimos tu envío', '111110110111'], ['En bodega de origen', '111110110111'],
    ['Viajando al destino', '111110110111'], ['En bodega de destino', '000010010001'], ['Viajando al destino (reparto)', '011100010001'],
    ['En reparto', '111111110111'], ['1a entrega fallida', '111110111111'], ['2a entrega fallida', '111110110111'],
    ['Última entrega fallida', '111110110111'], ['Nuevo intento', '000000000000'], ['Esperando tu acción', '111110110111'],
    ['Recoge en oficina', '111110110111'], ['Entregamos tu envío', '001110000001'], ['Envío en devolución', '111110111111'],
    ['Devuelto al remitente', '000000000001'], ['En reprogramación', '000000000001'], ['Novedad encontrada', '000000000000'], ['Envío anulado', '000000000000']
  ];
  // Hoja «Combinaciones»: veces que se puede ejecutar cada cambio (dato por validar).
  const VECES = {
    remitente: {ciudad: 2, dir: 2, origen: 1, vecino: 2, tercero: 2, dest: 1, factura: 1, valor: 2, nuevo: 1, reprog: 2, retener: 2, punto: 2, pago: 1},
    destinatario: {ciudad: 2, dir: 2, origen: 1, vecino: 2, tercero: 2, dest: 0, factura: 2, valor: 0, nuevo: 2, reprog: 2, retener: 0, punto: 2, pago: 1}
  };
  // Hoja «Cobros Cambios v1».
  const COBRA = {ciudad: ['Nequi', 'PSE', 'InterPay'], reprog: ['Nequi', 'PSE'], retener: ['Nequi', 'PSE'], valor: ['Nequi', 'PSE']};
  const CIUDADES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena', 'Bucaramanga', 'Pereira', 'Manizales'];
  const TIPOS_DOC = ['Cédula de ciudadanía', 'Cédula de extranjería', 'Pasaporte', 'NIT'];
  const FECHAS = ['Jueves 12 de noviembre', 'Viernes 13 de noviembre', 'Sábado 14 de noviembre', 'Lunes 16 de noviembre'];
  const FRANJAS = ['Mañana · 8 a.m. a 12 m.', 'Tarde · 12 m. a 6 p.m.', 'Todo el día · 8 a.m. a 6 p.m.'];
  const VIVIENDA = ['Casa', 'Apartamento', 'Conjunto', 'Portería inteligente', 'Finca'];
  const PUNTOS = ['Punto Inter Abejorral · Centro', 'Punto Inter Abejorral · Parque principal'];
  // Campo: [tipo, etiqueta, opciones|placeholder, opcional]. Tipos: in, dd, ta, ro (solo lectura), h (sección), note.
  const FORMS = {
    dir: {t: 'Edita o ingresa la dirección de entrega', ok: 'Guardar', q: '¿Esta es la nueva dirección?', cf: 'Confirmar dirección', f: [['ro', 'Ciudad', 'Abejorral'], ['in', 'Dirección', 'Ej.: Calle 10 # 43-20'], ['in', 'Complemento de la dirección', 'Apto, torre, casa (opcional)', 1], ['in', 'Barrio', 'Ej.: Centro'], ['dd', 'Tipo de vivienda', VIVIENDA, 1]]},
    ciudad: {t: 'Elige la nueva ciudad y la dirección de entrega', ok: 'Guardar', q: '¿Esta es la nueva ciudad?', cf: 'Confirmar ciudad', f: [['dd', 'Ciudad', CIUDADES], ['in', 'Dirección', 'Ej.: Calle 10 # 43-20'], ['in', 'Complemento de la dirección', 'Apto, torre, casa (opcional)', 1], ['in', 'Barrio', 'Ej.: El Poblado'], ['dd', 'Tipo de vivienda', VIVIENDA, 1]]},
    reprog: {t: 'Elige la nueva fecha de entrega', ok: 'Reprogramar entrega', q: '¿Reprogramamos tu entrega?', f: [['dd', 'Fecha de entrega', FECHAS], ['dd', 'Franja horaria', FRANJAS], ['ta', 'Indicaciones para el mensajero', 'Ej.: dejar en portería', 1]]},
    nuevo: {t: 'Confirma los datos para la nueva visita', ok: 'Solicitar nuevo intento', q: '¿Solicitamos un nuevo intento de entrega?', f: [['ro', 'Dirección de entrega', 'Abejorral · dirección registrada'], ['dd', 'Fecha de la visita', FECHAS], ['dd', 'Franja horaria', FRANJAS], ['ta', 'Indicaciones para el mensajero', 'Ej.: timbrar en el apto 302', 1]]},
    dest: {t: 'Datos de quien recibe', ok: 'Guardar', q: '¿Este es el nuevo destinatario?', f: [['in', 'Nombre completo', 'Ej.: Andrés Gómez'], ['dd', 'Tipo de documento', TIPOS_DOC.slice(0, 3)], ['in', 'Número de documento', 'Ej.: 1020304050', 0, 'numeric'], ['in', 'Celular', 'Ej.: 300 000 0000', 0, 'tel'], ['in', 'Correo electrónico', 'Ej.: andres@correo.com', 0, 'email'], ['h', 'Dirección de entrega'], ['dd', 'Ciudad', CIUDADES], ['in', 'Dirección', 'Ej.: Calle 10 # 43-20'], ['in', 'Complemento de la dirección', 'Apto, torre, casa', 1], ['in', 'Barrio', 'Ej.: Chapinero'], ['dd', 'Tipo de vivienda', VIVIENDA]]},
    vecino: {t: 'Ingresa los datos del vecino', ok: 'Guardar', q: '¿Entregamos tu envío a este vecino?', f: [['in', 'Nombre completo', 'Ej.: Martha Ruiz'], ['in', 'Número de documento', 'Ej.: 52123456', 0, 'numeric'], ['in', 'Celular', 'Ej.: 300 000 0000', 0, 'tel'], ['in', 'Apartamento o casa del vecino', 'Ej.: Torre 1, apto 402']]},
    punto: {t: 'Elige el punto Inter donde lo recogerás', ok: 'Guardar', q: '¿Recogerás tu envío en este punto?', f: [['ro', 'Ciudad', 'Abejorral'], ['dd', 'Punto Inter', PUNTOS], ['note', 'Horario de atención: lunes a sábado de 8 a.m. a 6 p.m. Presenta tu documento al recogerlo.']]},
    tercero: {t: 'Ingresa los datos de quien recogerá el envío', ok: 'Guardar', q: '¿Autorizas a esta persona?', f: [['in', 'Nombre completo', 'Ej.: Juan Pérez'], ['dd', 'Tipo de documento', TIPOS_DOC.slice(0, 3)], ['in', 'Número de documento', 'Ej.: 1020304050', 0, 'numeric'], ['in', 'Celular', 'Ej.: 300 000 0000', 0, 'tel']]},
    factura: {t: 'Actualiza los datos de facturación', ok: 'Guardar', q: '¿Actualizamos tu factura electrónica?', f: [['dd', 'Tipo de persona', ['Persona natural', 'Persona jurídica']], ['dd', 'Tipo de documento', TIPOS_DOC], ['in', 'Número de documento o NIT', 'Ej.: 900123456', 0, 'numeric'], ['in', 'Nombre o razón social', 'Ej.: Camila Rodríguez'], ['in', 'Correo electrónico', 'Ej.: camila@correo.com', 0, 'email']]},
    origen: {t: 'Cuéntanos por qué quieres devolverlo', ok: 'Solicitar devolución', q: '¿Devolvemos el envío al remitente?', f: [['note', 'El envío regresará al remitente en Medellín. Te avisaremos por WhatsApp cuando salga de nuestra bodega.'], ['dd', 'Motivo de la devolución', ['Ya no necesito el producto', 'El pedido llegó tarde', 'Compré por error', 'Otro motivo']], ['ta', 'Observaciones', 'Cuéntanos más (opcional)', 1]]},
    retener: {t: 'Elige hasta cuándo guardamos tu envío', ok: 'Retener entrega', q: '¿Retenemos tu envío?', f: [['note', 'Tu envío se quedará en nuestra bodega y no saldrá a reparto hasta la fecha que elijas.'], ['dd', 'Retener hasta', FECHAS], ['ta', 'Motivo', 'Cuéntanos por qué (opcional)', 1]]},
    valor: {t: 'Actualiza el valor que cobraremos al entregar', ok: 'Guardar', q: '¿Actualizamos el valor a cobrar?', f: [['ro', 'Valor actual', '$0'], ['in', 'Nuevo valor a cobrar', 'Ej.: $25.000', 0, 'numeric'], ['dd', 'Motivo del ajuste', ['Descuento al cliente', 'Error en el valor registrado', 'Cambio en el pedido', 'Otro motivo']]]}
  };

  /* ======== Estado ======== */
  // Estado logístico de la guía de ejemplo: ?estado=en-reparto (por defecto «En bodega de origen»).
  function estadoInicial() {
    const q = new URLSearchParams(location.search).get('estado');
    if (!q) return 2;
    const i = ESTADOS.findIndex(e => norm(e[0]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') === norm(q));
    return i >= 0 ? i : 2;
  }
  const S = {step: 0, busy: false, d: {}, quote: null, tr: null, est: estadoInicial(), voiceTurn: false, voicePending: false};
  const estado = () => ESTADOS[S.est];
  const permEstado = id => {
    const b = estado()[1];
    if (id === 'factura') return /1/.test(b); // Factura no está en la hoja de estados.
    const i = MCOLS.indexOf(id); return i >= 0 && b[i] === '1';
  };
  const rolDe = () => (S.tr && S.tr.role) || 'destinatario';
  const usos = id => ((S.tr && S.tr.hechos) || {})[id] || 0;
  const agotado = id => usos(id) >= (VECES[rolDe()][id] || 0);
  function cambiosRol() {
    const r = rolDe(), base = r === 'remitente' ? ORDEN_REM : (COBRO ? ORDEN : ORDEN.filter(id => id !== 'pago').concat(['pago']));
    return base.filter(id => VECES[r][id] > 0 && permEstado(id) && (id !== 'valor' || COBRO));
  }
  function findCambio(text) {
    const k = norm(text);
    if (/reten|retener|guard/.test(k)) return 'retener';
    return Object.keys(CAMBIOS).find(id => k.includes(norm(CAMBIOS[id]))) ||
      (/direcci/.test(k) ? 'dir' : /reprogram/.test(k) ? 'reprog' : /devol/.test(k) ? 'origen' : /factura/.test(k) ? 'factura' : /vecino/.test(k) ? 'vecino' : null);
  }

  /* ======== Parsers del cotizador ======== */
  function parseRoute(t) {
    const normalized = norm(t);
    const hits = [];
    for (const city of cityNames.slice().sort((a, b) => b.length - a.length)) {
      const name = norm(city), pattern = new RegExp(`(?:^|[^a-z])(${name})(?=$|[^a-z])`, 'g');
      for (const match of normalized.matchAll(pattern)) {
        const start = match.index + match[0].length - match[1].length, end = start + name.length;
        if (!hits.some(hit => start < hit.end && end > hit.start)) hits.push({city, start, end});
      }
    }
    hits.sort((a, b) => a.start - b.start);
    if (hits.length >= 2) return {o: hits[0].city, d: hits[1].city};
    const m = t.replace(/[.¿?¡!]/g, '').match(/(?:^|\b)(?:de(?:sde)?\s+)?([\p{L} ]+?)\s*(?:\s+(?:a|hasta|hacia|para)\s+|\s*[-→]\s*)([\p{L} ]+)$/iu);
    if (!m) return null;
    const clean = s => cap(s.replace(/^(el|la|los|las)\s+/i, '').replace(/\b(envío|enviar|quiero|un|desde)\b/gi, '').replace(/\s+/g, ' ').trim().replace(/^(de|desde)\s+/i, ''));
    const o = clean(m[1]), d = clean(m[2]);
    return o && d ? {o, d} : null;
  }
  function parseItem(t) {
    const w = t.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|kilo|kilos|kilogramos)\b/i);
    if (!w) return null;
    const kg = parseFloat(w[1].replace(',', '.'));
    const dm = t.match(/(\d+(?:[.,]\d+)?)\s*(?:cm)?\s*[x×por]+\s*(\d+(?:[.,]\d+)?)\s*(?:cm)?\s*[x×por]+\s*(\d+(?:[.,]\d+)?)/i);
    let name = t.split(/\s+de\s+\d|,|\d/)[0].replace(/^(una|un|el|la|es|enviar|quiero enviar)\s+/i, '').trim();
    name = cap(name || 'Paquete').split(' ').slice(0, 2).join(' ');
    const dims = dm ? [dm[1], dm[2], dm[3]].map(v => parseFloat(v.replace(',', '.'))) : null;
    const vol = dims ? dims[0] * dims[1] * dims[2] / 5000 : 0;
    return {name, kg, dims, vol, bill: Math.max(kg, vol)};
  }
  function parseValue(t) {
    const m = t.replace(/\s/g, '').match(/\$?(\d{1,3}(?:[.,]\d{3})+|\d{4,})/);
    if (!m) return null;
    const v = parseInt(m[1].replace(/[.,]/g, ''), 10);
    const cod = /casa|contra\s*entrega/i.test(t) && !/\b(sin|no)\b[^,]*casa/i.test(t);
    return {v, cod};
  }
  function price(svc, d) {
    const flete = Math.round((svc.base + svc.kg * d.item.bill) / 100) * 100;
    const seguro = Math.max(900, Math.round(d.value * 0.0012 / 100) * 100);
    const cod = d.cod ? Math.round(d.value * 0.014 / 100) * 100 : 0;
    return {flete, seguro, cod, total: flete + seguro + cod};
  }

  /* ======== Piezas de la conversación (HTML) ======== */
  const arrow = `<img class="af-arrow" src="${A}arrow-right.svg" width="20" height="20" alt="hacia">`;
  const quoteArrow = `<img class="af-arrow" src="assets/option-card/quote-arrow.svg" width="20" height="20" alt="hacia">`;
  function cardHTML(kind, interactive = false) {
    const d = S.d, q = S.quote;
    let h = '<div class="af-card af-quote-card">';
    h += kind === 'result'
      ? `<div class="af-pair"><span class="af-strong">${esc(q.svc.name)}</span><span class="af-chip">${esc(q.svc.days)}</span></div>`
      : '<div class="af-pair"><span class="af-strong">Cotización de envío</span><span class="af-chip">En preparación</span></div>';
    if (d.route) h += `<div class="af-pair"><div class="af-f"><span class="af-lbl">Origen</span><span class="af-val">${esc(d.route.o)}</span></div>${quoteArrow}<div class="af-f af-r"><span class="af-lbl">Destino</span><span class="af-val">${esc(d.route.d)}</span></div></div>`;
    h += `<div class="af-pair"><div class="af-f"><span class="af-lbl">Contenido</span><span class="af-val${d.item ? '' : ' af-pending'}">${d.item ? `${esc(d.item.name)}<span class="af-w">${d.item.weightLabel ? esc(d.item.weightLabel) : `${String(d.item.kg).replace('.', ',')} kg.`}</span>` : 'Por definir'}</span></div><div class="af-f af-r"><span class="af-lbl">Valor declarado</span><span class="af-val${d.value != null ? '' : ' af-pending'}">${d.value != null ? fmt(d.value) : 'Por definir'}</span></div></div>`;
    h += `<div class="af-pair"><span class="af-strong">Pago en casa</span>${interactive ? `<label class="af-toggle-row"><span>${d.cod ? 'Activo' : 'Inactivo'}</span><input type="checkbox" role="switch" aria-label="Pago en casa" data-artifact-cod ${d.cod ? 'checked' : ''}></label>` : `<span class="af-strong${d.cod ? ' af-quote-active' : ''}">${d.cod ? 'Activo' : 'Inactivo'}</span>`}</div>`;
    if (kind === 'result') {
      const p = q.p;
      h += `<div class="af-fees"><div class="af-pair"><span>Flete${d.item.vol > d.item.kg ? ' · ' + String(Math.round(d.item.bill * 10) / 10).replace('.', ',') + ' kg vol.' : ''}</span><span>${fmt(p.flete)}</span></div><div class="af-pair"><span>Seguro</span><span>${fmt(p.seguro)}</span></div>${p.cod ? `<div class="af-pair"><span>Comisión pago en casa</span><span>${fmt(p.cod)}</span></div>` : ''}</div>`;
      h += `<div class="af-total"><span>Costo aproximado</span><span>${fmt(p.total)}</span></div>`;
    } else {
      h += '<div class="af-fees"><div class="af-pair"><span>Flete</span><span class="af-pending">—</span></div><div class="af-pair"><span>Seguro</span><span class="af-pending">—</span></div></div><div class="af-total"><span>Costo aproximado</span><span class="af-pending">Por calcular</span></div>';
    }
    return h + '</div>';
  }
  function routeCard(route) {
    const city = (key, label) => {
      const value = route?.[key];
      const content = `<span class="af-lbl">${label}</span><span class="af-val${value ? '' : ' af-placeholder'}">${value ? esc(value) : 'Elige la ciudad'}</span>`;
      return route ? `<div class="af-f${key === 'd' ? ' af-r' : ''}">${content}</div>` : `<button type="button" class="af-f af-route-choice${key === 'd' ? ' af-r' : ''}" data-route-city="${key}" aria-label="Seleccionar ${label.toLowerCase()}" aria-haspopup="listbox" aria-expanded="false">${content}</button>`;
    };
    return `<div class="af-card af-progress af-quote-card"><div class="af-pair">${city('o', 'Origen')}${quoteArrow}${city('d', 'Destino')}</div></div>`;
  }
  function progressHTML(showControls = false) {
    const d = S.d;
    if (S.step === 2 && d.route) return routeCard(d.route);
    if (S.step === 3 && d.item && !showControls) return `<div class="af-card af-progress af-quote-card"><div class="af-f"><span class="af-lbl">Contenido</span><span class="af-val">${esc(d.item.name)}<span class="af-w">${d.item.weightLabel ? esc(d.item.weightLabel) : `${String(d.item.kg).replace('.', ',')} kg.`}</span></span></div></div>`;
    if ((S.step === 4 && d.value != null) || showControls) {
      const value = d.value ?? 45000;
      return `<div class="af-card af-progress af-quote-card af-quote-controls"><label class="af-f" for="af-declared-range"><span class="af-lbl">Valor declarado</span><output class="af-val" data-declared-output>${fmt(value)}</output></label><input id="af-declared-range" aria-label="Valor declarado" type="range" min="45000" max="2000000" step="1" value="${value}" data-quote-range><div class="af-range-labels"><span>${fmt(45000)}</span><span>${fmt(2000000)}</span></div>${showControls ? '<button type="button" class="af-frm-ok" data-quote-continue>Continuar</button>' : ''}</div>`;
    }
    return '';
  }
  const PARCEL_SIZES = [
    {id: 'documento', label: 'Documento', weight: 'Hasta 1 kg', min: 0, max: 1, dims: null, icon: 'assets/rate-document.svg'},
    {id: 'pequeno', label: 'Pequeño', weight: 'Hasta 3 kg', min: 0, max: 3, dims: [30, 15, 16], icon: 'assets/rate-box.svg'},
    {id: 'mediano', label: 'Mediano', weight: '3–10 kg', min: 3, max: 10, dims: [50, 38, 42], icon: 'assets/rate-box.svg'},
    {id: 'grande', label: 'Grande', weight: '10–30 kg', min: 10, max: 30, dims: [164, 100, 20], icon: 'assets/rate-box.svg'}
  ];
  function parcelHTML() {
    const cards = PARCEL_SIZES.map(size => `<button type="button" class="af-svc af-choice af-parcel-option" data-parcel-size="${size.id}" aria-pressed="false"><span class="af-choice-badge">${esc(size.weight)}</span><span class="af-choice-copy"><span class="af-t">${esc(size.label)}</span><span class="af-s">${size.dims ? `${size.dims.join(' × ')} cm` : 'Documentos'}</span></span></button>`).join('');
    return `<div class="af-parcel-grid" data-parcel-options aria-label="Tamaño del envío">${cards}</div>`;
  }
  function finishParcel(item) {
    S.d.item = item; S.step = 3;
    conv.querySelectorAll('[data-parcel-options] button').forEach(button => { button.disabled = true; });
    agent(ask.value, [{t: 'card'}], [{t: 'quote-controls'}]);
  }
  const pager = n => `<div class="af-pager"><div class="af-dots">${Array.from({length: n}, (_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div><span>1 de ${n}</span></div>`;
  function servicesHTML() {
    const cards = SERVICES.map((s, i) => `<button type="button" class="af-svc af-choice" data-svc="${i}"><span class="af-choice-badge">${esc(s.days)}</span><span class="af-choice-copy"><span class="af-t">${esc(s.name)}</span><span class="af-p">${fmt(price(s, S.d).total)}</span></span></button>`).join('');
    return `<div class="af-carw"><div class="af-car af-choices">${cards}</div>${pager(SERVICES.length)}</div>`;
  }
  function optsHTML(rest) {
    const ids = cambiosRol().filter(id => !rest || !agotado(id));
    const cards = ids.map(id => `<button type="button" class="af-svc af-opt af-choice" data-opt="${id}"${agotado(id) ? ' disabled' : ''}>${COBRA[id] ? '<span class="af-choice-badge">Con costo</span>' : ''}<span class="af-choice-copy"><span class="af-t">${esc(CAMBIOS[id])}</span><span class="af-s">${esc(DESC[id])}</span></span></button>`).join('');
    return `<div class="af-carw"><div class="af-car af-choices">${cards}</div>${pager(ids.length)}</div>`;
  }
  const campos = id => {
    const f = FORMS[id].f.slice();
    if (COBRA[id]) f.push(['note', 'Este cambio tiene costo. Te enviaremos el valor y el enlace de pago por WhatsApp.'], ['dd', 'Medio de pago', COBRA[id]]);
    return f;
  };
  function formOk() {
    const t = S.tr, V = t.vals || {};
    return campos(t.form).every((f, i) => !['in', 'dd', 'ta'].includes(f[0]) || f[3] || String(V[i] || '').trim()) && !!V.tyc;
  }
  /* ======== Formulario sin campos de texto ========
     Lo que se escribe (dirección, nombre, documento, celular, correo…) llega por el campo principal, en un solo mensaje.
     La tarjeta muestra esos datos a medida que llegan; las listas se eligen tocando; los opcionales se pueden omitir. */
  const kindOf = l => /correo/i.test(l) ? 'email' : /celular/i.test(l) ? 'phone' : /documento|nit/i.test(l) ? 'doc' : /^direcci/i.test(l) ? 'addr' : /barrio/i.test(l) ? 'barrio' : /complemento|apartamento o casa/i.test(l) ? 'compl' : /nombre/i.test(l) ? 'name' : /valor/i.test(l) ? 'money' : 'free';
  const textFields = id => campos(id).map((f, i) => ({f, i, kind: kindOf(f[1]), opt: !!f[3]})).filter(x => ['in', 'ta'].includes(x.f[0]));
  const EJEMPLO = {
    dir: 'Carrera 50 # 12-30, barrio Centro, casa 2',
    ciudad: 'Calle 10 # 43-20, barrio El Poblado',
    dest: 'Andrés Gómez, 1020304050, 300 000 0000, andres@correo.com, Calle 10 # 43-20, barrio Laureles',
    vecino: 'Martha Ruiz, 52123456, 300 000 0000, casa 4',
    tercero: 'Juan Pérez, 1020304050, 300 000 0000',
    factura: '1020304050, Camila Rodríguez, camila@correo.com',
    valor: '$25.000',
    reprog: 'Dejar en portería', nuevo: 'Timbrar en el apto 302', origen: 'Ya no lo necesito', retener: 'Estaré de viaje'
  };
  const listar = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];
  const low = s => s.charAt(0).toLowerCase() + s.slice(1);
  function formPrompt(id) {
    const tf = textFields(id), req = tf.filter(x => !x.opt).map(x => low(x.f[1])), opt = tf.filter(x => x.opt).map(x => low(x.f[1]));
    const t = esc(FORMS[id].t) + '.';
    if (req.length) return `${t} Escribe en un solo mensaje ${esc(listar(req))}${opt.length ? `, y si quieres, ${esc(listar(opt))}` : ''}. Por ejemplo: <b>«${esc(EJEMPLO[id])}»</b>.`;
    if (opt.length) return `${t} Elige las opciones en la tarjeta. Si quieres, escribe ${esc(listar(opt))} en el campo de abajo.`;
    return `${t} Elige las opciones en la tarjeta.`;
  }
  let formSeq = 0;
  function formHTML() {
    const t = S.tr, id = t.form, F = FORMS[id], V = t.vals || (t.vals = {}), skip = t.skip || (t.skip = {}), n = ++formSeq;
    const next = textFields(id).find(x => !x.opt && !String(V[x.i] || '').trim());
    let h = `<form class="af-frm" data-form="${id}" novalidate>`;
    campos(id).forEach((f, i) => {
      const [k, l, a, opt] = f, v = String(V[i] || '').trim();
      if (k === 'h') h += `<div class="af-frm-h">${esc(l)}</div>`;
      else if (k === 'note') h += `<p class="af-frm-note">${esc(l)}</p>`;
      else if (k === 'ro') h += `<div class="af-fld af-ro"><span class="af-fl">${esc(l)}</span><span class="af-fv">${esc(a)}</span></div>`;
      else if (k === 'dd') {
        const gid = `af-g${n}-${i}`;
        h += `<div class="af-fld"><span class="af-fl" id="${gid}">${esc(l)}${opt ? ' <em>(opcional)</em>' : ''}</span><div class="af-chips" role="radiogroup" aria-labelledby="${gid}">${a.map(o => `<button type="button" class="af-pick" role="radio" aria-checked="${o === v}" data-pick="${i}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`;
      } else {
        const state = v ? 'is-done' : skip[i] ? 'is-skip' : next && next.i === i ? 'is-next' : '';
        const shown = v ? esc(v) : skip[i] ? 'Omitido' : opt ? 'Opcional · escríbelo en el campo de abajo' : 'Escríbelo en el campo de abajo';
        h += `<div class="af-slot ${state}"><div class="af-slot-t"><span class="af-fl">${esc(l)}${opt ? ' <em>(opcional)</em>' : ''}</span><span class="af-sv">${shown}</span></div>${opt && !v && !skip[i] ? `<button type="button" class="af-skip" data-skip="${i}">Omitir</button>` : ''}</div>`;
      }
    });
    return h + `<label class="af-tyc" for="af-f${n}-tyc"><input type="checkbox" id="af-f${n}-tyc" data-i="tyc"${V.tyc ? ' checked' : ''}><span>Acepto <u>términos y condiciones</u></span></label><button type="submit" class="af-frm-ok"${formOk() ? '' : ' disabled'}>${esc(F.ok)}</button></form>`;
  }
  function refreshForm(frm) {
    const tmp = document.createElement('div'); tmp.innerHTML = formHTML();
    frm.replaceWith(tmp.firstElementChild);
  }
  // Interpreta el mensaje del campo principal y llena los datos escritos del cambio.
  const LABEL = {
    email: /^(correo( electr[oó]nico)?|email|e-mail)\s*[:=]?\s*/i, phone: /^(celular|cel\.?|tel[eé]fono|m[oó]vil)\s*[:=]?\s*/i,
    doc: /^(n[uú]mero de documento( o nit)?|documento|c[eé]dula|cc|c\.c\.|nit|doc)\s*[:=]?\s*/i, addr: /^(direcci[oó]n|dir\.?)\s*[:=]\s*/i,
    barrio: /^barrio\s*[:=]?\s*/i, compl: /^complemento\s*[:=]?\s*/i, name: /^(nombre( completo)?|raz[oó]n social)\s*[:=]?\s*/i,
    money: /^(nuevo valor( a cobrar)?|valor)\s*[:=]?\s*/i, free: /^(indicaciones|observaciones|motivo)\s*[:=]?\s*/i
  };
  const VALID = {
    email: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    phone: v => /^3\d{9}$/.test(v.replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '')),
    doc: v => /^\d{5,11}$/.test(v.replace(/[.\s-]/g, '')),
    money: v => /\d{3,}/.test(v.replace(/\D/g, ''))
  };
  const NOMBRE_DATO = {email: 'el correo', phone: 'el celular (10 dígitos)', doc: 'el número de documento', money: 'el valor'};
  function normaliza(kind, v) {
    if (kind === 'phone') { const d = v.replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, ''); return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`; }
    if (kind === 'doc') return v.replace(/[.\s-]/g, '');
    if (kind === 'email') return v.replace(/\s+/g, '').toLowerCase();
    if (kind === 'money') return fmt(parseInt(v.replace(/\D/g, ''), 10));
    if (kind === 'name') return v.replace(/\s+/g, ' ').replace(/(^|\s)(\p{L})/gu, (m, s, c) => s + c.toUpperCase());
    return cap(v.replace(/\s+/g, ' '));
  }
  function detectKind(p) {
    const d = p.replace(/\D/g, '');
    if (/@/.test(p)) return 'email';
    if (/^[\d\s+().-]+$/.test(p) && /^(57)?3\d{9}$/.test(d)) return 'phone';
    if (/^\$/.test(p)) return 'money';
    if (/^(calle|cl\.?|carrera|cra\.?|kr\.?|cr\.?|avenida|av\.?|diagonal|dg\.?|transversal|tv\.?|autopista|v[ií]a|km)\b/i.test(p) || /#/.test(p)) return 'addr';
    if (/^(apto\.?|apartamento|torre|casa|interior|int\.?|bloque|piso|local|oficina|edificio)\b/i.test(p)) return 'compl';
    if (/^[\d.\s-]+$/.test(p) && d.length >= 5 && d.length <= 11) return 'doc';
    return null;
  }
  function fillFromText(text) {
    const t = S.tr, V = t.vals, skip = t.skip, tf = textFields(t.form);
    const empty = x => !String(V[x.i] || '').trim();
    const bad = new Set();
    const put = (x, v) => {
      v = v.trim(); if (!v) return false;
      if (VALID[x.kind] && !VALID[x.kind](v)) { bad.add(x.kind); return false; }
      V[x.i] = normaliza(x.kind, v); delete skip[x.i]; return true;
    };
    if (/^omit/i.test(text.trim())) { tf.filter(x => x.opt && empty(x)).forEach(x => { skip[x.i] = true; }); return {bad}; }
    const parts = text.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
    const labeled = p => Object.values(LABEL).some(re => re.test(p));
    const pendReq = tf.filter(x => !x.opt && empty(x)), pendAll = tf.filter(empty);
    // Si solo falta un dato, todo el mensaje es ese dato.
    if (parts.length && !parts.some(labeled) && (pendReq.length === 1 || (!pendReq.length && pendAll.length === 1))) {
      const x = pendReq[0] || pendAll[0];
      const whole = x.kind === 'name' || x.kind === 'free' || x.kind === 'addr' ? text.trim() : parts[0];
      put(x, whole); return {bad};
    }
    const rest = [];
    for (const p of parts) {
      let used = false;
      for (const x of tf) {
        const m = p.match(LABEL[x.kind]);
        if (m && p.length > m[0].length) { const cand = tf.filter(y => y.kind === x.kind); const target = cand.find(empty) || cand[0]; put(target, p.slice(m[0].length)); used = true; break; }
      }
      if (used) continue;
      const k = detectKind(p);
      const cand = k ? tf.filter(x => x.kind === k) : [];
      if (cand.length) { put(cand.find(empty) || cand[0], p); continue; }
      rest.push(p);
    }
    // Lo que no tiene etiqueta ni formato reconocible llena, en orden, los datos libres que falten (nombre, barrio, complemento, indicaciones…).
    const libres = tf.filter(x => empty(x) && ['name', 'barrio', 'compl', 'free', 'addr'].includes(x.kind));
    rest.forEach((p, j) => { if (libres[j]) put(libres[j], p); });
    return {bad};
  }
  async function formReply(text) {
    const t = S.tr, id = t.form;
    spin(); await wait(900);
    const {bad} = fillFromText(text);
    const tf = textFields(id), V = t.vals;
    const faltan = tf.filter(x => !x.opt && !String(V[x.i] || '').trim());
    const listasPend = campos(id).filter((f, i) => f[0] === 'dd' && !f[3] && !String(V[i] || '').trim());
    let msg;
    if (faltan.length) {
      const malos = [...bad].map(k => NOMBRE_DATO[k]).filter(Boolean);
      msg = `${malos.length ? `Revisa ${esc(listar(malos))}: no ${malos.length > 1 ? 'tienen' : 'tiene'} el formato correcto. ` : 'Gracias. '}Me falta${faltan.length > 1 ? 'n' : ''}: <b>${esc(listar(faltan.map(x => low(x.f[1]))))}</b>. Escríbe${faltan.length > 1 ? 'los' : 'lo'} en el campo de abajo.`;
    } else if (listasPend.length || !V.tyc) {
      msg = `Listo, ya tengo tus datos. ${listasPend.length ? `Elige ${esc(listar(listasPend.map(f => low(f[1]))))} en la tarjeta, acepta` : 'Acepta'} los términos y toca «${esc(FORMS[id].ok)}».`;
    } else msg = `Listo, ya tengo tus datos. Revisa la tarjeta y toca «${esc(FORMS[id].ok)}».`;
    agent(msg, [], [{t: 'form'}]);
  }
  const resumen = (id, V) => campos(id).map((f, i) => f[0] === 'ro' ? [f[1], f[2]] : ['in', 'dd', 'ta'].includes(f[0]) && String(V[i] || '').trim() ? [f[1], V[i]] : null).filter(Boolean);
  const receiptHTML = id => `<div class="af-card af-rcp"><div class="af-pair"><span class="af-lbl">Número de guía</span><span class="af-val">${esc(S.tr.guia)}</span></div><div class="af-pair"><span class="af-lbl">Cambio</span><span class="af-val">${esc(CAMBIOS[id])}</span></div><div class="af-pair"><span class="af-lbl">Estado</span><span class="af-val">${COBRA[id] ? 'Pendiente de pago' : 'En revisión'}</span></div></div>`;
  const alertHTML = html => `<div class="af-alert"><img src="${A}info-circle-20.svg" width="20" height="20" alt=""><p>${html}</p></div>`;
  // Mapa interactivo de ejemplo: aún no hay coordenadas reales de la guía.
  function mapHTML(mini) {
    return `<div class="af-map-wrap"><div class="af-map" data-map role="region" aria-label="Mapa interactivo de una ruta de ejemplo en Medellín"></div></div>`;
  }
  const TRACK_STEPS = [
    {title: 'Admisión', description: 'Recibido en la oficina de origen.', date: '6 ago · 9:12 a.m.'},
    {title: 'Bodega de origen', description: 'En bodega, listo para salir.', date: '6 ago · 2:40 p.m.'},
    {title: 'En tránsito', description: 'El envío viaja hacia su destino.'},
    {title: 'Bodega de destino', description: 'El envío llega a la bodega de destino.'},
    {title: 'En reparto', description: 'El envío sale para su entrega.'},
    {title: 'Entregado', description: 'El envío ha sido entregado.'}
  ];
  function trackStepIndex() {
    return S.est <= 1 ? 0 : S.est === 2 ? 1 : S.est === 3 ? 2 : S.est === 4 ? 3 : S.est === 13 ? 5 : 4;
  }
  function trackHTML() {
    const t = S.tr;
    const tabs = [['mapa', 'Mapa', 'tab-box'], ['datos', 'Datos', 'tab-doc'], ['historial', 'Historial', 'tab-clock']];
    let h = `<div class="af-trk"><div class="af-track-guide"><div class="af-sub">Guía ${esc(t.guia)}</div></div>`;
    h += `<div class="af-track-meta"><div class="af-tags"><span class="af-chip">Mensajería expresa</span></div><div class="af-desc">Entrega en dirección ・ Sin cobro</div></div>`;
    h += `<div class="af-tabs" role="tablist">${tabs.map(([k, l, i]) => `<button type="button" class="af-tab" role="tab" data-tab="${k}" aria-selected="${t.tab === k}"><img src="${A}${i}.svg" width="16" height="16" alt="">${l}</button>`).join('')}</div>`;
    h += '<div class="af-tab-panel">';
    if (t.tab === 'mapa') {
      h += mapHTML(false);
    } else if (t.tab === 'datos') {
      const activeStep = trackStepIndex();
      const timeline = TRACK_STEPS.map(({title: name}, index) => `<div class="af-track-step ${index < activeStep ? 'is-complete' : index === activeStep ? 'is-current' : ''}"><div class="af-track-rail"><span></span></div><div class="af-track-step-text"><strong>${esc(name)}</strong><small>${index === activeStep ? esc(t.addr ? 'Cambio de dirección solicitado' : estado()[0]) : index > activeStep ? 'Próximo' : 'Completado'}</small></div></div>`).join('');
      h += `<div class="af-track-timeline" aria-label="Progreso del envío">${timeline}</div>
      <div class="af-lista"><div class="af-it"><span class="af-av"><img src="${A}buildings.svg" width="17" height="17" alt=""></span><div><div class="af-k">Origen</div><div class="af-v">Medellín · Centro Logístico Principal</div></div></div><div class="af-it"><span class="af-av"><img src="${A}location.svg" width="17" height="17" alt=""></span><div><div class="af-k">Destino</div><div class="af-v">${t.addr ? esc(t.addr) : 'Abejorral · Andrea López'}</div></div></div></div>`;
    } else {
      const activeStep = trackStepIndex();
      const events = TRACK_STEPS.map((step, index) => {
        const state = index < activeStep ? 'ok' : index === activeStep ? 'cur' : '';
        const when = index > activeStep ? 'Próximo' : (step.date || '');
        return `<div class="af-ev ${state}"><span class="af-ind"></span><div class="af-tx"><b>${esc(step.title)}</b><span>${esc(step.description)}</span>${when ? `<small>${esc(when)}</small>` : ''}</div></div>`;
      }).join('');
      h += `<div class="af-evs" aria-label="Historial del envío">${events}</div>`;
    }
    return h + '</div><button type="button" class="af-cta" data-modify>Modificar envío</button></div>';
  }
  function itemHTML(v) {
    switch (v.t) {
      case 'agent': return `<div class="af-agent"><div class="af-txt">${v.html}</div><time>${hhmm()}</time></div>`;
      case 'card': return progressHTML();
      case 'route-empty': return routeCard(null);
      case 'quote-controls': return progressHTML(true);
      case 'parcel': return parcelHTML();
      case 'role-chips': return '<div class="af-chips" role="group" aria-label="Selecciona tu rol"><button type="button" class="af-pick" data-role="remitente">Remitente</button><button type="button" class="af-pick" data-role="destinatario">Destinatario</button></div>';
      case 'otp': return `<form class="af-otp" data-otp-form><div class="af-otp-digits" role="group" aria-label="Código de verificación de 6 dígitos">${Array.from({length: 6}, (_, i) => `<input class="af-otp-digit" type="text" inputmode="numeric" autocomplete="${i === 0 ? 'one-time-code' : 'off'}" aria-label="Dígito ${i + 1} de 6" data-otp-digit>`).join('')}</div><p class="af-otp-error" role="alert" hidden></p></form>`;
      case 'result': return `<div class="af-stack">${cardHTML('result', true)}<div class="af-note"><img src="${A}info-circle.svg" width="16" height="16" alt=""><span>Esto es una simulación. No te cobramos ni programamos una recogida.</span></div></div>`;
      case 'services': return servicesHTML();
      case 'opts': return optsHTML(v.rest);
      case 'form': return formHTML();
      case 'receipt': return receiptHTML(v.id);
      case 'alert': return alertHTML(v.html);
      case 'track': return trackHTML();
      default: return '';
    }
  }

  // Selector de ciudades CAOS: lista sobre el compositor y hoja de búsqueda en móvil.
  const cityRegions = {'Bogotá':'Cundinamarca', 'Barranquilla':'Atlántico', 'Bucaramanga':'Santander', 'Cali':'Valle del Cauca', 'Cartagena':'Bolívar', 'Medellín':'Antioquia', 'Cúcuta':'Norte de Santander', 'Pereira':'Risaralda', 'Santa Marta':'Magdalena', 'Manizales':'Caldas', 'Barrancabermeja':'Santander', 'Neiva':'Huila', 'Villavicencio':'Meta', 'Ibagué':'Tolima', 'Pasto':'Nariño', 'Abejorral':'Antioquia', 'Aracataca':'Magdalena', 'Tunja':'Boyacá', 'Armenia':'Quindío', 'Popayán':'Cauca', 'Valledupar':'Cesar', 'Montería':'Córdoba', 'Sincelejo':'Sucre', 'Riohacha':'La Guajira', 'Quibdó':'Chocó', 'Florencia':'Caquetá', 'Yopal':'Casanare', 'Mocoa':'Putumayo', 'Leticia':'Amazonas', 'San Andrés':'San Andrés y Providencia', 'Arauca':'Arauca', 'Inírida':'Guainía', 'Mitú':'Vaupés', 'Puerto Carreño':'Vichada', 'San José del Guaviare':'Guaviare', 'Soledad':'Atlántico', 'Soacha':'Cundinamarca', 'Bello':'Antioquia', 'Envigado':'Antioquia', 'Palmira':'Valle del Cauca', 'Buenaventura':'Valle del Cauca', 'Dosquebradas':'Risaralda'};
  // DIVIPOLA conserva municipios homónimos como opciones distintas por departamento.
  const originalCities = Object.keys(cityRegions);
  const cityOptions = (window.AntoniaMunicipios || []).slice();
  cityOptions.sort((a, b) => {
    const rank = city => { const index = originalCities.findIndex(n => norm(n) === norm(city.name) && norm(cityRegions[n]) === norm(city.department)); return index < 0 ? originalCities.length : index; };
    return rank(a) - rank(b) || a.name.localeCompare(b.name, 'es') || a.department.localeCompare(b.department, 'es');
  });
  const cityNames = [...new Set([...originalCities, ...cityOptions.map(city => city.name)])];
  const cityCounts = cityOptions.reduce((counts, city) => (counts[norm(city.name)] = (counts[norm(city.name)] || 0) + 1, counts), {});
  let routeDraft = {o: '', d: ''}, cityTrigger = null;
  const cityLayer = document.createElement('div'); cityLayer.className = 'af-city-layer'; cityLayer.hidden = true;
  cityLayer.innerHTML = `<div class="af-city-backdrop"></div><section class="af-city-popup" role="dialog" aria-label="Seleccionar ciudad"><div class="af-city-handle" aria-hidden="true"></div><label class="af-city-search"><img src="assets/city-search.svg" width="16" height="16" alt=""><input type="search" placeholder="Buscar" aria-label="Buscar ciudad" autocomplete="off"></label><div class="af-city-options"><div class="af-city-list" role="listbox" aria-label="Ciudades"></div><div class="af-city-scroll" aria-hidden="true"><div class="af-city-thumb"></div></div></div></section>`;
  home.append(cityLayer);
  const cityPopup = cityLayer.querySelector('.af-city-popup'), cityList = cityLayer.querySelector('.af-city-list'), citySearch = cityLayer.querySelector('input');
  const cityTrack = cityLayer.querySelector('.af-city-scroll'), cityThumb = cityLayer.querySelector('.af-city-thumb');
  function syncCityScroll() {
    const range = cityList.scrollHeight - cityList.clientHeight;
    cityTrack.hidden = range <= 0;
    cityThumb.style.transform = `translateY(${range > 0 ? cityList.scrollTop / range * Math.max(0, cityTrack.clientHeight - cityThumb.offsetHeight) : 0}px)`;
  }
  cityList.addEventListener('scroll', syncCityScroll, {passive: true});
  let cityDrag = null;
  cityThumb.addEventListener('pointerdown', e => { e.preventDefault(); cityDrag = {y: e.clientY, top: cityList.scrollTop}; cityThumb.setPointerCapture(e.pointerId); });
  cityThumb.addEventListener('pointermove', e => { if (cityDrag) cityList.scrollTop = cityDrag.top + (e.clientY - cityDrag.y) * (cityList.scrollHeight - cityList.clientHeight) / Math.max(1, cityTrack.clientHeight - cityThumb.offsetHeight); });
  cityThumb.addEventListener('pointerup', () => { cityDrag = null; });
  cityThumb.addEventListener('lostpointercapture', () => { cityDrag = null; });
  cityTrack.addEventListener('pointerdown', e => { if (e.target === cityTrack) cityList.scrollTop = (e.clientY - cityTrack.getBoundingClientRect().top - cityThumb.offsetHeight / 2) / Math.max(1, cityTrack.clientHeight - cityThumb.offsetHeight) * (cityList.scrollHeight - cityList.clientHeight); });
  function positionCityPopup() {
    if (cityLayer.hidden || matchMedia('(max-width: 600px)').matches) { cityPopup.style.removeProperty('left'); cityPopup.style.removeProperty('bottom'); cityPopup.style.removeProperty('width'); return; }
    const rect = form.getBoundingClientRect(), width = Math.min(616, rect.width, innerWidth - 32);
    cityPopup.style.width = `${width}px`; cityPopup.style.left = `${Math.max(16, rect.left + (rect.width - width) / 2)}px`;
    cityPopup.style.bottom = `${Math.max(16, innerHeight - rect.top + 16)}px`;
  }
  function closeCityPicker(restoreFocus = false) {
    cityLayer.hidden = true;
    cityTrigger?.setAttribute('aria-expanded', 'false');
    if (restoreFocus && cityTrigger?.isConnected) cityTrigger.focus({preventScroll: true});
    cityTrigger = null;
  }
  function renderCities() {
    const search = norm((matchMedia('(max-width: 600px)').matches ? citySearch.value : input.value).trim());
    const matches = cityOptions.filter(city => norm(`${city.name}, ${city.department}`).includes(search));
    cityList.replaceChildren();
    matches.forEach(city => {
      const option = document.createElement('button'); option.type = 'button'; option.className = 'af-city-option'; option.setAttribute('role', 'option');
      const label = `${city.name}, ${city.department}`;
      const selectedCity = cityCounts[norm(city.name)] > 1 ? label : city.name;
      option.setAttribute('aria-selected', String(routeDraft[cityTrigger.dataset.routeCity] === selectedCity));
      option.textContent = label;
      option.addEventListener('click', () => {
        if (!cityTrigger || S.step !== 1) return closeCityPicker();
        const card = cityTrigger.closest('.af-progress'), key = cityTrigger.dataset.routeCity;
        routeDraft[key] = selectedCity; const value = cityTrigger.querySelector('.af-val'); value.textContent = selectedCity; value.classList.remove('af-placeholder');
        closeCityPicker(true);
        if (input.value && !matchMedia('(max-width: 600px)').matches) { input.value = ''; input.dispatchEvent(new Event('input', {bubbles: true})); }
        if (routeDraft.o && routeDraft.d) {
          const route = {...routeDraft};
          userBubble(`${route.o} a ${route.d}`); completeRoute(route, card);
        }
      });
      cityList.append(option);
    });
    requestAnimationFrame(syncCityScroll);
    if (!matches.length) { const empty = document.createElement('p'); empty.className = 'af-city-empty'; empty.textContent = 'No encontramos esa ciudad.'; cityList.append(empty); }
  }
  function openCityPicker(trigger) {
    if (S.step !== 1 || S.busy) return;
    if (cityTrigger === trigger && !cityLayer.hidden) return closeCityPicker(true);
    closeCityPicker(); cityTrigger = trigger; cityTrigger.setAttribute('aria-expanded', 'true');
    citySearch.value = ''; cityLayer.hidden = false; renderCities(); positionCityPopup();
    if (matchMedia('(max-width: 600px)').matches) citySearch.focus({preventScroll: true});
    else input.focus({preventScroll: true});
  }
  citySearch.addEventListener('input', renderCities);
  input.addEventListener('input', () => { if (!cityLayer.hidden && !matchMedia('(max-width: 600px)').matches) renderCities(); });
  form.addEventListener('submit', () => { if (!cityLayer.hidden) closeCityPicker(); }, true);
  cityLayer.querySelector('.af-city-backdrop').addEventListener('click', () => closeCityPicker(true));
  document.addEventListener('pointerdown', e => { if (!cityLayer.hidden && !cityPopup.contains(e.target) && !e.target.closest('[data-route-city]') && !form.contains(e.target)) closeCityPicker(); });
  document.addEventListener('keydown', e => {
    if (cityLayer.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeCityPicker(true); }
    if (e.key === 'Enter' && e.target === input && !e.shiftKey && !parseRoute(input.value)) {
      const options = cityList.querySelectorAll('[role="option"]');
      if (options.length === 1) { e.preventDefault(); e.stopImmediatePropagation(); options[0].click(); }
    }
  }, true);
  window.addEventListener('resize', positionCityPopup);
  window.visualViewport?.addEventListener('resize', positionCityPopup);

  /* ======== Conversación (se acumula en #conversation del home) ======== */
  function reveal() { conv.hidden = false; home.classList.add('is-chat'); }
  // Burbuja de usuario con el mismo marcado del home (para acciones con botones).
  function userBubble(text) {
    const message = document.createElement('article');
    message.className = 'message-user';
    const p = document.createElement('p'); p.textContent = text;
    const time = document.createElement('time'); time.dateTime = new Date().toISOString(); time.textContent = hhmm();
    message.append(p, time); conv.append(message); reveal();
    conv.scrollTop = conv.scrollHeight;
  }
  let spinEl = null;
  function spin(text = 'Revisando tu solicitud') {
    S.busy = true;
    spinEl?.remove();
    spinEl = document.createElement('div');
    spinEl.className = 'af-spin';
    spinEl.innerHTML = `<img src="${A}spinner-sm.svg" width="16" height="16" alt=""><span>${esc(text)}</span>`;
    conv.append(spinEl); reveal();
    conv.scrollTop = conv.scrollHeight;
  }
  // Las tarjetas interactivas de turnos anteriores quedan como registro.
  function freeze() {
    conv.querySelectorAll('.af-turn [data-svc], .af-turn [data-opt]').forEach(b => { b.disabled = true; });
    conv.querySelectorAll('.af-turn .af-frm').forEach(f => f.querySelectorAll('input, select, textarea, button').forEach(el => { el.disabled = true; }));
  }
  function agent(html, pre = [], extra = []) {
    spinEl?.remove(); spinEl = null;
    freeze();
    const block = document.createElement('div');
    block.className = 'af-turn';
    block.innerHTML = [...pre, {t: 'agent', html}, ...extra].map(itemHTML).join('');
    conv.append(block); reveal();
    block.querySelectorAll('[data-quote-range]').forEach(el => el.style.setProperty('--quote-progress', `${100 * (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))}%`));
    block.querySelectorAll('.af-car').forEach(setupCarousel);
    syncVivo(block);
    S.busy = false;
    requestAnimationFrame(() => {
      syncChatSpacing();
      const top = conv.scrollTop + block.getBoundingClientRect().top - conv.getBoundingClientRect().top - 16;
      conv.scrollTop = top;
      const hidden = block.getBoundingClientRect().bottom - (chatObstructionTop() - 40);
      if (hidden > 0) conv.scrollTop += hidden;
    });
    speak(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  }
  function setupCarousel(car) {
    const wrap = car.closest('.af-carw'), dots = [...wrap.querySelectorAll('.af-dots i')], label = wrap.querySelector('.af-pager span');
    const paint = () => {
      const mid = car.scrollLeft + car.clientWidth / 2; let best = 0, bd = 1e9;
      [...car.children].forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
      dots.forEach((d, i) => { d.className = i === best ? 'on' : ''; });
      label.textContent = `${best + 1} de ${car.children.length}`;
      if (!car.classList.contains('af-choices')) [...car.children].forEach((c, i) => { c.style.opacity = i === best ? 1 : .55; });
    };
    car.addEventListener('scroll', paint, {passive: true});
    requestAnimationFrame(paint);
  }

  /* ======== Voz: lee la respuesta cuando el mensaje se dictó ======== */
  function speak(plain) {
    if (!S.voiceTurn) return;
    S.voiceTurn = false;
    const end = () => document.dispatchEvent(new CustomEvent('genui:ai-response-end'));
    if (document.querySelector('#voice-delete.is-sound-muted') || !('speechSynthesis' in window)) { end(); return; }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(plain); u.lang = 'es-CO'; u.rate = 1.05;
      const voices = speechSynthesis.getVoices().filter(v => /^es/i.test(v.lang));
      u.voice = voices.find(v => /CO|419|MX|US/.test(v.lang)) || voices[0] || null;
      u.onstart = () => document.dispatchEvent(new CustomEvent('genui:ai-response-start'));
      u.onend = end; u.onerror = end;
      speechSynthesis.speak(u);
    } catch { end(); }
  }

  /* ======== Lógica de los flujos ======== */
  const ask = {
    route: 'Para cotizar tu envío cuéntame origen y destino de tu artículo.<br><span class="af-example">(Ej.: Bogotá a Medellín)</span>',
    item: 'Selecciona el tipo y tamaño de tu envío. También puedes escribir su contenido, peso y medidas en el chat.',
    value: 'Selecciona el valor declarado o escríbelo en el chat. Puedes activar o desactivar pago en casa en el artifact de tu cotización.',
    svc: '¿Con qué servicio quieres enviarla?'
  };
  async function handle(text) {
    if (S.busy) { await wait(300); return handle(text); }
    const t = S.tr;
    if (t && t.form) return formReply(text);
    if (t && (t.auth === 'role' || t.auth === 'otp')) return otpStep(text);
    if (t && t.picking) { const id = findCambio(text); if (id) return chooseOpt(id, false); }
    if (t && t.guia && /modific|cambi/i.test(text)) return modify(false);
    const g = (text.match(/\d[\d\s]{5,}\d/) || [''])[0].replace(/\s/g, '');
    // Atajo por intención: «cambiar … guía X» va directo a la validación, sin pasar por el rastreo.
    if (/cambi|modific|reprogram|devolver|devoluci|redirig|autoriz/i.test(text) && g.length === 13 && S.step !== 3) {
      const want = findCambio(text), verified = t && t.guia === g && t.auth === 'ok';
      S.step = 0;
      S.tr = {guia: g, tab: 'mapa', want, auth: verified ? 'ok' : undefined, role: verified ? t.role : undefined, hechos: verified ? t.hechos : undefined, addr: verified ? t.addr : undefined};
      if (verified && want) { S.tr.want = null; return chooseOpt(want, false); }
      return modify(false);
    }
    if (/rastre|gu[ií]a|seguir|sigue|d[oó]nde (est|va)/i.test(text) || (g.length >= 6 && S.step !== 3) || (t && t.await && g)) {
      spin(); await wait(1300);
      if (!g) { S.tr = {await: true}; return agent('¿Cuál es el número de guía? Lo encuentras en tu comprobante de envío.'); }
      if (g.length !== 13) { S.tr = {await: true}; return agent(`No encontré la guía <b>${esc(g)}</b>. Revisa que tenga 13 dígitos y escríbela de nuevo.`); }
      S.tr = {guia: g, tab: 'mapa'}; S.step = 0;
      return agent('Esta es la información para tu guía', [], [{t: 'track'}]);
    }
    if (S.step === 4) {
      const i = SERVICES.findIndex(s => norm(text).includes(norm(s.name)) || norm(text).includes(norm(s.name.split(' ')[1])));
      if (i >= 0) return choose(i, false);
    }
    spin(); await wait(1300);
    respond(text);
  }
  function completeRoute(route, existingCard = null) {
    const card = existingCard || [...conv.querySelectorAll('.af-progress')].reverse().find(el => el.querySelector('[data-route-city]'));
    S.d.route = route; S.step = 2;
    if (card) {
      for (const key of ['o', 'd']) {
        const button = card.querySelector(`[data-route-city="${key}"]`);
        if (!button) continue;
        const value = button.querySelector('.af-val'); value.textContent = route[key]; value.classList.remove('af-placeholder');
        button.disabled = true;
      }
      agent(ask.item, [], [{t: 'parcel'}]);
      setVivo('cotizacion', card);
    } else agent(ask.item, [{t: 'card'}], [{t: 'parcel'}]);
  }
  function confirmQuoteDetails(value, cod, controls = null) {
    S.d.value = value; S.d.cod = cod; S.step = 4;
    const card = controls || [...conv.querySelectorAll('.af-quote-controls')].at(-1);
    if (card) {
      const range = card.querySelector('[data-quote-range]');
      range.value = String(value);
      range.style.setProperty('--quote-progress', `${100 * (value - Number(range.min)) / (Number(range.max) - Number(range.min))}%`);
      card.querySelector('[data-declared-output]').textContent = fmt(value);
      card.querySelector('.af-range-labels span:last-child').textContent = fmt(Number(range.max));
      card.querySelector('[data-quote-continue]')?.remove();
    }
    agent(ask.svc, [], [{t: 'services'}]);
    if (S.d.route && !S.tr?.guia) setVivo('cotizacion', card || conv.lastElementChild);
  }
  function respond(text) {
    const withCard = S.d.route ? [{t: 'card'}] : [];
    switch (S.step) {
      case 0:
        {
          const route = parseRoute(text.replace(/^.*?\b(?:de|desde)\s+/i, '')) || parseRoute(text);
          if (route) { S.d.route = route; S.step = 2; return agent(ask.item, [{t: 'card'}], [{t: 'parcel'}]); }
        }
        if (!/cotiz|env[ií]|mand|precio|cu[aá]nto cuesta/i.test(text)) return agent('Puedo ayudarte a <b>cotizar un envío</b> o a <b>rastrear una guía</b>. ¿Qué necesitas?');
        S.step = 1; routeDraft = {o: '', d: ''}; return agent(ask.route, [], [{t: 'route-empty'}]);
      case 1: {
        const r = parseRoute(text);
        if (!r) return agent('No identifiqué el origen y el destino. Escríbelos así: <b>Medellín a Abejorral</b>.');
        return completeRoute(r);
      }
      case 2: {
        const preset = S.d.parcelPreset;
        let it = parseItem(text);
        if (!it && preset && /^\s*\d+(?:[.,]\d+)?\s*$/.test(text)) it = parseItem(`${text.trim()} kg`);
        if (!it) return agent('Me falta el peso. ¿Cuántos kilos pesa tu envío? Por ejemplo: <b>5 kg, 40 x 30 x 20 cm</b>.');
        if (preset && (it.kg > preset.max || it.kg < preset.min)) return agent(`Para ${esc(preset.label.toLowerCase())}, el peso de referencia es ${esc(preset.weight.toLowerCase())}. Escribe un peso dentro de ese rango.`);
        if (preset && !it.dims && preset.dims) {
          it.dims = preset.dims.slice(); it.vol = it.dims[0] * it.dims[1] * it.dims[2] / 5000; it.bill = Math.max(it.kg, it.vol);
        }
        if (preset && it.name === 'Paquete') it.name = preset.label;
        return finishParcel(it);
      }
      case 3: {
        const v = parseValue(text);
        if (!v) return agent('No encontré el valor declarado. Indícalo en pesos, por ejemplo: <b>$750.000</b>.', withCard);
        if (v.v < 45000 || v.v > 2000000) return agent('El valor declarado debe estar entre $45.000 y $2.000.000.');
        return confirmQuoteDetails(v.v, /casa|contra\s*entrega/i.test(text) ? v.cod : !!S.d.cod);
      }
      case 4: return agent('Elige uno de los servicios de la lista para ver tu cotización.', [], [{t: 'services'}]);
      default:
        if (/cotiz|otro|nuev|env/i.test(text)) { S.d = {}; S.quote = null; S.step = 1; routeDraft = {o: '', d: ''}; return agent(ask.route, [], [{t: 'route-empty'}]); }
        return agent('Por ahora puedo ayudarte a cotizar envíos. Escribe <b>Quiero cotizar otro envío</b> para empezar de nuevo.');
    }
  }
  async function choose(i, bubble = true) {
    if (S.busy) return;
    const svc = SERVICES[i], p = price(svc, S.d);
    S.quote = {svc, p};
    if (bubble) userBubble(`${svc.name} · ${fmt(p.total)}`);
    spin('Estamos calculando tu cotización'); await wait(1600);
    S.step = 5;
    agent('Listo, esta es tu cotización, <b>¿Con qué otro servicio quieres que te ayude?</b>', [{t: 'result'}]);
  }
  async function modify(bubble = true) {
    if (S.busy || !S.tr) return;
    closeSheet();
    if (bubble) userBubble('Modificar envío');
    spin(); await wait(1200);
    if (!/1/.test(estado()[1])) return agent(`Tu envío está «${esc(estado()[0])}» y en este estado no es posible hacer cambios. Si necesitas ayuda, llámanos al 601 123456.`);
    S.tr.modifying = true;
    PROCESS_REFS.change = PROCESS_REFS.trackingGuide === S.tr.guia && PROCESS_REFS.tracking?.isConnected ? PROCESS_REFS.tracking : null;
    PROCESS_REFS.changeGuide = PROCESS_REFS.change ? S.tr.guia : null;
    paintVivo();
    if (S.tr.auth === 'ok') return showOpts();
    S.tr.auth = 'role';
    agent('Para modificar tu envío debemos verificar tu identidad. Cuéntanos, ¿eres remitente o destinatario?', [], [{t: 'role-chips'}, {t: 'alert', html: 'Por seguridad, solo quien envía o recibe el paquete puede cambiar la dirección.'}]);
  }
  function showOpts() {
    S.tr.picking = true;
    agent('¡Perfecto! Ahora dime, ¿Qué cambio quieres realizar para tu envío?', [], [{t: 'opts'}]);
  }
  async function chooseOpt(id, bubble = true) {
    if (S.busy) return;
    if (bubble) userBubble(CAMBIOS[id]);
    spin(); await wait(1100);
    applyOpt(id);
  }
  function applyOpt(id) {
    const t = S.tr; t.picking = false;
    const more = cambiosRol().length ? [{t: 'opts'}] : [];
    if (!permEstado(id)) { t.picking = true; return agent(`Tu envío está «${esc(estado()[0])}» y en ese estado no es posible «${esc(CAMBIOS[id])}».${more.length ? ' Estos son los cambios que sí puedes hacer:' : ''}`, [], more); }
    if (!cambiosRol().includes(id)) { t.picking = true; return agent(`Como ${rolDe()} no puedes solicitar «${esc(CAMBIOS[id])}». Estos son los cambios disponibles para ti:`, [], more); }
    if (agotado(id)) { t.picking = true; const n = VECES[rolDe()][id]; return agent(`Ya usaste ${n === 1 ? 'la única vez' : 'las ' + n + ' veces'} que puedes solicitar «${esc(CAMBIOS[id])}» en esta guía.`, [], more); }
    if (id === 'pago' && !COBRO) { t.picking = true; return agent('Este envío no tiene cobro. No hay ningún valor pendiente por pagar en esta guía.', [], [{t: 'opts'}]); }
    t.form = id; t.vals = {}; t.skip = {};
    agent(formPrompt(id), [], [{t: 'form'}]);
  }
  async function otpStep(text) {
    const t = S.tr;
    if (t.auth === 'role') {
      spin(); await wait(1200);
      if (!/remit|destinat/i.test(text)) return agent('Necesito saber si eres <b>remitente</b> o <b>destinatario</b> para continuar.', [], [{t: 'role-chips'}, {t: 'alert', html: 'Por seguridad, solo quien envía o recibe el paquete puede cambiar la dirección.'}]);
      conv.querySelectorAll('[data-role]').forEach(button => { button.disabled = true; });
      t.role = /remit/i.test(text) ? 'remitente' : 'destinatario'; t.auth = 'otp'; t.tries = 3;
      return agent('Confirma el código de 6 dígitos que enviamos al WhatsApp 31*****946', [], [{t: 'otp'}, {t: 'alert', html: 'Si ya no usas este celular ni este correo, puedes llamarnos al 601 123456.'}]);
    }
    const code = (text.match(/\d[\d\s]{4,}\d/) || [''])[0].replace(/\s/g, '');
    if (code === '123456') {
      conv.querySelectorAll('[data-otp-form]').forEach(form => form.querySelectorAll('input, button').forEach(el => { el.disabled = true; }));
      t.auth = 'ok';
      t.want = null;
      return showOpts();
    }
    t.tries--;
    const otp = [...conv.querySelectorAll('[data-otp-form]')].at(-1);
    if (!otp) { S.busy = false; return; }
    const digits = [...otp.querySelectorAll('[data-otp-digit]')], error = otp.querySelector('.af-otp-error');
    S.busy = true;
    otp.classList.add('is-error');
    digits.forEach(input => { input.disabled = true; input.setAttribute('aria-invalid', 'true'); });
    error.hidden = false;
    error.textContent = t.tries <= 0 ? 'Superaste el número de intentos. Vuelve a intentarlo más tarde o llámanos al 601 123456.' : `${code.length === 6 ? 'El código no coincide.' : 'El código tiene 6 dígitos.'} Te ${t.tries === 1 ? 'queda 1 intento' : 'quedan ' + t.tries + ' intentos'}.`;
    if (t.tries <= 0) { t.auth = 'none'; S.busy = false; return; }
    await wait(1500);
    if (S.tr !== t || t.auth !== 'otp') { S.busy = false; return; }
    digits.forEach(input => { input.value = ''; input.disabled = false; input.removeAttribute('aria-invalid'); });
    otp.classList.remove('is-error'); error.hidden = true;
    S.busy = false; digits[0].focus({preventScroll: true});
  }
  async function doneChange() {
    const t = S.tr, id = t.form, V = t.vals, F = FORMS[id];
    const H = t.hechos || (t.hechos = {}); H[id] = (H[id] || 0) + 1;
    const val = l => { const i = F.f.findIndex(f => f[1] === l); return i < 0 ? '' : String(V[i] || '').trim(); };
    if (id === 'dir') t.addr = [val('Dirección'), val('Complemento de la dirección'), val('Barrio') && 'Barrio ' + val('Barrio')].filter(Boolean).join(', ') + ', Abejorral';
    if (id === 'ciudad') t.addr = [val('Dirección'), val('Barrio') && 'Barrio ' + val('Barrio')].filter(Boolean).join(', ') + ', ' + val('Ciudad');
    t.form = null; t.vals = null; t.picking = true; t.changeDone = true;
    spin(); await wait(1200);
    const rest = cambiosRol().filter(x => !agotado(x));
    const msg = t.role === 'remitente' ? 'Le avisaremos al destinatario y te confirmaremos por WhatsApp cuando el cambio quede aplicado.' : 'Te avisaremos por WhatsApp apenas el cambio quede confirmado. También le avisaremos al remitente.';
    agent(`<b>¡Listo, recibimos tu solicitud!</b> ${msg}`, [], [{t: 'receipt', id}, ...(rest.length ? [{t: 'agent', html: '¿Quieres hacer otro cambio? Puedes ajustar otros datos de tu guía:'}, {t: 'opts', rest: true}] : [])]);
  }

  /* ======== Tu envío · en vivo ========
     Espejo de la última tarjeta clave del chat (rastreo o cotización).
     Web (≥1180 px): panel fijo a la derecha. Celular: pastilla sobre el campo de texto que abre una hoja. */
  const vivoEl = document.createElement('aside');
  vivoEl.className = 'af-vivo'; vivoEl.setAttribute('aria-label', 'Tu envío: datos en vivo');
  vivoEl.innerHTML = '<p class="af-vivo-h"><span>Tu envío · en vivo</span><button type="button" class="af-vivo-ir">Ver en el chat</button><button type="button" class="af-vivo-min" aria-expanded="true" aria-label="Minimizar"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></button></p><div class="af-vivo-c"></div>';
  vivoEl.querySelector('.af-vivo-min').addEventListener('click', e => {
    const min = vivoEl.classList.toggle('min');
    e.currentTarget.setAttribute('aria-expanded', String(!min));
    e.currentTarget.setAttribute('aria-label', min ? 'Mostrar' : 'Minimizar');
  });
  const pinEl = document.createElement('button');
  pinEl.type = 'button'; pinEl.className = 'af-pin';
  pinEl.setAttribute('aria-controls', 'af-process-menu'); pinEl.setAttribute('aria-expanded', 'false'); pinEl.setAttribute('aria-haspopup', 'menu');
  pinEl.innerHTML = '<span class="af-pin-dot" aria-hidden="true"></span><span class="af-pin-t"></span><span class="af-pin-processes" hidden>Procesos <b data-process-count></b></span><svg class="af-pin-ch" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>';
  const processMenu = document.createElement('div');
  processMenu.id = 'af-process-menu'; processMenu.className = 'af-process-menu'; processMenu.setAttribute('role', 'menu'); processMenu.setAttribute('aria-label', 'Procesos activos');
  const vsheet = document.createElement('div');
  vsheet.className = 'af-sheet af-vs'; vsheet.setAttribute('role', 'dialog'); vsheet.setAttribute('aria-modal', 'true'); vsheet.setAttribute('aria-labelledby', 'af-vs-t');
  vsheet.innerHTML = `<div class="af-asa"></div><div class="af-vs-top"><p class="af-cf-t" id="af-vs-t">Tu envío</p><button type="button" class="af-vs-x" aria-label="Cerrar"><img src="${A}close-24.svg" width="24" height="24" alt=""></button></div><div class="af-vs-c"></div><div class="af-cf-b"><button type="button" class="af-cf-ed af-vs-ir">Ver en el chat</button></div>`;
  document.body.append(vivoEl, pinEl, processMenu, vsheet);
  const VIVO = {tipo: null, card: null, obs: null, seen: false};
  const PROCESS_REFS = {quote: null, tracking: null, trackingGuide: null, change: null, changeGuide: null};
  let processMenuOpen = false;
  function vivoCardHTML() {
    if (VIVO.tipo === 'cotizacion' && S.d.route) {
      return cardHTML(S.quote ? 'result' : 'summary', true).replace('class="af-card af-quote-card"', 'class="af-card af-quote-card af-vcard"');
    }
    const t = S.tr; if (!t || !t.guia) return '';
    const est = t.addr ? 'Cambio de dirección solicitado' : estado()[0];
    return `<div class="af-card af-vcard"><div class="af-pair"><span class="af-sub">Rastreo de envíos</span><span class="af-v-route">Medellín${arrow}Abejorral</span></div><p class="af-sub">Guía ${esc(t.guia)}</p><p class="af-v-est">${esc(est)}</p><p class="af-v-l">Mensajería expresa · Entrega en dirección ・ Sin cobro</p>${t.addr ? `<p class="af-v-l">Destino: <b>${esc(t.addr)}</b></p>` : ''}<div class="af-vmap">${mapHTML(true)}</div></div>`;
  }
  function quoteStage() {
    if (!S.d.route) return 'Origen y destino';
    if (!S.d.item) return 'Tipo y peso';
    if (S.d.value == null) return 'Valor declarado';
    return S.quote ? 'Cotización lista' : 'Servicio';
  }
  function changeStage() {
    const t = S.tr;
    if (t?.auth === 'role') return 'Verifica identidad';
    if (t?.auth === 'otp') return 'Verifica código';
    if (t?.form) return CAMBIOS[t.form] || 'Completa los datos';
    if (t?.picking) return 'Elige el cambio';
    return 'En proceso';
  }
  function processItems() {
    const items = [];
    if (S.d.route && !S.quote && PROCESS_REFS.quote?.isConnected) {
      items.push({id: 'quote', title: 'Cotización', detail: `${S.d.route.o} → ${S.d.route.d} · ${quoteStage()}`, card: PROCESS_REFS.quote});
    }
    const t = S.tr;
    if (t?.guia && t.modifying && !t.changeDone) {
      const card = PROCESS_REFS.changeGuide === t.guia && PROCESS_REFS.change?.isConnected
        ? PROCESS_REFS.change
        : PROCESS_REFS.trackingGuide === t.guia && PROCESS_REFS.tracking?.isConnected ? PROCESS_REFS.tracking : null;
      if (card?.isConnected) items.push({id: 'change', title: 'Cambio de envío', detail: `Guía ${t.guia} · ${changeStage()}`, card});
    }
    return items;
  }
  function closeProcessMenu() {
    processMenuOpen = false;
    processMenu.classList.remove('open');
    pinEl.setAttribute('aria-expanded', 'false');
  }
  function refreshProcessMenu() {
    const items = processItems();
    const tag = pinEl.querySelector('.af-pin-processes');
    tag.hidden = items.length < 2;
    tag.querySelector('[data-process-count]').textContent = String(items.length);
    processMenu.innerHTML = items.map((item, index) => `<button type="button" class="af-process-option" role="menuitem" data-process-index="${index}"><span class="af-process-dot" aria-hidden="true"></span><span class="af-process-copy"><b>${esc(item.title)}</b><small>${esc(item.detail)}</small></span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></button>`).join('');
    if (items.length < 2) closeProcessMenu();
    processMenu.classList.toggle('open', processMenuOpen && items.length > 1);
    pinEl.setAttribute('aria-expanded', String(processMenuOpen && items.length > 1));
  }
  function pinText() {
    if (VIVO.tipo === 'cotizacion') {
      const route = S.d.route ? `${esc(S.d.route.o)} → ${esc(S.d.route.d)}` : 'Origen y destino';
      if (S.step >= 5 && S.quote) return `Cotización <span class="af-pin-k">· ${route} · </span>${fmt(S.quote.p.total)}`;
      return `Cotización <span class="af-pin-k">· ${route} · En proceso · ${quoteStage()}</span>`;
    }
    const t = S.tr; if (!t || !t.guia) return '';
    if (t.modifying) return `Cambio de envío <span class="af-pin-k">· Guía ${esc(t.guia)} · ${t.changeDone ? 'Solicitud recibida' : `En proceso · ${changeStage()}`}</span>`;
    const currentState = t.addr ? 'Cambio de dirección solicitado' : estado()[0];
    const finished = /entregamos|devuelto|anulado/i.test(currentState);
    return `Seguimiento <span class="af-pin-k">· Guía ${esc(t.guia)} · ${finished ? '' : 'En proceso · '}${esc(currentState)}</span>`;
  }
  function paintVivo() {
    vivoEl.querySelector('.af-vivo-c').innerHTML = vivoCardHTML();
    pinEl.querySelector('.af-pin-t').innerHTML = pinText();
    pinEl.setAttribute('aria-label', 'Tu envío: ver detalle');
    refreshProcessMenu();
    if (vsheet.classList.contains('open')) vsheet.querySelector('.af-vs-c').innerHTML = vivoCardHTML();
  }
  function watchCard(card) {
    VIVO.card = card;
    VIVO.obs?.disconnect();
    VIVO.obs = new IntersectionObserver(([en]) => {
      if (en.isIntersecting) VIVO.seen = true;
      pinEl.classList.toggle('visible', VIVO.tipo === 'cotizacion' || !en.isIntersecting);
      placePin();
    }, {threshold: .2});
    VIVO.obs.observe(card);
  }
  function setVivo(tipo, card) {
    VIVO.tipo = tipo; VIVO.seen = false;
    if (tipo === 'cotizacion') PROCESS_REFS.quote = card;
    if (tipo === 'rastreo') { PROCESS_REFS.tracking = card; PROCESS_REFS.trackingGuide = S.tr?.guia || null; }
    document.body.classList.add('af-vivo-on');
    paintVivo(); watchCard(card);
    pinEl.classList.toggle('visible', tipo === 'cotizacion');
    placePin();
  }
  function sinVivo() {
    VIVO.tipo = null; VIVO.card = null; VIVO.obs?.disconnect();
    PROCESS_REFS.quote = PROCESS_REFS.tracking = PROCESS_REFS.change = PROCESS_REFS.trackingGuide = PROCESS_REFS.changeGuide = null;
    closeProcessMenu(); processMenu.innerHTML = '';
    document.body.classList.remove('af-vivo-on'); pinEl.classList.remove('visible');
    vivoEl.querySelector('.af-vivo-c').innerHTML = '';
  }
  function irAlVivo(card = VIVO.card) {
    closeVSheet();
    closeProcessMenu();
    card?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center'});
  }
  // La pastilla va justo encima del campo de texto cuando este se ve; si no, al pie de la pantalla.
  function placePin() {
    if (!VIVO.tipo) return;
    const top = form.getBoundingClientRect().top, vh = window.innerHeight;
    pinEl.style.bottom = (top < vh ? Math.max(16, vh - top + 8) : 16) + 'px';
    const pinRect = pinEl.getBoundingClientRect();
    processMenu.style.bottom = `${Math.max(16, vh - pinRect.top + 8)}px`;
  }
  function chatObstructionTop() {
    const interaction = document.querySelector('#home.is-chat > .interaction');
    if (!interaction) return window.innerHeight;
    let top = interaction.getBoundingClientRect().top;
    if (getComputedStyle(pinEl).display !== 'none') top = Math.min(top, pinEl.getBoundingClientRect().top);
    if (processMenuOpen) top = Math.min(top, processMenu.getBoundingClientRect().top);
    return top;
  }
  function syncChatSpacing() {
    if (!home.classList.contains('is-chat')) return;
    placePin();
    const atBottom = conv.scrollHeight - conv.clientHeight - conv.scrollTop <= 4;
    const verticalGap = Math.max(40, Math.round(window.innerHeight * .25));
    const bottomSpace = Math.max(verticalGap, Math.ceil(conv.getBoundingClientRect().bottom - chatObstructionTop() + verticalGap));
    const next = `${bottomSpace}px`;
    if (conv.style.getPropertyValue('--chat-bottom-space') === next) return;
    conv.style.setProperty('--chat-bottom-space', next);
    if (atBottom) conv.scrollTop = conv.scrollHeight;
  }
  function openVSheet() {
    if (!VIVO.tipo) return;
    vsheet.querySelector('.af-vs-c').innerHTML = vivoCardHTML();
    scrim.classList.add('open'); vsheet.classList.add('open');
    vsheet.querySelector('.af-vs-x').focus({preventScroll: true});
  }
  function closeVSheet() { vsheet.classList.remove('open'); if (!sheet.classList.contains('open')) scrim.classList.remove('open'); }
  function updateArtifactPayment(event) {
    if (!event.target.matches('[data-artifact-cod]') || VIVO.tipo !== 'cotizacion') return;
    const chatStack = event.target.closest('.af-stack');
    S.d.cod = event.target.checked;
    if (S.quote) S.quote.p = price(S.quote.svc, S.d);
    conv.querySelectorAll('[data-svc]').forEach(button => {
      const amount = button.querySelector('.af-p');
      if (amount) amount.textContent = fmt(price(SERVICES[Number(button.dataset.svc)], S.d).total);
    });
    if (S.quote) conv.querySelectorAll('.af-stack .af-card').forEach(card => {
      const wrapper = document.createElement('div'); wrapper.innerHTML = cardHTML('result', true); card.replaceWith(wrapper.firstElementChild);
    });
    const fromSheet = !!event.target.closest('.af-vs');
    paintVivo();
    (chatStack || (fromSheet ? vsheet : vivoEl)).querySelector('[data-artifact-cod]')?.focus({preventScroll: true});
  }
  conv.addEventListener('change', updateArtifactPayment);
  vivoEl.addEventListener('change', updateArtifactPayment);
  vsheet.addEventListener('change', updateArtifactPayment);
  vivoEl.querySelector('.af-vivo-ir').addEventListener('click', irAlVivo);
  pinEl.addEventListener('click', () => {
    const items = processItems();
    if (items.length > 1) {
      processMenuOpen = !processMenuOpen;
      refreshProcessMenu(); placePin(); syncChatSpacing();
    } else irAlVivo();
  });
  processMenu.addEventListener('click', event => {
    const option = event.target.closest('[data-process-index]');
    if (!option) return;
    const item = processItems()[Number(option.dataset.processIndex)];
    if (item) irAlVivo(item.card);
  });
  document.addEventListener('click', event => {
    if (processMenuOpen && !event.target.closest('.af-pin') && !event.target.closest('.af-process-menu')) {
      closeProcessMenu(); syncChatSpacing();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && processMenuOpen) { closeProcessMenu(); pinEl.focus({preventScroll: true}); syncChatSpacing(); }
  });
  vsheet.querySelector('.af-vs-x').addEventListener('click', () => { closeVSheet(); pinEl.focus({preventScroll: true}); });
  vsheet.querySelector('.af-vs-ir').addEventListener('click', irAlVivo);
  window.addEventListener('scroll', placePin, {passive: true});
  window.addEventListener('resize', syncChatSpacing);
  window.visualViewport?.addEventListener('resize', syncChatSpacing);
  new ResizeObserver(syncChatSpacing).observe(document.querySelector('.interaction'));
  new ResizeObserver(syncChatSpacing).observe(pinEl);
  new ResizeObserver(syncChatSpacing).observe(processMenu);
  new MutationObserver(syncChatSpacing).observe(pinEl, {attributes: true, attributeFilter: ['class']});
  // Si el home vuelve al inicio (o se borra la conversación), el resumen desaparece.
  new MutationObserver(() => {
    if (!home.classList.contains('is-chat') || !conv.children.length) sinVivo();
    else syncChatSpacing();
  })
    .observe(home, {attributes: true, attributeFilter: ['class']});
  new MutationObserver(() => { if (!conv.children.length) sinVivo(); }).observe(conv, {childList: true});
  // Cada respuesta revisa si trae una tarjeta clave; si no, refresca el resumen actual (p. ej. tras un cambio de dirección).
  function syncVivo(block) {
    const trk = block.querySelector('.af-trk');
    if (trk) return setVivo('rastreo', trk);
    if (S.d.route && !S.tr?.guia) return setVivo('cotizacion', block);
    if (VIVO.tipo) paintVivo();
  }

  /* ======== Hoja de confirmación ======== */
  const scrim = document.createElement('div'); scrim.className = 'af-scrim';
  const sheet = document.createElement('div'); sheet.className = 'af-sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'af-cf-t');
  sheet.innerHTML = '<div class="af-asa"></div><p class="af-cf-t" id="af-cf-t"></p><div class="af-cf-sum"></div><p class="af-cf-n"></p><div class="af-cf-b"><button type="button" class="af-cf-ok"></button><button type="button" class="af-cf-ed">Editar</button></div>';
  document.body.append(scrim, sheet);
  function openConfirm() {
    const t = S.tr, F = FORMS[t.form];
    sheet.querySelector('.af-cf-t').textContent = F.q;
    sheet.querySelector('.af-cf-sum').innerHTML = resumen(t.form, t.vals).map(([l, v]) => `<div class="af-pair"><span>${esc(l)}</span><span>${esc(v)}</span></div>`).join('');
    sheet.querySelector('.af-cf-n').textContent = COBRA[t.form] ? 'Este cambio tiene costo. Te enviaremos el valor y el enlace de pago por WhatsApp para aplicarlo.' : 'Revisaremos tu solicitud y te confirmaremos por WhatsApp.';
    sheet.querySelector('.af-cf-ok').textContent = F.cf || 'Confirmar';
    scrim.classList.add('open'); sheet.classList.add('open');
    sheet.querySelector('.af-cf-ok').focus({preventScroll: true});
  }
  function closeSheet() { scrim.classList.remove('open'); sheet.classList.remove('open'); vsheet.classList.remove('open'); }
  scrim.addEventListener('click', closeSheet);
  sheet.querySelector('.af-cf-ed').addEventListener('click', closeSheet);
  sheet.querySelector('.af-cf-ok').addEventListener('click', () => { closeSheet(); doneChange(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && (sheet.classList.contains('open') || vsheet.classList.contains('open'))) closeSheet(); });

  /* ======== Eventos ======== */
  // El home publica la burbuja del usuario; aquí se lee el texto antes y se responde después.
  let pending = null;
  form.addEventListener('submit', () => {
    const text = input.value.trim();
    pending = text || null;
    S.voiceTurn = !!(text && S.voicePending); S.voicePending = false;
  }, true);
  form.addEventListener('submit', () => {
    if (!pending) return;
    const text = pending; pending = null;
    setTimeout(() => handle(text), 0);
  });
  form.addEventListener('genui:voice-submit', () => { S.voicePending = true; });
  conv.addEventListener('click', e => {
    const parcelChoice = e.target.closest('[data-parcel-size]');
    if (parcelChoice && !parcelChoice.disabled && S.step === 2 && !S.busy) {
      const size = PARCEL_SIZES.find(entry => entry.id === parcelChoice.dataset.parcelSize);
      S.d.parcelPreset = size;
      parcelChoice.closest('[data-parcel-options]').querySelectorAll('[data-parcel-size]').forEach(button => { button.setAttribute('aria-pressed', String(button === parcelChoice)); button.disabled = true; });
      userBubble(size.label);
      const dims = size.dims?.slice() || null;
      const vol = dims ? dims[0] * dims[1] * dims[2] / 5000 : 0;
      return finishParcel({name: size.label, kg: size.max, weightLabel: size.weight, dims, vol, bill: Math.max(size.max, vol)});
    }
    const routeCity = e.target.closest('[data-route-city]');
    if (routeCity) return openCityPicker(routeCity);
    const role = e.target.closest('[data-role]');
    if (role && !role.disabled && S.tr?.auth === 'role' && !S.busy) {
      userBubble(role.dataset.role === 'remitente' ? 'Remitente' : 'Destinatario');
      otpStep(role.dataset.role);
      return;
    }
    const next = e.target.closest('[data-quote-continue]');
    if (next && !next.disabled && S.step === 3) { const card = next.closest('.af-quote-controls'); return confirmQuoteDetails(Number(card.querySelector('[data-quote-range]').value), !!S.d.cod, card); }
    const svc = e.target.closest('[data-svc]'); if (svc && !svc.disabled) return choose(+svc.dataset.svc);
    const opt = e.target.closest('[data-opt]'); if (opt && !opt.disabled && S.tr && S.tr.picking) return chooseOpt(opt.dataset.opt);
    const tab = e.target.closest('[data-tab]');
    if (tab && S.tr) {
      S.tr.tab = tab.dataset.tab;
      const card = tab.closest('.af-trk'), tmp = document.createElement('div');
      tmp.innerHTML = trackHTML();
      const fresh = tmp.firstElementChild; card.replaceWith(fresh);
      if (VIVO.card === card) watchCard(fresh);
      return;
    }
    const rl = e.target.closest('[data-reload]'); if (rl) { rl.classList.remove('spin'); void rl.offsetWidth; rl.classList.add('spin'); return; }
    // Opciones de lista y «Omitir» dentro de la tarjeta del cambio (solo la tarjeta vigente).
    const pick = e.target.closest('[data-pick]'), skipBtn = e.target.closest('[data-skip]');
    if ((pick || skipBtn) && !(pick || skipBtn).disabled && S.tr && S.tr.form) {
      const frm = (pick || skipBtn).closest('.af-frm');
      if (frm.dataset.form !== S.tr.form) return;
      if (pick) S.tr.vals[pick.dataset.pick] = pick.dataset.v;
      else S.tr.skip[skipBtn.dataset.skip] = true;
      refreshForm(frm);
      return;
    }
    if (e.target.closest('[data-modify]')) modify();
  });
  const onField = e => {
    if (e.target.matches('[data-otp-digit]')) {
      const form = e.target.closest('[data-otp-form]'), digits = [...form.querySelectorAll('[data-otp-digit]')];
      const index = digits.indexOf(e.target), value = e.target.value.replace(/\D/g, '');
      if (value.length > 1) {
        const start = value.length >= digits.length ? 0 : index;
        [...value].slice(0, digits.length - start).forEach((digit, i) => { digits[start + i].value = digit; });
        digits[Math.min(start + value.length, digits.length - 1)].focus();
      } else {
        e.target.value = value;
        if (value && index < digits.length - 1) digits[index + 1].focus();
      }
      verifyCompletedOtp(form);
      return;
    }
    if (e.target.matches('[data-quote-range]')) {
      const controls = e.target.closest('.af-quote-controls');
      if (controls !== conv.querySelector('.af-quote-controls:last-of-type') && controls !== [...conv.querySelectorAll('.af-quote-controls')].at(-1)) return;
      if (e.target.matches('[data-quote-range]')) S.d.value = Number(e.target.value);
      const next = controls.querySelector('[data-quote-continue]');
      if (next) next.disabled = !(S.d.value > 0);
      const range = controls.querySelector('[data-quote-range]');
      range.style.setProperty('--quote-progress', `${100 * (Number(range.value) - Number(range.min)) / (Number(range.max) - Number(range.min))}%`);
      controls.querySelector('[data-declared-output]').textContent = fmt(S.d.value);
      if (S.quote) S.quote.p = price(S.quote.svc, S.d);
      conv.querySelectorAll('.af-svc [data-svc]').forEach(button => {
        const amount = button.closest('.af-svc').querySelector('.af-p');
        if (amount) amount.textContent = fmt(price(SERVICES[Number(button.dataset.svc)], S.d).total);
      });
      if (S.quote) conv.querySelectorAll('.af-stack .af-card').forEach(card => {
        const wrapper = document.createElement('div'); wrapper.innerHTML = cardHTML('result', true); card.replaceWith(wrapper.firstElementChild);
      });
      paintVivo();
      return;
    }
    const el = e.target, frm = el.closest('.af-frm');
    if (!frm || !S.tr || !S.tr.form || frm.dataset.form !== S.tr.form || el.dataset.i == null) return;
    S.tr.vals[el.dataset.i] = el.type === 'checkbox' ? el.checked : el.value;
    frm.querySelector('.af-frm-ok').disabled = !formOk();
  };
  conv.addEventListener('input', onField);
  conv.addEventListener('change', onField);
  conv.addEventListener('keydown', e => {
    if (!e.target.matches('[data-otp-digit]') || e.key !== 'Backspace' || e.target.value) return;
    const digits = [...e.target.closest('[data-otp-form]').querySelectorAll('[data-otp-digit]')];
    const previous = digits[digits.indexOf(e.target) - 1];
    if (previous) { previous.focus(); previous.value = ''; e.preventDefault(); }
  });
  conv.addEventListener('paste', e => {
    if (!e.target.matches('[data-otp-digit]')) return;
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    const form = e.target.closest('[data-otp-form]'), digits = [...form.querySelectorAll('[data-otp-digit]')];
    const start = pasted.length >= digits.length ? 0 : digits.indexOf(e.target);
    [...pasted].slice(0, digits.length - start).forEach((value, i) => { digits[start + i].value = value; });
    digits[Math.min(start + pasted.length, digits.length - 1)].focus();
    verifyCompletedOtp(form);
  });
  function verifyCompletedOtp(form) {
    const inputs = [...form.querySelectorAll('[data-otp-digit]')];
    const code = inputs.map(input => input.value).join('');
    if (inputs.every(input => !input.disabled && /^\d$/.test(input.value)) && S.tr?.auth === 'otp' && !S.busy) otpStep(code);
  }
  conv.addEventListener('submit', e => {
    if (e.target.matches('[data-otp-form]')) {
      e.preventDefault();
      verifyCompletedOtp(e.target);
      return;
    }
    if (!e.target.closest('.af-frm')) return;
    e.preventDefault(); e.stopPropagation();
    if (S.tr && S.tr.form && formOk()) openConfirm();
  });
})();
