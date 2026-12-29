// AntonIA · flujos de conversación (cotizador, Sigue tu envío, cambios con validación OTP).
// Se conecta al chat del home sin modificarlo: el home publica la burbuja del usuario en #conversation
// y este módulo responde debajo con mensajes, tarjetas, carruseles y formularios.
// Fuentes: Figma AntonIA (6wbKosNz4o1MMZOrJ9OTEi), portal de cambios y «Matriz Cambios Q2-2026».
(() => {
  'use strict';
  const form = document.querySelector('#composer');
  const input = document.querySelector('#message');
  const composerLabel = document.querySelector('#message-label');
  const conv = document.querySelector('#conversation');
  const interaction = document.querySelector('.interaction');
  const home = document.querySelector('#home');
  if (!form || !input || !conv || !home) return;
  const A = 'assets/flujos/';

  /* ======== Utilidades ======== */
  const fmt = n => '$' + Math.round(n).toLocaleString('es-CO');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const cap = s => s.trim().replace(/^\p{L}/u, c => c.toUpperCase());
  const norm = x => String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ======== Datos del cotizador ======== */
  const SERVICES = [
    {name: 'Mensajería expresa', days: '1 Dia hábil', icon: 'assets/flujos/service-truck-fast.svg', base: 18000, kg: 2000},
    {name: 'Mensajería estándar', days: '2 Días hábiles', icon: 'assets/flujos/service-truck-time.svg', base: 12000, kg: 1450},
    {name: 'Paquete nacional', days: '3 Días hábiles', icon: 'assets/flujos/parcel-box.svg', base: 10500, kg: 1200},
    {name: 'Carga terrestre', days: '4 Días hábiles', icon: 'assets/flujos/service-truck.svg', base: 9000, kg: 980},
    {name: 'Carga económica', days: '6 Días hábiles', icon: 'assets/flujos/service-wallet.svg', base: 7500, kg: 820}
  ];

  // Servicio con el que abre la cotización si la persona no pidió uno; se cambia con los chips del resumen.
  const DEFAULT_SERVICE = 1;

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
  // Ubicación de ejemplo de cada punto Inter (Abejorral), para el mapa de selección.
  const PUNTOS_GEO = [{name: PUNTOS[0], at: [-75.42905, 5.78925]}, {name: PUNTOS[1], at: [-75.42775, 5.78995]}];
  // Campo: [tipo, etiqueta, opciones|placeholder, opcional]. Tipos: in, dd, ta, ro (solo lectura), h (sección), note.
  const FORMS = {
    dir: {t: 'Edita o ingresa la dirección de entrega', ok: 'Guardar', q: '¿Esta es la nueva dirección?', cf: 'Confirmar dirección', f: [['ro', 'Ciudad', 'Abejorral'], ['in', 'Dirección', 'Ac. 26 #69 A - 51'], ['in', 'Complemento', 'Apto 1235'], ['dd', 'Tipo de vivienda', VIVIENDA]]},
    ciudad: {t: 'Elige la nueva ciudad y la dirección de entrega', ok: 'Guardar', q: '¿Esta es la nueva ciudad?', cf: 'Confirmar ciudad', f: [['dd', 'Ciudad', CIUDADES], ['in', 'Dirección', 'Ej.: Calle 10 # 43-20'], ['in', 'Complemento de la dirección', 'Apto, torre, casa'], ['in', 'Barrio', 'Ej.: El Poblado'], ['dd', 'Tipo de vivienda', VIVIENDA]]},
    reprog: {t: 'Elige la nueva fecha de entrega', ok: 'Reprogramar entrega', q: '¿Reprogramamos tu entrega?', f: [['dd', 'Fecha de entrega', FECHAS], ['dd', 'Franja horaria', FRANJAS], ['ta', 'Indicaciones para el mensajero', 'Ej.: dejar en portería', 1]]},
    nuevo: {t: 'Confirma los datos para la nueva visita', ok: 'Solicitar nuevo intento', q: '¿Solicitamos un nuevo intento de entrega?', f: [['ro', 'Dirección de entrega', 'Abejorral · dirección registrada'], ['dd', 'Fecha de la visita', FECHAS], ['dd', 'Franja horaria', FRANJAS], ['ta', 'Indicaciones para el mensajero', 'Ej.: timbrar en el apto 302', 1]]},
    dest: {t: 'Datos de quien recibe', ok: 'Guardar', q: '¿Este es el nuevo destinatario?', f: [['in', 'Nombre completo', 'Ej.: Andrés Gómez'], ['dd', 'Tipo de documento', TIPOS_DOC.slice(0, 3)], ['in', 'Número de documento', 'Ej.: 1020304050', 0, 'numeric'], ['in', 'Celular', 'Ej.: 300 000 0000', 0, 'tel'], ['in', 'Correo electrónico', 'Ej.: andres@correo.com', 0, 'email'], ['h', 'Dirección de entrega'], ['dd', 'Ciudad', CIUDADES], ['in', 'Dirección', 'Ej.: Calle 10 # 43-20'], ['in', 'Complemento de la dirección', 'Apto, torre, casa'], ['in', 'Barrio', 'Ej.: Chapinero'], ['dd', 'Tipo de vivienda', VIVIENDA]]},
    vecino: {t: 'Ingresa los datos del vecino', ok: 'Guardar', q: '¿Entregamos tu envío a este vecino?', f: [['in', 'Nombre completo', 'Ej.: Martha Ruiz'], ['dd', 'Tipo de documento', TIPOS_DOC.slice(0, 3)], ['in', 'Número de documento', 'Ej.: 52123456', 0, 'numeric'], ['in', 'Celular', 'Ej.: 300 000 0000', 0, 'tel'], ['in', 'Dirección del vecino', 'Ej.: Calle 50 # 12-30'], ['in', 'Complemento', 'Ej.: Torre 1, apto 402']]},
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
  // Peso y medidas escritos de cualquier forma: «12 kg, 40 × 30 × 20 cm», «40x30x20 12kg», «800 g 20 por 15 por 10».
  function readMeasures(text) {
    const N = '(\\d+(?:[.,]\\d+)?)', by = '\\s*(?:cms?|cent[ií]metros)?\\s*(?:x|×|\\*|por)\\s*', num = v => parseFloat(v.replace(',', '.'));
    const size = text.match(new RegExp(`${N}${by}${N}${by}${N}`, 'i')), rest = size ? text.replace(size[0], ' ') : text;
    const kg = rest.match(new RegExp(`${N}\\s*(kg|kgs|kilos?|kilogramos?|gr?|grs|gramos?)(?![\\p{L}])`, 'iu'));
    return {kg: kg ? num(kg[1]) / (/^k/i.test(kg[2]) ? 1 : 1000) : null, dims: size ? size.slice(1, 4).map(num) : null, rest};
  }
  const kiloText = kg => `${String(Math.round(kg * 1000) / 1000).replace('.', ',')} kg`;
  function customItem(kg, dims) {
    const vol = dims[0] * dims[1] * dims[2] / 5000;
    return {name: `${dims.map(v => String(v).replace('.', ',')).join(' × ')} cm`, custom: true, kg, dims, vol, bill: Math.max(kg, vol), weightLabel: kiloText(kg)};
  }
  // Lo que se lee en la burbuja y en el resumen.
  const itemText = item => item.custom ? `${item.weightLabel} · ${item.name}` : item.name;
  function parseItem(t) {
    const text = String(t);
    const normalized = norm(text);
    const preset = PARCEL_SIZES.find(size => normalized.includes(norm(size.label)) || (size.id === 'documento' && /documento|sobre/.test(normalized)));
    const {kg: weight, dims: size} = readMeasures(text);
    if (weight == null && !preset) return null;
    // Peso y medidas exactas: el envío se nombra por ellas y no por un tamaño.
    if (weight != null && size && !preset) return customItem(weight, size);
    const kg = weight ?? preset.max, dims = size || preset?.dims || null;
    const vol = dims ? dims[0] * dims[1] * dims[2] / 5000 : 0;
    // Sin tipo explícito, el contenido se nombra por el tamaño que corresponde al peso (no con palabras sueltas del mensaje).
    const bySize = preset || PARCEL_SIZES.find(size => kg <= size.max && (size.id !== 'documento' || /documento|sobre/.test(normalized))) || PARCEL_SIZES.at(-1);
    const name = bySize.label;
    return {name, kg, dims, vol, bill: Math.max(kg, vol), weightLabel: bySize.weight || null};
  }
  // Días hábiles de cada servicio (de su etiqueta «N Días hábiles»).
  const serviceDays = service => parseInt(service.days, 10) || 0;
  const NUM_WORDS = {un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8};
  // Plazo pedido en la conversación («que llegue en 2 días hábiles», «mañana», «lo más rápido»…) → servicio que lo cumple:
  // el que llega justo en ese plazo o, si no hay uno exacto, el más económico que alcanza a llegar antes.
  function parseDeliveryDays(text) {
    if (/\b(urgente|lo mas rapido|lo antes posible|cuanto antes|express|expreso)\b/.test(text)) return 1;
    if (/\bpasado manana\b/.test(text)) return 2;
    if (/\b(para|llegue|llega|entregue|entrega|este)\s+manana\b|\bmanana mismo\b/.test(text)) return 1;
    const m = text.match(/\b(\d{1,2}|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho)\s+dias?\b/);
    if (!m) return null;
    const n = /\d/.test(m[1]) ? parseInt(m[1], 10) : NUM_WORDS[m[1]];
    return n > 0 ? n : null;
  }
  function parseServiceIndex(t) {
    const text = norm(t);
    const i = SERVICES.findIndex(service => text.includes(norm(service.name)) || text.includes(norm(service.name.replace('Mensajeria ', ''))));
    if (i >= 0) return i;
    const days = parseDeliveryDays(text);
    if (days == null) return null;
    const fits = SERVICES.map((service, idx) => ({idx, d: serviceDays(service)})).filter(x => x.d <= days).sort((a, b) => b.d - a.d);
    return fits.length ? fits[0].idx : 0;
  }
  function parseCodDirective(t) {
    const text = norm(t);
    if (/\b(sin|no|desactivar|desactiva|quitar)\b.{0,24}\b(pago en casa|contra entrega|recaudo)\b/.test(text)) return false;
    if (/\b(activar|activa|con|incluir|incluye)\b.{0,24}\b(pago en casa|contra entrega|recaudo)\b|pago en casa\s*(si|activo)/.test(text)) return true;
    return null;
  }
  const VMIN = 45000, VMAX = 2000000;
  const valuePct = v => 100 * (v - VMIN) / (VMAX - VMIN);
  // Pone el slider en un valor exacto (si se digitó, se respeta aunque no sea múltiplo de $1.000).
  function setValueSlider(form, v) {
    const range = form.querySelector('[data-value-range]');
    form.dataset.value = String(v);
    range.step = v % 1000 === (VMIN % 1000) ? '1000' : 'any';
    range.value = String(v);
    range.style.setProperty('--vs-progress', `${valuePct(v)}%`);
    range.setAttribute('aria-valuetext', fmt(v));
    form.querySelector('[data-value-output]').textContent = fmt(v);
  }
  // Animación del slider hacia el valor digitado (misma curva suave de las entradas).
  function animateValueSlider(form, to, duration = 800) {
    return new Promise(resolve => {
      const from = Number(form.dataset.value) || VMIN;
      const token = (form._anim = (form._anim || 0) + 1);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) { setValueSlider(form, to); return resolve(); }
      const t0 = performance.now(), ease = t => 1 - Math.pow(1 - t, 3);
      const step = now => {
        if (form._anim !== token) return resolve();
        const t = Math.min(1, (now - t0) / duration);
        const v = t < 1 ? Math.round(from + (to - from) * ease(t)) : to;
        setValueSlider(form, v);
        if (t < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  }
  function normalizeDeclaredAmount(raw) {
    let s = String(raw || '').trim().replace(/[$\s]/g, '');
    if (!s) return NaN;
    s = s.replace(/([.,]\d{1,2})$/, (m, dec, offset, full) => (/\.\d{3}/.test(full) && dec.startsWith('.')) ? m : '');
    const digits = s.replace(/[^\d]/g, '');
    return digits ? parseInt(digits, 10) : NaN;
  }
  function parseSpokenWordsNumber(raw) {
    const words = norm(raw).replace(/[^a-z\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return NaN;
    const UNITS = {cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29};
    const TENS = {treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90};
    const HUNDREDS = {cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900};
    let total = 0, current = 0, matched = false;
    for (const w of words) {
      if (w === 'y') continue;
      if (w in UNITS) { current += UNITS[w]; matched = true; }
      else if (w in TENS) { current += TENS[w]; matched = true; }
      else if (w in HUNDREDS) { current += HUNDREDS[w]; matched = true; }
      else if (w === 'mil') { total += (current || 1) * 1000; current = 0; matched = true; }
      else if (w === 'millon' || w === 'millones') { total += (current || 1) * 1000000; current = 0; matched = true; }
    }
    return matched ? total + current : NaN;
  }
  function parseValue(t) {
    const text = String(t);
    const dimensionFree = text.replace(/\d+(?:[.,]\d+)?\s*(?:cm)?\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:cm)?\s*[x×]\s*\d+(?:[.,]\d+)?/ig, ' ');
    const normText = norm(dimensionFree);
    const millionNum = normText.match(/\b(\d+(?:[.,]\d+)?)\s*millon(?:es)?(?:\s+(\d+(?:[.,]\d+)?)\s*mil)?\b/);
    if (millionNum) {
      const m = parseFloat(millionNum[1].replace(',', '.')) * 1000000;
      const k = millionNum[2] ? parseFloat(millionNum[2].replace(',', '.')) * 1000 : 0;
      return {v: Math.round(m + k), cod: parseCodDirective(text)};
    }
    if (/\bmedio\s+millon\b/.test(normText)) return {v: 500000, cod: parseCodDirective(text)};
    const thousandNum = normText.match(/\b(\d+(?:[.,]\d+)?)\s*(?:mil|k)\b/);
    if (thousandNum) {
      return {v: Math.round(parseFloat(thousandNum[1].replace(',', '.')) * 1000), cod: parseCodDirective(text)};
    }
    const wordScale = normText.match(/\b((?:[a-z]+\s+){0,4}(?:mil|millon|millones)(?:\s+(?:[a-z]+\s+){0,3}mil)?)\b/);
    if (wordScale) {
      const wordVal = parseSpokenWordsNumber(wordScale[1]);
      if (Number.isFinite(wordVal) && wordVal >= 1000) return {v: wordVal, cod: parseCodDirective(text)};
    }
    const match = dimensionFree.match(/\$\s*(\d[\d.,\s]*\d|\d+)|\bvalor(?:\s+declarado)?\s*(?:es|de|:)?\s*\$?\s*(\d[\d.,\s]*\d|\d+)|\b(\d{1,3}(?:[.,\s]\d{3})+|\d{5,})\s*(?:cop|pesos)\b/i);
    // Valor sin signo de pesos: «vale 75000», «cuesta 120.000», «valor 80 000», o un monto de 5 a 7 cifras (no guías ni pesos en kg).
    const worded = dimensionFree.match(/\b(?:vale|valen|cuesta|cuestan|valor(?:\s+declarado)?|precio|asegurad[oa]\s+(?:en|por))\s*(?:es|de|en|por|:)?\s*\$?\s*(\d{1,3}(?:[.,\s]\d{3})+|\d{4,7})\b/i);
    const loose = dimensionFree.replace(/\d+(?:[.,]\d+)?\s*(?:kg|kilos?|g|gr|gramos?|cm)\b/ig, ' ').match(/(?:^|[^\d.,])(\d{1,3}(?:[.,]\d{3})+|\d{5,7})(?![\d.,]*\d)/);
    if (!match && worded) { const v = normalizeDeclaredAmount(worded[1]); if (Number.isFinite(v)) return {v, cod: parseCodDirective(text)}; }
    if (!match && S.step !== 3 && loose) { const v = normalizeDeclaredAmount(loose[1]); if (Number.isFinite(v) && v >= 1000) return {v, cod: parseCodDirective(text)}; }
    const bare = S.step === 3 ? (dimensionFree.match(/^\s*\$?\s*([\d.,\s]+)\s*$/)?.[1] || dimensionFree.match(/\b(\d{1,3}(?:[.,\s]\d{3})+|\d{5,})\b/)?.[1] || null) : null;
    if (!match && !bare) return null;
    const raw = bare || match.slice(1).find(Boolean);
    const v = normalizeDeclaredAmount(raw);
    return Number.isFinite(v) ? {v, cod: parseCodDirective(text)} : null;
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
  let chatFeesOpen = false;
  function quoteCardHead(routeLabel, {collapsible = false, collapsed = false, summary = '', info = true} = {}) {
    // El cotizador ya no muestra botón para colapsar o expandir la tarjeta.
    const toggle = false && collapsible
      ? `<button type="button" class="af-qcard-toggle" data-toggle-card aria-expanded="${!collapsed}" aria-label="Mostrar u ocultar paso"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>`
      : '';
    // La selección de ciudades va sin ícono ni tooltip (info: false).
    const tip = info ? ` <button type="button" class="af-quote-info-trigger" data-quote-info aria-label="Información de la cotización" aria-expanded="false"><img src="assets/summary-info.svg" width="16" height="16" alt=""></button><span class="af-quote-tooltip" role="tooltip" hidden>Esto es una simulación: no te cobramos ni programamos una recogida.</span>` : '';
    return `<div class="af-qcard-head"><span class="af-result-title">Cotización${tip}</span><strong>${esc(routeLabel)}</strong><span class="af-qcard-summary">${esc(summary)}</span>${toggle}</div>`;
  }
  function cardHTML(kind, interactive = false) {
    const d = S.d, q = S.quote;
    if (kind === 'result' && q) {
      const p = q.p;
      const content = `${esc(d.item.name)}<span class="af-w">${d.item.weightLabel ? esc(d.item.weightLabel) : `${String(d.item.kg).replace('.', ',')} kg.`}</span>`;
      const chevron = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
      return `<div class="af-card af-quote-card af-quote-result">${quoteCardHead(`${d.route.o} → ${d.route.d}`)}<div class="af-result-detail"><div class="af-pair af-result-service"><div class="af-f"><span class="af-lbl">Contenido</span><span class="af-strong">${esc(q.svc.name)}</span></div><span class="af-chip">${esc(q.svc.days)}</span></div><div class="af-pair af-result-values"><div class="af-f"><span class="af-lbl">Contenido</span><span class="af-val">${content}</span></div><div class="af-f af-r"><span class="af-lbl">Valor declarado</span><span class="af-val">${fmt(d.value)}</span></div></div><div class="af-pair af-result-payment"><span class="af-strong">Pago en casa</span>${interactive ? `<label class="af-toggle-row"><input type="checkbox" role="switch" aria-label="Pago en casa" data-artifact-cod ${d.cod ? 'checked' : ''}></label>` : `<span class="af-strong">${d.cod ? 'Activo' : 'Inactivo'}</span>`}</div><div class="af-fees"${chatFeesOpen ? '' : ' hidden'}><div class="af-pair"><span>Flete</span><span>${fmt(p.flete)}</span></div><div class="af-pair"><span>Seguro</span><span>${fmt(p.seguro)}</span></div>${p.cod ? `<div class="af-pair"><span>Comisión pago en casa</span><span>${fmt(p.cod)}</span></div>` : ''}</div><div class="af-total"><span>Costo aproximado</span><span class="af-total-end"><span>${fmt(p.total)}</span>${interactive ? `<button type="button" class="af-fees-toggle" data-toggle-fees="chat" aria-expanded="${chatFeesOpen}" aria-label="Ver desglose de costos">${chevron}</button>` : ''}</span></div></div></div>`;
    }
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
  // Selección de ciudades · Figma 4093:89858: dos campos con una flecha en medio, sin contenedor ni encabezado.
  const routeSep = '<span class="af-route-arrow" aria-hidden="true">➞</span>';
  function routeCard(route) {
    if (route) return `<div class="af-card af-progress af-quote-card af-route-summary">${quoteCardHead(`${route.o} → ${route.d}`, {collapsible: true, collapsed: true, info: false})}</div>`;
    const city = (key, label) => {
      const value = route?.[key] || routeDraft[key];
      const content = `<span class="af-route-value${value ? '' : ' af-placeholder'}">${value ? esc(value) : `Ciudad ${label}`}</span><img src="assets/chevron-down.svg" width="16" height="16" alt="">`;
      return `<button type="button" class="af-route-field af-route-choice" data-route-city="${key}" aria-label="Seleccionar ciudad de ${label.toLowerCase()}" aria-haspopup="listbox" aria-expanded="false">${content}</button>`;
    };
    return `<div class="af-card af-progress af-quote-card af-route-card" data-quote-step="1"><div class="af-qcard-body"><div class="af-route-fields">${city('o', 'Origen')}${routeSep}${city('d', 'Destino')}</div></div></div>`;
  }
  // Valor declarado · Figma 4093:89934: monto y barra de $45.000 a $2.000.000. Se confirma con el botón de enviar del input.
  function valueCardHTML(value, disabled = false) {
    const v = value != null ? Math.min(VMAX, Math.max(VMIN, value)) : VMIN;
    return `<div class="af-card af-quote-card af-value-card" data-quote-step="3"><div class="af-vs-field" data-value-form data-value="${v}"><output class="af-vs-out" data-value-output>${fmt(v)}</output><div class="af-vs-track" data-value-track><input type="range" class="af-vs-range" data-value-range min="${VMIN}" max="${VMAX}" step="1000" value="${v}" aria-label="Valor declarado" aria-valuetext="${fmt(v)}" style="--vs-progress:${valuePct(v)}%"${disabled ? ' disabled' : ''}></div><div class="af-vs-limits"><span>${fmt(VMIN)}</span><span>${fmt(VMAX)}</span></div></div></div>`;
  }
  function progressHTML(showControls = false) {
    const d = S.d;
    if (S.step === 2 && d.route) return routeCard(d.route);
    if (S.step === 3 && d.item && !showControls) return `<div class="af-card af-progress af-quote-card"><div class="af-f"><span class="af-lbl">Contenido</span><span class="af-val">${esc(d.item.name)}<span class="af-w">${d.item.weightLabel ? esc(d.item.weightLabel) : `${String(d.item.kg).replace('.', ',')} kg.`}</span></span></div></div>`;
    if ((S.step === 4 && d.value != null) || showControls) return valueCardHTML(d.value);
    return '';
  }
  const PARCEL_SIZES = [
    {id: 'documento', label: 'Documentos', weight: 'Hasta 1 kg', min: 0, max: 1, dims: null, icon: 'assets/flujos/parcel-document.svg'},
    {id: 'pequeno', label: 'Pequeño', weight: 'Hasta 3 kg', min: 0, max: 3, dims: [30, 15, 16], icon: 'assets/flujos/parcel-box.svg'},
    {id: 'mediano', label: 'Mediano', weight: '3–10 kg', min: 3, max: 10, dims: [50, 38, 42], icon: 'assets/flujos/parcel-box.svg'},
    {id: 'grande', label: 'Grande', weight: '10–30 kg', min: 10, max: 30, dims: [164, 100, 20], icon: 'assets/flujos/parcel-archive.svg'}
  ];
  // Tipo y tamaño · Figma 5352:24209: una fila por opción y, al final, el campo para escribir peso y medidas exactas.
  function parcelHTML() {
    const rows = PARCEL_SIZES.map(size => {
      const detail = size.dims ? `${size.dims.join(' × ')} cm` : 'Documentos en general';
      return `<button type="button" class="af-parcel-row" data-parcel-size="${size.id}" aria-pressed="false"><img src="${size.icon}" width="20" height="20" alt=""><span class="af-parcel-copy"><span class="af-parcel-name"><b>${esc(size.label)}</b><i aria-hidden="true"></i><span>${esc(size.weight)}</span></span><span class="af-parcel-detail">${esc(detail)}</span></span></button>`;
    }).join('');
    const hint = routeMobile.matches ? 'Otro: peso y medidas exactas' : '¿Otro tipo de envío? Indica peso y medidas exactas.';
    return `<div class="af-card af-quote-card af-parcel-card af-parcel-panel" data-quote-step="2"><div class="af-parcel-fold"><div><p class="af-qcard-sub">Selecciona el tipo y tamaño de tu envío.</p><div class="af-parcel-list" data-parcel-options role="group" aria-label="Tipo y tamaño del envío">${rows}</div></div></div><form class="af-parcel-own" novalidate><div class="af-field-box"><input type="text" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="${hint}" aria-label="Otro tipo de envío: peso y medidas exactas"><button type="button" class="af-parcel-clip" aria-label="Adjuntar archivo"><img src="assets/input-attach-clip.svg" width="16" height="16" alt=""></button><button type="submit" class="af-field-send" aria-label="Enviar peso y medidas"><img src="assets/send.svg" width="16" height="16" alt=""></button></div><p class="af-field-error" role="alert" hidden></p></form></div>`;
  }
  // El tope es el del tamaño más grande.
  const KG_MAX = Math.max(...PARCEL_SIZES.map(size => size.max));
  // Conecta el campo de peso y medidas. done recibe el envío ya validado; say, una frase que no lo es.
  function wireParcel(panel, done, say) {
    const own = panel.querySelector('.af-parcel-own'), box = own.querySelector('.af-field-box'), field = own.querySelector('input'), error = own.querySelector('.af-field-error');
    const fail = text => {
      box.classList.toggle('is-error', !!text); error.hidden = !text;
      const icon = document.querySelector('#message-error img')?.cloneNode(), span = document.createElement('span');
      span.textContent = text;
      error.replaceChildren(...(text ? [icon, span].filter(Boolean) : []));
    };
    box.addEventListener('click', event => { if (!event.target.closest('button')) field.focus({preventScroll: true}); });
    own.querySelectorAll('button').forEach(button => button.addEventListener('mousedown', event => event.preventDefault()));
    own.querySelector('.af-parcel-clip')?.addEventListener('click', () => {
      const picker = document.querySelector('#file-picker');
      picker.accept = 'image/*,application/pdf,.pdf,application/xml,text/xml,.xml'; picker.removeAttribute('capture'); picker.click();
    });
    // El morado recorre el borde al enfocar, igual que en los demás inputs.
    field.addEventListener('focus', () => lightField(box));
    field.addEventListener('blur', () => unlightField(box));
    field.addEventListener('input', () => fail(''));
    own.addEventListener('submit', event => {
      event.preventDefault(); event.stopPropagation();
      if (S.busy) return;
      const text = field.value.trim(), read = readMeasures(text), dims = read.dims;
      // Un número suelto junto a las medidas es el peso.
      const loose = dims && read.kg == null ? read.rest.match(/\d+(?:[.,]\d+)?/g) : null;
      const kg = read.kg ?? (loose?.length === 1 ? parseFloat(loose[0].replace(',', '.')) : null);
      const preset = !/\d/.test(text) && PARCEL_SIZES.find(size => norm(text).includes(norm(size.label).replace(/s$/, '')));
      if (preset) { fail(''); return done(parcelItem(preset)); }
      if (say && !/\d/.test(text) && text.split(/\s+/).length > 2) return say(text);
      const wrong = kg === 0 || dims?.some(v => !v);
      const problem = wrong ? 'El peso y las medidas deben ser mayores que cero.'
        : kg > KG_MAX ? `El peso máximo por envío es de ${KG_MAX} kg.`
        : kg == null && !dims ? 'Indica peso y medidas, por ejemplo: 12 kg, 40 × 30 × 20 cm.'
        : kg == null ? 'Falta el peso en kilos, por ejemplo: 12 kg.'
        : !dims ? 'Faltan las medidas: largo × ancho × alto, por ejemplo: 40 × 30 × 20 cm.' : '';
      if (problem) { fail(problem); field.focus({preventScroll: true}); return; }
      done(customItem(kg, dims));
    });
    return {field, fail};
  }
  function parcelItem(size) {
    const dims = size.dims?.slice() || null, vol = dims ? dims[0] * dims[1] * dims[2] / 5000 : 0;
    return {name: size.label, kg: size.max, weightLabel: size.weight, dims, vol, bill: Math.max(size.max, vol)};
  }
  function finishParcel(item) {
    S.d.item = item; S.step = 3;
    conv.querySelectorAll('[data-parcel-options] button').forEach(button => { if (!button.closest('.af-step')) button.disabled = true; });
    if (S.d.value != null) return confirmQuoteDetails(S.d.value);
    agent(ask.value, [], [{t: 'quote-controls'}]);
  }
  // Elegido el envío, en una fila o escrito: el input del chat vuelve dentro del mismo toque y sigue el valor declarado.
  function chooseParcel(item) {
    S.d.item = item;
    unmountParcelDock();
    // En el mismo toque: el celular solo abre el teclado si el input se enfoca dentro del gesto.
    if (S.d.value == null) focusValueInput();
    userBubble(itemText(item));
    finishParcel(item);
  }
  const pager = n => `<div class="af-pager"><div class="af-dots">${Array.from({length: n}, (_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div><span>1 de ${n}</span></div>`;
  function finalServiceCardsHTML(chosen = S.quote?.svc.name) {
    const pills = SERVICES.map((s, i) => {
      const selected = chosen === s.name;
      const label = s.days.toLowerCase().replace(/\bdia\b/g, 'día');
      return `<button type="button" class="af-svc-card" data-svc-card="${i}" aria-pressed="${selected}">${esc(label)}</button>`;
    }).join('');
    return `<div class="af-svc-cards" role="group" aria-label="Servicios de envío">${pills}</div>`;
  }
  function changesTagHTML(label = 'Cambios', shuffle = false) {
    const icon = shuffle
      ? '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 3h2.5v2.5M13.5 3l-4 4M2.5 13l4-4M11 13h2.5v-2.5M13.5 13l-4-4M2.5 3l4 4"/></svg>'
      : '<svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" d="M6.9618 1.75372C7.74346 1.71288 8.50798 2.01019 9.06215 2.56434L11.7042 5.207C12.7951 6.292 12.7951 8.05394 11.7042 9.13311L9.14361 11.6937C8.05278 12.7787 6.29113 12.7787 5.20611 11.6937L2.56345 9.05108C2.0094 8.49694 1.71784 7.73288 1.75282 6.95131L1.89296 4.03464C1.95129 2.87385 2.87854 1.94642 4.04514 1.89385L6.9618 1.75372ZM10.3627 7.40647C10.1935 7.2373 9.91377 7.2373 9.7446 7.40647L7.41127 9.7398C7.24214 9.90897 7.24211 10.1887 7.41127 10.3579C7.49869 10.4453 7.6093 10.486 7.72002 10.4861C7.83084 10.4861 7.94186 10.4454 8.02935 10.3579L10.3627 8.02455C10.5318 7.8554 10.5318 7.57564 10.3627 7.40647ZM5.67836 3.99363C4.75686 3.99376 3.99853 4.74622 3.99843 5.67356C3.99843 6.60097 4.7568 7.35335 5.67836 7.35349C6.60004 7.35349 7.35886 6.60106 7.35886 5.67356C7.35876 4.74614 6.59997 3.99363 5.67836 3.99363Z"/></svg>';
    return `<span class="af-changes-tag">${icon}${esc(label)}</span>`;
  }
  function cardChevronButton() {
    return '<span class="af-qcard-summary"></span><button type="button" class="af-qcard-toggle" data-toggle-card aria-expanded="true" aria-label="Desplegar o contraer"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 10l4-4 4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
  }
  function roleCardHTML() {
    return `<div class="af-card af-quote-card" data-track-card="role"><div class="af-qcard-head"><strong>Medellín → Abejorral</strong>${changesTagHTML('Cambios')}${cardChevronButton()}</div><div class="af-qcard-body"><p class="af-track-card-title">Tipo de usuario</p><div class="af-chips" role="group" aria-label="Selecciona tu rol"><button type="button" class="af-field-opt" data-role="remitente">Remitente</button><button type="button" class="af-field-opt" data-role="destinatario">Destinatario</button></div></div></div>`;
  }
  function otpCardHTML() {
    const digits = Array.from({length: 6}, (_, i) => `<input class="af-otp-digit" type="text" inputmode="numeric" autocomplete="${i === 0 ? 'one-time-code' : 'off'}" aria-label="Dígito ${i + 1} de 6" data-otp-digit>`).join('');
    return `<div class="af-card af-quote-card" data-track-card="otp"><div class="af-qcard-head"><strong>Medellín → Abejorral</strong>${changesTagHTML('Cambios')}${cardChevronButton()}</div><div class="af-qcard-body"><p class="af-track-card-title">Código de seguridad OTP</p><form class="af-otp" data-otp-form><div class="af-otp-digits" role="group" aria-label="Código de verificación de 6 dígitos">${digits}</div><p class="error af-otp-error" role="alert" hidden></p></form></div></div>`;
  }
  // Cambios · carrusel CAOS (Figma 5278:103746): una tarjeta por cambio que se desliza de lado, con puntos de avance.
  function optsHTML(rest) {
    const ids = cambiosRol().filter(id => !rest || !agotado(id));
    const roleLabel = rolDe() === 'remitente' ? 'Remitente' : 'Destinatario';
    const card = (id, title, desc, cost, off) => `<button type="button" class="af-change-item af-chg-card" data-opt="${id}"${off ? ' disabled' : ''}><strong>${esc(title)}</strong><span>${esc(desc)}</span>${cost ? '<em>Con costo</em>' : ''}</button>`;
    const cards = [card('info', 'Información del envío', 'Remitente, destinatario y datos del envío'), ...ids.map(id => card(id, CAMBIOS[id], DESC[id], COBRA[id], agotado(id)))];
    const dots = cards.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('');
    return `<div class="af-card af-quote-card af-chg-carousel" data-track-card="opts"><div class="af-chg-head"><strong>¿Qué quieres modificar?</strong>${changesTagHTML(roleLabel, true)}</div><p class="af-chg-ask">${esc(guideInfo(S.tr?.guia).route)}</p><div class="af-chg-row" role="list" aria-label="Cambios disponibles">${cards.join('')}</div><div class="af-chg-dots" aria-hidden="true">${dots}</div></div>`;
  }
  /* Puntos de avance líquidos, para todos los carruseles. El punto activo es una gota: su frente sale hacia el punto que sigue,
     la cola se queda pegada y las une un cuello que se adelgaza hasta que la cola la alcanza. Al pasar, los puntos grises se
     hinchan y la gota se los traga. Frente y cola son dos resortes, así que un salto largo o un cambio de sentido se funden igual.
     Devuelve go(i), que lleva la gota al punto i. */
  const DOT = {gap: 10, r: 2, on: 3, pad: 5, front: 24, back: 11};
  function liquidDots(host) {
    const n = host.children.length, NS = 'http://www.w3.org/2000/svg', c = DOT.pad;
    const W = (n - 1) * DOT.gap + 2 * c, H = 2 * c, make = (name, attrs, parent) => { const node = document.createElementNS(NS, name); for (const key in attrs) node.setAttribute(key, attrs[key]); parent?.append(node); return node; };
    const svg = make('svg', {class: 'af-liquid-dots', width: W, height: H, viewBox: `0 0 ${W} ${H}`});
    const rest = Array.from({length: n}, (_, i) => make('circle', {cx: c + i * DOT.gap, cy: c, r: DOT.r}, svg)), drop = make('path', {}, svg);
    host.replaceChildren(svg);
    // x: posición en puntos; v: velocidad. Resortes con amortiguación crítica: llegan sin rebotar.
    const front = {x: 0, v: 0, w: DOT.front}, back = {x: 0, v: 0, w: DOT.back};
    let target = 0, raf = 0, last = 0;
    const draw = () => {
      const a = back.x < front.x ? back : front, b = a === back ? front : back, f = v => v.toFixed(2);
      const d = (b.x - a.x) * DOT.gap, s = Math.min(1, d / DOT.gap);
      // La gota conserva su masa: al estirarse, la cola se afina más que el frente.
      const ra = DOT.on - s * (a === back ? 1.2 : .5), rb = DOT.on - s * (b === back ? 1.2 : .5), neck = Math.min(ra, rb) * (1 - .68 * s);
      const x1 = c + a.x * DOT.gap, x2 = x1 + d, m = (x1 + x2) / 2;
      drop.setAttribute('d', `M${f(x1)} ${f(c - ra)}C${f(x1 + d * .3)} ${f(c - ra)} ${f(m - d * .2)} ${f(c - neck)} ${f(m)} ${f(c - neck)}C${f(m + d * .2)} ${f(c - neck)} ${f(x2 - d * .3)} ${f(c - rb)} ${f(x2)} ${f(c - rb)}A${f(rb)} ${f(rb)} 0 0 1 ${f(x2)} ${f(c + rb)}C${f(x2 - d * .3)} ${f(c + rb)} ${f(m + d * .2)} ${f(c + neck)} ${f(m)} ${f(c + neck)}C${f(m - d * .2)} ${f(c + neck)} ${f(x1 + d * .3)} ${f(c + ra)} ${f(x1)} ${f(c + ra)}A${f(ra)} ${f(ra)} 0 0 1 ${f(x1)} ${f(c - ra)}Z`);
      rest.forEach((dot, i) => {
        const away = Math.max(a.x - i, i - b.x, 0), inside = Math.max(0, Math.min(i - a.x, b.x - i));
        dot.setAttribute('r', f((DOT.r + .8 * Math.max(0, 1 - away)) * (1 - Math.min(1, inside / .3))));
      });
    };
    const tick = now => {
      const dt = Math.min(.034, (now - last) / 1000 || .016); last = now;
      for (const p of [front, back]) {
        const gap = p.x - target, k = (p.v + p.w * gap) * dt, decay = Math.exp(-p.w * dt);
        p.x = target + (gap + k) * decay; p.v = (p.v - p.w * k) * decay;
      }
      const done = Math.abs(back.x - target) < .004 && Math.abs(front.x - target) < .004;
      if (done || !svg.isConnected) { front.x = back.x = target; front.v = back.v = 0; raf = 0; } else raf = requestAnimationFrame(tick);
      draw();
    };
    draw();
    return i => {
      if (i === target) return;
      target = i;
      if (calm()) { cancelAnimationFrame(raf); raf = 0; front.x = back.x = i; front.v = back.v = 0; return draw(); }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    };
  }
  // Los puntos siguen a la primera tarjeta visible; al final del recorrido se enciende el último.
  function setupChangeCarousel(row) {
    const host = row.parentElement.querySelector('.af-chg-dots'), last = host.children.length - 1, go = liquidDots(host);
    const paint = () => {
      const step = (row.firstElementChild?.offsetWidth || 152) + 12, end = row.scrollLeft >= row.scrollWidth - row.clientWidth - 2;
      const at = end && row.scrollWidth > row.clientWidth ? last : Math.min(last, Math.max(0, Math.round(row.scrollLeft / step)));
      go(at);
    };
    row.addEventListener('scroll', paint, {passive: true});
    host.hidden = row.scrollWidth <= row.clientWidth + 2;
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
    vecino: 'Martha Ruiz, 52123456, 300 000 0000, Calle 50 # 12-30, casa 4',
    tercero: 'Juan Pérez, 1020304050, 300 000 0000',
    factura: '1020304050, Camila Rodríguez, camila@correo.com',
    valor: '$25.000',
    reprog: 'Dejar en portería', nuevo: 'Timbrar en el apto 302', origen: 'Ya no lo necesito', retener: 'Estaré de viaje'
  };
  const listar = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];
  const low = s => s.charAt(0).toLowerCase() + s.slice(1);
  function formBubbleChips(id, fieldIndex) {
    return ''; // Las opciones se eligen en el artifact del cambio; los mensajes del chat no muestran chips.
    const f = campos(id)[fieldIndex];
    if (!f || f[0] !== 'dd') return '';
    const opts = f[2] || [];
    const cur = String(S.tr?.vals?.[fieldIndex] || '');
    return `<div class="af-bubble-chips" role="group" aria-label="${esc(f[1])}">${opts.map(opt => `<button type="button" class="af-bubble-chip" data-bubble-dd="${fieldIndex}" data-dd-val="${esc(opt)}" aria-pressed="${cur === opt}">${esc(opt)}</button>`).join('')}</div>`;
  }
  function formPrompt(id) {
    // El panel del cambio dice qué dato va; la burbuja solo explica cómo se dan.
    const costo = COBRA[id] ? ' Este cambio tiene un costo adicional.' : '';
    if (id === 'dir') return 'Escribe la nueva dirección o mueve el mapa para ubicarla con el pin. Luego te pediré el complemento.';
    if (id === 'ciudad') return `Elige la nueva ciudad. Luego escribe la dirección o mueve el mapa para ubicarla con el pin.${costo}`;
    if (id === 'dest') return 'Te pediré los datos de quien recibe y luego su dirección: puedes escribirla o ubicarla en el mapa con el pin.';
    if (id === 'vecino') return 'Te pediré los datos de tu vecino y luego su dirección: puedes escribirla o ubicarla en el mapa con el pin.';
    if (id === 'punto') return 'Elige el punto Inter en el mapa o en las opciones de abajo.';
    return `Te pediré los datos uno a uno. Si necesitas corregir alguno, tócalo en el resumen.${costo}`;
  }
  function formPromptLegacy(id) {
    const t = S.tr;
    const isDest = t?.role !== 'remitente';
    switch (id) {
      case 'dir':
        return `${isDest ? 'Para cambiar la dirección donde recibirás tu paquete, necesito estos datos:' : 'Para realizar el cambio de tu dirección, necesito que me proporciones los siguientes datos:'}<ul><li>Nueva dirección</li><li>Complemento de dirección${isDest ? ' (opcional)' : ''}</li><li>Tipo de vivienda${isDest ? ' (opcional)' : ''}</li></ul>`;
      case 'ciudad':
        return `${isDest ? 'Para cambiar la ciudad donde recibirás tu paquete, necesito estos datos:' : 'Para cambiar la ciudad de destino, necesito estos datos:'}<ul><li>Nueva ciudad</li><li>Dirección en la nueva ciudad</li><li>Complemento (opcional)</li><li>Barrio</li><li>Tipo de vivienda</li></ul><p style="margin:6px 0 0">Este cambio tiene un costo adicional.</p>`;
      case 'reprog': {
        const idx = campos(id).findIndex(f => f[0] === 'dd' && /franja/i.test(f[1]));
        return `¿Para qué fecha deseas ${isDest ? 'recibir tu paquete' : 'reprogramar la entrega'}? Elige también una franja horaria. Este cambio tiene un costo adicional.${idx >= 0 ? formBubbleChips(id, idx) : ''}`;
      }
      case 'nuevo': {
        const idx = campos(id).findIndex(f => f[0] === 'dd' && /fecha/i.test(f[1]));
        return `¿Cuándo quieres que intentemos entregar ${isDest ? 'tu paquete ' : ''}de nuevo? Si deseas, también puedes dejar una nota para el repartidor.${idx >= 0 ? formBubbleChips(id, idx) : ''}`;
      }
      case 'dest':
        return 'Para cambiar el destinatario del envío, necesito los datos de la nueva persona:<ul><li>Nombre completo</li><li>Tipo de documento</li><li>Número de documento</li><li>Teléfono de contacto</li><li>Correo electrónico</li><li>Ciudad y dirección de entrega</li></ul>';
      case 'vecino':
        return `${isDest ? 'Para que un vecino reciba tu paquete, necesito:' : 'Para autorizar a un vecino a recibir el paquete, necesito:'}<ul><li>Nombre completo</li><li>Tipo de documento</li><li>Número de documento</li><li>Celular</li><li>Dirección</li><li>Complemento</li></ul>`;
      case 'punto':
        return '¿En qué ciudad y punto Inter quieres recoger tu paquete? El horario indicado es de lunes a sábado, de 8 a.m. a 6 p.m.';
      case 'tercero':
        return 'Para autorizar a otra persona a recoger el paquete, necesito:<ul><li>Nombre completo</li><li>Tipo de documento</li><li>Número de documento</li><li>Número de celular</li></ul>';
      case 'factura':
        return 'Para modificar la factura electrónica, necesito:<ul><li>Razón social o nombre</li><li>Tipo de documento</li><li>Número de documento o NIT</li><li>Correo electrónico</li></ul>';
      case 'origen': {
        const idx = campos(id).findIndex(f => f[0] === 'dd' && /motivo/i.test(f[1]));
        return `¿Por qué quieres ${isDest ? 'devolver el paquete al remitente' : 'que el paquete vuelva al remitente'}? Si deseas, cuéntame más.${idx >= 0 ? formBubbleChips(id, idx) : ''}`;
      }
      case 'valor':
        return 'El valor actual a cobrar es $0. ¿Cuál es el nuevo valor? Si deseas, también puedes dejar una nota. Este cambio tiene un costo adicional.';
      case 'retener':
        return 'Para retener la entrega, necesito saber:<ul><li>Hasta cuándo deseas retenerla</li><li>Motivo de la retención (opcional)</li></ul><p style="margin:6px 0 0">Este cambio tiene un costo adicional.</p>';
      default: {
        const tf = textFields(id), req = tf.filter(x => !x.opt).map(x => low(x.f[1]));
        return `${esc(FORMS[id].t)}.${req.length ? ` Indícame ${esc(listar(req))}.` : ''}`;
      }
    }
  }
  let formSeq = 0;
  function formHTML() {
    const t = S.tr, id = t.form, F = FORMS[id], V = t.vals || (t.vals = {}), skip = t.skip || (t.skip = {}), errors = t.errors || (t.errors = {}), n = ++formSeq;
    const next = textFields(id).find(x => !x.opt && !String(V[x.i] || '').trim());
    const titles = {dir: 'Cambiar dirección de entrega', ciudad: 'Cambiar ciudad y dirección', reprog: 'Reprogramar entrega', nuevo: 'Solicitar nuevo intento de entrega', dest: 'Cambiar destinatario', vecino: 'Entregar a un vecino', punto: 'Recoger en punto Interrapidísimo', tercero: 'Autorizar entrega en punto Interrapidísimo', factura: 'Modificar factura electrónica', origen: 'Devolver envío al remitente', retener: 'Retener entrega', valor: 'Modificar valor a cobrar'};
    let h = `<form class="af-frm" data-form="${id}" novalidate><header class="af-frm-head"><h3>${esc(titles[id] || CAMBIOS[id] || F.t)}</h3></header><div class="af-frm-fields">`;
    campos(id).forEach((f, i) => {
      const [k, l, a, opt] = f, v = String(V[i] || '').trim();
      if (k === 'h') h += `<div class="af-frm-h">${esc(l)}</div>`;
      else if (k === 'note') h += `<p class="af-frm-note">${esc(l)}</p>`;
      else if (k === 'ro') h += `<div class="af-slot af-ro"><div class="af-slot-t"><span class="af-fl">${esc(l)}</span><span class="af-sv">${esc(a || '—')}</span></div></div>`;
      else if (k === 'dd') {
        const gid = `af-g${n}-${i}`;
        h += `<div class="af-fld"><span class="af-fl" id="${gid}">${esc(l)}${opt ? ' <em>(opcional)</em>' : ''}</span><div class="af-chips" role="radiogroup" aria-labelledby="${gid}">${a.map(o => `<button type="button" class="af-pick" role="radio" aria-checked="${o === v}" data-pick="${i}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`;
      } else {
        const state = errors[i] ? 'is-error' : v ? 'is-done' : skip[i] ? 'is-skip' : next && next.i === i ? 'is-next' : '';
        const shown = errors[i] ? esc(errors[i]) : v ? esc(v) : skip[i] ? 'Omitido' : '—';
        h += `<div class="af-slot ${state}"><div class="af-slot-t"><span class="af-fl">${esc(l)}${opt ? ' <em>(opcional)</em>' : ''}</span><span class="af-sv">${shown}</span></div>${opt && !v && !skip[i] ? `<button type="button" class="af-skip" data-skip="${i}">Omitir</button>` : ''}</div>`;
      }
    });
    return h + `</div><div class="af-frm-consent"><label class="af-tyc" for="af-f${n}-tyc"><input type="checkbox" id="af-f${n}-tyc" data-i="tyc"${V.tyc ? ' checked' : ''}><span class="af-checkbox-control" aria-hidden="true"></span><span class="af-tyc-copy">Acepto <span class="af-terms-link">términos y condiciones</span></span></label></div><footer class="af-frm-actions"><button type="submit" class="af-frm-ok"${formOk() ? '' : ' disabled'}>Modificar envío</button><button type="button" class="af-frm-cancel" data-cancel-change>Cancelar cambio</button></footer></form>`;
  }
  function refreshForm(frm) {
    const tmp = document.createElement('div'); tmp.innerHTML = formHTML();
    const fresh = tmp.firstElementChild;
    frm.replaceWith(fresh);
    if (PROCESS_REFS.change === frm) PROCESS_REFS.change = fresh;
    return fresh;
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
    t.errors = t.errors || {};
    const ERROR_COPY = {email: 'Error en correo electrónico', phone: 'Error en número de celular', doc: 'Error en número de identificación', money: 'Error en valor'};
    const put = (x, v) => {
      v = v.trim(); if (!v) return false;
      if (VALID[x.kind] && !VALID[x.kind](v)) {
        bad.add(x.kind); delete V[x.i]; delete skip[x.i]; t.errors[x.i] = ERROR_COPY[x.kind] || `Error en ${low(x.f[1])}`; return false;
      }
      V[x.i] = normaliza(x.kind, v); delete skip[x.i]; delete t.errors[x.i]; return true;
    };
    if (/^omit/i.test(text.trim())) { tf.filter(x => x.opt && empty(x)).forEach(x => { skip[x.i] = true; }); return {bad}; }
    const parts = text.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
    const allFields = campos(t.form);
    // Cambiar dirección, paso 1: solo se piden Dirección y Complemento; un complemento como «Casa 2» o «Apartamento 301»
    // no se toma como tipo de vivienda (solo la opción escrita tal cual).
    const strictDd = t.form === 'dir' && t.dirStep !== 2;
    const matchDdOption = (part, opts) => {
      const np = norm(part);
      if (!np) return null;
      const exact = opts.find(o => norm(o) === np);
      if (exact || strictDd) return exact || null;
      if (/^(cc|c\.c\.?|ciudadan[ií]a)$/.test(np)) return opts.find(o => /ciudadan/i.test(o)) || null;
      if (/^(ce|c\.e\.?|extranjer[ií]a)$/.test(np)) return opts.find(o => /extranjer/i.test(o)) || null;
      if (/^(apto|apartamento)$/.test(np)) return opts.find(o => /apartamento/i.test(o)) || null;
      return opts.find(o => {
        const no = norm(o);
        return (np.length >= 3 && no.includes(np)) || (no.length >= 4 && np.includes(no));
      }) || null;
    };
    const labeled = p => Object.values(LABEL).some(re => re.test(p));
    const pendReq = tf.filter(x => !x.opt && empty(x)), pendAll = tf.filter(empty);
    const pendDd = allFields.map((f, i) => ({f, i})).filter(x => x.f[0] === 'dd' && !String(V[x.i] || '').trim());
    // Primero intentar asignar opciones de selección única (chips) presentes en el texto.
    const consumedDdParts = new Set();
    parts.forEach((p, idx) => {
      for (const dd of pendDd) {
        if (String(V[dd.i] || '').trim()) continue;
        const m = matchDdOption(p, dd.f[2] || []);
        if (m) {
          V[dd.i] = m;
          delete t.errors[dd.i];
          consumedDdParts.add(idx);
          break;
        }
      }
    });
    // Si solo falta un dato de texto y no hubo partes múltiples, todo el mensaje restante es ese dato.
    const unconsumedParts = parts.filter((_, idx) => !consumedDdParts.has(idx));
    if (unconsumedParts.length && !unconsumedParts.some(labeled) && (pendReq.length === 1 || (!pendReq.length && pendAll.length === 1))) {
      const x = pendReq[0] || pendAll[0];
      const whole = (x.kind === 'name' || x.kind === 'free' || x.kind === 'addr') && !consumedDdParts.size ? text.trim() : unconsumedParts[0];
      put(x, whole); return {bad};
    }
    const rest = [];
    for (const p of unconsumedParts) {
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
    // Lo que no tiene etiqueta ni formato reconocible llena primero los datos obligatorios faltantes y luego los opcionales.
    const libres = tf.filter(x => empty(x) && ['name', 'barrio', 'compl', 'free', 'addr'].includes(x.kind)).sort((a, b) => Number(a.opt) - Number(b.opt));
    rest.forEach((p, j) => { if (libres[j]) put(libres[j], p); });
    return {bad};
  }
  async function formReply(text) {
    const t = S.tr, id = t.form;
    const V = t.vals || (t.vals = {});
    const confirmWord = /^(confirmar|confirmo|listo|modificar|enviar|s[ií]|dale|acepto(\s+y\s+confirmo)?)$/i.test(text.trim());
    if (confirmWord) {
      const missingReq = campos(id).some((f, i) => ['in', 'dd', 'ta'].includes(f[0]) && !f[3] && !String(V[i] || '').trim());
      if (!missingReq) {
        V.tyc = true;
        renderQuoteIsland(true);
        return doneChange();
      }
    }
    spin(); await wait(900);
    // Una palabra de confirmación con datos pendientes no se anota como dato: se vuelve a pedir lo que falta.
    const {bad} = confirmWord ? {bad: new Set()} : fillFromText(text);
    const tf = textFields(id);
    const faltan = tf.filter(x => !x.opt && !String(V[x.i] || '').trim());
    const listasPend = campos(id).map((f, i) => ({f, i})).filter(x => x.f[0] === 'dd' && !x.f[3] && !String(V[x.i] || '').trim());
    const missingItems = [
      ...faltan.map(x => ({label: x.f[1], dd: false, i: x.i})),
      ...listasPend.map(x => ({label: x.f[1], dd: true, i: x.i}))
    ];
    // El artifact sigue visible y se actualiza con cada dato que la persona escribe.
    quoteIslandOpen = true;
    paintIsland();
    updateComposerLabel();
    let msg;
    if (missingItems.length) {
      const malos = [...bad].map(k => NOMBRE_DATO[k]).filter(Boolean);
      const prefix = malos.length ? `Revisa ${esc(listar(malos))}: lo puedes corregir abajo. ` : 'Anotado. ';
      const firstDd = missingItems.find(m => m.dd);
      const chips = firstDd ? formBubbleChips(id, firstDd.i) : '';
      if (missingItems.length === 1) {
        const art = /^(direcci|ciudad|fecha|franja|raz[oó]n)/i.test(missingItems[0].label) ? 'la' : 'el';
        msg = `${prefix}¿Cuál es ${art} ${low(missingItems[0].label)}?${chips}`;
      } else {
        msg = `${prefix}Aún faltan algunos datos; te los pido abajo, uno a uno.`;
      }
    } else if (!V.tyc) {
      if (/acepto|t[eé]rminos/i.test(text)) {
        V.tyc = true;
        renderQuoteIsland(true);
        return doneChange();
      }
      msg = STEPS_READY;
    } else {
      return doneChange();
    }
    agentMessage(msg);
    // Con datos incompletos o errados: el resumen muestra el aviso y el chat vuelve a él.
    if (missingItems.length || bad.size) {
      t.submitTried = true;
      renderQuoteIsland();
      setTimeout(() => { if (S.tr === t && t.form) followArtifact(); }, 420);
    }
  }
  const resumen = (id, V) => campos(id).map((f, i) => f[0] === 'ro' ? [f[1], f[2]] : ['in', 'dd', 'ta'].includes(f[0]) && String(V[i] || '').trim() ? [f[1], V[i]] : null).filter(Boolean);
  const receiptHTML = id => `<div class="af-card af-rcp"><div class="af-pair"><span class="af-lbl">Número de guía</span><span class="af-val">${esc(S.tr.guia)}</span></div><div class="af-pair"><span class="af-lbl">Cambio</span><span class="af-val">${esc(CAMBIOS[id])}</span></div><div class="af-pair"><span class="af-lbl">Estado</span><span class="af-val">${COBRA[id] ? 'Pendiente de pago' : 'En revisión'}</span></div></div>`;
  const alertHTML = html => `<div class="af-alert"><img src="${A}info-circle-20.svg" width="20" height="20" alt=""><p>${html}</p></div>`;
  // Mapa interactivo de ejemplo: aún no hay coordenadas reales de la guía.
  // Cada guía muestra la ruta real de su origen a su destino (js/antonia-routes.js).
  const routeKeyFor = guia => window.ANTONIA_GUIDE_ROUTES?.[guia] || 'med-abe';
  // Avance sobre la ruta según el paso actual del envío (Admisión → Entregado).
  const trackProgress = () => [.03, .08, .5, .82, .92, 1][trackStepIndex()] ?? 1;
  function mapHTML(mini) {
    const guia = S.tr?.guia, info = guia ? guideInfo(guia) : null;
    return `<div class="af-map-wrap"><div class="af-map" data-map data-route="${routeKeyFor(guia)}" data-progress="${trackProgress()}" role="region" aria-label="Mapa interactivo de la ruta ${esc(info?.route || 'Medellín → Abejorral')}"></div></div>`;
  }
  const TRACK_STEPS = [
    {title: 'Admisión', description: 'Recibido en la oficina de origen.', date: '6 ago · 9:12 a.m.'},
    {title: 'Bodega de origen', description: 'En bodega, listo para salir.', date: '6 ago · 2:40 p.m.'},
    {title: 'En tránsito', description: 'El envío viaja hacia su destino.'},
    {title: 'Bodega de destino', description: 'El envío llega a la bodega de destino.'},
    {title: 'En reparto', description: 'El envío sale para su entrega.'},
    {title: 'Entregado', description: 'El envío ha sido entregado.'}
  ];
  const MY_GUIDES = [
    {guia: '3000202603180', label: 'Guía', route: 'Medellín → Abejorral', status: 'En reparto', est: 6},
    {guia: '3000202719044', label: 'Guía', route: 'Bogotá → Medellín', status: 'En bodega de origen', est: 2},
    {guia: '3000202845512', label: 'Guía', route: 'Cali → Pereira', status: 'Entregado', est: 13},
    {guia: '3000202845513', label: 'Paquete', route: 'Bogotá → Medellín', status: 'En tránsito', est: 3},
    {guia: '3000202845514', label: 'Envío', route: 'Barranquilla → Cartagena', status: 'Pendiente de entrega', est: 4}
  ];
  const guideInfo = guia => MY_GUIDES.find(item => item.guia === guia) || {guia, label: 'Guía', route: 'Medellín → Abejorral', status: 'En reparto'};
  // Cada guía de ejemplo tiene su propio estado: al seguirla, el historial, el mapa y los cambios permitidos usan ese estado.
  const applyGuideState = guia => { const est = MY_GUIDES.find(item => item.guia === guia)?.est; if (est != null) S.est = est; };
  const accFrame = '<span class="af-acc-frame" aria-hidden="true"><svg><path/></svg></span>';
  // Elige la guía · Figma 4916:11095: una tarjeta por guía; sin lista, se muestran las guías guardadas.
  function guideCardsHTML(guias) {
    const list = guias?.length ? guias.map(guideInfo) : MY_GUIDES;
    return `<div class="af-guides">${list.map(item => `<button type="button" class="af-acc" data-track-guia="${item.guia}">${accFrame}<span class="af-acc-corner"><img src="${A}acc-chevron-down.svg" width="16" height="16" alt=""></span><span class="af-acc-head"><strong>${esc(item.label)} ${item.guia}</strong><span>${esc(item.route)} · ${esc(item.status)}</span></span></button>`).join('')}</div>`;
  }
  function guideListHTML(guias) {
    const rows = guias.map(guideInfo).map(item => `<div class="af-acc-item" data-guide-row="${item.guia}"><button type="button" class="af-acc-item-main" data-track-guia="${item.guia}"><span class="af-acc-item-top"><strong>Guía ${item.guia}</strong><i aria-hidden="true"></i><em>${esc(item.status)}</em></span><span class="af-acc-item-desc">${esc(item.route)} · ${esc(item.status)}</span></button><button type="button" class="af-acc-trash" data-remove-guia="${item.guia}" aria-label="Quitar guía ${item.guia}"><img src="${A}acc-trash.svg" width="20" height="20" alt=""></button></div>`).join('');
    return `<section class="af-acc is-open" data-guide-list>${accFrame}<button type="button" class="af-acc-corner" data-acc-toggle aria-expanded="true" aria-label="Ocultar guías"><img src="${A}acc-chevron-up.svg" width="16" height="16" alt=""></button><div class="af-acc-head"><strong class="af-acc-title" data-guide-count>Tus ${guias.length} envíos</strong><span>Selecciona una guía para ver su seguimiento</span></div><div class="af-acc-body"><div class="af-acc-list">${rows}</div></div></section>`;
  }
  function accNotchPath(w, h) {
    const r = Math.min(24, h / 2);
    return `M${r} 0H${w - 52}A12 12 0 0 1 ${w - 40} 12V20A20 20 0 0 0 ${w - 20} 40H${w - 12}A12 12 0 0 1 ${w} 52V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
  }
  const accFrameObserver = 'ResizeObserver' in window ? new ResizeObserver(entries => entries.forEach(({target}) => drawAccFrame(target))) : null;
  function drawAccFrame(card) {
    const svg = card.querySelector(':scope > .af-acc-frame svg');
    const w = card.offsetWidth, h = card.offsetHeight;
    if (!svg || w < 80 || h < 56) return;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.querySelector('path').setAttribute('d', accNotchPath(w - 1, h - 1));
  }
  function watchAccFrames(root) {
    root.querySelectorAll('.af-acc').forEach(card => { drawAccFrame(card); accFrameObserver?.observe(card); });
  }
  function trackStepIndex() {
    return S.est <= 1 ? 0 : S.est === 2 ? 1 : S.est === 3 ? 2 : S.est === 4 ? 3 : S.est === 13 ? 5 : 4;
  }
  // Chips de guías: con varias guías consultadas, permiten cambiar de guía o quitarla sin salir del seguimiento.
  const MAX_GUIAS = 5;
  function guideChipsHTML(active) {
    // Siempre hay chip (también con una sola guía) y, mientras haya cupo (menos de 5), un chip «+» para agregar guías.
    const set = S.guideSet?.includes(active) ? S.guideSet : [active];
    const single = set.length === 1;
    const chips = set.map(guia => {
      const info = guideInfo(guia), on = guia === active;
      const close = single ? '' : `<button type="button" class="af-guide-chip-x" data-drop-guia="${guia}" aria-label="Quitar guía ${guia}"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
      return `<span class="af-guide-chip${on ? ' is-active' : ''}${single ? ' is-single' : ''}" data-guide-chip="${guia}"><button type="button" class="af-guide-chip-main" data-switch-guia="${guia}" role="tab" aria-selected="${on}" title="${esc(info.route)} · ${esc(info.status)}">${esc(guia)}</button>${close}</span>`;
    }).join('');
    const add = set.length < MAX_GUIAS ? `<button type="button" class="af-guide-add" data-add-guia aria-label="Agregar guías a la consulta" title="Agregar guías"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>` : '';
    return `<div class="af-guide-chips" role="tablist" aria-label="Tus guías">${chips}${add}</div>`;
  }
  // Información completa del envío (antes «Ver más» del seguimiento): ahora es la primera opción de «Realizar cambios».
  function fullInfoHTML() {
    const rows = list => `<div class="af-vm-rows">${list.map(([k, v]) => `<div class="af-vm-row"><img src="${A}track-bullet.svg" width="5" height="12" alt=""><span class="af-vm-k">${esc(k)}</span><span class="af-vm-v">${esc(v)}</span></div>`).join('')}</div>`;
    const card = (title, body) => `<section class="af-vm-card"><h3 class="af-vm-title">${title}</h3>${body}</section>`;
    return `<div class="af-trk-scroll af-vm-scroll">${[
      card('Datos de entrega', `<div class="af-vm-dl"><span>Descargar evidencia de entrega</span><button type="button" class="af-vm-dl-btn" data-download-evidencia aria-label="Descargar evidencia de entrega"><img src="${A}track-download.svg" width="24" height="24" alt=""></button></div>`),
      card('Datos de remitente', rows([['Nombre:', 'Pedro Pascal'], ['Documento:', 'C.C. 10268839494'], ['Ciudad:', 'Bogotá D.C.'], ['Dirección:', 'Cll 72 # 6-36'], ['Teléfono:', '3506328967'], ['Email:', 'pepascal@gmail.com']])),
      card('Datos de destino', rows([['Nombre:', 'Camilo Rodríguez Villa'], ['Documento:', 'C.C. 10462553398'], ['Ciudad:', 'Medellín, Antioquía.'], ['Dirección:', 'Cll 45 # 12-01'], ['Teléfono:', '3076328967'], ['Email:', 'camrvilla986@gmail.com']])),
      card('Datos del envío', rows([['Tipo de empaque:', 'Paquete pequeño'], ['Peso:', '1 Kg'], ['Servicio:', 'Mensajería'], ['Valor comercial:', '$ 25.000'], ['Valor del servicio:', '$ 16.500'], ['Forma de pago:', 'Al cobro'], ['Dice contener:', 'Bisutería'], ['Observaciones:', 'Sin verificar contenido, paquete viaja bajo responsabilidad del cliente']]))
    ].join('')}</div>`;
  }
  // Información completa del envío en el chat · Figma 5278:103849: encabezado con rol y ruta, y tarjetas internas que se
  // desplazan con una barra de 2 px. «Datos de entrega» tiene la esquina recortada donde se aloja el botón de descarga.
  const FULL_INFO = [
    ['Datos de remitente', 12, [['Nombre:', 'Pedro Pascal'], ['Documento:', 'C.C. 10268839494'], ['Ciudad:', 'Bogotá D.C.'], ['Dirección:', 'Cll 72 # 6-36'], ['Teléfono:', '3506328967'], ['Email:', 'pepascal@gmail.com']]],
    ['Datos de destino', 16, [['Nombre:', 'Camilo Rodríguez Villa'], ['Documento:', 'C.C. 10462553398'], ['Ciudad:', 'Medellín, Antioquía.'], ['Dirección:', 'Cll 45 # 12-01'], ['Teléfono:', '3076328967'], ['Email:', 'camrvilla986@gmail.com']]],
    ['Datos del envío', 16, [['Tipo de empaque:', 'Paquete pequeño'], ['Peso:', '1 Kg'], ['Servicio:', 'Mensajería'], ['Valor comercial:', '$ 25.000'], ['Valor del servicio:', '$ 16.500'], ['Forma de pago:', 'Al cobro'], ['Dice contener:', 'Bisutería'], ['Observaciones:', 'Sin verificar contenido, paquete viaja bajo responsabilidad del cliente']]]
  ];
  function fullInfoCardHTML() {
    const route = guideInfo(S.tr?.guia).route;
    const role = rolDe() === 'destinatario' ? 'Destinatario' : 'Remitente';
    const rows = list => `<div class="af-fi-rows">${list.map(([k, v]) => `<div class="af-fi-row"><img src="${A}fi-bullet.svg" width="5" height="12" alt=""><span class="af-fi-k">${esc(k)}</span><span class="af-fi-v">${esc(v)}</span></div>`).join('')}</div>`;
    const delivery = `<section class="af-fi-card af-fi-delivery"><svg class="af-fi-shape" aria-hidden="true"><path/></svg><button type="button" class="af-fi-dl" data-download-evidencia aria-label="Descargar evidencia de entrega"><img src="${A}fi-download.svg" width="16" height="16" alt=""></button><h3>Datos de entrega</h3><p class="af-fi-dl-row">Descargar evidencia de entrega</p></section>`;
    const cards = FULL_INFO.map(([title, gap, list]) => `<section class="af-fi-card" style="--fi-gap: ${gap}px"><h3>${esc(title)}</h3>${rows(list)}</section>`).join('');
    return `<div class="af-card af-quote-card af-full-info"><div class="af-fi-head"><strong>¿Qué quieres modificar?</strong>${changesTagHTML(role, true)}</div><p class="af-fi-route">${esc(route)}</p><div class="af-fi-scroll">${delivery}${cards}</div></div>`;
  }
  // Contorno de «Datos de entrega» (Figma): radio 24 y, arriba a la derecha, una muesca de 48 × 48 que rodea el botón.
  const fiShapePath = (w, h) => `M24 0H${w - 72}A24 24 0 0 1 ${w - 48} 24A24 24 0 0 0 ${w - 24} 48H${w - 22}A22 22 0 0 1 ${w} 70V${h - 22}A22 22 0 0 1 ${w - 22} ${h}H24A24 24 0 0 1 0 ${h - 24}V24A24 24 0 0 1 24 0Z`;
  const fiShapeObserver = 'ResizeObserver' in window ? new ResizeObserver(entries => entries.forEach(({target}) => drawFiShape(target))) : null;
  function drawFiShape(card) {
    const svg = card.querySelector(':scope > .af-fi-shape'), w = card.offsetWidth, h = card.offsetHeight;
    if (!svg || w < 100 || h < 72) return;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.querySelector('path').setAttribute('d', fiShapePath(w, h));
  }
  /* Avance del envío · CAOS «Tracker live / Barra» (Figma 31169:51589): pista con una estación por paso, tramo recorrido en accent
     y la posición actual con su pulso. Solo en web; en celular va el historial vertical. Pasar el cursor por una estación (o
     tocarla) resalta su paso y su hora. */
  function trackStepsHTML() {
    const active = trackStepIndex(), last = TRACK_STEPS.length - 1;
    const stations = TRACK_STEPS.map((step, i) => `<li style="--at: ${i / last}"${i === active ? ' aria-current="step"' : ''}><button type="button" data-track-station="${i}" aria-label="${esc(`${step.title}. ${step.description} ${stepWhen(i)}`)}"></button></li>`).join('');
    return `<div class="af-trk-steps" data-track-steps><div class="af-trk-steps-bar" style="--at: ${active / last}"><span class="af-trk-steps-fill"></span><ol aria-label="Avance del envío">${stations}</ol><span class="af-trk-steps-knob" aria-hidden="true"></span></div><div class="af-trk-steps-labels" aria-hidden="true">${stepLabelsHTML(active)}</div></div>`;
  }
  const stepWhen = i => TRACK_STEPS[i].date || (i > trackStepIndex() ? 'Próximo' : i === trackStepIndex() && i < TRACK_STEPS.length - 1 ? 'Ahora' : 'Completado');
  function stepLabelsHTML(selected) {
    const last = TRACK_STEPS.length - 1, active = trackStepIndex();
    return TRACK_STEPS.map((step, i) => {
      const at = i / last, when = i === selected ? stepWhen(i) : stepWhen(i).split('·').pop().trim();
      return `<div class="af-trk-step ${at <= .5 ? 'is-left' : 'is-right'}${i === 0 ? ' is-first' : i === last ? ' is-last' : ''}${i === selected ? ' is-selected' : i > active ? ' is-next' : ''}" style="--at: ${at}"><b>${esc(step.title)}</b><span>${esc(when)}</span></div>`;
    }).join('');
  }
  /* Historial vertical · celular: origen, estado actual (con pulso) y destino, con la descripción y la fecha de cada paso;
     el chevron despliega los demás. En web lo reemplaza el avance horizontal. */
  function trackHistoryHTML() {
    const active = trackStepIndex(), last = TRACK_STEPS.length - 1, open = Boolean(S.tr.histOpen);
    const stops = TRACK_STEPS.map((step, i) => {
      const cls = i < active ? 'is-done' : i === active ? 'is-now' : 'is-next', when = i > active ? 'Próximo' : step.date || '';
      const extra = i !== 0 && i !== active && i !== last ? ' is-extra' : '';
      // «Entregado» muestra solo su título (sin descripción ni fecha/«Próximo»).
      const info = i === last ? '' : `<span>${esc(step.description)}</span>${when ? `<small>${esc(when)}</small>` : ''}`;
      return `<li class="${cls}${i === last ? ' is-to' : ''}${extra}"${i === active ? ' aria-current="step"' : ''}><b>${esc(step.title)}</b>${info}</li>`;
    }).join('');
    return `<div class="af-trk-history-wrap${open ? ' is-open' : ''}"><button type="button" class="af-trk-history-toggle" data-history-toggle aria-expanded="${open}" aria-label="${open ? 'Contraer' : 'Expandir'} el historial"><img src="${A}acc-chevron-${open ? 'up' : 'down'}.svg" width="16" height="16" alt=""></button><ol class="af-trk-stops af-trk-history" aria-label="Historial del envío">${stops}</ol></div>`;
  }
  // Muestra las etiquetas de otra estación; sin índice, vuelve al paso actual.
  function showTrackStep(root, index = trackStepIndex()) {
    if (!root || Number(root.dataset.step ?? trackStepIndex()) === index) return;
    root.dataset.step = index;
    root.querySelectorAll('[data-track-station]').forEach(button => button.classList.toggle('is-selected', Number(button.dataset.trackStation) === index && index !== trackStepIndex()));
    const labels = root.querySelector('.af-trk-steps-labels');
    labels.innerHTML = stepLabelsHTML(index);
    if (!calm()) labels.querySelector('.is-selected')?.animate([{opacity: 0, transform: 'translateY(6px)'}, {opacity: 1, transform: 'none'}], {duration: 280, easing: 'cubic-bezier(.33, 1, .68, 1)'});
  }
  function trackHTML(isIsland = false) {
    const t = S.tr;
    // Sin pestañas: el panel muestra solo el historial (con scroll); el mapa queda de fondo.
    t.tab = 'historial';
    const tabIcons = {
      mapa: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4Z"/><path d="M9 4v13M15 6.5v13"/></svg>',
      historial: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
      vermas: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
    };
    const tabs = [['mapa', 'Mapa'], ['historial', 'Historial']];
    const head = `<div class="af-trk-head"><div class="af-trk-title-row"><strong>${esc(guideInfo(t.guia).route.replace('→', '➞'))}</strong></div><div class="af-track-meta"><span class="af-track-service">Mensajería expresa</span><span class="af-track-dot">·</span><span>Entrega en dirección</span><span class="af-track-dot">·</span><span>Sin cobro</span></div></div>`;
    const tabIndex = tabs.findIndex(([k]) => k === t.tab);
    // Estructura publicada: el mapa es el contenedor y la información flota encima en un panel (hoja inferior en móvil).
    // Los chips de guías van por fuera del artifact, encima de la tarjeta del mapa.
    // El detalle entra recogido (estado, ruta y barra) y la persona lo despliega, en celular y web.
    if (t.sheetClosed == null) t.sheetClosed = true;
    // Tracker live (Figma 5188:98629): estado y ruta con el botón para desplegar, y la barra con la posición del envío.
    const step = trackStepIndex(), now = TRACK_STEPS[step], at = Math.round(step / (TRACK_STEPS.length - 1) * 1000) / 1000;
    const live = `<div class="af-trk-live"><div class="af-trk-live-head"><div class="af-trk-live-copy"><span>${esc(now.title)}</span><strong>${esc(guideInfo(t.guia).route.replace(/\s*→\s*/, '  ➞  '))}</strong></div><button type="button" class="af-trk-live-toggle" data-trk-handle aria-expanded="${!t.sheetClosed}" aria-label="Mostrar u ocultar el detalle del envío"><img src="${A}live-chevron-up.svg" width="16" height="16" alt=""></button></div><div class="af-trk-live-bar" style="--p: ${at}" role="img" aria-label="Avance del envío: ${esc(now.title)}"><span class="af-trk-live-fill"></span><i></i><i></i><span class="af-trk-live-knob"></span></div></div>`;
    let h = `${guideChipsHTML(t.guia)}<div class="af-trk af-trk-map${isIsland ? ' af-trk-island' : ''}" data-view="${t.tab}"${t.sheetClosed ? ' data-sheet="closed"' : ''}>${mapHTML(false)}<section class="af-trk-panel" aria-label="Detalle del envío"><button type="button" class="af-trk-handle" data-trk-handle aria-expanded="${!t.sheetClosed}" aria-label="Mostrar u ocultar el detalle del envío"></button>${live}${head}`;
    h += `<div class="af-tab-panel" data-panel="${t.tab}">`;
    if (t.tab === 'mapa') {
      const now = TRACK_STEPS[trackStepIndex()];
      const [fromCity = 'Medellín', toCity = 'Abejorral'] = guideInfo(t.guia).route.split('→').map(part => part.trim());
      h += `<ol class="af-trk-stops"><li class="is-from"><b>${esc(fromCity)}</b><span>Origen</span></li><li class="is-now"><b>${esc(now.title)}</b><span>${esc(now.date || now.description)}</span></li><li class="is-to"><b>${esc(toCity)}</b><span>Destino</span></li></ol>`;
    } else if (t.tab === 'historial') {
      h += trackStepsHTML() + trackHistoryHTML();
    } else {
      const unlocked = Boolean(t.verMasVerified || t.auth === 'ok');
      if (!unlocked) {
        const lockArt = `<div class="af-vm-lock-art" aria-hidden="true"><span class="af-vm-lock-solid"></span><span class="af-vm-lock-dashed"></span><span class="af-vm-lock-box"><img src="${A}track-padlock.svg" width="32" height="32" alt=""></span></div>`;
        h += `<section class="af-vm-card af-vm-lock"><h3 class="af-vm-title">Datos del envío</h3><div class="af-vm-lock-body">${lockArt}<div class="af-vm-lock-copy"><strong>Verifica tu identidad</strong><p>Para acceder a la información completa de este envío debes ser el remitente o el destinatario</p></div><button type="button" class="af-cta af-cta--sm" data-vermas-verify>Recibir código</button></div></section>`;
        return h + '</div></section></div>';
      } else {
        h += fullInfoHTML();
        return h + '</div><button type="button" class="af-cta" data-modify>Modificar envío</button></section></div>';
      }
    }
    return h + '</div><button type="button" class="af-cta" data-modify>Modificar envío</button></section></div>';
  }
  function itemHTML(v) {
    switch (v.t) {
      case 'full-info': return fullInfoCardHTML();
      case 'agent': return v.html ? `<div class="af-agent"><div class="af-txt">${v.html}</div></div>` : '';
      case 'card': return progressHTML();
      case 'route-empty': return routeCard(null);
      case 'quote-controls': return progressHTML(true);
      case 'parcel': return parcelHTML();
      case 'role-chips': return roleCardHTML();
      case 'otp': return otpCardHTML();
      case 'result': return finalServiceCardsHTML();
      case 'opts': return optsHTML(v.rest);
      case 'form': return formHTML();
      case 'receipt': return receiptHTML(v.id);
      case 'alert': return alertHTML(v.html);
      case 'track': return trackHTML();
      case 'guide-cards': return guideCardsHTML(v.guias);
      case 'guide-list': return guideListHTML(v.guias);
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
  const findCities = text => { const search = norm(text.trim()); return cityOptions.filter(city => norm(`${city.name}, ${city.department}`).includes(search)); };
  const cityLabel = city => `${city.name}, ${city.department}`;
  // Primero la ciudad escrita tal cual, luego la palabra completa y las que empiezan igual: «cali» muestra Santiago de Cali antes que California.
  function searchCities(text) {
    const search = norm(text.trim()), found = findCities(text);
    const rank = city => { const name = norm(city.name); return name === search ? 0 : name.split(/[\s,]+/).includes(search) ? 1 : name.startsWith(search) ? 2 : 3; };
    return search ? found.sort((a, b) => rank(a) - rank(b)) : found;
  }
  const cityValue = city => cityCounts[norm(city.name)] > 1 ? cityLabel(city) : city.name;

  /* ======== Origen y destino en móvil · Figma 4093:89858 ========
     La tarjeta ocupa el lugar del input del chat (así no hay dos inputs), sube con el teclado y la lista de ciudades
     se despliega hacia arriba. Al completar la ruta vuelve a la conversación y regresa el input. */
  const routeMobile = matchMedia('(max-width: 760px)');
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let routeDock = null;
  // Al tocar una ciudad queda encendida, como las tarjetas de envío y mensajería, y la lista espera este tiempo para que se vea.
  const PICKED_MS = 280;
  // La lista de ciudades se despliega hacia arriba desde su tarjeta y sus filas entran en cascada, de la más cercana a la más lejana.
  function unrollCities(menu, list) {
    menu.animate([{opacity: 0, transform: 'translateY(24px)', clipPath: 'inset(100% 0 0 0 round 12px)'}, {opacity: 1, transform: 'none', clipPath: 'inset(0 0 0 0 round 12px)'}], {duration: 520, easing: 'cubic-bezier(.32, .72, 0, 1)'});
    const rows = [...list.children].slice(0, 6);
    rows.forEach((row, i) => row.animate([{opacity: 0, transform: 'translateY(14px)'}, {opacity: 1, transform: 'none'}], {duration: 460, delay: 80 + (rows.length - 1 - i) * 34, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'}));
  }
  const rollCities = menu => menu.animate([{opacity: 1, transform: 'none', clipPath: 'inset(0 0 0 0 round 12px)'}, {opacity: 0, transform: 'translateY(16px)', clipPath: 'inset(100% 0 0 0 round 12px)'}], {duration: 260, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards'});
  function lightCity(option) {
    option.parentElement.querySelectorAll('.af-city-option').forEach(other => other.setAttribute('aria-selected', String(other === option)));
    option.classList.add('is-picked');
  }
  // Teclado del celular: se reconoce porque el alto visible baja frente al mayor alto visto en esa orientación.
  const viewportNow = () => window.visualViewport?.height ?? innerHeight;
  let fullViewport = viewportNow(), fullWidth = innerWidth, viewportMoved = 0;
  window.visualViewport?.addEventListener('resize', () => {
    viewportMoved = performance.now();
    // Solo un giro de pantalla reinicia la referencia; los cambios pequeños de ancho no.
    if (Math.abs(innerWidth - fullWidth) > 80) { fullWidth = innerWidth; fullViewport = viewportNow(); }
    fullViewport = Math.max(fullViewport, viewportNow());
  });
  // También se mide al cargar y justo antes de que suba el teclado, por si la primera medida llegó incompleta.
  for (const type of ['load', 'pointerdown', 'focusin']) window.addEventListener(type, () => { fullViewport = Math.max(fullViewport, viewportNow()); }, {capture: true, passive: true});
  const keyboardOpen = () => fullViewport - viewportNow() > 120;
  // Solo iOS real: Safari no abre el teclado sin un toque de la persona.
  const isIOS = CSS.supports('-webkit-touch-callout', 'none');
  // Espera a que el teclado esté abierto y quieto (el input ya llegó a su lugar). Sin teclado sigue tras un margen,
  // salvo en iOS: ahí el input espera el toque de la persona.
  async function keyboardSettled(alive) {
    const started = performance.now();
    // Ya abierto y quieto: la transformación empieza de una vez.
    if (keyboardOpen() && started - viewportMoved > 220) return alive();
    let height = viewportNow(), still = performance.now();
    while (alive()) {
      await wait(40);
      const now = viewportNow();
      if (Math.abs(now - height) > 1) { height = now; still = performance.now(); }
      if (keyboardOpen() && performance.now() - still > 220) return true;
      if (!isIOS && performance.now() - started > 1100 && performance.now() - still > 220) return true;
    }
    return false;
  }
  // ¿La respuesta a este mensaje será pedir origen y destino? Entonces el teclado no se cierra al enviar.
  function willAskRoute(text) {
    const t = S.tr;
    if (!routeMobile.matches || (t && (t.form || t.auth === 'role' || t.auth === 'otp' || (t.picking && findCambio(text))))) return false;
    if (/\d{6,}|\bmis\s+(env[ií]os|gu[ií]as|paquetes)\b/i.test(text) || (t?.guia && /modific|cambi/i.test(text)) || trackingIntent(text)) return false;
    if (S.step !== 1 && !/cotiz|env[ií]o|mand|precio|cu[aá]nto cuesta/i.test(text)) return false;
    return !(S.step < 5 && S.d.route) && !parseRoute(text);
  }
  // El borde accent viaja del campo que se deja al que se activa (js/otp-morph.js).
  const passAccent = (row, from, to) => {
    if (from === to) return;
    window.AntoniaOtp?.pass(row, from === 'o' ? 0 : 1, to === 'o' ? 0 : 1);
  };
  function mountRouteDock(block) {
    const source = block.querySelector('.af-route-card'), host = document.querySelector('.interaction');
    // Con la voz activa el input se queda: ahí están sus controles.
    if (!source || !host || document.querySelector('#message-field.is-dictating')) return false;
    const marker = document.createComment('origen y destino');
    source.replaceWith(marker);
    const field = (key, label) => `<label class="af-route-field af-route-choice" data-dock-field="${key}"><input class="af-route-value" type="text" role="combobox" placeholder="Ciudad ${label}" aria-label="Ciudad de ${label.toLowerCase()}" aria-expanded="false" aria-controls="af-route-dock-list" aria-autocomplete="list" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="${key === 'o' ? 'next' : 'done'}" data-dock-city="${key}"><img src="assets/chevron-down.svg" width="16" height="16" alt=""></label>`;
    const el = document.createElement('div');
    el.className = 'af-route-dock';
    el.innerHTML = `<div class="af-route-menu" hidden><div class="af-city-list" id="af-route-dock-list" role="listbox" aria-label="Ciudades"></div><div class="af-city-scroll" aria-hidden="true"><div class="af-city-thumb"></div></div></div><div class="af-card af-quote-card af-route-card"><div class="af-route-fields">${field('o', 'Origen')}${routeSep}${field('d', 'Destino')}</div></div>`;
    const $ = selector => el.querySelector(selector);
    const menu = $('.af-route-menu'), list = $('.af-city-list'), track = $('.af-city-scroll'), thumb = $('.af-city-thumb'), card = $('.af-route-card');
    const inputs = {o: $('[data-dock-city="o"]'), d: $('[data-dock-city="d"]')};
    const me = {el, marker, block, key: null, ready: false};
    let closing = null, active = -1;
    // «Bogotá a Medellín» escrito en un solo campo: las dos ciudades de una vez.
    const wholeRoute = text => {
      const both = /\s(a|hasta|hacia|para)\s|[-→]/i.test(text) ? parseRoute(text) : null;
      return both && [both.o, both.d].every(name => cityNames.some(city => norm(city) === norm(name))) ? both : null;
    };
    const setActive = at => {
      const options = [...list.querySelectorAll('button')];
      active = options.length ? Math.max(-1, Math.min(options.length - 1, at)) : -1;
      options.forEach((option, i) => option.classList.toggle('is-active', i === active));
      options[active]?.scrollIntoView({block: 'nearest'});
    };

    const syncThumb = () => {
      const range = list.scrollHeight - list.clientHeight;
      track.hidden = range <= 0;
      thumb.style.transform = `translateY(${range > 0 ? list.scrollTop / range * Math.max(0, track.clientHeight - thumb.offsetHeight) : 0}px)`;
    };
    const render = (text = '') => {
      if (me.holding) return;
      const both = wholeRoute(text);
      const options = (both ? [both] : searchCities(text)).map(city => {
        const option = document.createElement('button');
        option.type = 'button'; option.className = 'af-city-option'; option.tabIndex = -1;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(routeDraft[me.key] === cityValue(city)));
        if (both) { option.textContent = `${both.o} → ${both.d}`; option.dataset.route = ''; return option; }
        option.textContent = cityLabel(city); option.dataset.city = cityValue(city);
        return option;
      });
      if (!options.length) { const empty = document.createElement('p'); empty.className = 'af-city-empty'; empty.textContent = 'No encontramos esa ciudad.'; options.push(empty); }
      list.replaceChildren(...options);
      list.scrollTop = 0;
      setActive(-1); syncThumb();
    };
    // La lista usa hasta cinco filas, o el alto libre bajo el mensaje si el teclado deja menos.
    const fitMenu = () => {
      if (menu.hidden) return;
      const top = siteHeader ? siteHeader.getBoundingClientRect().bottom : 0;
      // El mensaje del agente queda a la vista entre el header y la lista.
      const said = block.querySelector('.af-agent') || block, box = said.getBoundingClientRect();
      menu.style.maxHeight = `${Math.max(126, Math.min(274, Math.round(card.getBoundingClientRect().top - top - box.height - 58)))}px`;
      syncThumb();
    };
    const openMenu = (text = '') => {
      const entering = menu.hidden || closing;
      closing?.cancel(); closing = null;
      menu.hidden = false; me.open = true;
      for (const [name, node] of Object.entries(inputs)) node.setAttribute('aria-expanded', String(name === me.key));
      render(text); fitMenu();
      followArtifact(700, entering);
      requestAnimationFrame(() => { if (routeDock === me) { syncChatSpacing(); fitMenu(); } });
      if (!entering || calm()) return;
      unrollCities(menu, list);
    };
    const closeMenu = () => {
      me.key = null;
      el.querySelectorAll('.is-open').forEach(node => node.classList.remove('is-open'));
      hideMenu();
    };
    // Recoge la lista sin soltar el campo: el focus sigue y la lista vuelve al digitar.
    const hideMenu = () => {
      if (me.open) { me.open = false; followArtifact(700, true); }
      Object.values(inputs).forEach(node => node.setAttribute('aria-expanded', 'false'));
      if (menu.hidden || closing) return;
      if (calm()) { menu.hidden = true; return; }
      closing = rollCities(menu);
      const own = closing;
      own.onfinish = () => { if (closing !== own) return; menu.hidden = true; closing = null; own.cancel(); };
    };
    const finish = route => { S.d.route = route; unmountRouteDock(); userBubble(`Envío ${route.o} → ${route.d}`); completeRoute(route); };
    const pick = option => {
      if (S.busy || !me.key || me.holding) return;
      const key = me.key, value = option.dataset.city;
      lightCity(option);
      if (option.dataset.route != null) {
        const route = wholeRoute(inputs[key].value);
        if (!route) return;
        Object.assign(routeDraft, route); inputs.o.value = route.o; inputs.d.value = route.d;
        me.holding = setTimeout(() => { if (routeDock === me) finish(route); }, calm() ? 0 : PICKED_MS);
        return;
      }
      routeDraft[key] = value;
      inputs[key].value = value;
      updateComposerLabel();
      // Con el origen listo sigue el destino, sin cerrar el teclado.
      const next = !routeDraft.o ? 'o' : !routeDraft.d ? 'd' : null;
      // El foco pasa en el mismo toque (el teclado no se cierra); solo la lista espera.
      me.holding = setTimeout(() => {
        me.holding = 0;
        if (routeDock !== me) return;
        if (next) return hideMenu();
        finish({...routeDraft});
      }, calm() ? 0 : PICKED_MS);
      if (next) { paintVivo(); inputs[next].focus({preventScroll: true}); }
    };

    list.addEventListener('scroll', syncThumb, {passive: true});
    // Tocar una opción no le quita el foco al campo: el teclado no parpadea.
    menu.addEventListener('mousedown', event => event.preventDefault());
    list.addEventListener('click', event => { const option = event.target.closest('button'); if (option) pick(option); });
    // typed: lo que la persona alcanzó a escribir mientras el input se transformaba.
    const activate = (key, typed = '') => {
      const before = me.key;
      me.key = key;
      for (const [name, node] of Object.entries(inputs)) {
        node.closest('.af-route-field').classList.toggle('is-open', name === key);
        if (name !== key || !typed) node.value = routeDraft[name];
      }
      if (before && before !== key) passAccent($('.af-route-fields'), before, key);
      // La lista solo sale al digitar. Recién elegida una ciudad, se recoge después de mostrarla encendida.
      if (typed) return openMenu(typed);
      inputs[key].select();
      if (!me.holding) hideMenu();
    };
    el.addEventListener('focusin', event => {
      const key = event.target.dataset.dockCity;
      if (me.ready && key && me.key !== key) activate(key);
    });
    el.addEventListener('input', event => {
      if (!me.ready || !event.target.dataset.dockCity) return;
      // Si ya se está escribiendo la ciudad que falta, la lista responde de una vez.
      if (me.holding && !(routeDraft.o && routeDraft.d)) { clearTimeout(me.holding); me.holding = 0; }
      if (event.target.value.trim()) openMenu(event.target.value); else if (!me.holding) hideMenu();
    });
    el.addEventListener('keydown', event => {
      if (!event.target.dataset.dockCity) return;
      if (event.key === 'Escape') { event.target.blur(); return; }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); if (me.open) setActive(event.key === 'ArrowDown' ? active + 1 : Math.max(0, active - 1)); return; }
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      const key = event.target.dataset.dockCity, options = me.open ? list.querySelectorAll('button') : [], text = event.target.value.trim(), option = options[active] || (text ? options[0] : null);
      if (option) return pick(option);
      // La ciudad que ya estaba elegida: sigue el otro campo.
      if (text && text === routeDraft[key]) return inputs[key === 'o' ? 'd' : 'o'].focus({preventScroll: true});
      // Una frase que no es ciudad («mejor quiero rastrear mi envío») sigue siendo un mensaje para el agente.
      if (!S.busy && text.split(/\s+/).length > 1) { unmountRouteDock(false, false); putInput(text); form.requestSubmit(); }
    });
    el.addEventListener('focusout', () => setTimeout(() => {
      if (routeDock !== me || el.contains(document.activeElement) || !document.hasFocus()) return;
      for (const [name, node] of Object.entries(inputs)) node.value = routeDraft[name];
      closeMenu();
    }, 0));
    me.fit = fitMenu;

    inputs.o.value = routeDraft.o; inputs.d.value = routeDraft.d;
    // Al cerrar queda solo el input del chat: ni la tarjeta de origen y destino ni la ciudad que se alcanzó a elegir.
    addClose(el, () => { unmountRouteDock(true, false); routeDraft = {o: '', d: ''}; paintVivo(); updateComposerLabel(); syncChatSpacing(); followArtifact(1400, true); });
    routeDock = me;
    const alive = () => routeDock === me;
    let narrowing = null;
    const narrow = () => { narrowing = resizeComposer(false, 0, frameInner(false)); return wait(narrowing ? 260 : 0); };
    // El input pasa a ser la tarjeta: crece desde su alto con el mismo borde activo y su campo se divide en dos.
    const transform = async () => {
      const from = document.querySelector('#message-field').offsetHeight, first = inputs[routeDraft.o ? 'd' : 'o'], typed = input.value;
      narrowing?.cancel();
      host.append(el);
      if (typed) { first.value = typed; input.value = ''; input.dispatchEvent(new Event('input', {bubbles: true})); }
      // El foco pasa antes de ocultar el input: así el teclado no se cierra.
      first.focus({preventScroll: true});
      home.classList.add('is-route-entry');
      frameIn(el);
      if (!calm()) {
        const to = card.offsetHeight, ease = 'cubic-bezier(.32, .72, 0, 1)';
        card.style.overflow = 'hidden';
        card.animate([{height: `${from}px`, borderRadius: '24px', boxShadow: 'inset 0 0 0 1px #7e4fff'}, {height: `${to}px`, borderRadius: '12px', boxShadow: 'inset 0 0 0 1px rgb(126 79 255 / 0)'}], {duration: 240, easing: ease}).onfinish = () => { card.style.overflow = ''; };
        $('.af-route-fields').animate([{opacity: 0}, {opacity: 1}], {duration: 180, delay: 40, easing: 'ease-out', fill: 'backwards'});
      }
      await window.AntoniaOtp?.route($('.af-route-fields'));
      if (!alive()) return;
      me.ready = true;
      if (!home.classList.contains('is-chat')) return;
      const active = document.activeElement?.dataset?.dockCity;
      if (active) activate(active, inputs[active].value === routeDraft[active] ? '' : inputs[active].value);
      else first.focus({preventScroll: true});
    };
    // Web: sin teclado en pantalla, el input se transforma en cuanto el mensaje entró.
    if (!routeMobile.matches) { narrow().then(() => { if (alive()) transform(); else narrowing?.cancel(); }); return true; }
    // Primero el teclado, con el input en su lugar; después la transformación.
    if (!isIOS && !keyboardOpen()) input.focus({preventScroll: true});
    keyboardSettled(alive).then(async open => { if (!open || !alive()) return; await narrow(); if (alive()) transform(); else narrowing?.cancel(); });
    return true;
  }
  // Devuelve el input del chat a su lugar y, con keep, deja el resumen de la ruta en la conversación.
  function unmountRouteDock(animate = true, keep = true) {
    if (!routeDock) return;
    const {el, marker} = routeDock;
    const shown = el.isConnected;
    routeDock = null;
    home.classList.remove('is-route-entry');
    if (keep && S.d.route) foldStep('route', marker, routeEditor()); else marker.remove();
    if (!shown) return; // Todavía no reemplazaba al input.
    if (!animate || calm() || !home.classList.contains('is-chat')) { el.remove(); return; }
    el.inert = true; el.classList.add('is-leaving');
    el.animate([{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'translateY(24px)'}], {duration: 260, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards'}).onfinish = () => el.remove();
    rise([form], 120);
  }
  /* ======== Tipo y tamaño en el lugar del input · Figma 5352:24209 ========
     Aparece en el lugar del input: el contenedor sube con un resorte suave y las opciones entran en cascada. El último campo
     queda para escribir peso y medidas. Al cerrar vuelve el input del chat. */
  // Se anima lo de adentro y no el contenedor: su posición es la que mantiene el chat a 24 px.
  function parcelIn(el, panel) {
    if (calm()) return;
    const spring = 'cubic-bezier(.22, 1, .36, 1)', from = 'translateY(28px) scale(.96)';
    el.animate([{transform: from, transformOrigin: '50% 100%'}, {transform: 'none', transformOrigin: '50% 100%'}], {duration: 640, easing: spring, pseudoElement: '::before'});
    el.animate([{opacity: 0}, {opacity: 1}], {duration: 280, easing: 'ease-out', pseudoElement: '::before'});
    [panel.querySelector('.af-qcard-sub'), ...panel.querySelectorAll('.af-parcel-row'), panel.querySelector('.af-parcel-own')].forEach((node, i) => node.animate(
      [{opacity: 0, filter: 'blur(8px)', transform: 'translateY(22px) scale(.97)'}, {opacity: 1, filter: 'blur(0)', transform: 'none'}],
      {duration: 620, delay: 60 + i * 50, easing: spring, fill: 'backwards'}));
    el.querySelector('.af-dock-close').animate([{opacity: 0, transform: 'scale(.6)'}, {opacity: 1, transform: 'none'}], {duration: 420, delay: 260, easing: spring, fill: 'backwards'});
  }
  let parcelDock = null;
  function mountParcelDock(block) {
    const panel = block.querySelector('.af-parcel-panel'), host = document.querySelector('.interaction');
    if (!panel) return false;
    const say = text => { unmountParcelDock(false, false); putInput(text); form.requestSubmit(); };
    const {field} = wireParcel(panel, chooseParcel, say);
    if (!host || dictating()) return false;
    const marker = document.createComment('tipo de envío'), el = document.createElement('div'), files = document.querySelector('#attachments'), filesAt = document.createComment('adjuntos');
    panel.replaceWith(marker);
    el.className = 'af-parcel-dock';
    el.append(panel);
    // Los adjuntos elegidos aquí se ven aquí; al cerrar vuelven al input del chat.
    if (files) { files.replaceWith(filesAt); panel.querySelector('.af-parcel-own').before(files); }
    const me = parcelDock = {el, marker, files, filesAt};
    // Celular: con el teclado abierto no caben las opciones, el mensaje y el campo. Las opciones se recogen mientras se escribe.
    me.fit = () => {
      const typing = routeMobile.matches && document.activeElement === field;
      if (!typing) { if (el.classList.contains('is-typing')) { el.classList.remove('is-typing'); followArtifact(700, true); } return; }
      if (el.classList.contains('is-typing')) return;
      const top = siteHeader ? siteHeader.getBoundingClientRect().bottom : 0, said = block.querySelector('.af-agent') || block;
      if (el.getBoundingClientRect().top - top >= said.offsetHeight + ARTIFACT_GAP + 16) return;
      el.classList.add('is-typing'); followArtifact(700, true);
    };
    field.addEventListener('focus', () => { if (routeMobile.matches) keyboardSettled(() => parcelDock === me && document.activeElement === field).then(ok => { if (ok) me.fit(); }); });
    field.addEventListener('blur', () => setTimeout(() => { if (parcelDock === me && document.hasFocus()) me.fit(); }, 0));
    field.addEventListener('keydown', event => { if (event.key === 'Escape') field.blur(); });
    el.addEventListener('click', event => {
      const row = event.target.closest('[data-parcel-size]');
      if (!row || S.busy || el.inert) return;
      const size = PARCEL_SIZES.find(entry => entry.id === row.dataset.parcelSize);
      row.setAttribute('aria-pressed', 'true');
      chooseParcel(parcelItem(size));
    });
    addClose(el, () => { unmountParcelDock(true, false); updateComposerLabel(); syncChatSpacing(); followArtifact(1400, true); });
    if (input.value) { field.value = input.value; putInput(''); }
    // Se elige tocando: el teclado que venía de las ciudades se cierra.
    if (routeMobile.matches) document.activeElement?.blur?.();
    host.append(el);
    home.classList.add('is-parcel-dock');
    parcelIn(el, panel);
    return true;
  }
  // Devuelve el input del chat a su lugar y, con keep, deja el resumen del envío en la conversación.
  function unmountParcelDock(animate = true, keep = true) {
    if (!parcelDock) return;
    const {el, marker, files, filesAt} = parcelDock;
    parcelDock = null;
    if (files) filesAt.replaceWith(files);
    home.classList.remove('is-parcel-dock');
    if (keep && S.d.item) foldStep('parcel', marker, parcelEditor()); else marker.remove();
    if (!animate || calm() || !home.classList.contains('is-chat')) { el.remove(); return; }
    el.inert = true; el.classList.add('is-leaving');
    el.animate([{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'translateY(24px)'}], {duration: 260, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards'}).onfinish = () => el.remove();
    rise([form], 120);
  }
  // El mismo componente dentro del resumen: las opciones las atiende stepClick; aquí, el peso y las medidas.
  function parcelEditor() {
    const holder = document.createElement('div');
    holder.innerHTML = parcelHTML();
    const el = holder.firstElementChild;
    el.querySelector('.af-parcel-clip').remove();
    const {field, fail} = wireParcel(el, item => {
      const step = el.closest('.af-step');
      if (!stepLive(step)) return;
      S.d.item = item; field.blur();
      commitStep(step);
    });
    el.stepReset = () => { field.value = S.d.item?.custom ? itemText(S.d.item) : ''; fail(''); };
    return el;
  }
  window.visualViewport?.addEventListener('resize', () => requestAnimationFrame(() => {
    syncChatSpacing(); parcelDock?.fit(); routeDock?.fit(); fieldDock?.fit();
    // Cambios con mapa: al abrir o cerrar el teclado, el mapa toma el alto que queda libre (en iPhone solo avisa este evento).
    if (trackPanelH && fieldDock) fitTrackIsland();
    if (artifactHeld) followArtifact(500);
  }));
  window.addEventListener('resize', () => requestAnimationFrame(() => { syncChatSpacing(); parcelDock?.fit(); routeDock?.fit(); fieldDock?.fit(); }));
  /* ======== Valor declarado sobre el input · Figma 4093:89934 ========
     La barra va encima del input del chat y ambos muestran el mismo valor: lo que se digita mueve la barra y, al soltar
     la barra, la cifra se digita en el input. Al avanzar, la tarjeta queda como registro en la conversación. */
  const composerField = document.querySelector('#message-field');
  let valueDock = null, valueWriting = null, valueTypingTimer = 0, otpDock = null;
  const dictating = () => composerField.classList.contains('is-dictating');
  const emitInput = () => input.dispatchEvent(new Event('input', {bubbles: true}));
  // El input espera uno o varios números de guía: al rastrear un envío o al agregar guías con el «+».
  function guideEntry() {
    const t = S.tr;
    if (t?.form || t?.auth === 'role' || t?.auth === 'otp' || t?.picking) return false;
    return !!(S.addingGuides || (t?.await && !t.guia));
  }
  // Teclado numérico en los pasos que solo piden cifras (valor declarado y guías); en los demás, el normal.
  // numericSoon lo sostiene desde el toque hasta que llega la respuesta que abre ese paso.
  let numericSoon = false;
  function syncKeyboard() {
    const chat = home.classList.contains('is-chat'), mode = chat && (valueDock || otpDock || numericSoon || guideEntry()) ? 'numeric' : '';
    home.classList.toggle('is-value-entry', chat && !!valueDock);
    if (input.inputMode === mode) return;
    if (mode) input.inputMode = mode; else input.removeAttribute('inputmode');
  }
  function settleKeyboard() { numericSoon = false; syncKeyboard(); }
  function focusValueInput() {
    if (dictating()) return;
    numericSoon = true; syncKeyboard();
    input.focus({preventScroll: true});
  }
  function putInput(text) {
    input.value = text;
    emitInput();
    if (document.activeElement === input) input.setSelectionRange(text.length, text.length);
  }
  // Si algo interrumpe el digitado, la cifra queda completa: nunca se envía ni se edita a medias.
  function finishValueWriting() {
    if (!valueWriting) return;
    clearTimeout(valueWriting.timer);
    putInput(valueWriting.text);
    valueWriting = null;
  }
  // Borra solo lo que cambia y digita el resto, carácter por carácter.
  function writeValue(v) {
    if (valueWriting) clearTimeout(valueWriting.timer);
    const text = fmt(v), me = valueWriting = {text, timer: 0};
    if (calm()) return finishValueWriting();
    const tick = () => {
      if (valueWriting !== me) return;
      const now = input.value;
      if (now === text) { valueWriting = null; return; }
      const typing = text.startsWith(now);
      putInput(typing ? text.slice(0, now.length + 1) : now.slice(0, -1));
      me.timer = setTimeout(tick, typing ? 55 : 28);
    };
    tick();
  }
  function mountValueDock(block) {
    const source = block.querySelector('.af-value-card'), host = document.querySelector('.interaction');
    if (!source || !host) return;
    // Sin barra a la vista: el paso se resuelve escribiendo la cifra en el input. La tarjeta queda fuera de la página
    // y solo conserva el valor para el formato y la validación.
    const marker = document.createComment('valor declarado');
    source.replaceWith(marker);
    const el = document.createElement('div');
    el.className = 'af-value-dock';
    el.append(source);
    const box = el.querySelector('[data-value-form]'), track = el.querySelector('[data-value-track]'), range = el.querySelector('[data-value-range]');
    valueDock = {el, box, marker};
    const set = v => { box._anim = (box._anim || 0) + 1; setValueSlider(box, v); };
    const snap = v => VMIN + Math.round((Math.min(VMAX, Math.max(VMIN, v)) - VMIN) / 1000) * 1000;
    // El arrastre se maneja en el riel, sin quitarle el foco al input: así el teclado no se cierra.
    let drag = null;
    const follow = event => {
      const rect = track.getBoundingClientRect(), thumb = 16;
      set(snap(VMIN + (event.clientX - rect.left - thumb / 2) / (rect.width - thumb) * (VMAX - VMIN)));
    };
    track.addEventListener('mousedown', event => event.preventDefault());
    track.addEventListener('pointerdown', event => {
      if (S.busy || event.button) return;
      if (valueWriting) { clearTimeout(valueWriting.timer); valueWriting = null; }
      clearTimeout(valueTypingTimer);
      drag = event.pointerId; track.setPointerCapture(drag); track.classList.add('is-dragging');
      follow(event);
    });
    track.addEventListener('pointermove', event => { if (event.pointerId === drag) follow(event); });
    const drop = event => {
      if (event.pointerId !== drag) return;
      drag = null; track.classList.remove('is-dragging');
      if (valueDock?.el === el && !S.busy) writeValue(Number(box.dataset.value));
    };
    track.addEventListener('pointerup', drop);
    track.addEventListener('pointercancel', drop);
    // Con las flechas del teclado también avanza de $1.000 en $1.000.
    range.addEventListener('input', () => { const v = Number(range.value); range.step = '1000'; set(snap(v)); });
    range.addEventListener('change', () => { if (!S.busy) writeValue(Number(box.dataset.value)); });
    syncKeyboard();
    if (!dictating()) input.focus({preventScroll: true});
  }
  // Al avanzar, la tarjeta vuelve a la conversación con el valor elegido y la barra se despide.
  function unmountValueDock(animate = true) {
    if (!valueDock) return;
    const {el, marker} = valueDock;
    if (S.d.value != null) foldStep('value', marker, valueEditor()); else marker.remove();
    clearTimeout(valueTypingTimer);
    if (valueWriting) { clearTimeout(valueWriting.timer); valueWriting = null; putInput(''); }
    valueDock = null;
    syncKeyboard();
    if (!el.isConnected || !animate || calm() || !home.classList.contains('is-chat')) { el.remove(); return; }
    el.inert = true;
    el.style.bottom = `${el.parentElement.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom}px`;
    el.classList.add('is-leaving');
    el.animate([{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'translateY(24px)'}], {duration: 260, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards'}).onfinish = () => el.remove();
  }
  /* ======== Datos de los cambios sobre el input ========
     Igual que origen y destino en el cotizador: el input del chat se transforma en el dato que sigue, uno a la vez.
     Los datos escritos traen su teclado y su formato; los que se eligen despliegan su lista sobre el input.
     Cada dato pasa al resumen del cambio, sin burbujas; al tocarlo en el resumen, el input vuelve a él. */
  let fieldDock = null;
  // Focus del input de los cambios: el morado recorre el borde del input (js/otp-morph.js). Sin ese módulo, se enciende de una vez.
  // En web el input tiene dos anchos (antonia-flujos.css, --input-compact): completo para escribir y angosto para lo corto
  // (código, chips y términos). El input del chat se recoge al ancho de la pieza que lo reemplaza o se abre desde él, sin saltos.
  const compactWidth = () => routeMobile.matches ? 0 : parseFloat(getComputedStyle(home).getPropertyValue('--input-compact')) || 0;
  function resizeComposer(open, delay = 0, width = 0) {
    const full = composerField.parentElement.offsetWidth;
    if (!width || full - width < 1 || calm()) return null;
    const keys = [{maxWidth: `${full}px`}, {maxWidth: `${width}px`}];
    return composerField.animate(open ? keys.reverse() : keys, {duration: open ? 460 : 260, delay, easing: 'cubic-bezier(.32, .72, 0, 1)', fill: open ? 'backwards' : 'forwards'});
  }
  /* ======== Contenedor de los inputs · Figma 5351:24131 ========
     El código, las ciudades y los datos de los cambios van en un contenedor con una muesca donde queda el botón de cierre.
     El contenedor no lleva focus: lo conserva la pieza de adentro. Al cerrar vuelve el input del chat, con el suyo. */
  const framePad = (el = home) => { const css = getComputedStyle(el), px = name => parseFloat(css.getPropertyValue(name)) || 0; return {y: px('--dock-y'), l: px('--dock-l'), r: px('--dock-r')}; };
  // Ancho útil de la pieza dentro del contenedor.
  const frameInner = compact => { const {l, r} = framePad(); return (compact && compactWidth()) || composerField.parentElement.offsetWidth - l - r; };
  function addClose(el, close) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'af-dock-close'; button.setAttribute('aria-label', 'Cerrar y volver al input del chat');
    button.innerHTML = '<img src="assets/input-close.svg" width="16" height="16" alt="">';
    // El teclado sigue abierto si ya lo estaba: el foco pasa del dato al input del chat dentro del mismo toque.
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', event => {
      event.preventDefault(); event.stopPropagation();
      if (S.busy || el.inert) return;
      const typing = el.contains(document.activeElement) && document.activeElement !== button;
      close();
      if (!input.disabled && (!routeMobile.matches || typing)) input.focus({preventScroll: true});
      // El morado recorre el borde del input cuando ya está de vuelta; después queda el focus normal.
      wait(calm() ? 0 : 300).then(() => {
        if (fieldDock || otpDock || routeDock || parcelDock || roleDock) return;
        lightField(composerField);
        wait(1200).then(() => { if (!valueDock && !guideEntry()) unlightField(composerField); });
      });
    });
    el.append(button);
  }
  // El contenedor crece alrededor de la pieza, que arranca justo donde estaba el input del chat.
  function frameIn(el) {
    if (calm()) return;
    const {y, l, r} = framePad(el), timing = {duration: 460, easing: 'cubic-bezier(.32, .72, 0, 1)'};
    el.animate([{padding: `0 ${l + r}px 0 0`}, {padding: `${y}px ${r}px ${y}px ${l}px`}], timing);
    el.animate([{opacity: 0}, {opacity: 1}], {duration: 260, easing: 'ease-out', pseudoElement: '::before'});
    el.querySelector('.af-dock-close').animate([{opacity: 0, transform: 'scale(.6)'}, {opacity: 1, transform: 'none'}], {duration: 260, delay: 220, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'});
  }
  const lightField = field => { if (window.AntoniaOtp?.light) window.AntoniaOtp.light(field); else field.classList.add('is-lit'); };
  const unlightField = field => { if (window.AntoniaOtp?.unlight) window.AntoniaOtp.unlight(field); else field.classList.remove('is-lit'); };
  const FIELD_ERROR = {
    phone: 'El celular debe tener 10 dígitos y empezar por 3.', email: 'Escribe un correo completo, como andres@correo.com.',
    doc: 'El documento debe tener entre 5 y 11 dígitos.', passport: 'El pasaporte debe tener entre 5 y 15 letras o números.',
    money: 'Escribe un valor de al menos $100.'
  };
  // Cambios que piden una dirección: llevan el mapa del envío de fondo y el pin sirve para elegirla.
  const picksAddress = id => ['dir', 'ciudad', 'dest', 'vecino'].includes(id);
  // El mapa solo se ve mientras se pide la dirección. Los cambios que empiezan por los datos de una persona (vecino y destinatario)
  // muestran una tarjeta sin mapa hasta llegar a la dirección, y la recuperan en los términos.
  const mapShown = () => {
    const id = S.tr?.form;
    if (!['dest', 'vecino'].includes(id)) return true;
    const x = S.tr.sent ? CONFIRM : fieldDock?.x || nextDockField() || CONFIRM;
    return !x.confirm && x.i >= pinIndex();
  };
  const isCityField = f => f[0] === 'dd' && /^ciudad$/i.test(f[1]);
  // Índice del dato que se elige con el pin (−1 si el cambio no lo tiene).
  const pinIndex = (id = S.tr?.form) => picksAddress(id) ? campos(id).findIndex(f => f[0] === 'in' && /^direcci/i.test(f[1])) : -1;
  // ¿El cambio empieza por un dato escrito? Entonces el teclado se abre desde el toque. La dirección no: taparía el mapa.
  const startsTyping = id => {
    const at = campos(id).findIndex(f => ['in', 'dd', 'ta'].includes(f[0])), f = campos(id)[at];
    return !!f && (f[0] !== 'dd' || isCityField(f)) && at !== pinIndex(id);
  };
  const articulo = label => /^(direcci|ciudad|fecha|franja)/i.test(label) ? 'la' : /^(indicaciones|observaciones)/i.test(label) ? 'las' : 'el';
  // Texto corto de cada chip; el panel muestra el dato completo.
  const chipLabel = value => value.replace(/^Portería inteligente$/, 'Portería').replace(/^Punto Inter .*· /, '')
    .replace(/^(\p{L}{3})\p{L}* (\d{1,2}) de (\p{L}{3})\p{L}*$/u, '$1 $2 $3');
  // Datos que pide el cambio, en orden. Las listas cortas se eligen en chips dentro del input; las ciudades, en lista con buscador.
  function dockFields() {
    const t = S.tr;
    if (!t?.form) return [];
    const all = campos(t.form), passport = all.some((f, i) => /^tipo de documento/i.test(f[1]) && /pasaporte/i.test(t.vals?.[i] || ''));
    return all.map((f, i) => {
      const kind = f[0] === 'dd' ? 'list' : kindOf(f[1]);
      return {f, i, opt: !!f[3], list: f[0] === 'dd', city: isCityField(f), chips: f[0] === 'dd' && !isCityField(f), kind: kind === 'doc' && passport ? 'passport' : kind};
    }).filter(x => ['in', 'dd', 'ta'].includes(x.f[0]));
  }
  const fieldValue = i => String(S.tr?.vals?.[i] || '').trim();
  const nextDockField = () => dockFields().find(x => S.tr.errors?.[x.i] || (!fieldValue(x.i) && !S.tr.skip?.[x.i]));
  // Figma 5329:12758: con los datos completos, el input se vuelve términos y «Modificar envío».
  const CONFIRM = {i: -1, confirm: true, kind: 'tyc', f: ['tyc', 'Términos y condiciones']};
  // Guarda el dato y devuelve el error, si lo hay.
  function saveField(x, raw) {
    const t = S.tr, v = raw.trim();
    t.vals = t.vals || {}; t.skip = t.skip || {}; t.errors = t.errors || {};
    if (!v) {
      if (!x.opt) return `Escribe ${articulo(x.f[1])} ${low(x.f[1])} para continuar.`;
      delete t.vals[x.i]; t.skip[x.i] = true;
    } else {
      const ok = x.kind === 'passport' ? /^[a-z0-9]{5,15}$/i.test(v) : !VALID[x.kind] || VALID[x.kind](v);
      if (!ok) return FIELD_ERROR[x.kind];
      t.vals[x.i] = x.kind === 'passport' ? v.toUpperCase() : normaliza(x.kind, v);
      delete t.skip[x.i];
    }
    delete t.errors[x.i];
    return '';
  }
  // Pone en el input el dato que sigue (o el que se quiere corregir). Sin datos pendientes, los términos.
  function syncFieldDock({edit = -1, focus = true} = {}) {
    let x = S.tr?.form && !dictating() ? dockFields().find(y => y.i === edit) || nextDockField() : null;
    if (!x && S.tr?.form && !dictating()) x = CONFIRM;
    if (!x) return unmountFieldDock();
    const entering = !fieldDock;
    if (entering) mountFieldDock();
    fieldDock.show(x, {focus, entering, force: edit >= 0});
  }
  // Lo escrito sin enviar también cuenta al confirmar. Devuelve false si el dato tiene un error.
  function flushFieldDraft() {
    const me = fieldDock;
    if (!me || me.x.confirm || me.x.list || !me.input.value.trim()) return true;
    const error = saveField(me.x, me.input.value);
    if (error) { me.fail(error); return false; }
    return true;
  }
  // Corte líquido de los chips dentro del input: una píldora por fila que se separa entre chip y chip.
  const OPT_SHAPE = {gap: 4, neck: 10, stroke: .5, line: [93, 95, 103], beam: 140, sweep: 220, cut: 340, rest: 60, glow: true};
  const optShape = row => {
    const chips = [...row.children].filter(node => node.matches('button'));
    return {...OPT_SHAPE, n: chips.length, r: chips[0].offsetHeight / 2, at: chips.slice(0, -1).map(chip => chip.offsetLeft + chip.offsetWidth + OPT_SHAPE.gap / 2)};
  };
  function splitOpts(row, r = 0) {
    row.animate([{opacity: 0, transform: 'translateY(10px)'}, {opacity: 1, transform: 'none'}], {duration: 360, delay: r * 90, easing: 'cubic-bezier(.32, .72, 0, 1)', fill: 'backwards'});
    window.AntoniaOtp?.split(row, {...optShape(row), beam: OPT_SHAPE.beam + r * 90}, 'pointerdown', cuts => {
      [...row.children].filter(node => node.matches('button')).forEach((chip, i) => chip.firstElementChild.animate([{opacity: 0, filter: 'blur(6px)', transform: 'translateY(6px)'}, {opacity: 1, filter: 'blur(0)', transform: 'none'}], {duration: 300, delay: (cuts[Math.max(0, i - 1)] || 120) + 40, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'}));
    });
  }
  /* ======== Tipo de usuario en el input ========
     Remitente o destinatario se elige con los mismos chips de tipo de documento o de vivienda. La tarjeta queda para el resumen
     (y para la voz, que conserva sus controles en el input). */
  let roleDock = null, roleMark = null;
  function mountRoleDock(block) {
    const card = block.querySelector('[data-track-card="role"]');
    if (!card || dictating()) return false;
    const marker = document.createComment('tipo de usuario'), el = document.createElement('div');
    card.replaceWith(marker);
    roleMark = {marker, card};
    el.className = 'af-field-dock is-plain is-compact';
    el.innerHTML = '<div class="af-field-box is-opts"><div class="af-field-opts is-rows" role="group" aria-label="Tipo de usuario"><div class="af-field-opts-row"><button type="button" class="af-field-opt" data-role="remitente" aria-pressed="false"><span>Remitente</span></button><button type="button" class="af-field-opt" data-role="destinatario" aria-pressed="false"><span>Destinatario</span></button></div></div></div>';
    const box = el.firstElementChild, row = el.querySelector('.af-field-opts-row'), chips = [...row.children];
    const from = composerField.offsetHeight, wide = composerField.offsetWidth, typing = form.contains(document.activeElement);
    roleDock = {el};
    addClose(el, cancelOtp);
    el.addEventListener('click', event => {
      const chip = event.target.closest('[data-role]');
      if (!chip || S.busy || el.inert || S.tr?.auth !== 'role') return;
      chip.setAttribute('aria-pressed', 'true');
      unmountRoleDock();
      pickRole(chip.dataset.role);
    });
    row.addEventListener('keydown', event => {
      const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[event.key];
      if (!step) return;
      event.preventDefault();
      chips[(chips.indexOf(document.activeElement) + step + chips.length) % chips.length].focus({preventScroll: true});
    });
    // Se elige tocando: el teclado se cierra. En web el foco pasa a los chips.
    if (routeMobile.matches) document.activeElement?.blur?.();
    interaction.append(el);
    home.classList.add('is-field-entry');
    unlightField(composerField);
    if (!calm() && from) {
      const timing = {duration: 460, easing: 'cubic-bezier(.32, .72, 0, 1)'};
      box.animate([{height: `${from}px`, width: `${wide}px`, maxWidth: 'none'}, {height: `${box.offsetHeight}px`, width: `${box.offsetWidth}px`, maxWidth: 'none'}], timing);
      if (Math.abs(el.offsetWidth - wide) > 1) el.animate([{width: `${wide}px`}, {width: `${el.offsetWidth}px`}], timing);
      frameIn(el); splitOpts(row);
    }
    lightField(box);
    if (typing && !routeMobile.matches) chips[0].focus({preventScroll: true});
    return true;
  }
  function unmountRoleDock(animate = true) {
    if (!roleDock) return;
    const {el} = roleDock, width = el.offsetWidth;
    roleDock = null;
    home.classList.remove('is-field-entry');
    if (!animate || calm() || !home.classList.contains('is-chat')) { el.remove(); return; }
    el.inert = true; el.classList.add('is-leaving');
    el.animate([{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'translateY(24px)'}], {duration: 260, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards'}).onfinish = () => el.remove();
    rise([form], 260);
    resizeComposer(true, 260, width);
  }
  function pickRole(role) {
    // El teclado numérico se abre desde el toque: en iPhone solo se puede ahí, y luego pasa a las casillas del código.
    if (routeMobile.matches) { numericSoon = true; syncKeyboard(); input.focus({preventScroll: true}); }
    userBubble(role === 'remitente' ? 'Remitente' : 'Destinatario');
    otpStep(role);
  }
  function mountFieldDock() {
    const el = document.createElement('form');
    el.className = 'af-field-dock is-plain'; el.noValidate = true;
    el.innerHTML = `<div class="af-field-menu" hidden><div class="af-city-list" id="af-field-list" role="listbox"></div><div class="af-city-scroll" aria-hidden="true"><div class="af-city-thumb"></div></div></div><div class="af-field-box"><div class="af-field-copy"><label for="af-field-input" aria-live="polite"></label><input id="af-field-input" type="text" autocomplete="off" autocorrect="off" spellcheck="false" aria-describedby="af-field-error"></div><div class="af-field-opts" role="group" hidden></div><button type="button" class="af-field-skip" hidden>Omitir</button><button type="submit" class="af-field-send" aria-label="Guardar dato" hidden><img src="assets/send.svg" width="16" height="16" alt=""></button></div><p class="af-field-error" id="af-field-error" role="alert" hidden></p><div class="af-field-confirm" hidden><div class="af-field-terms"><label class="af-island-tyc af-field-tyc"><input type="checkbox"><span>Acepto términos y condiciones</span></label></div><button type="submit" class="af-field-cta"><span>Modificar envío</span></button></div>`;
    const $ = selector => el.querySelector(selector);
    const box = $('.af-field-box'), copy = $('.af-field-copy'), label = $('label'), field = $('input'), skip = $('.af-field-skip'), send = $('.af-field-send'), errorEl = $('.af-field-error');
    const optsEl = $('.af-field-opts'), confirmEl = $('.af-field-confirm'), tycLabel = $('.af-field-tyc'), tycInput = tycLabel.querySelector('input'), cta = $('.af-field-cta');
    const menu = $('.af-field-menu'), list = $('.af-city-list'), track = $('.af-city-scroll'), thumb = $('.af-city-thumb');
    const me = fieldDock = {el, menu, input: field, x: null, vals: null, picking: 0, seq: 0};
    const alive = () => fieldDock === me;
    let closing = null, active = -1;

    const syncThumb = () => {
      const range = list.scrollHeight - list.clientHeight;
      track.hidden = range <= 0;
      thumb.style.transform = `translateY(${range > 0 ? list.scrollTop / range * Math.max(0, track.clientHeight - thumb.offsetHeight) : 0}px)`;
    };
    const setActive = at => {
      const options = [...list.querySelectorAll('[data-value]')];
      active = options.length ? Math.max(-1, Math.min(options.length - 1, at)) : -1;
      options.forEach((option, i) => option.classList.toggle('is-active', i === active));
      if (active < 0) { field.removeAttribute('aria-activedescendant'); return; }
      field.setAttribute('aria-activedescendant', options[active].id);
      options[active].scrollIntoView({block: 'nearest'});
    };
    const render = (text = '') => {
      const {x} = me, current = fieldValue(x.i);
      const rows = searchCities(text).map(city => [cityValue(city), cityLabel(city)]);
      const options = rows.map(([value, name], i) => {
        const option = document.createElement('button');
        option.type = 'button'; option.className = 'af-city-option'; option.tabIndex = -1; option.id = `af-field-option-${i}`;
        option.setAttribute('role', 'option'); option.setAttribute('aria-selected', String(value === current));
        option.dataset.value = value; option.textContent = name;
        return option;
      });
      if (!options.length) { const empty = document.createElement('p'); empty.className = 'af-city-empty'; empty.textContent = 'No encontramos esa ciudad.'; options.push(empty); }
      list.replaceChildren(...options);
      list.scrollTop = 0;
      setActive(-1); syncThumb();
    };
    me.fit = () => {
      if (!optsEl.hidden && optsEl.clientWidth !== me.optsW) layoutOpts();
      if (menu.hidden) return;
      const top = siteHeader ? siteHeader.getBoundingClientRect().bottom : 0;
      menu.style.maxHeight = `${Math.max(126, Math.min(274, Math.round(box.getBoundingClientRect().top - top - 26)))}px`;
      syncThumb();
    };
    const openMenu = (text = '') => {
      if (!me.x?.city) return;
      const entering = menu.hidden || closing;
      closing?.cancel(); closing = null;
      menu.hidden = false;
      box.classList.add('is-open'); field.setAttribute('aria-expanded', 'true');
      render(text); me.fit();
      if (!entering || calm()) return;
      menu.animate([{opacity: 0, transform: 'translateY(24px)', clipPath: 'inset(100% 0 0 0 round 12px)'}, {opacity: 1, transform: 'none', clipPath: 'inset(0 0 0 0 round 12px)'}], {duration: 520, easing: 'cubic-bezier(.32, .72, 0, 1)'});
    };
    const closeMenu = () => {
      box.classList.remove('is-open'); field.setAttribute('aria-expanded', 'false'); setActive(-1);
      if (menu.hidden || closing) return;
      if (calm()) { menu.hidden = true; return; }
      const own = closing = menu.animate([{opacity: 1, transform: 'none', clipPath: 'inset(0 0 0 0 round 12px)'}, {opacity: 0, transform: 'translateY(16px)', clipPath: 'inset(100% 0 0 0 round 12px)'}], {duration: 260, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards'});
      own.onfinish = () => { if (closing !== own) return; menu.hidden = true; closing = null; own.cancel(); };
    };
    // La tarjeta del mapa cede el espacio del aviso (y lo recupera al quitarlo) para que no se monten.
    const refit = () => requestAnimationFrame(() => {
      if (!alive() || [...box.getAnimations(), ...confirmEl.getAnimations()].some(a => a.effect.getKeyframes().some(k => 'height' in k))) return;
      syncChatSpacing();
      if (trackPanelH) fitTrackIsland();
      followArtifact(500);
    });
    const setError = (text = '') => {
      if (errorEl.hidden === !!text) refit();
      box.classList.toggle('is-error', !!text);
      if (text) field.setAttribute('aria-invalid', 'true'); else field.removeAttribute('aria-invalid');
      errorEl.hidden = !text;
      const icon = document.querySelector('#message-error img')?.cloneNode(), span = document.createElement('span');
      span.textContent = text;
      errorEl.replaceChildren(...(text ? [icon, span].filter(Boolean) : []));
    };
    const shake = target => { if (!calm()) target.animate([{transform: 'translateX(0)'}, {transform: 'translateX(-6px)'}, {transform: 'translateX(5px)'}, {transform: 'translateX(-3px)'}, {transform: 'translateX(0)'}], {duration: 380, easing: 'cubic-bezier(.32, .72, 0, 1)'}); };
    me.fail = text => {
      setError(text);
      if (!copy.hidden && !box.hidden) field.focus({preventScroll: true});
      shake(me.x?.confirm ? confirmEl : box);
    };
    // Sin aceptar los términos: el checkbox se marca en rojo y aparece el aviso sobre él.
    me.needTyc = () => {
      tycLabel.classList.add('is-missing');
      me.fail('Acepta los términos para confirmar el cambio.');
    };
    // Como el input del chat (Figma 5328:12263): enviar siempre a la vista al escribir. En chips no va: tocar uno ya lo envía.
    // «Omitir», solo en los opcionales vacíos.
    const syncActions = () => {
      send.hidden = !!(me.x.confirm || me.x.chips);
      skip.hidden = !me.x.opt || !!field.value.trim();
    };
    // La dirección que marca el pin llega al input; al enviarla queda confirmada.
    me.fill = text => { field.value = text; setError(); syncActions(); };
    // Un punto tocado en el mapa vale igual que tocar su chip.
    me.pickOpt = value => pickOpt(value);
    /* Listas cortas · Figma 5329:12667: los chips van dentro del mismo input.
       Fluyen en filas según el ancho. Cada fila nace del input con el corte líquido:
       una píldora que se corta entre chip y chip. Tocar un chip lo elige y pasa al dato que sigue. */
    const optRows = () => [...optsEl.querySelectorAll('.af-field-opts-row')];
    // Las filas se arman con lo que cabe en el ancho del input; se rehacen si el ancho cambia.
    function layoutOpts() {
      const chips = [...optsEl.querySelectorAll('[data-choice]')], focused = chips.find(chip => chip === document.activeElement);
      optsEl.classList.remove('is-rows');
      optsEl.replaceChildren(...chips);
      const rows = [];
      chips.forEach(chip => {
        const last = rows.at(-1);
        if (last && Math.abs(last.top - chip.offsetTop) < 4) last.chips.push(chip); else rows.push({top: chip.offsetTop, chips: [chip]});
      });
      optsEl.replaceChildren(...rows.map(({chips: group}) => { const row = document.createElement('div'); row.className = 'af-field-opts-row'; row.append(...group); return row; }));
      optsEl.classList.add('is-rows');
      focused?.focus({preventScroll: true});
      me.optsW = optsEl.clientWidth;
    }
    const showOpts = (x, animate) => {
      const current = fieldValue(x.i);
      optsEl.inert = false;
      optsEl.setAttribute('aria-label', x.f[1]);
      optsEl.replaceChildren(...x.f[2].map(value => {
        const chip = document.createElement('button'), span = document.createElement('span');
        chip.type = 'button'; chip.className = 'af-field-opt'; chip.dataset.choice = value;
        chip.setAttribute('aria-pressed', String(value === current));
        span.textContent = chipLabel(value);
        chip.append(span);
        return chip;
      }));
      layoutOpts();
      if (!animate || calm()) return;
      optRows().forEach(splitOpts);
    };
    // Al elegir, el chip queda encendido un momento y luego todos se vuelven a unir con el mismo cuello líquido.
    const joinOpts = async () => {
      const rows = optRows();
      if (calm() || !window.AntoniaOtp || !rows.length) return;
      optsEl.inert = true;
      if (me.hold) await wait(me.hold);
      me.hold = 0;
      if (rows.every(row => row.isConnected)) {
        rows.forEach(row => row.querySelectorAll('.af-field-opt > span').forEach(span => span.animate([{opacity: 1, filter: 'blur(0)'}, {opacity: 0, filter: 'blur(6px)'}], {duration: 220, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards'})));
        await Promise.all(rows.map(row => window.AntoniaOtp.split(row, {...optShape(row), beam: 60, sweep: 160, cut: 300, rest: 20, join: true}, null)));
      }
      optsEl.inert = false;
    };
    // Todo pasa dentro del toque: si sigue un dato escrito, el teclado se abre mientras los chips se unen.
    function pickOpt(value) {
      if (S.busy || optsEl.inert || !me.x?.chips) return;
      optsEl.querySelectorAll('[data-choice]').forEach(chip => chip.setAttribute('aria-pressed', String(chip.dataset.choice === value)));
      if (S.tr?.form === 'punto') pointsMap?.setSelected(value);
      me.hold = 220;
      saveField(me.x, value);
      advance();
    }
    optsEl.addEventListener('click', event => {
      const chip = event.target.closest('[data-choice]');
      if (chip) pickOpt(chip.dataset.choice);
    });
    // Teclado físico: las flechas recorren los chips; Enter o espacio eligen.
    optsEl.addEventListener('keydown', event => {
      const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[event.key], chips = [...optsEl.querySelectorAll('[data-choice]')];
      if (!step || !chips.length) return;
      event.preventDefault();
      chips[(chips.indexOf(document.activeElement) + step + chips.length) % chips.length].focus({preventScroll: true});
    });
    // La pieza del input pasa de un alto a otro y la tarjeta del mapa toma su alto final a la par.
    function growDock(node, from, duration, extra = [{}, {}], fromW = 0) {
      const toW = node.offsetWidth;
      if (fromW && Math.abs(toW - fromW) > 1) extra = [{width: `${fromW}px`, ...extra[0]}, {width: `${toW}px`, ...extra[1]}];
      const to = node.offsetHeight, timing = {duration, easing: 'cubic-bezier(.32, .72, 0, 1)'};
      const cardFrom = trackPanelH, card = cardFrom && fitTrackIsland();
      if (card && trackPanelH !== cardFrom && !card.matches('.is-nomap, .is-switching')) card.animate([{height: `${cardFrom}px`}, {height: `${trackPanelH}px`}], timing);
      node.animate([{height: `${from}px`, ...extra[0]}, {height: `${to}px`, ...extra[1]}], timing);
    }
    // Términos y «Modificar envío» (Figma 5329:12758). Desde cualquier dato, la caja del input se convierte en el botón:
    // baja de alto, se llena de blanco y el texto aparece; los términos suben por encima.
    const showConfirm = (fromH, fromW) => {
      box.hidden = true; confirmEl.hidden = false;
      const lit = box.classList.contains('is-lit');
      unlightField(box);
      tycInput.checked = !!S.tr?.vals?.tyc;
      tycLabel.classList.toggle('is-missing', !!S.tr?.submitTried && !tycInput.checked);
      if (!fromH || calm()) return;
      growDock(confirmEl, fromH, 460);
      const grow = Math.max(0, fromH - cta.offsetHeight);
      cta.animate([{width: `${fromW}px`, height: `${fromH}px`, marginTop: `${-grow}px`, borderRadius: '24px', backgroundColor: '#0c0c0d', boxShadow: lit ? 'inset 0 0 0 1px #7e4fff, 0 0 0 3px rgb(126 79 255 / .18)' : 'inset 0 0 0 1px #28292c, 0 0 0 3px rgb(126 79 255 / 0)'}, {width: `${cta.offsetWidth}px`, height: `${cta.offsetHeight}px`, marginTop: '0px', borderRadius: '24px', backgroundColor: '#fefefe', boxShadow: 'inset 0 0 0 1px rgb(126 79 255 / 0), 0 0 0 3px rgb(126 79 255 / 0)'}], {duration: 460, easing: 'cubic-bezier(.32, .72, 0, 1)'});
      cta.firstElementChild.animate([{opacity: 0, filter: 'blur(6px)', transform: 'translateY(6px)'}, {opacity: 1, filter: 'blur(0)', transform: 'none'}], {duration: 320, delay: 220, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'});
      tycLabel.parentElement.animate([{opacity: 0, transform: 'translateY(12px)'}, {opacity: 1, transform: 'none'}], {duration: 360, delay: 200, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'});
    };
    tycInput.addEventListener('change', () => {
      const t = S.tr;
      if (!t?.form) return;
      (t.vals || (t.vals = {})).tyc = tycInput.checked;
      tycLabel.classList.remove('is-missing');
      setError();
    });
    // Cambia el input al dato x. Primero el foco (dentro del toque, para que el teclado se abra), luego la transformación:
    // los chips se unen, la caja crece o se recoge y el dato nuevo entra; el focus pasa por el borde en cada cambio.
    me.show = (x, {focus, entering, force}) => {
      const t = S.tr;
      // El mismo dato conserva lo que la persona lleva escrito.
      if (!force && me.vals === t.vals && me.x?.i === x.i && me.x.kind === x.kind) return;
      clearTimeout(me.picking); me.picking = 0;
      const seq = ++me.seq, current = () => alive() && me.seq === seq, frameW = entering ? composerField.offsetWidth : el.offsetWidth;
      // El contenedor pasa de un ancho al otro a la par de su pieza.
      const growFrame = duration => { if (!calm() && Math.abs(el.offsetWidth - frameW) > 1) el.animate([{width: `${frameW}px`}, {width: `${el.offsetWidth}px`}], {duration, easing: 'cubic-bezier(.32, .72, 0, 1)'}); };
      const fromH = box.hidden ? 0 : box.offsetHeight, fromW = box.hidden ? 0 : box.offsetWidth, fromCta = !confirmEl.hidden, ctaH = confirmEl.offsetHeight, ctaW = cta.offsetWidth, leaving = !optsEl.hidden && !optsEl.inert;
      const typing = el.contains(document.activeElement), typed = !x.confirm && !x.chips;
      me.x = x; me.vals = t.vals;
      // Con mapa: mientras se piden la dirección y sus detalles, el pin elige el punto; en los demás datos queda fijo.
      const pin = pinIndex();
      if (pin >= 0) { travelToCity(); setDirStep(typed && x.i >= pin && !t.noPin ? 1 : 2); }
      const name = x.f[1];
      if (typed) {
        const [, , , , mode] = x.f;
        label.textContent = `${name}${x.opt ? ' (opcional)' : ''}`;
        field.value = fieldValue(x.i);
        field.placeholder = x.city ? 'Escribe la ciudad' : `Escribe ${articulo(name)} ${low(name)}`;
        field.inputMode = x.kind === 'passport' || !mode ? 'text' : mode;
        field.autocapitalize = x.kind === 'name' ? 'words' : ['email', 'passport'].includes(x.kind) ? 'none' : 'sentences';
        field.maxLength = x.f[0] === 'ta' ? 160 : 120;
        field.enterKeyHint = 'next';
        if (x.city) { field.setAttribute('role', 'combobox'); field.setAttribute('aria-controls', 'af-field-list'); field.setAttribute('aria-autocomplete', 'list'); list.setAttribute('aria-label', name); }
        else for (const attr of ['role', 'aria-controls', 'aria-autocomplete', 'aria-expanded', 'aria-activedescendant']) field.removeAttribute(attr);
        // Mientras los chips se unen, el campo espera detrás de ellos, ya con el foco.
        copy.hidden = false; copy.classList.toggle('is-behind', leaving);
        if (!leaving) { box.hidden = false; optsEl.hidden = true; }
        // En celular, la dirección no abre el teclado sola: taparía el mapa.
        if (focus && (force || !routeMobile.matches || x.i !== pin)) { field.focus({preventScroll: true}); if (field.value) field.select(); }
        else if (routeMobile.matches && x.i === pin) field.blur();
      } else { field.value = ''; field.blur(); }
      if (!x.city) closeMenu();
      setError();
      const settle = () => requestAnimationFrame(() => {
        const run = () => {
          if (!current()) return;
          syncChatSpacing(); me.fit();
          if (trackPanelH) fitTrackIsland();
          followArtifact(500);
        };
        // Se mide con la caja ya en su alto final (crece o se recoge entre texto, chips y términos).
        const growing = [...el.getAnimations(), ...box.getAnimations(), ...confirmEl.getAnimations()];
        if (growing.length) Promise.all(growing.map(animation => animation.finished.catch(() => {}))).then(run); else run();
      });
      const enter = () => {
        if (!current()) return;
        copy.classList.remove('is-behind');
        el.classList.toggle('is-compact', !!(x.confirm || x.chips));
        if (x.confirm) {
          optsEl.hidden = true; box.classList.remove('is-opts');
          syncActions(); showConfirm(fromH, fromW); growFrame(460);
          return settle();
        }
        confirmEl.hidden = true; box.hidden = false;
        copy.hidden = !!x.chips; optsEl.hidden = !x.chips;
        box.classList.toggle('is-opts', !!x.chips);
        // Antes de armar los chips: enviar ya no ocupa lugar y las filas usan todo el ancho.
        syncActions();
        setError(t.errors?.[x.i] ? FIELD_ERROR[x.kind] || t.errors[x.i] : '');
        if (entering) {
          const from = composerField.offsetHeight, wide = frameW;
          // Si el input del chat ya se encendió al elegir el cambio, este llega encendido.
          const wasLit = composerField.classList.contains('is-lit');
          home.classList.add('is-field-entry');
          unlightField(composerField);
          if (wasLit) box.classList.add('is-lit');
          if (x.chips) showOpts(x, true);
          if (from && !calm()) {
            box.animate([{height: `${from}px`, width: `${wide}px`, maxWidth: 'none'}, {height: `${box.offsetHeight}px`, width: `${box.offsetWidth}px`, maxWidth: 'none'}], {duration: 460, easing: 'cubic-bezier(.32, .72, 0, 1)'});
            growFrame(460); frameIn(el);
          }
        } else if (x.chips) showOpts(x, true);
        if (typed && !calm()) copy.animate([{opacity: 0, transform: 'translateY(12px)'}, {opacity: 1, transform: 'none'}], {duration: 320, delay: entering ? 60 : 0, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'});
        if (x.chips && typing && !routeMobile.matches) (optsEl.querySelector('[aria-pressed="true"]') || optsEl.querySelector('button')).focus({preventScroll: true});
        if (!entering && !calm()) {
          // Desde los términos, el botón blanco vuelve a ser el input.
          const start = fromH || (fromCta ? ctaH : 0);
          if (start && (fromCta || Math.abs(box.offsetHeight - start) > 1 || Math.abs(box.offsetWidth - fromW) > 1)) growDock(box, start, 420, fromCta ? [{backgroundColor: '#fefefe'}, {backgroundColor: '#0c0c0d'}] : undefined, fromCta ? ctaW : fromW);
          growFrame(420);
        }
        // Mientras pide un dato (también en los chips), la caja se ve con el focus: es el input activo.
        lightField(box);
        settle();
      };
      refreshSteps();
      if (leaving) joinOpts().then(enter); else enter();
      followArtifact(1400);
    };
    const advance = () => {
      const from = me.x;
      if (from.city) dropPinnedAddress();
      updateComposerLabel(); syncFieldDock();
      if (alive() && me.x === from) refreshSteps();
    };
    // La ciudad queda encendida un momento antes de pasar al dato que sigue.
    const choose = value => {
      me.picking = setTimeout(() => {
        me.picking = 0;
        if (!alive() || S.tr?.vals !== me.vals) return;
        saveField(me.x, value);
        advance();
      }, calm() ? 0 : PICKED_MS);
    };
    const pick = option => {
      if (S.busy || me.picking) return;
      lightCity(option);
      field.value = option.dataset.value;
      choose(option.dataset.value);
    };

    el.addEventListener('submit', event => {
      event.preventDefault(); event.stopPropagation();
      if (S.busy || !me.x) return;
      if (me.x.confirm) return submitChange();
      if (me.x.chips) return;
      const text = field.value;
      if (/^cancelar(\s+cambio)?$/i.test(text.trim())) return cancelChangeForm();
      if (me.x.city) {
        if (menu.hidden && text.trim()) openMenu(text);
        const options = list.querySelectorAll('[data-value]'), option = text.trim() ? options[active] || options[0] : null;
        return option ? pick(option) : me.fail(text.trim() ? 'No encontramos esa ciudad. Revisa cómo está escrita.' : 'Elige la ciudad para continuar.');
      }
      // Varios datos pegados en un solo mensaje se reparten en sus campos.
      const parts = text.split(/[,;]+/).map(part => part.trim()).filter(Boolean);
      if (['name', 'email'].includes(me.x.kind) && parts.length > 1 && parts.some(part => ![null, me.x.kind].includes(detectKind(part)))) { fillFromText(text); return advance(); }
      const error = saveField(me.x, text);
      if (error) return me.fail(error);
      advance();
    });
    skip.addEventListener('mousedown', event => event.preventDefault());
    skip.addEventListener('click', () => {
      if (S.busy || me.picking) return;
      saveField(me.x, '');
      advance();
    });
    // Tocar enviar o una opción no le quita el foco al campo: el teclado no parpadea.
    send.addEventListener('mousedown', event => event.preventDefault());
    menu.addEventListener('mousedown', event => event.preventDefault());
    list.addEventListener('scroll', syncThumb, {passive: true});
    list.addEventListener('click', event => { const option = event.target.closest('[data-value]'); if (option) pick(option); });
    box.addEventListener('click', event => {
      if (event.target.closest('button') || copy.hidden) return;
      field.focus({preventScroll: true});
      if (me.x?.city && (menu.hidden || closing)) field.select();
    });
    field.addEventListener('input', event => {
      setError();
      if (me.x.city) { if (field.value.trim()) openMenu(field.value); else closeMenu(); } else if (!event.isComposing) formatField(field, me.x.kind);
      syncActions();
    });
    field.addEventListener('keydown', event => {
      if (!me.x.city || event.isComposing) return;
      if (event.key === 'Escape') { event.preventDefault(); field.value = fieldValue(me.x.i); closeMenu(); return; }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      if (menu.hidden || closing) return;
      setActive(event.key === 'ArrowDown' ? active + 1 : Math.max(0, active - 1));
    });
    // Tocar fuera cierra la lista y conserva el valor guardado.
    me.outside = event => {
      if (el.contains(event.target) || !me.x?.city || menu.hidden || me.picking) return;
      field.value = fieldValue(me.x.i); closeMenu();
    };
    document.addEventListener('pointerdown', me.outside, true);
    addClose(el, () => cancelChangeForm());
    document.querySelector('.interaction').append(el);
  }
  // Formato mientras se escribe, sin mover el cursor de su lugar.
  function formatField(field, kind) {
    if (!['phone', 'doc', 'passport', 'money'].includes(kind)) return;
    const raw = field.value, junk = kind === 'passport' ? /[^a-z0-9]/gi : /\D/g;
    let clean = raw.replace(junk, '');
    if (kind === 'phone') clean = (clean.length > 10 ? clean.replace(/^57(?=3)/, '') : clean).slice(0, 10);
    if (kind === 'doc') clean = clean.slice(0, 11);
    if (kind === 'passport') clean = clean.toUpperCase().slice(0, 15);
    const text = kind === 'phone' ? [clean.slice(0, 3), clean.slice(3, 6), clean.slice(6)].filter(Boolean).join(' ')
      : kind === 'money' ? (clean ? fmt(Number(clean.slice(0, 9))) : '') : clean;
    if (text === raw) return;
    let after = raw.slice(field.selectionStart).replace(junk, '').length, at = text.length;
    while (after && at > 0) { at--; if (/[a-z0-9]/i.test(text[at])) after--; }
    field.value = text;
    field.setSelectionRange(at, at);
  }
  // Al enviar o cancelar el cambio vuelve el input del chat.
  function unmountFieldDock(animate = true) {
    if (!fieldDock) return;
    const {el, outside, picking} = fieldDock, width = el.offsetWidth;
    clearTimeout(picking);
    document.removeEventListener('pointerdown', outside, true);
    fieldDock = null;
    home.classList.remove('is-field-entry');
    if (!animate || calm() || !home.classList.contains('is-chat')) el.remove();
    else {
      el.inert = true; el.classList.add('is-leaving');
      el.animate([{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'translateY(24px)'}], {duration: 260, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards'}).onfinish = () => el.remove();
      // Nunca se ven dos inputs: el del chat entra cuando este ya salió.
      rise([form], 260);
      resizeComposer(true, 260, width);
    }
    if (animate && !routeMobile.matches && !input.disabled) input.focus({preventScroll: true});
  }
  // ¿El mensaje elige un cambio que empezará a pedir datos? El teclado sigue abierto para el primero.
  function keepsChangeKeyboard(text) {
    const t = S.tr, id = routeMobile.matches && t?.picking && !t.form && t.auth === 'ok' ? findCambio(text) : null;
    return !!id && !!FORMS[id] && startsTyping(id) && cambiosRol().includes(id) && !agotado(id);
  }
  // El teclado sigue abierto si el valor enviado está fuera del rango o si el paso que sigue es este.
  function keepsValueKeyboard(text) {
    const value = parseValue(text);
    if (valueDock) return !value || value.v < VMIN || value.v > VMAX;
    if (!routeMobile.matches || S.step !== 2 || value || S.d.value != null || !parseItem(text)) return false;
    numericSoon = true; syncKeyboard();
    return true;
  }
  // ¿La respuesta pedirá un número de guía (no venía o está incompleto)? El teclado sigue abierto y pasa a numérico.
  function keepsGuideKeyboard(text) {
    const t = S.tr, {guias, g} = guideNumbers(text);
    if (!routeMobile.matches || valueDock || S.step === 3 || t?.form || t?.auth === 'role' || t?.auth === 'otp') return false;
    if (g.length === 13 || guias.length > 1 || (t?.picking && findCambio(text)) || (t?.guia && /modific|cambi/i.test(text))) return false;
    if (!g && /\bmis\s+(env[ií]os|gu[ií]as|paquetes)\b/i.test(text)) return false;
    if (!trackingIntent(text) && !g) return false;
    if (!trackingIntent(text) && !t?.await && !/^[\s#\d.-]+$/.test(text)) return false;
    numericSoon = true; syncKeyboard();
    return true;
  }
  // Tras «remitente» o «destinatario» viene el código: el teclado numérico queda abierto para digitarlo.
  function keepsOtpKeyboard(text) {
    if (!routeMobile.matches || S.tr?.auth !== 'role' || !/remit|destinat/i.test(text)) return false;
    numericSoon = true; syncKeyboard();
    return true;
  }
  window.AntoniaKeepKeyboard = text => keepsOtpKeyboard(text) || willAskRoute(text) || keepsValueKeyboard(text) || keepsChangeKeyboard(text) || keepsGuideKeyboard(text);
  // Editar mientras se digita solo: primero se completa la cifra.
  input.addEventListener('beforeinput', finishValueWriting);
  // La cifra que escribe la persona toma el mismo formato ($420.158) y conserva el cursor.
  form.addEventListener('input', event => {
    if (event.target !== input || !valueDock || valueWriting || event.isComposing) return;
    const raw = input.value;
    if (!/^[\s$.\d]*$/.test(raw)) return;
    const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, ''), text = digits ? fmt(Number(digits.slice(0, 12))) : '';
    if (text === raw) return;
    let after = raw.slice(input.selectionStart).replace(/\D/g, '').length, at = text.length;
    while (after && at > 0) { at--; if (/\d/.test(text[at])) after--; }
    input.value = text;
    input.setSelectionRange(at, at);
  }, true);
  // Varias guías: el teclado numérico no trae coma, así que cada 13 dígitos se separa sola la siguiente.
  form.addEventListener('input', event => {
    if (event.target !== input || !guideEntry() || valueDock || event.isComposing) return;
    const raw = input.value;
    if (!/^[\d\s,]*\d{14}[\d\s,]*$/.test(raw)) return;
    const text = raw.split(/[\s,]+/).filter(Boolean).flatMap(group => group.match(/\d{1,13}/g)).join(', ');
    let after = raw.slice(input.selectionStart).replace(/\D/g, '').length, at = text.length;
    while (after && at > 0) { at--; if (/\d/.test(text[at])) after--; }
    input.value = text;
    input.setSelectionRange(at, at);
  }, true);
  function positionCityPopup() {
    if (cityLayer.hidden || matchMedia('(max-width: 600px)').matches) { cityPopup.style.removeProperty('left'); cityPopup.style.removeProperty('top'); cityPopup.style.removeProperty('bottom'); cityPopup.style.removeProperty('width'); cityPopup.style.removeProperty('max-height'); return; }
    cityPopup.style.removeProperty('max-height');
    const card = cityTrigger?.closest('.af-route-card');
    if (card) {
      const rect = card.getBoundingClientRect();
      const width = Math.min(rect.width, innerWidth - 32);
      const spaceBelow = innerHeight - rect.bottom - 16;
      cityPopup.style.width = `${width}px`;
      cityPopup.style.left = `${Math.max(16, rect.left)}px`;
      if (spaceBelow >= 160) {
        cityPopup.style.top = `${rect.bottom + 10}px`;
        cityPopup.style.bottom = 'auto';
        // Cinco ciudades de 48 px, sin tapar el input.
        cityPopup.style.maxHeight = `${Math.max(160, Math.min(289, Math.round(form.getBoundingClientRect().top - rect.bottom - 16)))}px`;
      } else {
        cityPopup.style.top = 'auto';
        cityPopup.style.bottom = `${Math.max(16, innerHeight - rect.top + 10)}px`;
      }
      return;
    }
    const rect = form.getBoundingClientRect(), width = Math.min(rect.width, innerWidth - 32);
    cityPopup.style.width = `${width}px`; cityPopup.style.left = `${Math.max(16, rect.left)}px`;
    cityPopup.style.top = 'auto';
    cityPopup.style.bottom = `${Math.max(16, innerHeight - rect.top + 16)}px`;
  }
  function closeCityPicker(restoreFocus = false) {
    cityLayer.hidden = true;
    if (typeof updateComposerLabel === 'function') updateComposerLabel();
    cityTrigger?.setAttribute('aria-expanded', 'false');
    if (restoreFocus && cityTrigger?.isConnected) cityTrigger.focus({preventScroll: true});
    cityTrigger = null;
  }
  let cityPicking = 0;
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
      const choose = () => {
        if (!cityTrigger) return closeCityPicker();
        const card = cityTrigger.closest('.af-progress'), key = cityTrigger.dataset.routeCity;
        const editingEarlier = S.step > 1;
        const targetRoute = editingEarlier ? {...(S.d.route || routeDraft)} : routeDraft;
        targetRoute[key] = selectedCity;
        if (!editingEarlier) routeDraft[key] = selectedCity;
        updateComposerLabel();
        const value = cityTrigger.querySelector('.af-route-value'); value.textContent = selectedCity; value.classList.remove('af-placeholder');
        const headRoute = card?.querySelector('.af-qcard-head strong');
        if (headRoute) headRoute.textContent = targetRoute.o && targetRoute.d ? `${targetRoute.o} → ${targetRoute.d}` : targetRoute.o ? `${targetRoute.o} → Destino` : `Origen → ${targetRoute.d}`;
        closeCityPicker(true);
        if (input.value && !matchMedia('(max-width: 600px)').matches) { input.value = ''; input.dispatchEvent(new Event('input', {bubbles: true})); }
        if (editingEarlier) {
          S.d.route = targetRoute;
          routeDraft = {...targetRoute};
          recalculateQuoteFromEdit();
        } else if (routeDraft.o && routeDraft.d) {
          const route = {...routeDraft};
          userBubble(`Envío ${route.o} → ${route.d}`); completeRoute(route, card);
        } else {
          paintVivo();
          // Falta una ciudad: su lista se abre sola y el accent viaja hasta ese campo.
          const next = !document.querySelector('#message-field.is-dictating') && card?.querySelector(`[data-route-city="${key === 'o' ? 'd' : 'o'}"]`);
          if (next) { openCityPicker(next); passAccent(next.closest('.af-route-fields'), key, next.dataset.routeCity, cityPopup); }
        }
      };
      option.addEventListener('click', () => {
        if (cityPicking) return;
        lightCity(option);
        cityPicking = setTimeout(() => { cityPicking = 0; choose(); }, calm() ? 0 : PICKED_MS);
      });
      cityList.append(option);
    });
    requestAnimationFrame(syncCityScroll);
    if (!matches.length) { const empty = document.createElement('p'); empty.className = 'af-city-empty'; empty.textContent = 'No encontramos esa ciudad.'; cityList.append(empty); }
  }
  function openCityPicker(trigger) {
    if (S.busy) return;
    if (S.step !== 1 && trigger.closest('.af-quote-card')?.classList.contains('is-collapsed')) return;
    if (composerLabel) composerLabel.textContent = `Busca la ciudad de ${trigger.dataset.routeCity === 'o' ? 'origen' : 'destino'}`;
    if (cityTrigger === trigger && !cityLayer.hidden) return closeCityPicker(true);
    const before = cityTrigger;
    closeCityPicker(); cityTrigger = trigger; cityTrigger.setAttribute('aria-expanded', 'true');
    const row = trigger.closest('.af-route-fields');
    if (row && before && row.contains(before)) passAccent(row, before.dataset.routeCity, trigger.dataset.routeCity, cityPopup);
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

  /* ======== Pasos resueltos ========
     Cada componente ya respondido (ciudades, tipo de envío, valor, servicio, tipo de usuario y cambio) queda en el chat como un
     resumen cerrado con su respuesta. Al abrirlo vuelve a ser interactivo: elegir otra cosa cambia la decisión, recalcula lo que
     depende de ella y lo cierra de nuevo. Los de una cotización o verificación anterior quedan solo como registro. */
  const STEP_NAMES = {route: 'Origen y destino', parcel: 'Tipo de envío', value: 'Valor declarado', role: 'Tipo de usuario', opts: 'Cambio'};
  let stepCount = 0;
  const allSteps = () => [...conv.querySelectorAll('.af-step')];
  const optName = id => id === 'info' ? 'Información del envío' : CAMBIOS[id];
  function stepValue(el) {
    const d = S.d;
    switch (el.dataset.step) {
      case 'route': return d.route ? `${d.route.o} → ${d.route.d}` : '';
      case 'parcel': return d.item ? itemText(d.item) : '';
      case 'value': return d.value != null ? fmt(d.value) : '';
      case 'role': return S.tr?.role === 'remitente' ? 'Remitente' : 'Destinatario';
      default: return optName(el.dataset.chosen) || '';
    }
  }
  // ¿La decisión todavía se puede cambiar?
  function stepLive(el) {
    const kind = el.dataset.step, t = S.tr;
    if (kind === 'role' || kind === 'opts') {
      if (!t || t.guia !== el.dataset.guia || !['otp', 'ok'].includes(t.auth)) return false;
      if (kind === 'opts' && t.auth !== 'ok') return false;
      return [...conv.querySelectorAll(`[data-track-card="${kind}"]`)].at(-1)?.closest('.af-step') === el;
    }
    return VIVO.tipo === 'cotizacion' && S.step > 0 && !t?.guia && Number(el.dataset.serial) === quoteSerial;
  }
  function syncSteps() {
    allSteps().forEach(el => {
      const live = stepLive(el), head = el.querySelector('.af-step-head'), value = el.querySelector('.af-step-value');
      el.classList.toggle('is-past', !live);
      head.disabled = !live;
      if (!live) { if (el.classList.contains('is-open')) setStep(el, false); return; }
      const text = stepValue(el);
      if (!text || value.textContent === text) return;
      const changed = !!value.textContent;
      value.textContent = text;
      if (changed && !calm()) value.animate([{opacity: 0, transform: 'translateY(8px)'}, {opacity: 1, transform: 'none'}], {duration: 320, easing: 'cubic-bezier(.33, 1, .68, 1)'});
    });
  }
  // node: lo que se reemplaza en el chat; content: lo que se vuelve a ver al abrir el resumen.
  function foldStep(kind, node, content = node) {
    if (!node?.isConnected || node.nodeType === 1 && node.closest('.af-step')) return;
    const el = document.createElement('section'), id = `af-step-${++stepCount}`, from = node.offsetHeight || 0;
    el.className = 'af-step';
    Object.assign(el.dataset, {step: kind, serial: quoteSerial, guia: S.tr?.guia || ''});
    el.innerHTML = `<button type="button" class="af-step-head" data-step-toggle aria-expanded="false" aria-controls="${id}"><span class="af-step-name">${STEP_NAMES[kind]}</span><strong class="af-step-value"></strong><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="af-step-body" id="${id}" inert><div class="af-step-in"></div></div>`;
    node.replaceWith(el);
    el.querySelector('.af-step-in').append(content);
    if (content.stepMenu) el.append(content.stepMenu);
    if (calm()) return el;
    if (!from) { rise([el]); return el; }
    // La tarjeta se recoge hasta su resumen; el chat la acompaña y conserva la distancia al input.
    el.animate([{height: `${from}px`}, {height: `${el.offsetHeight}px`}], {duration: 460, easing: 'cubic-bezier(.32, .72, 0, 1)'});
    el.querySelector('.af-step-head').animate([{opacity: 0, transform: 'translateY(8px)'}, {opacity: 1, transform: 'none'}], {duration: 320, delay: 80, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'});
    return el;
  }
  // Los pasos del cotizador que ya tienen respuesta se cierran cuando llega el siguiente mensaje.
  function foldAnswered() {
    conv.querySelectorAll('.af-turn .af-quote-card[data-quote-step]').forEach(card => {
      const step = Number(card.dataset.quoteStep);
      if (step === 1 && S.d.route) foldStep('route', card, routeEditor());
      if (step === 2 && S.d.item) foldStep('parcel', card, parcelEditor());
    });
  }
  function setStep(el, open) {
    if (open) allSteps().forEach(other => { if (other !== el && other.classList.contains('is-open')) setStep(other, false); });
    el.classList.toggle('is-open', open);
    el.querySelector('.af-step-head').setAttribute('aria-expanded', String(open));
    el.querySelector('.af-step-body').inert = !open;
    fitQuote();
    if (artifactHeld) followArtifact(560);
    if (!open) { el.querySelector('.af-step-in').firstElementChild?.stepReset?.(); return; }
    el.querySelectorAll('.af-step-in :is(button, input)').forEach(node => { node.disabled = !!node.dataset.opt && node.dataset.opt !== 'info' && agotado(node.dataset.opt); });
    const press = (attr, on) => el.querySelectorAll(`[data-${attr}]`).forEach(node => node.setAttribute('aria-pressed', String(on(node.getAttribute(`data-${attr}`)))));
    press('parcel-size', id => PARCEL_SIZES.find(size => size.id === id)?.label === S.d.item?.name);
    press('role', role => role === S.tr?.role);
    press('opt', id => id === el.dataset.chosen);
    // El carrusel se abre con el cambio elegido a la vista.
    const row = el.querySelector('.af-chg-row'), chosen = row?.querySelector('[aria-pressed="true"]');
    if (chosen) row.scrollTo({left: chosen.offsetLeft - row.firstElementChild.offsetLeft, behavior: 'instant'});
    el.querySelector('.af-step-in').firstElementChild?.stepReset?.();
    wait(calm() ? 0 : 480).then(() => { if (el.classList.contains('is-open')) showStep(el); });
  }
  // El paso abierto queda a la vista entre el header y el input, aunque esté más arriba en la conversación.
  function showStep(el) {
    if (el.querySelector('.af-step-in').firstElementChild?.stepPlace?.()) return;
    const top = (siteHeader ? siteHeader.getBoundingClientRect().bottom : 0) + 16, bottom = composerTopY() - ARTIFACT_GAP, rect = el.getBoundingClientRect();
    const move = rect.top < top || rect.height > bottom - top ? rect.top - top : rect.bottom > bottom ? rect.bottom - bottom : 0;
    if (Math.abs(move) < 2) return;
    artifactHeld = false; followEnd = 0;
    markProgramScroll(800);
    conv.scrollBy({top: move, behavior: calm() ? 'instant' : 'smooth'});
  }
  // La nueva respuesta se ve encendida un momento; luego el paso se cierra y el chat baja a lo que cambió.
  function commitStep(el) {
    el.querySelector('.af-step-body').inert = true;
    recalculateQuoteFromEdit();
    wait(calm() ? 0 : PICKED_MS).then(() => { setStep(el, false); followArtifact(1200, true); });
  }
  function stepClick(event, el) {
    const target = event.target;
    if (target.closest('[data-step-toggle]')) { if (!S.busy) setStep(el, !el.classList.contains('is-open')); return; }
    if (S.busy || !stepLive(el)) return;
    const choice = target.closest('[data-parcel-size], [data-role], [data-opt]');
    if (!choice || choice.disabled) return;
    const same = choice.getAttribute('aria-pressed') === 'true';
    choice.parentElement.querySelectorAll('[aria-pressed]').forEach(node => node.setAttribute('aria-pressed', String(node === choice)));
    if (choice.dataset.parcelSize) {
      const size = PARCEL_SIZES.find(entry => entry.id === choice.dataset.parcelSize);
      S.d.item = parcelItem(size);
      return commitStep(el);
    }
    // Lo mismo que ya estaba elegido: solo se cierra. El cambio se puede volver a empezar si no está en curso.
    if (same && (choice.dataset.role || S.tr.form === choice.dataset.opt)) return setStep(el, false);
    setStep(el, false);
    if (choice.dataset.role) switchRole(choice.dataset.role); else switchOpt(choice.dataset.opt);
  }
  // Suelta el cambio en curso: su artifact se quita porque el nuevo lo reemplaza.
  function dropChange() {
    const t = S.tr;
    if (!t.form) return;
    discardIsland();
    quoteIslandOpen = false;
    t.form = null; t.vals = null; t.skip = null; t.errors = null;
    unmountFieldDock();
  }
  // Otro tipo de usuario es otra persona: se vuelve a verificar con el código antes de mostrar sus cambios.
  function switchRole(role) {
    const t = S.tr;
    dropChange(); unmountOtpDock();
    // El seguimiento ya quedó más arriba en el chat: no se vuelve a abrir debajo de los pasos nuevos.
    t.quiet = floatIsland.element.hidden || !floatIsland.element.isConnected;
    t.picking = false; t.auth = 'role';
    if (routeMobile.matches) { numericSoon = true; syncKeyboard(); input.focus({preventScroll: true}); }
    userBubble(role === 'remitente' ? 'Remitente' : 'Destinatario');
    otpStep(role);
  }
  function switchOpt(id) { dropChange(); S.tr.picking = true; chooseOpt(id); }

  // Ciudades del resumen: los mismos dos campos y la misma lista del input. Sale al digitar, por fuera y encima de la tarjeta, sin cambiar su alto.
  function routeEditor() {
    const el = document.createElement('div'), n = ++stepCount;
    const field = (key, label) => `<label class="af-route-field af-route-choice"><input class="af-route-value" type="text" role="combobox" placeholder="Ciudad ${label}" aria-label="Ciudad de ${label.toLowerCase()}" aria-expanded="false" aria-controls="af-step-cities-${n}" aria-autocomplete="list" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" data-step-city="${key}"><img src="assets/chevron-down.svg" width="16" height="16" alt=""></label>`;
    el.className = 'af-card af-quote-card af-route-card'; el.dataset.quoteStep = '1';
    el.innerHTML = `<div class="af-qcard-body"><div class="af-route-fields">${field('o', 'Origen')}${routeSep}${field('d', 'Destino')}</div></div>`;
    const menu = document.createElement('div'), inputs = [...el.querySelectorAll('[data-step-city]')];
    menu.className = 'af-route-menu'; menu.hidden = true;
    menu.innerHTML = `<div class="af-city-list" id="af-step-cities-${n}" role="listbox" aria-label="Ciudades"></div><div class="af-city-scroll" aria-hidden="true"><div class="af-city-thumb"></div></div>`;
    el.stepMenu = menu;
    const list = menu.querySelector('.af-city-list'), track = menu.querySelector('.af-city-scroll'), thumb = menu.querySelector('.af-city-thumb');
    let key = null, active = -1, picking = false, closing = null, room = 0;
    const syncThumb = () => {
      const range = list.scrollHeight - list.clientHeight;
      track.hidden = range <= 0;
      thumb.style.transform = `translateY(${range > 0 ? list.scrollTop / range * Math.max(0, track.clientHeight - thumb.offsetHeight) : 0}px)`;
    };
    // El chat baja lo necesario para que la lista quepa entre el header y la tarjeta. Al inicio de la conversación no hay más
    // hacia dónde bajar: ahí la tarjeta se separa del mensaje lo que falte.
    el.stepPlace = () => {
      const step = el.closest('.af-step');
      if (menu.hidden || closing || !step) return false;
      const top = (siteHeader ? siteHeader.getBoundingClientRect().bottom : 0) + 16, bottom = composerTopY() - ARTIFACT_GAP, rect = step.getBoundingClientRect();
      const lowest = bottom - rect.height, wanted = Math.min(lowest, Math.max(rect.top, top + 284));
      const shift = Math.min(wanted - rect.top, conv.scrollTop), missing = Math.max(0, Math.round(wanted - rect.top - shift));
      if (missing > 1) { room += missing; step.style.marginTop = `${room}px`; artifactHeld = false; followEnd = 0; }
      menu.style.maxHeight = `${Math.max(126, Math.min(274, Math.round(wanted - top - 10)))}px`;
      syncThumb();
      if (Math.abs(shift) < 2) return true;
      artifactHeld = false; followEnd = 0;
      markProgramScroll(800);
      conv.scrollBy({top: -shift, behavior: calm() ? 'instant' : 'smooth'});
      return true;
    };
    const show = open => {
      const step = el.closest('.af-step');
      inputs.forEach(node => node.setAttribute('aria-expanded', String(open && node.dataset.stepCity === key)));
      if (open) {
        const entering = menu.hidden || closing;
        closing?.cancel(); closing = null;
        menu.hidden = false; step?.classList.add('is-listing');
        if (!entering) return syncThumb();
        el.stepPlace();
        if (!calm()) unrollCities(menu, list);
        return;
      }
      if (menu.hidden || closing) return;
      room = 0; if (step) step.style.marginTop = '';
      const done = () => { menu.hidden = true; step?.classList.remove('is-listing'); };
      if (calm()) return done();
      const own = closing = rollCities(menu);
      own.onfinish = () => { if (closing !== own) return; done(); closing = null; own.cancel(); };
    };
    const reset = () => { inputs.forEach(node => { node.value = S.d.route?.[node.dataset.stepCity] || ''; }); show(false); };
    const setActive = at => {
      const options = [...list.querySelectorAll('button')];
      active = options.length ? Math.max(-1, Math.min(options.length - 1, at)) : -1;
      options.forEach((option, i) => option.classList.toggle('is-active', i === active));
      options[active]?.scrollIntoView({block: 'nearest'});
    };
    const render = text => {
      const options = searchCities(text).slice(0, 40).map(city => {
        const option = document.createElement('button');
        option.type = 'button'; option.className = 'af-city-option'; option.tabIndex = -1; option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(S.d.route?.[key] === cityValue(city))); option.textContent = cityLabel(city); option.dataset.city = cityValue(city);
        return option;
      });
      if (!options.length) { const empty = document.createElement('p'); empty.className = 'af-city-empty'; empty.textContent = 'No encontramos esa ciudad.'; options.push(empty); }
      list.replaceChildren(...options); list.scrollTop = 0; setActive(-1);
    };
    const pick = option => {
      const step = el.closest('.af-step');
      if (!key || picking || S.busy || !stepLive(step)) return;
      picking = true;
      lightCity(option);
      S.d.route = {...S.d.route, [key]: option.dataset.city};
      routeDraft = {...S.d.route};
      inputs.find(node => node.dataset.stepCity === key).value = option.dataset.city;
      commitStep(step);
      wait(calm() ? 0 : PICKED_MS).then(() => { picking = false; show(false); document.activeElement?.blur?.(); });
    };
    el.addEventListener('focusin', event => {
      const next = event.target.dataset.stepCity;
      if (!next) return;
      if (key && key !== next && el.querySelector('.is-open')) passAccent(el.querySelector('.af-route-fields'), key, next);
      key = next;
      inputs.forEach(node => { node.parentElement.classList.toggle('is-open', node === event.target); if (node !== event.target) node.value = S.d.route?.[node.dataset.stepCity] || ''; });
      event.target.select(); show(false);
    });
    el.addEventListener('focusout', () => setTimeout(() => {
      if (el.contains(document.activeElement) || !document.hasFocus() || picking) return;
      inputs.forEach(node => node.parentElement.classList.remove('is-open'));
      key = null; reset();
    }, 0));
    el.addEventListener('input', event => { const text = event.target.value.trim(); if (text) render(text); show(!!text); });
    el.addEventListener('keydown', event => {
      const open = !menu.hidden && !closing;
      if (event.key === 'Escape') { event.stopPropagation(); event.target.blur(); return; }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); if (open) setActive(event.key === 'ArrowDown' ? active + 1 : Math.max(0, active - 1)); return; }
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      const options = open ? list.querySelectorAll('button') : [], option = options[active] || options[0];
      if (option) pick(option);
    });
    menu.addEventListener('mousedown', event => event.preventDefault());
    list.addEventListener('scroll', syncThumb, {passive: true});
    list.addEventListener('click', event => { const option = event.target.closest('button'); if (option) pick(option); });
    el.stepReset = reset;
    return el;
  }
  // Valor declarado del resumen: el mismo input de los datos, con su formato y su rango.
  function valueEditor() {
    const el = document.createElement('form'), n = ++stepCount;
    el.className = 'af-step-value-form'; el.noValidate = true;
    el.innerHTML = `<label class="af-field-box"><input type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" aria-label="Valor declarado" aria-describedby="af-step-error-${n}"><button type="submit" class="af-field-send" aria-label="Guardar valor declarado"><img src="assets/send.svg" width="16" height="16" alt=""></button></label><p class="af-field-error" id="af-step-error-${n}" role="alert" hidden></p>`;
    const box = el.querySelector('.af-field-box'), field = el.querySelector('input'), error = el.querySelector('.af-field-error');
    const fail = text => {
      box.classList.toggle('is-error', !!text); error.hidden = !text;
      const icon = document.querySelector('#message-error img')?.cloneNode(), span = document.createElement('span');
      span.textContent = text;
      error.replaceChildren(...(text ? [icon, span].filter(Boolean) : []));
    };
    el.stepReset = () => { field.value = S.d.value != null ? fmt(S.d.value) : ''; fail(''); };
    field.addEventListener('focus', () => field.select());
    field.addEventListener('input', event => { fail(''); if (!event.isComposing) formatField(field, 'money'); });
    el.addEventListener('submit', event => {
      event.preventDefault(); event.stopPropagation();
      const step = el.closest('.af-step'), value = Number(field.value.replace(/\D/g, ''));
      if (S.busy || !stepLive(step)) return;
      if (value < VMIN || value > VMAX) { fail(`El valor debe estar entre ${fmt(VMIN)} y ${fmt(VMAX)}.`); field.focus({preventScroll: true}); return; }
      S.d.value = value; field.blur();
      commitStep(step);
    });
    return el;
  }
  // Al escribir en un paso abierto, el teclado del celular no debe taparlo ni llevar el chat al final.
  conv.addEventListener('focusin', event => {
    const step = event.target.matches('input') && event.target.closest('.af-step');
    if (!step) return;
    artifactHeld = false; followEnd = 0;
    if (routeMobile.matches) keyboardSettled(() => step.contains(document.activeElement)).then(ok => { if (ok) showStep(step); });
  });
  function recalculateQuoteFromEdit() {
    if (S.quote) S.quote.p = price(S.quote.svc, S.d);
    const routeLabel = S.d.route ? `${S.d.route.o} → ${S.d.route.d}` : 'Origen → Destino';
    conv.querySelectorAll('.af-quote-card:not([data-track-card]) .af-qcard-head strong').forEach(el => { el.textContent = routeLabel; });
    conv.querySelectorAll('[data-svc]').forEach(btn => {
      if (btn.closest('.af-step.is-past')) return;
      const pEl = btn.querySelector('.af-service-row-price');
      if (pEl) pEl.textContent = fmt(price(SERVICES[Number(btn.dataset.svc)], S.d).total);
    });
    conv.querySelectorAll('[data-svc-card]').forEach(btn => {
      const pEl = btn.querySelector('.af-svc-card-price');
      if (pEl) pEl.textContent = fmt(price(SERVICES[Number(btn.dataset.svcCard)], S.d).total);
    });
    paintVivo();
  }
  function updateComposerLabel() {
    if (!composerLabel) return;
    const t = S.tr;
    const base = matchMedia('(max-width: 760px)').matches ? '¿En qué te ayudamos?' : 'Cuéntame qué necesitas';
    let prompt = base;
    if (t?.form) {
      const fields = textFields(t.form);
      const invalid = fields.find(({i}) => t.errors?.[i]);
      const missing = fields.find(({i, opt}) => !opt && !String(t.vals?.[i] || '').trim());
      prompt = invalid ? `Corrige ${low(invalid.f[1])}` : missing ? `Escribe ${low(missing.f[1])}` : (t.vals?.tyc ? 'Revisa y confirma el cambio' : 'Acepta los términos en el artifact');
    } else if (t?.auth === 'role') prompt = '¿Eres remitente o destinatario?';
    // El OTP se ingresa exclusivamente en las casillas del componente dentro del chat.
    else if (t?.auth === 'otp') prompt = base;
    else if (t?.picking) prompt = '¿Qué cambio quieres realizar?';
    else if (S.addingGuides) prompt = 'Ingresa tu número de guía(s) adicionales a consultar';
    else if (t?.await) prompt = 'Escribe el número de guía';
    else if (S.step === 1) prompt = routeDraft.o ? 'Elige o escribe la ciudad de destino' : 'Escribe origen y destino';
    else if (S.step === 2) prompt = '¿Qué vas a enviar? Indica peso y medidas';
    else if (S.step === 3) prompt = 'Escribe el valor declarado';
    if (composerLabel.textContent !== prompt) {
      composerLabel.textContent = prompt;
      // El input avisa que ahora pide otra cosa: el texto nuevo entra subiendo, como en los datos de los cambios.
      if (home.classList.contains('is-chat') && !input.value && !calm()) composerLabel.animate([{opacity: 0, transform: 'translateY(10px)'}, {opacity: 1, transform: 'none'}], {duration: 320, easing: 'cubic-bezier(.33, 1, .68, 1)'});
    }
    input?.setAttribute('aria-label', prompt);
    syncKeyboard();
  }
  let programScrollUntil = 0;
  function markProgramScroll(ms = 1200) {
    programScrollUntil = Math.max(programScrollUntil, performance.now() + ms);
  }
  function reveal() { conv.hidden = false; home.classList.add('is-chat'); }
  // Burbuja de usuario con el mismo marcado del home (para acciones con botones).
  function userBubble(text) {
    closePanel();
    const message = document.createElement('article');
    message.className = 'message-user';
    const p = document.createElement('p'); p.textContent = text;
    message.append(p); conv.append(message); reveal();
    followArtifact(900, true);
  }
  let spinEl = null;
  function spin(text = 'Revisando tu solicitud') {
    S.busy = true;
    spinEl?.remove();
    spinEl = document.createElement('div');
    spinEl.className = 'af-spin';
    spinEl.innerHTML = `<img src="${A}spinner-sm.svg" width="16" height="16" alt=""><span>${esc(text)}</span>`;
    conv.append(spinEl); reveal();
    followArtifact(900, true);
  }
  // Las tarjetas interactivas de turnos anteriores quedan como registro.
  function freeze() {
    const off = node => { if (!node.closest('.af-step')) node.disabled = true; };
    conv.querySelectorAll('.af-turn :is([data-svc], [data-opt], [data-route-city], [data-parcel-size], [data-declared-input], [data-value-range], [data-value-submit])').forEach(off);
    conv.querySelectorAll('.af-turn .af-frm :is(input, select, textarea, button)').forEach(off);
  }
  function agentMessage(html) {
    settleKeyboard(); updateComposerLabel();
    spinEl?.remove(); spinEl = null;
    const block = document.createElement('div');
    block.className = 'af-turn';
    block.innerHTML = itemHTML({t: 'agent', html});
    markProgramScroll(1200);
    conv.append(block); reveal();
    S.busy = false;
    syncFieldDock();
    requestAnimationFrame(() => {
      syncChatSpacing();
      followArtifact(1400, true);
    });
    speak(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  }
  // El seguimiento debe verse completo debajo de la acción del usuario: si no cabe, el panel de pestañas se acorta.
  const inputTopY = () => (roleDock?.el.isConnected ? roleDock.el : fieldDock?.el.isConnected ? fieldDock.el : otpDock?.el.isConnected ? otpDock.el : routeDock?.el.isConnected ? routeDock.el : parcelDock?.el.isConnected ? parcelDock.el : form).getBoundingClientRect().top;
  // Con la cotización abierta sobre el input, el chat termina donde empieza ella.
  const composerTopY = () => inputTopY() - quoteHeight();
  let trackPanelH = null;
  // Lo último de la conversación (mensaje, tarjeta o artifact) siempre queda a 24 px del input, en todos los pasos. Mientras el
  // input o el contenido cambian de alto, la conversación los acompaña cuadro a cuadro; lo nuevo llega suave.
  // Si la persona se desplaza, se respeta hasta el próximo paso o hasta que vuelva al final.
  const ARTIFACT_GAP = 24;
  let following = false, artifactHeld = false, followEnd = 0, followFresh = false, easeFrom = 0, easeAt = 0, topExtra = 0;
  const artifactEl = () => { const el = floatIsland.element; return el && !el.hidden && el.isConnected && conv.contains(el) && el.offsetHeight ? el : null; };
  // Mientras un cambio pide sus datos manda su artifact; en lo demás, lo último que se ve en el chat.
  const followEl = () => (fieldDock && artifactEl()) || [...conv.children].reverse().find(el => el.offsetHeight) || null;
  // Con la lista de ciudades del cotizador abierta, la distancia se cuenta desde la lista.
  const contentLimit = () => {
    const menu = routeDock?.open && routeDock.el.isConnected ? routeDock.el.querySelector('.af-route-menu') : null;
    return composerTopY() - (menu ? 10 + menu.offsetHeight : 0);
  };
  // Se mide por posición de layout, no visual: las animaciones de entrada (transform) no cuentan.
  function artifactOffset(el) {
    // offsetTop no descuenta lo desplazado de la conversación cuando su referencia está fuera de ella (o es ella misma).
    const host = el.offsetParent, inside = host !== conv && conv.contains(host);
    const top = host.getBoundingClientRect().top + host.clientTop + el.offsetTop - (inside ? 0 : conv.scrollTop);
    return top + el.offsetHeight - (contentLimit() - ARTIFACT_GAP);
  }
  // El final del recorrido coincide con los 24 px: al desplazarse hasta abajo, la distancia es la misma.
  // Mientras el chat sale o vuelve se mueve entero: medir ahí daría distancias falsas.
  const chatMoving = () => home.classList.contains('is-chat-peeking');
  function setBottomSpace() {
    if (chatMoving()) return;
    const next = `${Math.max(ARTIFACT_GAP, Math.ceil(Math.min(conv.getBoundingClientRect().bottom, home.getBoundingClientRect().bottom) - contentLimit() + ARTIFACT_GAP))}px`;
    if (conv.style.getPropertyValue('--chat-bottom-space') !== next) conv.style.setProperty('--chat-bottom-space', next);
  }
  // Después del último mensaje queda una pantalla libre antes de salir del chat: el final es la posición de descanso, no el tope.
  const atChatEnd = () => { const el = followEl(); return !!el && !chatMoving() && Math.abs(artifactOffset(el)) <= 4; };
  // fresh: llegó contenido nuevo; se acomoda suave en vez de saltar.
  function followArtifact(ms = 1200, fresh = false) {
    if (!followEl()) return;
    if (fresh || !artifactHeld) followFresh = true;
    artifactHeld = true;
    followEnd = Math.max(followEnd, performance.now() + ms);
    if (following) return;
    following = true;
    let seen = null;
    const tick = () => {
      const el = followEl(), now = performance.now();
      if (!artifactHeld || !el || !home.classList.contains('is-chat')) { following = false; return; }
      if (chatMoving()) { followEnd = Math.max(followEnd, now + 300); requestAnimationFrame(tick); return; }
      if (el !== seen) { seen = el; artifactSize?.disconnect(); artifactSize?.observe(el); }
      setBottomSpace();
      const off = artifactOffset(el), first = conv.children.length < 2 && !topExtra && !conv.scrollTop;
      if (followFresh) { followFresh = false; easeFrom = calm() || first ? 0 : off; easeAt = now; }
      // Mientras el mapa se abre o se recoge, la distancia al input no cambia ni un cuadro.
      if (el.querySelector('.is-switching')) easeFrom = 0;
      const move = off - easeFrom * (1 - Math.min(1, (now - easeAt) / 460)) ** 3;
      if (Math.abs(move) > .5) {
        // Con poca conversación no hay nada que desplazar: el aire va arriba y el contenido baja hasta el input.
        const at = conv.scrollTop - topExtra + move;
        const extra = Math.max(0, Math.round(-at));
        if (extra !== topExtra) { topExtra = extra; conv.style.setProperty('--chat-top-extra', `${extra}px`); }
        markProgramScroll(200);
        conv.scrollTo({top: Math.max(0, at), behavior: 'instant'});
      }
      // Aunque el equipo se demore (por ejemplo, cargando el mapa), el recorrido siempre se completa y se comprueba en el cuadro
      // siguiente: el navegador puede correr el scroll por su cuenta cuando cambia el aire de arriba.
      if (now < followEnd || now - easeAt < 500 || (Math.abs(move) > .5 && now < followEnd + 4000)) requestAnimationFrame(tick); else following = false;
    };
    requestAnimationFrame(tick);
  }
  // Una tarjeta puede crecer sola (por ejemplo, al abrir el detalle del precio): también conserva la distancia.
  const artifactSize = 'ResizeObserver' in window ? new ResizeObserver(() => { if (artifactHeld && !following) followArtifact(500); }) : null;
  for (const type of ['wheel', 'touchmove']) conv.addEventListener(type, event => {
    if (event.target.closest?.('.af-map, .af-points-map, .af-dir-panel') || (type === 'wheel' && Math.abs(event.deltaX) > Math.abs(event.deltaY))) return;
    artifactHeld = false; followEnd = 0;
  }, {passive: true});
  // De vuelta al final de la conversación, la distancia se vuelve a mantener sola.
  for (const type of ['scroll', 'touchend']) conv.addEventListener(type, () => { if (!artifactHeld && atChatEnd()) artifactHeld = true; }, {passive: true});
  // Sigue tu envío ocupa el ancho del input y todo el alto libre entre el header y el input, en cualquier pantalla.
  // Sin mapa a la vista, la tarjeta mide lo que ocupan sus datos; el mapa conserva su alto para abrirse sin recargar.
  function sizeTrack(trk) {
    trk.style.setProperty('--map-h', `${trackPanelH}px`);
    trk.style.height = trk.classList.contains('is-nomap') ? 'auto' : `${trackPanelH}px`;
  }
  function fitTrackIsland() {
    const trk = floatIsland.element.hidden || !floatIsland.element.isConnected ? null : floatIsland.element.querySelector('.af-trk-map');
    if (!trk) return null;
    const headerBottom = siteHeader ? siteHeader.getBoundingClientRect().bottom : 0;
    // El panel cuelga de la caja del input: se mide ella, que no se mueve con la entrada del campo.
    if (trackDock) return fitTrackDock(trk, interaction.getBoundingClientRect().top - headerBottom);
    if (!conv.contains(trk)) return null;
    // La tarjeta ocupa todo el alto disponible: 10 px bajo el header, 24 px sobre el input y 1 px de borde a cada lado.
    trackPanelH = Math.max(320, Math.round(composerTopY() - headerBottom - 12 - ARTIFACT_GAP));
    sizeTrack(trk);
    const width = document.querySelector('#composer .composer-row')?.getBoundingClientRect().width;
    if (width > 0) floatIsland.element.style.setProperty('--trk-width', `${Math.round(width)}px`);
    return trk;
  }
  // Sobre el input: todo el alto libre menos el último mensaje, que queda a la vista con 24 px arriba y abajo. Al escribir con el
  // teclado abierto, o si se corrige un dato del chat y no cabe, el panel se guarda mientras tanto.
  function fitTrackDock(trk, room) {
    const last = [...conv.children].reverse().find(el => el.offsetHeight), step = conv.querySelector('.af-step.is-open');
    const need = step ? step.querySelector('.af-step-head').offsetHeight + step.querySelector('.af-step-in').scrollHeight : last ? Math.min(last.offsetHeight, 160) : 0;
    const free = Math.round(room - need - 2 * ARTIFACT_GAP), away = (routeMobile.matches && keyboardOpen()) || (!!step && free < 320), {el} = trackDock;
    const height = `${Math.max(Math.min(320, Math.round(room - 12)), free) + QUOTE_TUCK}px`;
    if (!away) { trk.style.setProperty('--map-h', height); trk.style.height = height; }
    if (el.classList.contains('is-away') !== away) {
      el.classList.toggle('is-away', away); el.inert = away;
      if (artifactHeld) followArtifact(600);
    }
    return trk;
  }


  function agent(html, pre = [], extra = []) {
    closePanel();
    unmountRouteDock(); unmountParcelDock(); unmountValueDock(); unmountOtpDock(); unmountRoleDock();
    updateComposerLabel();
    spinEl?.remove(); spinEl = null;
    freeze();
    foldAnswered();
    const block = document.createElement('div');
    block.className = 'af-turn';
    block.innerHTML = [...pre, {t: 'agent', html}, ...extra].map(itemHTML).join('');
    markProgramScroll(1200);
    conv.append(block); reveal();
    const docked = mountRouteDock(block) || mountParcelDock(block) || mountRoleDock(block) || mountOtpDock(block);
    mountValueDock(block);
    settleKeyboard();
    syncFieldDock();
    // Valor declarado y número de guía se escriben en el input del chat: el focus recorre su borde al pedirlos.
    if (!fieldDock && !docked && (valueDock || guideEntry()) && !dictating()) lightField(composerField); else unlightField(composerField);
    // Al pedir la guía, el input queda activo para digitarla; si hay una lista de envíos para elegir, no se tapa con el teclado.
    if (guideEntry() && !dictating() && !extra.some(item => item.t === 'guide-cards' || item.t === 'guide-list')) input.focus({preventScroll: true});
    riseTurn(block);
    // Código OTP: el primer dígito queda activo para digitar de una vez.
    const otpFirst = block.querySelector('[data-otp-digit]:not(:disabled)');
    if (otpFirst) requestAnimationFrame(() => setTimeout(() => { if (otpFirst.isConnected && !otpFirst.disabled) otpFirst.focus({preventScroll: true}); }, 0));
    // En móvil, el campo se divide en las casillas (js/otp-morph.js).
    if (otpFirst) window.AntoniaOtp?.split(otpFirst.form);
    // Escritorio: sin teclado que cuide, el input queda activo para seguir escribiendo (el OTP conserva su propio foco).
    if (!routeMobile.matches && !otpFirst && !docked && !fieldDock && !dictating() && !input.disabled) requestAnimationFrame(() => {
      const active = document.activeElement;
      if (!active || active === document.body || !active.isConnected || active.disabled || conv.contains(active)) input.focus({preventScroll: true});
    });
    // Lo mismo con las ciudades: un solo campo se divide en origen y destino.
    const routeFields = !docked && block.querySelector('.af-route-card .af-route-fields');
    if (routeFields) window.AntoniaOtp?.route(routeFields);
    block.querySelectorAll('[data-quote-range]').forEach(el => el.style.setProperty('--quote-progress', `${100 * (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))}%`));
    block.querySelectorAll('.af-car').forEach(setupCarousel);
    block.querySelectorAll('.af-chg-row').forEach(setupChangeCarousel);
    block.querySelectorAll('.af-fi-delivery').forEach(card => { drawFiShape(card); fiShapeObserver?.observe(card); });
    watchAccFrames(block);
    syncVivo(block);
    syncSteps();
    // Un artifact recién abierto va debajo del mensaje del agente que lo presenta; luego se queda en su lugar.
    if (!floatIsland.element.hidden && floatIsland.element.nextElementSibling === block) block.after(floatIsland.element);
    S.busy = false;
    requestAnimationFrame(() => {
      syncChatSpacing();
      fitTrackIsland();
      followArtifact(1400, true);
    });
    speak(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  }
  function setupCarousel(car) {
    const wrap = car.closest('.af-carw'), go = liquidDots(wrap.querySelector('.af-dots')), label = wrap.querySelector('.af-pager span');
    const paint = () => {
      const mid = car.scrollLeft + car.clientWidth / 2; let best = 0, bd = 1e9;
      [...car.children].forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
      go(best);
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
    let ended = false;
    const end = () => { if (ended) return; ended = true; clearTimeout(fallback); document.dispatchEvent(new CustomEvent('genui:ai-response-end')); };
    const fallback = setTimeout(end, 8000);
    if (document.querySelector('#voice-delete.is-sound-muted') || !('speechSynthesis' in window)) { end(); return; }
    try {
      speechSynthesis.cancel();
      const speechText = String(plain || '')
        .replace(/\$\s*(\d{1,3}(?:\.\d{3})+|\d+)/g, (_, num) => {
          const clean = num.replace(/\./g, '');
          return clean === '2000000' ? '2 millones de pesos' : `${clean} pesos`;
        })
        .replace(/\bCOP\b/gi, 'pesos');
      const u = new SpeechSynthesisUtterance(speechText); u.lang = 'es-CO'; u.rate = 1.05;
      const voices = speechSynthesis.getVoices().filter(v => /^es/i.test(v.lang));
      u.voice = voices.find(v => /CO|419|MX|US/.test(v.lang)) || voices[0] || null;
      u.onstart = () => document.dispatchEvent(new CustomEvent('genui:ai-response-start'));
      u.onend = end; u.onerror = end;
      document.dispatchEvent(new CustomEvent('genui:ai-response-start'));
      speechSynthesis.speak(u);
    } catch { end(); }
  }

  /* ======== Lógica de los flujos ======== */
  const ask = {
    route: '¡Claro! Dime la ciudad de origen y destino para empezar la cotización.',
    item: 'Cuéntame más sobre tu envío: ¿qué tipo de paquete es y cuánto pesa aproximadamente?',
    value: '¿Cuánto vale lo que envías? Ese será el monto por el que quedará asegurado. Escríbelo en el chat.'
  };
  function trackingIntent(text) {
    const words = norm(text);
    if (/\b(rastre\w*|segui\w*|sigu\w*|localiz\w*|ubic\w*|monitore\w*|tracking)\b/.test(words)) return true;
    if (/\b(cotiz\w*|enviar|mandar|despachar|precio|tarifa|costo|cuesta|vale|costar)\b/.test(words)) return false;
    const shipment = /\b(envio|paquete|pedido|guia)\b/.test(words);
    return /\bguia\b/.test(words) || /\b(envio|paquete|pedido)\s+(no|numero|num|nro)\b/.test(words) || (shipment && /\b(consult\w*|revis\w*|buscar|ver|saber|estado|estatus|status|donde|paradero|novedad\w*|llego|llegara|entregado|entrega|va|esta|paso|ocurrio|demora|retraso|perdido)\b/.test(words)) || /\bmi\s+(envio|paquete|pedido)\b/.test(words);
  }
  function guideNumbers(text) {
    // Varias guías separadas por coma (o punto y coma, salto de línea, «y»): se detectan todas, sin repetidas y en orden.
    const guideTokens = text.split(/[,;\n|]+|\s+(?:y|e)\s+/i)
      .map(part => (part.match(/\d(?:[ .-]?\d){8,14}/) || [''])[0].replace(/\D/g, ''))
      .filter(digits => digits.length >= 9 && digits.length <= 15);
    const guias = [...new Set(guideTokens.length ? guideTokens : (text.match(/\b\d{13}\b/g) || []))];
    const g = guias[0] || (text.match(/\b\d(?:[ .-]*\d){5,}\b/) || [''])[0].replace(/\D/g, '');
    return {guias, g};
  }
  async function handle(text) {
    if (S.busy) { await wait(300); return handle(text); }
    const t = S.tr;
    if (t && t.form) {
      if (/^cancelar(\s+cambio)?$/i.test(text.trim())) return cancelChangeForm(false);
      return formReply(text);
    }
    if (t && (t.auth === 'role' || t.auth === 'otp')) return otpStep(text);
    if (t && t.picking) { const id = findCambio(text); if (id) return chooseOpt(id, false); }
    if (t && t.guia && /modific|cambi/i.test(text)) return modify(false);
    const {guias, g} = guideNumbers(text);
    // Guías adicionales desde el chip «+»: se suman a la consulta y el artifact se actualiza en su lugar.
    if (S.addingGuides) {
      S.addingGuides = false;
      const nuevas = guias.filter(x => x.length === 13);
      if (nuevas.length && S.tr?.guia) {
        spin(); await wait(900);
        const set = S.guideSet?.includes(S.tr.guia) ? S.guideSet : [S.tr.guia];
        const fresh = nuevas.filter(x => !set.includes(x)), added = fresh.slice(0, Math.max(0, MAX_GUIAS - set.length));
        if (!added.length) return agent(fresh.length ? `Ya tienes el máximo de ${MAX_GUIAS} guías en esta consulta.` : 'Esas guías ya están en tu consulta.');
        S.guideSet = [...set, ...added];
        // El seguimiento, ahora con todas las guías, reemplaza al anterior.
        S.tr = {guia: added[0], tab: 'mapa'}; applyGuideState(added[0]); S.step = 0; quoteIslandOpen = true; quoteAutoOpened = true;
        keptMapWrap = null; discardIsland(); trackPanelH = null;
        setVivo('rastreo', null);
        const left = fresh.length - added.length;
        agent(`Listo, agregué ${added.length === 1 ? `la guía <b>${added[0]}</b>` : `${added.length} guías`} a tu consulta.${left ? ` Solo caben ${MAX_GUIAS} por consulta; ${left === 1 ? 'una no se agregó' : `${left} no se agregaron`}.` : ''}`);
        return presentTrack();
      }
      updateComposerLabel();
    }
    // Atajo por intención: «cambiar … guía X» va directo a la validación, sin pasar por el rastreo.
    if (/cambi|modific|reprogram|devolver|devoluci|redirig|autoriz/i.test(text) && g.length === 13 && S.step !== 3) {
      const want = findCambio(text), verified = t && t.guia === g && t.auth === 'ok';
      const cleanedText = text.replace(/\b\d{13}\b/g, '').replace(/\b(quiero|necesito|deseo|por favor|cambiar|modificar|el|la|los|las|de|mi|gu[ií]a|env[ií]o|direcci[oó]n|ciudad|destinatario|entrega)\b/gi, ' ').replace(/\s+/g, ' ').trim();
      // «Cambiar ciudad de la guía 300…, Pereira, Calle 10»: la frase que pide el cambio no es un dato.
      const extraDetails = cleanedText.length >= 6 && /[,;]|\d|#/.test(cleanedText) ? text.replace(/^[^,;:]*\b\d{13}\s*[,;:]\s*(?=\S)/, '') : '';
      S.step = 0;
      S.tr = {guia: g, tab: 'mapa', want, wantText: extraDetails, auth: verified ? 'ok' : undefined, role: verified ? t.role : undefined, hechos: verified ? t.hechos : undefined, addr: verified ? t.addr : undefined};
      if (verified && want) { S.tr.want = null; S.tr.wantText = null; return chooseOpt(want, false, extraDetails); }
      return modify(false);
    }
    if (guias.length > 1 && S.step !== 3) {
      spin(); await wait(1300);
      S.tr = {await: true};
      // Máximo 5 guías por consulta: si llegan más, se muestran las primeras 5 y se avisa.
      const shown = guias.slice(0, MAX_GUIAS);
      const intro = guias.length > MAX_GUIAS
        ? `Puedo consultar máximo ${MAX_GUIAS} guías a la vez. Aquí tienes el seguimiento de las primeras ${MAX_GUIAS}; las demás (${guias.length - MAX_GUIAS}) escríbelas en otro mensaje.`
        : `Aquí tienes el seguimiento de tus ${shown.length} envíos. Cambia de guía con los chips de arriba.`;
      // Sin paso intermedio: se abre de una vez el seguimiento de la primera guía con todas las guías como chips.
      S.guideSet = shown;
      S.tr = {guia: shown[0], tab: 'mapa'}; applyGuideState(shown[0]); S.step = 0; quoteIslandOpen = true; quoteAutoOpened = true;
      keptMapWrap = null;
      retireIsland(); trackPanelH = null;
      setVivo('rastreo', null);
      agent(intro);
      return presentTrack();
    }
    if (/\bmis\s+(env[ií]os|gu[ií]as|paquetes)\b/i.test(text) && !g) {
      spin(); await wait(900);
      S.tr = {await: true};
      return agent('Listo. Elige tu guía a seguir.', [], [{t: 'guide-cards'}]);
    }
    const bareReference = /^[\s#\d.-]+$/.test(text) && g.length >= 6;
    if (trackingIntent(text) || ((g.length === 13 || bareReference) && S.step !== 3) || (t && t.await && (g || /^[\s#\d.-]*\d[\s#\d.-]*$/.test(text)))) {
      spin(); await wait(1300);
      // Quien estaba cotizando y pide rastrear deja la cotización en pausa: lo que escriba ahora es su guía, no el valor declarado.
      if (S.step > 0 && S.step < 5 && g.length !== 13) { quoteSavedStep = S.step; S.step = 0; }
      const short = !g && t?.await ? text.replace(/\D/g, '') : '';
      if (short) return agent(`La guía <b>${esc(short)}</b> está incompleta. Revisa que tenga 13 dígitos y escríbela de nuevo.`);
      if (!g) { S.tr = {await: true}; return agent('Claro. Para seguir tu envío dame el número de guía.'); }
      if (g.length !== 13) { S.tr = {await: true}; return agent(`No encontré la guía <b>${esc(g)}</b>. Revisa que tenga 13 dígitos y escríbela de nuevo.`); }
      if (!S.guideSet?.includes(g)) S.guideSet = [g];
      S.tr = {guia: g, tab: 'mapa'}; applyGuideState(g); S.step = 0; quoteIslandOpen = true; quoteAutoOpened = true;
      keptMapWrap = null;
      retireIsland(); trackPanelH = null;
      setVivo('rastreo', null);
      agent('Aquí tienes el seguimiento de tu envío. ¿Necesitas hacer algún cambio?');
      return presentTrack();
    }
    spin(); await wait(1300);
    respond(text);
  }
  function completeRoute(route) {
    S.d.route = route;
    routeDraft = {...route};
    S.step = 2;
    agent(ask.item, [], [{t: 'parcel'}]);
  }
  function confirmQuoteDetails(value) {
    S.d.value = value;
    choose(S.d.serviceIndex ?? DEFAULT_SERVICE, false);
  }
  function respond(text) {
    const isQuoteIntent = /cotiz|env[ií]o|mand|precio|cu[aá]nto cuesta/i.test(text);
    // Con una cotización ya hecha (aunque en medio se haya rastreado una guía), pedir otra empieza de cero.
    if (isQuoteIntent && S.quote && (S.step >= 5 || S.step === 0)) { quoteSerial++; S.tr = null; S.d = {}; S.quote = null; S.step = 0; quoteIslandOpen = false; quoteAutoOpened = false; chatFeesOpen = false; }
    if (S.step === 0 && isQuoteIntent) { S.tr = null; VIVO.tipo = 'cotizacion'; if (quoteSavedStep && !S.quote) S.step = quoteSavedStep; }
    if (S.step === 0 && !isQuoteIntent) return agent('Puedo ayudarte a <b>cotizar un envío</b> o a <b>rastrear una guía</b>. ¿Qué necesitas?');

    const route = parseRoute(text);
    const item = parseItem(text);
    const value = parseValue(text);
    const serviceIndex = parseServiceIndex(text);
    const cod = parseCodDirective(text);
    if (route && S.step === 1) {
      const emptyRoute = [...conv.querySelectorAll('.af-progress.af-quote-card')].reverse().find(el => el.querySelector('[data-route-city]'));
      if (emptyRoute || routeDock) return completeRoute(route);
    }
    if (route) S.d.route = route;
    const heavy = item?.kg > KG_MAX;
    if (item) S.d.item = heavy ? null : item;
    if (value && (value.v < 45000 || value.v > 2000000)) {
      S.step = 3;
      return valueDock ? agentMessage('El valor declarado debe estar entre $45.000 y $2.000.000. Indica un valor dentro de ese rango.') : agent('El valor declarado debe estar entre $45.000 y $2.000.000. Indica un valor dentro de ese rango.', [], [{t: 'quote-controls'}]);
    }
    if (value) S.d.value = value.v;
    if (cod != null) S.d.cod = cod;
    // Pago en casa activo por defecto, salvo que la persona diga lo contrario en la conversación.
    if (S.d.cod == null) S.d.cod = true;
    if (serviceIndex != null) S.d.serviceIndex = serviceIndex;

    if (!S.d.route) {
      S.step = 1; routeDraft = {o: '', d: ''};
      return agent(ask.route, [], [{t: 'route-empty'}]);
    }
    if (!S.d.item) {
      S.step = 2;
      return agent(heavy ? `El peso máximo por envío es de ${KG_MAX} kg. Elige un tamaño o indica otro peso y medidas.` : ask.item, [], [{t: 'parcel'}]);
    }
    conv.querySelectorAll('[data-parcel-options] button').forEach(button => { if (!button.closest('.af-step')) button.disabled = true; });
    if (S.d.value == null) {
      S.step = 3;
      return valueDock
        ? agentMessage('Indica el valor declarado en pesos (entre $45.000 y $2.000.000).')
        : agent(ask.value, [], [{t: 'quote-controls'}]);
    }
    if (S.d.value < 45000 || S.d.value > 2000000) {
      S.step = 3;
      return valueDock ? agentMessage('El valor declarado debe estar entre $45.000 y $2.000.000. Indica un valor dentro de ese rango.') : agent('El valor declarado debe estar entre $45.000 y $2.000.000. Indica un valor dentro de ese rango.', [], [{t: 'quote-controls'}]);
    }
    // Con el valor declarado ya se puede cotizar. El «Revisando…» de handle sigue activo, así que se libera antes.
    S.busy = false;
    return choose(S.d.serviceIndex ?? DEFAULT_SERVICE, false);
  }
  async function choose(i, bubble = true) {
    S.d.serviceIndex = i;
    if (S.busy) return;
    const svc = SERVICES[i], p = price(svc, S.d);
    S.quote = {svc, p};
    if (bubble) userBubble(`${svc.name} · ${fmt(p.total)}`);
    spin('Estamos calculando tu cotización'); await wait(1600);
    S.step = 5;
    agent('Listo, esta es tu cotización. <b>¿Con qué otro servicio quieres que te ayude?</b>');
    presentQuote();
  }
  async function modify(bubble = true) {
    if (S.busy || !S.tr) return;
    closeSheet();
    if (bubble) userBubble('Modificar envío');
    spin(); await wait(1200);
    if (!/1/.test(estado()[1])) return agent(`Tu envío está «${esc(estado()[0])}» y en este estado no es posible hacer cambios. Si necesitas ayuda, llámanos al 601 123456.`);
    S.tr.modifying = true;
    // Con una cotización a medias, queda en pausa mientras se hace el cambio.
    if (S.step > 0 && S.step < 5) { quoteSavedStep = S.step; S.step = 0; }
    VIVO.tipo = 'rastreo';
    quoteIslandOpen = true;
    quoteAutoOpened = true;
    PROCESS_REFS.change = PROCESS_REFS.trackingGuide === S.tr.guia && PROCESS_REFS.tracking?.isConnected ? PROCESS_REFS.tracking : null;
    PROCESS_REFS.changeGuide = PROCESS_REFS.change ? S.tr.guia : null;
    paintVivo();
    if (S.tr.auth === 'ok') {
      if (S.tr.want) {
        const want = S.tr.want, wantText = S.tr.wantText || '';
        S.tr.want = null; S.tr.wantText = null;
        return applyOpt(want, wantText);
      }
      return showOpts();
    }
    S.tr.auth = 'role';
    paintIsland();
    agent('Con gusto te ayudo. Para continuar, indícame si eres <b>remitente</b> o <b>destinatario</b>:', [], [{t: 'role-chips'}, {t: 'alert', html: 'Por seguridad, solo quien envía o recibe el paquete puede solicitar cambios.'}]);
  }
  function showOpts() {
    S.tr.picking = true;
    quoteIslandOpen = !S.tr.quiet;
    markProgramScroll(1200);
    paintIsland();
    agent(`Como ${rolDe()} puedes hacer los siguientes cambios:`, [], [{t: 'opts'}]);
  }
  async function chooseOpt(id, bubble = true, initialText = '') {
    if (S.busy) return;
    const optsCard = [...conv.querySelectorAll('[data-track-card="opts"]')].at(-1), optsStep = optsCard?.closest('.af-step') || foldStep('opts', optsCard);
    if (optsStep) { optsStep.dataset.chosen = id; syncSteps(); }
    if (id === 'info') {
      // Primera opción: muestra la información completa (la verificación OTP ya se hizo antes de llegar aquí).
      if (bubble) userBubble('Ver información completa del envío');
      spin(); await wait(900);
      return agent('Esta es la información completa de tu envío. ¿Quieres hacer algún cambio?', [], [{t: 'full-info'}, {t: 'opts'}]);
    }
    if (bubble) userBubble(CAMBIOS[id]);
    // El input toma el focus desde el toque, mientras llega el cambio. Si empieza por un dato escrito, el teclado se abre ya:
    // en iPhone solo se puede abrir dentro del toque.
    if (FORMS[id] && permEstado(id) && cambiosRol().includes(id) && !agotado(id)) {
      lightField(composerField);
      if (bubble && routeMobile.matches && startsTyping(id)) input.focus({preventScroll: true});
    }
    spin(); await wait(1100);
    applyOpt(id, initialText);
    unlightField(composerField);
  }
  function applyOpt(id, initialText = '') {
    const t = S.tr; t.picking = false;
    const more = cambiosRol().length ? [{t: 'opts'}] : [];
    if (!permEstado(id)) { t.picking = true; return agent(`Tu envío está «${esc(estado()[0])}» y en ese estado no es posible «${esc(CAMBIOS[id])}».${more.length ? ' Estos son los cambios que sí puedes hacer:' : ''}`, [], more); }
    if (!cambiosRol().includes(id)) { t.picking = true; return agent(`Como ${rolDe()} no puedes solicitar «${esc(CAMBIOS[id])}». Estos son los cambios disponibles para ti:`, [], more); }
    if (agotado(id)) { t.picking = true; const n = VECES[rolDe()][id]; return agent(`Ya usaste ${n === 1 ? 'la única vez' : 'las ' + n + ' veces'} que puedes solicitar «${esc(CAMBIOS[id])}» en esta guía.`, [], more); }
    if (id === 'pago' && !COBRO) { t.picking = true; return agent('Este envío no tiene cobro. No hay ningún valor pendiente por pagar en esta guía.', [], [{t: 'opts'}]); }
    t.form = id; t.vals = {}; t.skip = {}; t.errors = {}; t.dirStep = 1; t.sent = false; t.submitTried = false; t.mapCity = ''; t.pinned = ''; t.noPin = false;
    if (initialText) fillFromText(initialText);
    const next = nextDockField(), pin = pinIndex();
    t.dirStep = next && !next.chips && pin >= 0 && next.i >= pin ? 1 : 2;
    // El artifact del cambio aparece desde el inicio con lo que se pide primero.
    quoteIslandOpen = true;
    paintIsland();
    // Con datos en el primer mensaje, se sigue por el que falta o, si están todos, por los términos.
    if (!next) return agent(STEPS_READY);
    if (Object.values(t.vals).some(Boolean)) return agent(`Anoté tus datos. Ahora ${low(stepAsk())}.`);
    agent(formPrompt(id));
  }
  /* ======== Código OTP en el input ========
     El input del chat se divide en las seis casillas con el corte líquido; al verificar se vuelven a unir, muestran «Verificado»
     y regresa el input. La tarjeta del chat solo se usa si la voz está activa: ahí el input conserva sus controles. */
  const otpForms = () => [...home.querySelectorAll('[data-otp-form]')];
  function mountOtpDock(block) {
    const source = block.querySelector('[data-track-card="otp"]');
    if (!source || dictating()) return false;
    const el = document.createElement('div');
    el.className = 'af-otp-dock';
    el.append(source.querySelector('[data-otp-form]'));
    source.remove();
    const me = otpDock = {el};
    addClose(el, cancelOtp);
    // Primero entra el mensaje; mientras tanto, en web, el input se recoge al ancho de las casillas. Después se transforma.
    const narrowing = resizeComposer(false, 0, frameInner(true));
    wait(calm() ? 0 : 260).then(() => {
      narrowing?.cancel();
      if (otpDock !== me) return;
      interaction.append(el);
      // El foco pasa antes de ocultar el input: así el teclado no se cierra.
      el.querySelector('[data-otp-digit]').focus({preventScroll: true});
      home.classList.add('is-otp-dock');
      frameIn(el);
      window.AntoniaOtp?.split(el.firstElementChild);
      syncChatSpacing();
    });
    return true;
  }
  function unmountOtpDock(animate = true) {
    if (!otpDock) return;
    const {el} = otpDock, width = el.offsetWidth;
    otpDock = null;
    home.classList.remove('is-otp-dock');
    if (!el.isConnected) return;
    if (!animate || calm() || !home.classList.contains('is-chat')) return el.remove();
    el.inert = true; el.classList.add('is-leaving');
    el.animate([{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'translateY(24px)'}], {duration: 260, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards'}).onfinish = () => el.remove();
    rise([form], 200);
    resizeComposer(true, 200, width);
  }
  // Mismo aviso del input del chat: ícono, texto y borde de error. Sin texto, se limpia.
  function otpAlert(form, text = '') {
    const error = form.querySelector('.af-otp-error');
    form.classList.toggle('is-error', !!text);
    form.querySelectorAll('[data-otp-digit]').forEach(input => { if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); });
    error.hidden = !text;
    const icon = document.querySelector('#message-error img')?.cloneNode();
    const copy = document.createElement('span'); copy.textContent = text;
    error.replaceChildren(...(text ? [icon, copy].filter(Boolean) : []));
  }
  async function otpStep(text) {
    const t = S.tr;
    if (t.auth === 'role') {
      spin(); await wait(1200);
      if (!/remit|destinat/i.test(text)) return agent('Necesito saber si eres <b>remitente</b> o <b>destinatario</b> para continuar.', [], [{t: 'role-chips'}, {t: 'alert', html: 'Por seguridad, solo quien envía o recibe el paquete puede solicitar cambios.'}]);
      conv.querySelectorAll('[data-role]').forEach(button => { if (!button.closest('.af-step')) button.disabled = true; });
      t.role = /remit/i.test(text) ? 'remitente' : 'destinatario';
      if (roleMark) { foldStep('role', roleMark.marker, roleMark.card); roleMark = null; }
      conv.querySelectorAll('[data-track-card="role"]').forEach(card => foldStep('role', card));
      t.auth = 'otp'; t.tries = 3;
      quoteIslandOpen = t.want !== 'vermas' && !t.quiet;
      paintIsland();
      return agent('Enviamos un código de 6 dígitos al 314 *** **45.', [], [{t: 'otp'}, {t: 'alert', html: 'Si ya no usas este celular ni este correo, puedes llamarnos al 601 123456.'}]);
    }
    const code = (text.match(/\d[\d\s]{4,}\d/) || [''])[0].replace(/\s/g, '');
    if (code === '123456') {
      otpForms().forEach(form => form.querySelectorAll('input, button').forEach(el => { el.disabled = true; }));
      const form = otpForms().at(-1);
      if (form && window.AntoniaOtp) {
        S.busy = true;
        await window.AntoniaOtp.merge(form);
        S.busy = false;
        if (S.tr !== t || t.auth !== 'otp') return;
      }
      t.auth = 'ok';
      if (t.want === 'vermas') {
        t.want = null; t.wantText = null;
        t.verMasVerified = true; t.tab = 'vermas'; t.sheetClosed = false;
        quoteIslandOpen = true; quoteAutoOpened = true;
        paintIsland();
        const chatCard = [...conv.querySelectorAll('.af-trk:not(.af-trk-island)')].at(-1);
        if (chatCard) {
          const tmp = document.createElement('div'); tmp.innerHTML = trackHTML(false);
          const fresh = tmp.firstElementChild; chatCard.replaceWith(fresh);
          if (VIVO.card === chatCard) watchCard(fresh);
        }
        agentMessage('¡Identidad verificada! Ya puedes ver la información completa de tu envío.');
        return presentTrack();
      }
      if (t.want) {
        const want = t.want, wantText = t.wantText || '';
        t.want = null; t.wantText = null;
        return applyOpt(want, wantText);
      }
      return showOpts();
    }
    t.tries--;
    const otp = otpForms().at(-1);
    if (!otp) { S.busy = false; return; }
    const digits = [...otp.querySelectorAll('[data-otp-digit]')];
    S.busy = true;
    digits.forEach(input => { input.disabled = true; });
    otpAlert(otp, t.tries <= 0 ? 'Superaste el número de intentos. Vuelve a intentarlo más tarde o llámanos al 601 123456.' : `${code.length === 6 ? 'El código no coincide.' : 'El código tiene 6 dígitos.'} Te ${t.tries === 1 ? 'queda 1 intento' : 'quedan ' + t.tries + ' intentos'}.`);
    if (t.tries <= 0) {
      t.auth = 'none'; S.busy = false;
      // Sin intentos, las casillas dan paso otra vez al input y el aviso queda en la conversación.
      if (otpDock) { await wait(900); if (S.tr !== t) return; unmountOtpDock(); agentMessage('Superaste el número de intentos. Vuelve a intentarlo más tarde o llámanos al 601 123456.'); if (!routeMobile.matches) input.focus({preventScroll: true}); }
      return;
    }
    await wait(1500);
    if (S.tr !== t || t.auth !== 'otp') { S.busy = false; return; }
    digits.forEach(input => { input.value = ''; input.disabled = false; });
    // El aviso se queda hasta que la persona vuelva a digitar, como en el input del chat.
    S.busy = false; digits[0].focus({preventScroll: true});
  }

  // «Modificar envío», desde el input (Figma 5329:12758).
  function submitChange() {
    if (!S.tr?.form || S.busy || !flushFieldDraft()) return;
    const t = S.tr, id = t.form, V = t.vals || (t.vals = {});
    const hasMissing = campos(id).some((f, i) => ['in', 'dd', 'ta'].includes(f[0]) && !f[3] && !String(V[i] || '').trim()) || Object.values(t.errors || {}).some(Boolean);
    if (hasMissing || !V.tyc) {
      t.submitTried = true;
      // El input vuelve al dato que falta o marca los términos, con su aviso.
      if (!hasMissing && fieldDock?.x.confirm) fieldDock.needTyc(); else syncFieldDock();
      return;
    }
    doneChange();
  }
  // Cerrar el código: la verificación queda sin hacer y se puede retomar desde el envío o escribiéndolo.
  function cancelOtp() {
    const t = S.tr;
    if (!['role', 'otp'].includes(t?.auth)) return;
    const info = t.want === 'vermas';
    t.auth = 'none'; t.want = null; t.wantText = null;
    userBubble('Cancelar verificación');
    paintIsland();
    agent(info ? 'Cancelaste la verificación. Cuando quieras ver los datos completos, pídelos de nuevo desde tu envío.' : 'Cancelaste la verificación. Para retomarla, escribe <b>modificar envío</b>.');
  }
  function cancelChangeForm(bubble = true) {
    const t = S.tr;
    if (!t?.form) return;
    if (bubble) userBubble('Cancelar cambio');
    t.form = null; t.vals = null; t.skip = null; t.errors = null; t.picking = true;
    // El artifact del cambio se cierra: lo último a la vista son las opciones para elegir otro.
    quoteIslandOpen = false;
    paintIsland();
    agent('Cancelaste este cambio. Puedes elegir otra opción para tu envío.', [], [{t: 'opts'}]);
  }
  async function doneChange() {
    const t = S.tr, id = t.form, V = t.vals, F = FORMS[id];
    const H = t.hechos || (t.hechos = {}); H[id] = (H[id] || 0) + 1;
    const val = l => { const i = F.f.findIndex(f => f[1] === l); return i < 0 ? '' : String(V[i] || '').trim(); };
    if (id === 'dir') t.addr = [val('Dirección'), val('Complemento')].filter(Boolean).join(', ') + ', Abejorral';
    t.sent = true;
    if (id === 'ciudad') t.addr = [val('Dirección'), val('Barrio') && 'Barrio ' + val('Barrio')].filter(Boolean).join(', ') + ', ' + val('Ciudad');
    // El artifact del cambio queda fijo en el chat y el seguimiento no se vuelve a abrir debajo.
    renderQuoteIsland();
    retireIsland();
    quoteIslandOpen = false;
    t.form = null; t.vals = null; t.errors = null; t.changeDone = true; t.submitTried = false;
    unmountFieldDock();
    const rest = cambiosRol().filter(x => !agotado(x));
    t.picking = rest.length > 0;
    spin(); await wait(1200);
    paintIsland();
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
  const siteHeader = document.querySelector('.site-header');
  const headerProcess = siteHeader?.querySelector('.header-process');
  const headerArtifact = document.querySelector('.input-artifact');
  let lastArtifactKey = '';
  let quoteSerial = 0;
  // Al salir de la vista del artifact (scroll), el botón del input vuelve a animarse para indicar dónde volver.
  function pulseArtifactButton() {
    if (!headerArtifact || headerArtifact.hidden) return;
    headerArtifact.classList.remove('is-new');
    void headerArtifact.offsetWidth;
    headerArtifact.classList.add('is-new', 'has-badge');
  }
  let artifactInView = null;
  let artifactViewRaf = 0;
  function checkArtifactView() {
    const el = floatIsland.element;
    if (trackDock || el.hidden || !el.isConnected || !home.classList.contains('is-chat')) { artifactInView = null; return; }
    const r = el.getBoundingClientRect();
    const top = siteHeader ? siteHeader.getBoundingClientRect().bottom : 0;
    const bottom = composerTopY();
    const inView = r.bottom > top + 24 && r.top < bottom - 24;
    if (artifactInView === true && !inView && performance.now() > programScrollUntil) pulseArtifactButton();
    artifactInView = inView;
  }
  window.addEventListener('resize', () => { if (trackPanelH) fitTrackIsland(); if (artifactHeld) followArtifact(500); }, {passive: true});
  conv.addEventListener('scroll', () => { cancelAnimationFrame(artifactViewRaf); artifactViewRaf = requestAnimationFrame(checkArtifactView); }, {passive: true});
  const floatIsland = window.AntoniaFloatIsland.create({parent: conv, width: 560, label: 'Cotización de envío'});
  const quoteIsland = floatIsland.content;
  quoteIsland.classList.add('af-island-quote');
  // Resultado de cotización acoplado al input: barra mínima con botón para desplegar y otro para cerrar.
  const composerRow = document.querySelector('#composer .composer-row');
  const composerDock = document.createElement('div');
  composerDock.className = 'composer-dock';
  composerDock.hidden = true;
  composerDock.innerHTML = `<span class="composer-dock-frame" aria-hidden="true"><svg><path/></svg></span><button type="button" class="composer-dock-close" data-dock-close aria-label="Cerrar artifact"><img src="assets/modal-close.svg" width="16" height="16" alt=""></button><div class="composer-dock-bar"><p class="composer-dock-title"></p><button type="button" class="composer-dock-btn" data-dock-toggle aria-expanded="false" aria-controls="composer-dock-body" aria-label="Desplegar"><img src="${A}acc-chevron-up.svg" width="16" height="16" alt=""></button></div><div class="composer-dock-body" id="composer-dock-body"><div class="composer-dock-inner"></div></div>`;
  composerRow?.prepend(composerDock);
  // Contorno CAOS con muesca para el botón de cierre; el borde inferior queda abierto porque se une al input.
  const dockFramePath = composerDock.querySelector('.composer-dock-frame path');
  const dockFrameSvg = composerDock.querySelector('.composer-dock-frame svg');
  function drawDockFrame() {
    const w = composerDock.offsetWidth, h = composerDock.offsetHeight;
    if (!w || !h) return;
    const r = 32;
    dockFrameSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    // Muesca concéntrica al botón de cierre (40 px, centrado a 24 px de la esquina) con 8 px de aire.
    dockFramePath.setAttribute('d', `M0.5 ${h + 1}V${r}A${r - .5} ${r - .5} 0 0 1 ${r} 0.5H${w - 60}A8 8 0 0 1 ${w - 52} 8.5V24A28 28 0 0 0 ${w - 24} 52H${w - 8.5}A8 8 0 0 1 ${w - .5} 60V${h + 1}`);
  }
  if ('ResizeObserver' in window) new ResizeObserver(drawDockFrame).observe(composerDock);
  // El resultado vive en el chat; solo pasa al input cuando el usuario lo saca de la vista con el scroll.
  const islandSlot = document.createElement('div');
  islandSlot.className = 'float-island-slot';
  let islandDocked = false;
  let dockEvalTimer = 0;
  function dockIsland() {
    islandSlot.style.minHeight = `${floatIsland.element.offsetHeight + 16}px`;
    dockInner.append(floatIsland.element);
    islandDocked = true;
    setDockExpanded(false);
    composerDock.hidden = false;
    drawDockFrame();
  }
  function undockIsland() {
    islandSlot.append(floatIsland.element);
    islandSlot.style.minHeight = '';
    islandDocked = false;
    setDockExpanded(false);
    composerDock.hidden = true;
  }
  function evalIslandDock() {
    clearTimeout(dockEvalTimer);
    if (!islandSlot.isConnected || floatIsland.element.hidden) return;
    const wait = programScrollUntil - performance.now();
    if (wait > 0) { dockEvalTimer = setTimeout(evalIslandDock, wait + 40); return; }
    const r = islandSlot.getBoundingClientRect();
    const top = siteHeader ? siteHeader.getBoundingClientRect().bottom : 0;
    const bottom = islandDocked ? composerDock.getBoundingClientRect().top : composerTopY();
    const visible = r.bottom > top + 24 && r.top < bottom - 24;
    if (!visible && !islandDocked) dockIsland();
    else if (visible && islandDocked) undockIsland();
  }
  let dockEvalRaf = 0;
  const queueDockEval = () => { cancelAnimationFrame(dockEvalRaf); dockEvalRaf = requestAnimationFrame(evalIslandDock); };
  conv.addEventListener('scroll', queueDockEval, {passive: true});
  window.addEventListener('resize', queueDockEval);
  const dockTitle = composerDock.querySelector('.composer-dock-title');
  const dockToggle = composerDock.querySelector('[data-dock-toggle]');
  const dockInner = composerDock.querySelector('.composer-dock-inner');
  let dockExpanded = false;
  function setDockExpanded(open) {
    dockExpanded = open;
    composerDock.classList.toggle('is-open', open);
    dockToggle.setAttribute('aria-expanded', String(open));
    dockToggle.setAttribute('aria-label', open ? 'Contraer' : 'Desplegar');
    dockToggle.querySelector('img').src = `${A}acc-chevron-${open ? 'down' : 'up'}.svg`;
    dockInner.inert = !open;
  }
  // Tipo de artifact acoplado al input: cotización, seguimiento o cambios.
  function dockKind() {
    if (VIVO.tipo === 'rastreo' && S.tr?.guia) return S.tr.form || S.tr.modifying ? 'change' : 'track';
    return 'quote';
  }
  let lastDockKind = null;
  function updateDockTitle() {
    const kind = dockKind();
    if (kind !== 'quote') {
      const t = S.tr, info = guideInfo(t.guia);
      const title = kind === 'change' ? 'Cambios' : 'Sigue tu envío';
      const status = kind === 'change' ? (t.form ? CAMBIOS[t.form] || '' : (t.role === 'remitente' ? 'Remitente' : t.role === 'destinatario' ? 'Destinatario' : '')) : (t.addr ? 'Cambio de dirección solicitado' : estado()[0]);
      dockTitle.innerHTML = `<b>${title}</b><span>Guía ${esc(t.guia)} · ${esc(info.route)}</span>${status ? `<em>${esc(status)}</em>` : ''}`;
      composerDock.setAttribute('aria-label', kind === 'change' ? 'Cambio de envío' : 'Seguimiento de envío');
      return;
    }
    const route = S.d.route || routeDraft;
    const routeLabel = route.o && route.d ? `${esc(route.o)} → ${esc(route.d)}` : route.o ? `${esc(route.o)} → Destino` : route.d ? `Origen → ${esc(route.d)}` : 'Origen → Destino';
    const total = S.step >= 5 && S.quote ? `<strong>${fmt(S.quote.p.total)}</strong>` : '';
    dockTitle.innerHTML = `<b>Cotización</b><span>${routeLabel}</span>${total}`;
    composerDock.setAttribute('aria-label', 'Cotización de envío');
  }
  composerDock.addEventListener('click', event => {
    if (event.target.closest('[data-dock-toggle]')) { setDockExpanded(!dockExpanded); return; }
    if (event.target.closest('[data-dock-close]')) { setDockExpanded(false); quoteIslandOpen = false; paintIsland(); }
  });
  setDockExpanded(false);
  let quoteIslandOpen = true;
  let quoteAutoOpened = false;
  let lastIslandBottom = 0;
  let quoteSavedStep = 0;
  let islandMessage = '';
  let islandCityKey = null;
  let islandCityQuery = '';
  function islandCityOptions() {
    const matches = cityOptions.filter(city => norm(`${city.name}, ${city.department}`).includes(norm(islandCityQuery.trim()))).slice(0, 80);
    return matches.length ? matches.map(city => {
      const label = `${city.name}, ${city.department}`;
      const value = cityCounts[norm(city.name)] > 1 ? label : city.name;
      return `<button type="button" class="af-island-city-option" data-island-city-value="${esc(value)}">${esc(label)}</button>`;
    }).join('') : '<p class="af-island-empty">No encontramos esa ciudad.</p>';
  }
  /* ======== Resumen de la cotización ========
     Se despliega desde detrás del input y queda pegado a él, al 95 % de su ancho, mientras el chat se desplaza por detrás. Al
     cerrarlo (con la ✕ o al escribir otra cosa) queda el input solo; su botón de artifacts lo vuelve a abrir. */
  const QUOTE_TUCK = 24; // Lo que se esconde detrás del input.
  // Una entrada por cotización: conserva sus datos aunque después se empiece otra.
  let quoteRecs = [], quoteDock = null;
  // El seguimiento usa el mismo panel; trackLeaving termina de inmediato el que se esté guardando.
  let trackRecs = [], trackDock = null, trackLeaving = null;
  const panelDock = () => quoteDock || trackDock;
  // Mientras un panel le da paso a otro, el chat conserva su lugar: swapH guarda el alto del que sale.
  let swapSeq = 0, swapH = 0;
  const quoteHeight = () => { const dock = panelDock(); return !dock ? swapH : dock.el.classList.contains('is-away') ? 0 : Math.max(0, dock.el.offsetHeight - QUOTE_TUCK); };
  // Cambio de artifact: el que está abierto se guarda detrás del input y, al terminar, sale el otro.
  function swapPanel(next) {
    if (!panelDock()) return false;
    const seq = ++swapSeq;
    swapH = quoteHeight();
    if (quoteDock) closeQuote(); else closeTrack();
    setTimeout(() => {
      if (seq !== swapSeq) return;
      swapH = 0;
      if (home.classList.contains('is-chat') && !S.busy) next(); else { syncChatSpacing(); followArtifact(900, true); }
    }, calm() ? 0 : 380);
    return true;
  }
  function closePanel(animate = true) {
    const held = swapH; swapSeq++; swapH = 0;
    if (quoteDock) closeQuote(animate);
    if (trackDock) closeTrack(animate);
    if (held) { syncChatSpacing(); followArtifact(900, true); }
  }
  const quoteRoute = d => `${d.route.o} ➞ ${d.route.d}`;
  const quoteContent = d => `${d.item.name} · ${low(d.item.weightLabel || `${d.item.kg} kg`)}`;
  const quoteFeesHTML = p => `<div><span>Flete</span><span>${fmt(p.flete)}</span></div><div><span>Seguro</span><span>${fmt(p.seguro)}</span></div>${p.cod ? `<div><span>Comisión pago en casa</span><span>${fmt(p.cod)}</span></div>` : ''}`;
  // Resultado de cotización · Figma 5171:47292, desglose abierto 5175:184.
  function quoteHTML({d, quote: {svc, p}, fees}) {
    return `<div class="af-island-head"><span>Cotización <button type="button" class="af-island-info" aria-label="Información de la cotización" data-quote-info><img src="assets/summary-info.svg" width="16" height="16" alt=""></button><span class="af-quote-tooltip" role="tooltip" hidden>Esto es una simulación: no te cobramos ni programamos una recogida.</span></span><strong>${esc(quoteRoute(d))}</strong></div><div class="af-qd-fold"><div class="af-qd-fold-in">${finalServiceCardsHTML(svc.name)}<div class="af-island-final af-qr"><div class="af-qr-rows"><div class="af-qr-row"><span>Tipo de envío</span><b data-q="svc">${esc(svc.name)}</b></div><div class="af-qr-row"><span>Contenido</span><b data-q="item">${esc(quoteContent(d))}</b></div><div class="af-qr-row"><span>Valor declarado</span><b data-q="value">${fmt(d.value)}</b></div></div><label class="af-qr-cod af-toggle-row"><b>Pago en casa</b><input type="checkbox" role="switch" aria-label="Pago en casa" data-quote-cod ${d.cod ? 'checked' : ''}></label><div class="af-island-fees af-qr-fees${fees ? ' is-open' : ''}" id="af-qr-fees"><div class="af-qr-fees-inner">${quoteFeesHTML(p)}</div></div></div></div></div><div class="af-qr-total"><span>Costo aproximado</span><span class="af-qr-total-end"><button type="button" class="af-qr-fees-toggle" data-quote-fees aria-controls="af-qr-fees" aria-expanded="${!!fees}" aria-label="${fees ? 'Ocultar' : 'Ver'} desglose de costos"><img src="${A}quote-chevron.svg" width="24" height="24" alt=""></button><b data-q="total">${fmt(p.total)}</b></span></div>`;
  }
  // El resultado recién calculado se abre solo.
  function presentQuote() {
    let rec = quoteRecs.find(entry => entry.d === S.d);
    if (!rec) quoteRecs.push(rec = {d: S.d, fees: false});
    rec.quote = S.quote;
    rec.turn = [...conv.querySelectorAll('.af-turn')].at(-1);
    openQuote(rec);
    syncQuotes();
  }
  function openQuote(rec) {
    if (quoteDock?.rec === rec || swapPanel(() => openQuote(rec))) return;
    // Sobre el input solo hay una cosa a la vez: si estaba pidiendo un dato, vuelve a ser el input del chat.
    interaction.querySelector(':scope > :not(.is-leaving) > .af-dock-close')?.click();
    // Celular: el teclado se cierra para ver la cotización completa.
    if (routeMobile.matches) document.activeElement?.blur?.();
    const el = document.createElement('section');
    el.className = 'af-quote-dock'; el.setAttribute('aria-label', 'Cotización de envío');
    el.innerHTML = `<div class="af-qd-card"><div class="af-qd-scroll"><div class="af-qd-in af-island-quote">${quoteHTML(rec)}</div></div></div>`;
    const card = el.firstElementChild, size = 'ResizeObserver' in window ? new ResizeObserver(syncChatSpacing) : null;
    addClose(card, () => closeQuote());
    card.querySelector('.af-dock-close').setAttribute('aria-label', 'Cerrar cotización');
    interaction.append(el);
    quoteDock = {el, card, rec, size};
    size?.observe(el);
    el.addEventListener('click', event => quoteClick(event, rec));
    el.addEventListener('change', event => {
      if (!event.target.matches('[data-quote-cod]')) return;
      rec.d.cod = event.target.checked;
      priceQuote(rec, rec.quote.svc);
    });
    fitQuote();
    showActiveChip();
    if (!calm()) {
      // Sale desde detrás del input: el borde de abajo recorta la tarjeta, así que nunca se ve por debajo de él.
      card.animate([{transform: 'translateY(100%)'}, {transform: 'none'}], {duration: 720, easing: 'cubic-bezier(.22, 1, .36, 1)'});
      rise([card.querySelector('.af-island-head'), card.querySelector('.af-svc-cards'), ...card.querySelectorAll('.af-qr-row'), card.querySelector('.af-qr-cod'), card.querySelector('.af-qr-total')], 160);
    }
    syncChatSpacing(); followArtifact(1400, true);
  }
  // Se guarda detrás del input.
  function closeQuote(animate = true) {
    if (!quoteDock) return;
    const {el, card, size} = quoteDock;
    quoteDock = null;
    size?.disconnect();
    syncChatSpacing(); followArtifact(900, true);
    if (!animate || calm() || !home.classList.contains('is-chat')) { el.remove(); return; }
    el.inert = true; el.classList.add('is-leaving');
    card.animate([{transform: 'none'}, {transform: 'translateY(100%)'}], {duration: 380, easing: 'cubic-bezier(.5, 0, .75, .4)', fill: 'forwards'}).onfinish = () => el.remove();
  }
  /* ======== Seguimiento de envío ========
     El mismo panel de la cotización: sale desde detrás del input, se cierra con la ✕ y el botón de artifacts lo vuelve a abrir. */
  const trackLabel = rec => `Seguimiento · Guía ${rec.tr.guia}`;
  // Una entrada por consulta; volver a consultar la misma guía la reemplaza.
  function presentTrack() {
    const tr = S.tr, set = S.guideSet || [tr.guia];
    trackRecs = trackRecs.filter(rec => !set.includes(rec.tr.guia));
    const rec = {tr, set: S.guideSet, turn: [...conv.querySelectorAll('.af-turn')].at(-1)};
    trackRecs.push(rec);
    openTrack(rec);
    paintIsland();
  }
  // Al cambiar de guía con los chips o quitar una, la entrada sigue a lo que se ve.
  function syncTrackRec() {
    if (trackDock) Object.assign(trackDock.rec, {tr: S.tr, set: S.guideSet});
  }
  function openTrack(rec) {
    if (trackDock?.rec === rec || swapPanel(() => openTrack(rec))) return;
    interaction.querySelector(':scope > :not(.is-leaving) > .af-dock-close')?.click();
    if (routeMobile.matches) document.activeElement?.blur?.();
    trackLeaving?.();
    if (S.tr?.guia === rec.tr.guia) rec.tr = S.tr;
    // Otra guía: lo que haya quedado a medias en ella se retoma desde «Modificar envío».
    else Object.assign(rec.tr, {auth: rec.tr.auth === 'ok' ? 'ok' : undefined, picking: false, modifying: false, form: null});
    S.tr = rec.tr; S.guideSet = rec.set; applyGuideState(rec.tr.guia);
    const el = document.createElement('section');
    el.className = 'af-quote-dock af-track-dock'; el.setAttribute('aria-label', 'Seguimiento de envío');
    el.innerHTML = '<div class="af-qd-card"><div class="af-td-clip"></div><svg class="af-td-frame" aria-hidden="true"><path/></svg></div>';
    const card = el.firstElementChild, clip = card.firstElementChild, line = card.querySelector('path');
    clip.append(floatIsland.element);
    floatIsland.element.hidden = false;
    floatIsland.setLabel('Seguimiento de envío');
    floatIsland.setContent(trackHTML(true));
    addClose(card, () => closePanel());
    card.querySelector('.af-dock-close').setAttribute('aria-label', 'Cerrar seguimiento');
    interaction.append(el);
    // El mapa llega hasta los bordes: se recorta con la misma forma con muesca del input y el trazo va encima.
    const shape = () => {
      const w = card.offsetWidth, h = card.offsetHeight;
      if (!w || !h) return;
      const path = o => `M${o} ${h}V24A${24 - o} ${24 - o} 0 0 1 24 ${o}H${w - 60}A${20 - o} ${20 - o} 0 0 1 ${w - 40 - o} 20A${20 + o} ${20 + o} 0 0 0 ${w - 20} ${40 + o}A${20 - o} ${20 - o} 0 0 1 ${w - o} 60V${h}`;
      clip.style.clipPath = `path('${path(0)}Z')`;
      line.setAttribute('d', path(.5));
    };
    const size = 'ResizeObserver' in window ? new ResizeObserver(() => { shape(); syncChatSpacing(); }) : null;
    trackDock = {el, card, rec, size};
    fitTrackIsland(); shape();
    size?.observe(el);
    // Sale desde detrás del input, igual que la cotización; el panel de datos conserva su propia entrada.
    if (!calm()) card.animate([{transform: 'translateY(100%)'}, {transform: 'none'}], {duration: 720, easing: 'cubic-bezier(.22, 1, .36, 1)'});
    syncChatSpacing(); followArtifact(1400, true);
  }
  function closeTrack(animate = true) {
    const {el, card, size} = trackDock;
    trackDock = null;
    size?.disconnect();
    syncChatSpacing(); followArtifact(900, true);
    // El mapa se conserva para volver a abrirlo sin recargar.
    const done = trackLeaving = () => {
      if (trackLeaving !== done) return;
      trackLeaving = null;
      floatIsland.element.hidden = true; floatIsland.element.remove(); el.remove();
    };
    if (!animate || calm() || !home.classList.contains('is-chat')) return done();
    el.inert = true; el.classList.add('is-leaving');
    card.animate([{transform: 'none'}, {transform: 'translateY(100%)'}], {duration: 380, easing: 'cubic-bezier(.5, 0, .75, .4)', fill: 'forwards'}).onfinish = done;
  }
  function priceQuote(rec, svc) {
    rec.quote = {svc, p: price(svc, rec.d)};
    if (rec.d === S.d) S.quote = rec.quote;
    syncQuotes();
  }
  function quoteClick(event, rec) {
    const fees = event.target.closest('[data-quote-fees]');
    if (fees) {
      // Despliegue en sitio tipo Apple: el desglose crece desde el total sin reconstruir la tarjeta.
      rec.fees = !rec.fees;
      quoteDock?.el.querySelector('.af-qr-fees').classList.toggle('is-open', rec.fees);
      fees.setAttribute('aria-expanded', String(rec.fees));
      fees.setAttribute('aria-label', `${rec.fees ? 'Ocultar' : 'Ver'} desglose de costos`);
      if (artifactHeld) followArtifact(700);
      return;
    }
    const chip = event.target.closest('[data-svc-card]');
    if (!chip || S.busy || chip.getAttribute('aria-pressed') === 'true') return;
    rec.d.serviceIndex = Number(chip.dataset.svcCard);
    priceQuote(rec, SERVICES[rec.d.serviceIndex]);
    showActiveChip(true);
  }
  // El panel muestra siempre lo último: al cambiar un dato en el chat, el precio se actualiza sin repintar la tarjeta.
  function syncQuotes() {
    quoteRecs.forEach(rec => { if (rec.d === S.d && S.quote) rec.quote = S.quote; });
    if (!quoteDock) return;
    const {el, rec: {d, quote: {svc, p}}} = quoteDock;
    const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
    put(el.querySelector('.af-island-head > strong'), quoteRoute(d));
    Object.entries({svc: svc.name, item: quoteContent(d), value: fmt(d.value), total: fmt(p.total)}).forEach(([key, text]) => put(el.querySelector(`[data-q="${key}"]`), text));
    el.querySelector('[data-quote-cod]').checked = !!d.cod;
    el.querySelector('.af-qr-fees-inner').innerHTML = quoteFeesHTML(p);
    el.querySelectorAll('[data-svc-card]').forEach(chip => chip.setAttribute('aria-pressed', String(SERVICES[Number(chip.dataset.svcCard)].name === svc.name)));
  }
  // Nunca pasa del header. Si al corregir un dato o escribir con el teclado abierto no queda espacio para el chat, se recoge a la
  // ruta y el total; vuelve completa al terminar.
  function fitQuote() {
    if (!quoteDock) return;
    const {el} = quoteDock, box = el.querySelector('.af-qd-scroll'), inner = box.firstElementChild, fold = el.querySelector('.af-qd-fold');
    const free = Math.round(inputTopY() - (siteHeader ? siteHeader.getBoundingClientRect().bottom : 0) - 12), pad = getComputedStyle(box);
    const full = inner.offsetHeight - fold.offsetHeight + fold.firstElementChild.scrollHeight + parseFloat(pad.paddingTop) + parseFloat(pad.paddingBottom) - QUOTE_TUCK;
    const step = conv.querySelector('.af-step.is-open');
    const need = step ? step.querySelector('.af-step-head').offsetHeight + step.querySelector('.af-step-in').scrollHeight + 2 * ARTIFACT_GAP : routeMobile.matches && keyboardOpen() ? 140 : 0;
    const compact = need > 0 && free - full < need;
    // En un celular pequeño con el teclado abierto ni recogida cabe junto al dato que se corrige: se guarda mientras tanto.
    const away = compact && !!step && keyboardOpen() && free - (full - fold.firstElementChild.scrollHeight) < need;
    box.style.maxHeight = `${Math.max(120, free + QUOTE_TUCK)}px`;
    if (el.classList.contains('is-compact') === compact && el.classList.contains('is-away') === away) return;
    el.classList.toggle('is-compact', compact);
    el.classList.toggle('is-away', away);
    el.inert = away;
    fold.inert = compact;
    if (compact) box.scrollTop = 0;
    if (artifactHeld) followArtifact(600);
  }
  // Chips del resultado: el elegido queda completo a la vista dentro de la fila deslizable.
  function showActiveChip(smooth = false) {
    const row = quoteDock?.el.querySelector('.af-svc-cards'), chip = row?.querySelector('[aria-pressed="true"]');
    if (!chip || row.scrollWidth <= row.clientWidth) return;
    const box = row.getBoundingClientRect(), at = chip.getBoundingClientRect(), pad = 48;
    const move = at.left < box.left + pad ? at.left - box.left - pad : at.right > box.right - pad ? at.right - box.right + pad : 0;
    if (move) row.scrollBy({left: move, behavior: smooth && !calm() ? 'smooth' : 'auto'});
  }
  // Mapa de puntos Inter dentro del artifact: se crea una vez y se conserva entre actualizaciones del resumen.
  let pointsMap = null;
  function mountPointsMap() {
    const t = S.tr;
    if (!t?.form || !window.AntoniaPointsMap) return;
    const idx = campos(t.form).findIndex(f => f[0] === 'dd' && /punto inter/i.test(f[1]));
    if (idx < 0) return;
    if (!pointsMap) {
      const el = document.createElement('div');
      el.className = 'af-points-map';
      el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Mapa de puntos Inter cercanos');
      pointsMap = window.AntoniaPointsMap.create(el, PUNTOS_GEO, name => {
        if (!S.tr?.form || S.busy) return;
        pointsMap.setSelected(name);
        // Si el input está pidiendo el punto, tocar el pin lo elige; si ya va en los términos, se corrige solo.
        if (fieldDock?.x.i === idx) return fieldDock.pickOpt(name);
        (S.tr.vals = S.tr.vals || {})[idx] = name;
        if (S.tr.errors) delete S.tr.errors[idx];
        refreshSteps();
      });
    }
    const slot = quoteIsland.querySelector('[data-points-slot]');
    if (slot) { slot.replaceWith(pointsMap.el); pointsMap.mount(); }
    pointsMap.setSelected(String(t.vals?.[idx] || ''));
  }
  const editAttrs = (i, label, shown) => ` data-edit-field="${i}" role="button" tabindex="0" aria-label="${esc(`${label}: ${shown}. Editar`)}"`;
  // Todos los cambios van paso a paso (Figma 5328:12263 → 5329:12758): el panel suma cada dato que se da en el input y cierra
  // con lo que se pide ahora; el input pide un dato a la vez y termina en los términos. Con ubicación, el panel flota sobre el mapa.
  const changeTitle = id => id === 'tercero' ? 'Autorizar entrega en punto Interrapidísimo' : CAMBIOS[id] || FORMS[id].t;
  function changeArtifactHTML() {
    const t = S.tr, id = t.form, step = t.dirStep === 1 ? 1 : 2, title = esc(changeTitle(id));
    t.vals = t.vals || {}; t.skip = t.skip || {}; t.errors = t.errors || {};
    const body = cls => `<div class="af-island-change af-dir${cls}${stepsReady() ? ' is-ready' : ''}" data-island-change="${esc(id)}">${stepsBodyHTML()}</div>`;
    const map = picksAddress(id) ? mapHTML(false) : id === 'punto' ? '<div class="af-points-slot" data-points-slot></div>' : '';
    if (!map) return body(' af-chg-steps');
    return `<div class="af-trk af-trk-map af-trk-island af-chg-map af-chg-steps${picksAddress(id) ? ` af-chg-dir${mapShown() ? '' : ' is-nomap'}" data-dir-step="${step}` : ''}">${map}<section class="af-trk-panel af-chg-panel af-dir-panel" aria-label="${title}">${body('')}</section></div>`;
  }
  function stepsBodyHTML() {
    const t = S.tr, id = t.form, F = campos(id), V = t.vals || {}, isCity = f => f[0] === 'ro' && /^ciudad$/i.test(f[1]);
    // Arriba, dónde se entrega hoy; en los cambios sin ubicación, la guía.
    const place = F.find(isCity)?.[2] || (picksAddress(id) ? guideInfo(t.guia)?.route?.split('→').pop().trim() : '') || `Guía ${t.guia}`;
    // Como el resumen del cotizador: etiqueta tenue a la izquierda y dato a la derecha. Los datos que se leen juntos comparten fila
    // (tipo y número de documento, dirección y complemento) y una línea separa a la persona, la entrega y el pago.
    const filled = i => ['in', 'dd', 'ta'].includes(F[i]?.[0]) && !!String(V[i] || '').trim();
    const joins = i => (/^tipo de documento/i.test(F[i]?.[1]) && /^número de documento/i.test(F[i + 1]?.[1])) || (/^direcci/i.test(F[i]?.[1]) && /^complemento/i.test(F[i + 1]?.[1]));
    const groups = [[]];
    F.forEach((f, i) => {
      if (f[0] === 'h' || (id === 'vecino' && i === pinIndex(id)) || /^medio de pago$/i.test(f[1])) groups.push([]);
      if (joins(i - 1)) return;
      const label = joins(i) && /^tipo/i.test(f[1]) ? 'Documento' : f[1];
      const values = f[0] === 'ro' ? (isCity(f) ? [] : [`<span class="af-dir-box"><span class="af-dir-val">${esc(f[2])}</span></span>`])
        : [i, joins(i) ? i + 1 : -1].filter(filled).map(stepBoxHTML);
      if (values.length) groups.at(-1).push(`<div class="af-dir-row" data-dir-row="${i}"><span class="af-dir-lbl">${esc(label)}</span><span class="af-dir-vals">${values.join('<span class="af-dir-dot" aria-hidden="true">·</span>')}</span></div>`);
    });
    const rows = groups.filter(group => group.length).map(group => `<div class="af-dir-rows">${group.join('')}</div>`).join('');
    const ask = t.sent ? '' : stepAsk();
    return `<div class="af-dir-head"><span>${esc(place)}</span><strong>${esc(changeTitle(id))}</strong></div>${rows}${ask ? `<p class="af-dir-ask">${esc(ask)}</p>` : ''}`;
  }
  function stepBoxHTML(i) {
    const f = campos(S.tr.form)[i], val = String(S.tr.vals?.[i] || '').trim();
    return `<span class="af-dir-box" data-dir-box="${i}"${editAttrs(i, f[1], val)}><span class="af-dir-val${f[0] === 'ta' ? ' is-text' : ''}">${esc(val)}</span></span>`;
  }
  // Resumen completo: en los términos y ya enviado lleva el resplandor accent de los artifacts finales.
  const stepsReady = () => !!S.tr.sent || !!(fieldDock?.x || nextDockField() || CONFIRM).confirm;
  // Lo que se pide ahora: el dato que muestra el input o, sin input, el que falta.
  function stepAsk() {
    const x = fieldDock?.x || nextDockField() || CONFIRM;
    if (x.confirm) return 'Acepta términos y condiciones';
    const name = x.f[1];
    if (/^retener hasta$/i.test(name)) return 'Selecciona hasta cuándo lo guardamos';
    if (x.city) return 'Elige la ciudad';
    if (x.i === pinIndex()) return `${S.tr.noPin ? 'Digita' : 'Elige'} la ${low(name)}`;
    if (/^complemento$/i.test(name)) return 'Digita el complemento de la dirección';
    return `${x.chips ? 'Selecciona' : 'Digita'} ${articulo(name)} ${low(name)}${x.opt ? ' (opcional)' : ''}`;
  }
  const STEPS_READY = 'Ya tengo todos los datos. Acepta los términos y presiona <b>«Modificar envío»</b>.';
  // Paso del mapa (data-dir-step): 1 = el pin elige la dirección; 2 = el pin queda fijo. El panel no se vuelve a pintar.
  function setDirStep(step) {
    const t = S.tr;
    if (t.dirStep === step) return;
    t.dirStep = step; t.submitTried = false;
    const root = quoteIsland.querySelector('.af-chg-dir');
    if (root) root.dataset.dirStep = String(step);
  }
  // El panel se actualiza en sitio, sin tocar el mapa: los datos nuevos entran suaves, la instrucción cambia y el alto se anima.
  function refreshSteps() {
    const root = quoteIsland.querySelector('.af-chg-steps');
    if (!root || !S.tr?.form) return;
    const body = root.matches('.af-dir') ? root : root.querySelector('.af-dir'), panel = root.querySelector('.af-dir-panel') || root;
    const before = new Map([...body.querySelectorAll('[data-dir-box]')].map(box => [box.dataset.dirBox, box.querySelector('.af-dir-val').textContent]));
    const rowsBefore = new Set([...body.querySelectorAll('[data-dir-row]')].map(row => row.dataset.dirRow));
    body.classList.toggle('is-ready', stepsReady());
    const askBefore = body.querySelector('.af-dir-ask')?.textContent || '';
    const picking = body.querySelector('[data-dir-box].is-picking')?.dataset.dirBox;
    const html = stepsBodyHTML();
    // El mapa se abre al pedir la dirección y se recoge al terminarla: la tarjeta crece o se encoge en el mismo lugar.
    const toggles = root.matches('.af-chg-dir') && root.classList.contains('is-nomap') === mapShown(), cardFrom = toggles ? root.offsetHeight : 0;
    if (toggles) {
      root.getAnimations().forEach(animation => animation.cancel());
      root.classList.toggle('is-nomap', !mapShown());
      if (trackPanelH) sizeTrack(root);
    }
    if (body.innerHTML !== html) {
      const from = toggles ? 0 : panel.offsetHeight;
      body.innerHTML = html;
      if (picking != null) body.querySelector(`[data-dir-box="${picking}"]`)?.classList.add('is-picking');
      if (!calm()) {
        const enter = (node, delay = 0) => node.animate([{opacity: 0, transform: 'translateY(8px)'}, {opacity: 1, transform: 'none'}], {duration: 360, delay, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'});
        body.querySelectorAll('[data-dir-box]').forEach(box => {
          const old = before.get(box.dataset.dirBox), value = box.querySelector('.af-dir-val');
          if (old == null) enter(rowsBefore.has(box.closest('[data-dir-row]').dataset.dirRow) ? box : box.closest('[data-dir-row]'), 60); else if (old !== value.textContent) enter(value);
        });
        const ask = body.querySelector('.af-dir-ask');
        if (ask && ask.textContent !== askBefore) enter(ask, 120);
      }
      // El mapa encuadra el pin con el alto final del panel (y cambia de paso si hace falta): se avisa antes de animarlo.
      root.querySelector('.af-map')?.dispatchEvent(new Event('antonia:panel'));
      animateTrackPanel(panel, from);
    } else root.querySelector('.af-map')?.dispatchEvent(new Event('antonia:panel'));
    if (toggles && !calm()) {
      const opening = !root.classList.contains('is-nomap');
      root.classList.add('is-switching');
      const grow = root.animate([{height: `${cardFrom}px`, offset: 0}, ...(opening ? [] : [{height: `${root.offsetHeight}px`}])], {duration: 520, easing: 'cubic-bezier(.32, .72, 0, 1)'});
      grow.onfinish = grow.oncancel = () => root.classList.remove('is-switching');
    }
    // Con muchos datos, el panel se desliza hasta lo que se pide ahora.
    const toEnd = () => { if (panel !== root) panel.scrollTop = panel.scrollHeight; };
    toEnd(); setTimeout(toEnd, 400);
    updateComposerLabel();
  }
  // Con datos por encima de lo visible, el borde superior del panel se desvanece en vez de cortarlos.
  quoteIsland.addEventListener('scroll', event => {
    if (event.target.matches?.('.af-dir-panel')) event.target.classList.toggle('is-scrolled', event.target.scrollTop > 2);
  }, {capture: true, passive: true});
  // Cambiar ciudad o destinatario: el mapa viaja a la ciudad elegida para ubicar allá la dirección con el pin.
  // La ubicación sale de assets/municipios-coordenadas.js. Si la ciudad no está en la lista, la dirección se escribe sin pin.
  function cityAt(value) {
    const list = window.AntoniaMunicipios || [], name = norm(value);
    const city = list.find(item => cityValue(item) === value || cityLabel(item) === value) || list.find(item => norm(item.name).split(/[\s,]+/).includes(name));
    return window.AntoniaMunicipiosAt?.[city?.code] || null;
  }
  function travelToCity() {
    const t = S.tr, field = dockFields().find(x => x.city), value = field && fieldValue(field.i);
    if (!value || t.mapCity === value) return;
    t.mapCity = value;
    const at = cityAt(value), map = quoteIsland.querySelector('.af-chg-dir .af-map');
    t.noPin = !at;
    if (at && map) { map.__pickAt = at; map.dispatchEvent(new Event('antonia:goto')); }
  }
  // Si la ciudad cambia, la calle que se tomó del pin ya no sirve: se vuelve a pedir. La escrita se conserva.
  function dropPinnedAddress() {
    const t = S.tr, i = pinIndex(), city = dockFields().find(x => x.city);
    if (i >= 0 && t.pinned && t.vals[i] === t.pinned && t.mapCity && t.mapCity !== fieldValue(city.i)) { delete t.vals[i]; t.pinned = ''; }
  }
  // Dirección del punto al que apunta el pin: la calle real sale de OpenStreetMap (Photon; solo viajan las coordenadas del mapa)
  // y la placa se calcula con el formato colombiano «#49 A - 12». Sin respuesta, se arma una dirección de ejemplo.
  const geoCache = new Map();
  function placa(lng, lat) {
    const seed = Math.abs(Math.round(lng * 1e5) * 31 + Math.round(lat * 1e5) * 17);
    return `#${20 + seed % 60}${['', '', ' A', ' B'][(seed >> 3) % 4]} - ${2 + (seed >> 5) % 97}`;
  }
  async function reverseAddress(lng, lat) {
    const key = `${lng.toFixed(5)},${lat.toFixed(5)}`;
    if (geoCache.has(key)) return geoCache.get(key);
    let street = '', number = '';
    try {
      const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 3500);
      const response = await fetch(`https://photon.komoot.io/reverse?lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&limit=1`, {signal: abort.signal});
      clearTimeout(timer);
      const place = (await response.json())?.features?.[0]?.properties || {};
      street = (place.osm_key === 'highway' ? place.name : place.street) || '';
      number = place.housenumber || '';
    } catch {}
    const seed = Math.abs(Math.round(lat * 1e4));
    const address = `${street || `Calle ${30 + seed % 40}`} ${number ? '#' + String(number).replace(/^#\s*/, '').replace(/\s*-\s*/, ' - ') : placa(lng, lat)}`;
    geoCache.set(key, address);
    return address;
  }
  let pickSeq = 0;
  quoteIsland.addEventListener('antonia:pickstart', () => {
    const i = pinIndex();
    if (i < 0) return;
    pickSeq++;
    quoteIsland.querySelector(`[data-dir-box="${i}"]`)?.classList.add('is-picking');
    if (fieldDock?.x.i === i) fieldDock.el.classList.add('is-picking');
  });
  quoteIsland.addEventListener('antonia:picked', async event => {
    const t = S.tr, id = t?.form, i = pinIndex();
    if (i < 0 || !event.detail) return;
    const seq = ++pickSeq;
    const address = normaliza('addr', await reverseAddress(event.detail.lng, event.detail.lat));
    if (seq !== pickSeq || S.tr !== t || t.form !== id) return;
    quoteIsland.querySelector(`[data-dir-box="${i}"]`)?.classList.remove('is-picking');
    fieldDock?.el.classList.remove('is-picking');
    t.pinned = address;
    // Si el input está pidiendo la dirección, la calle del pin aparece ahí para enviarla; si ya va en otro dato, se corrige sola.
    if (fieldDock?.x.i === i) return fieldDock.fill(address);
    (t.vals || (t.vals = {}))[i] = address;
    if (t.errors) delete t.errors[i];
    refreshSteps();
  });
  let keptMapWrap = null;
  // Cambio de pestaña publicado: el mapa se conserva y solo cambia el panel, que anima su altura (380 ms, curva de sheet de iOS).
  function animateTrackPanel(panel, from) {
    const to = panel?.offsetHeight;
    if (from && to && from !== to && !matchMedia('(prefers-reduced-motion: reduce)').matches) panel.animate([{height: `${from}px`}, {height: `${to}px`}], {duration: 380, easing: 'cubic-bezier(.32, .72, 0, 1)'});
  }
  function switchTrackTab(root, tab) {
    const t = S.tr;
    if (!t || t.tab === tab) return;
    const isIsland = root.classList.contains('af-trk-island');
    const panel = root.querySelector(':scope > .af-trk-panel');
    if (!panel) return;
    const from = panel.offsetHeight;
    t.tab = tab;
    const markup = isIsland ? trackIslandHTML() : trackHTML(false);
    const tmp = document.createElement('div');
    tmp.innerHTML = markup;
    const freshPanel = tmp.querySelector('.af-trk-panel');
    root.dataset.view = tab;
    const tabsEl = panel.querySelector(':scope > .af-tabs');
    tabsEl.style.cssText = freshPanel.querySelector(':scope > .af-tabs').style.cssText;
    tabsEl.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.tab === tab)));
    panel.querySelectorAll(':scope > .af-tab-panel, :scope > .af-cta').forEach(el => el.remove());
    panel.append(...[...freshPanel.children].filter(el => el.matches('.af-tab-panel, .af-cta')));
    // El mapa se reencuadra con el alto final del panel: se avisa antes de animarlo.
    root.querySelector('.af-map')?.dispatchEvent(new Event('antonia:panel'));
    animateTrackPanel(panel, from);
    if (isIsland) floatIsland.remember(markup);
  }
  const trackChipsOf = root => root?.parentElement?.querySelector(':scope > .af-guide-chips') || null;
  const trackRootFromChip = el => el.closest('.af-guide-chips')?.parentElement?.querySelector(':scope > .af-trk') || el.closest('.af-trk');
  // Cambia la guía del seguimiento en su lugar: el mapa se conserva y solo cambian los chips y el panel.
  function switchTrackGuide(root, guia) {
    if (!root || !S.tr || !guia) return;
    const panel = root.querySelector(':scope > .af-trk-panel'), from = panel?.offsetHeight;
    S.tr = {guia, tab: S.tr.tab || 'mapa', sheetClosed: S.tr.sheetClosed};
    applyGuideState(guia);
    const markup = trackIslandHTML();
    const tmp = document.createElement('div');
    tmp.innerHTML = markup;
    const fresh = tmp.querySelector('.af-trk');
    const freshChips = tmp.querySelector(':scope > .af-guide-chips'), oldChips = trackChipsOf(root);
    if (oldChips && freshChips) {
      // Solo cambia el chip activo: los chips no se reconstruyen para que la transición sea suave.
      oldChips.querySelectorAll('[data-guide-chip]').forEach(chip => {
        const on = chip.dataset.guideChip === guia;
        chip.classList.toggle('is-active', on);
        chip.querySelector('[data-switch-guia]')?.setAttribute('aria-selected', String(on));
      });
    } else if (freshChips) root.before(freshChips);
    else oldChips?.remove();
    const freshPanel = fresh.querySelector(':scope > .af-trk-panel');
    if (panel && freshPanel) {
      panel.replaceWith(freshPanel);
      freshPanel.animate?.([{opacity: .4, transform: 'translateY(6px)'}, {opacity: 1, transform: 'none'}], {duration: 320, easing: 'cubic-bezier(.32, .72, 0, 1)'});
      animateTrackPanel(freshPanel, from);
    }
    root.dataset.view = S.tr.tab;
    // El mapa se conserva y vuelve a hacer su entrada con la ruta de la nueva guía.
    const mapEl = root.querySelector('.af-map');
    if (mapEl) { mapEl.setAttribute('aria-label', `Mapa interactivo de la ruta ${guideInfo(guia).route}`); mapEl.dispatchEvent(new CustomEvent('antonia:route', {detail: {route: routeKeyFor(guia), progress: trackProgress()}})); }
    root.querySelector('.af-map')?.dispatchEvent(new Event('antonia:panel'));
    syncTrackRec();
    floatIsland.remember(markup);
  }
  // Reconstruye la fila de chips (al quitar o agregar guías): aparece o desaparece el «+» y la «×» del último chip.
  function refreshTrackChips(root) {
    if (!root || !S.tr?.guia) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = guideChipsHTML(S.tr.guia);
    const fresh = tmp.firstElementChild, old = trackChipsOf(root);
    const hadAdd = Boolean(old?.querySelector('[data-add-guia]'));
    if (old && fresh) { fresh.scrollLeft = old.scrollLeft; old.replaceWith(fresh); } else if (fresh) root.before(fresh);
    // El «+» que reaparece (al bajar de 5 guías) brota del último chip como las burbujas del Spotlight de macOS.
    const add = fresh?.querySelector('[data-add-guia]');
    if (add && old && !hadAdd && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      add.animate([
        {opacity: 0, transform: 'translateX(-30px) scale(.35)', filter: 'blur(6px)'},
        {opacity: 1, transform: 'translateX(2px) scale(1.08)', filter: 'blur(0)', offset: .62},
        {opacity: 1, transform: 'translateX(0) scale(.98)', offset: .82},
        {opacity: 1, transform: 'none', filter: 'blur(0)'}
      ], {duration: 620, easing: 'cubic-bezier(.32, .72, 0, 1)', fill: 'backwards'});
    }
    floatIsland.remember(trackIslandHTML());
  }
  function dropTrackGuide(root, guia) {
    const set = S.guideSet || [];
    const index = set.indexOf(guia);
    if (index < 0) return;
    const next = set.filter(item => item !== guia);
    S.guideSet = next.length ? next : null;
    syncTrackRec();
    const chip = trackChipsOf(root)?.querySelector(`[data-guide-chip="${guia}"]`);
    const finish = () => {
      chip?.remove();
      // Si se quita la guía activa, se pasa a la siguiente (o a la anterior si era la última).
      if (S.tr?.guia === guia && next.length) switchTrackGuide(root, next[Math.min(index, next.length - 1)]);
      refreshTrackChips(root);
    };
    if (chip?.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const a = chip.animate([{opacity: 1, transform: 'scale(1)', maxWidth: `${chip.offsetWidth}px`}, {opacity: 0, transform: 'scale(.7)', maxWidth: '0px', marginRight: '-8px'}], {duration: 260, easing: 'cubic-bezier(.32, .72, 0, 1)', fill: 'forwards'});
      a.onfinish = finish;
    } else finish();
  }
  // Expande o colapsa el historial: la altura se anima (curva de sheet de iOS) y los pasos extra entran con fundido.
  function toggleTrackHistory(wrap) {
    if (!wrap || !S.tr) return;
    const list = wrap.querySelector('.af-trk-history'), from = list.offsetHeight;
    S.tr.histOpen = !S.tr.histOpen;
    wrap.classList.toggle('is-open', S.tr.histOpen);
    const button = wrap.querySelector('[data-history-toggle]');
    button.setAttribute('aria-expanded', String(S.tr.histOpen));
    button.setAttribute('aria-label', `${S.tr.histOpen ? 'Contraer' : 'Expandir'} el historial`);
    button.querySelector('img').src = `${A}acc-chevron-${S.tr.histOpen ? 'up' : 'down'}.svg`;
    const to = list.offsetHeight;
    if (!calm() && list.animate) {
      list.animate([{height: `${from}px`}, {height: `${to}px`}], {duration: 420, easing: 'cubic-bezier(.32, .72, 0, 1)'});
      if (S.tr.histOpen) list.querySelectorAll('li.is-extra').forEach((li, i) => li.animate([{opacity: 0, transform: 'translateY(-6px)'}, {opacity: 1, transform: 'none'}], {duration: 360, delay: 60 + i * 40, easing: 'cubic-bezier(.32, .72, 0, 1)', fill: 'backwards'}));
    }
    floatIsland.remember(trackIslandHTML());
  }
  // Zona de agarre de la hoja: el botón y todo el encabezado la despliegan o la recogen, en celular y web.
  let sheetSwiped = false, sheetDrag = null;
  function sheetGrip(target) {
    const grip = target.closest('[data-trk-handle], .af-trk-head, .af-trk-live');
    return grip ? [...grip.closest('.af-trk-panel')?.querySelectorAll('[data-trk-handle]') || []].find(handle => handle.offsetHeight) || null : null;
  }
  quoteIsland.addEventListener('pointerdown', event => {
    const handle = sheetGrip(event.target);
    sheetSwiped = false;
    sheetDrag = handle && S.tr?.guia ? {handle, y: event.clientY} : null;
  });
  // Deslizar hacia arriba despliega y hacia abajo recoge.
  window.addEventListener('pointerup', event => {
    const drag = sheetDrag; sheetDrag = null;
    if (!drag || !drag.handle.isConnected) return;
    const dy = event.clientY - drag.y;
    if (Math.abs(dy) < 24) return;
    sheetSwiped = true;
    setTimeout(() => { sheetSwiped = false; }, 60);
    if (dy < 0 === !!S.tr?.sheetClosed) toggleTrackSheet(drag.handle.closest('.af-trk'));
  });
  window.addEventListener('pointercancel', () => { sheetDrag = null; });
  function toggleTrackSheet(root) {
    const t = S.tr, panel = root?.querySelector(':scope > .af-trk-panel');
    if (!t || !panel) return;
    const from = panel.offsetHeight;
    t.sheetClosed = !t.sheetClosed;
    if (t.sheetClosed) root.dataset.sheet = 'closed'; else delete root.dataset.sheet;
    panel.querySelectorAll('[data-trk-handle]').forEach(handle => handle.setAttribute('aria-expanded', String(!t.sheetClosed)));
    // El mapa se reencuadra con el alto final del panel: se avisa antes de animarlo.
    root.querySelector('.af-map')?.dispatchEvent(new Event('antonia:panel'));
    animateTrackPanel(panel, from);
    if (root.classList.contains('af-trk-island')) floatIsland.remember(trackIslandHTML());
  }

  function trackIslandHTML() {
    const t = S.tr;
    if (t.form) return changeArtifactHTML();
    // Mientras se elige rol o cambio, el seguimiento se queda completo en su lugar; el artifact de cambios aparece con el formulario.
    if (t.modifying && !t.form) return trackHTML(true);
    if (t.modifying) {
      const title = t.picking ? `Cambios Guía ${esc(t.guia)}` : `Guía ${esc(t.guia)}`;
      const roleLabel = t.role ? `<span class="af-island-role-chip">${t.role === 'remitente' ? 'Remitente' : 'Destinatario'}</span>` : '';
      return `<div class="af-island-track-head"><strong>${title}</strong>${roleLabel}</div>`;
    }
    return trackHTML(true);
  }
  // Entrada estilo Apple (apple.com/apple-homeview): fundido suave de abajo hacia arriba, pieza por pieza.
  const RISE_KEYS = [{opacity: 0, transform: 'translateY(32px)'}, {opacity: 1, transform: 'none'}];
  function rise(els, delay = 0) {
    if (!els.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    els.forEach((el, i) => el.animate(RISE_KEYS, {duration: 900, delay: delay + i * 90, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards'}));
  }
  // Componentes del cotizador y de cambios en el chat (el seguimiento conserva su propia entrada).
  function riseTurn(block) {
    const cards = [...block.children].filter(el => !el.matches('.af-agent, .af-trk, .af-guide-cards, .af-guide-list') && !el.querySelector('.af-trk'));
    rise(cards, 120);
    // Dentro de cada tarjeta, sus piezas también entran en cascada.
    cards.forEach(card => rise([...card.querySelectorAll(':scope > .af-qcard-body > *:not([hidden]):not([data-parcel-options]):not([data-service-options]), [data-parcel-options] > *, [data-service-options] > *')], 260));
  }
  // En el artifact solo entra lo nuevo: las piezas que ya estaban (mismo tipo) se actualizan sin animar.
  let islandKeys = new Set();
  function riseIsland() {
    const keyOf = el => `${el.className}|${el.dataset.islandChange || ''}`;
    const kids = [...quoteIsland.children];
    const keys = new Set(kids.map(keyOf));
    const fresh = kids.filter(el => !islandKeys.has(keyOf(el)) && !el.matches('.af-island-head, .af-trk, .af-trk-island') && !el.querySelector('.af-trk'));
    islandKeys = keys;
    rise(fresh.flatMap(el => el.matches('.af-island-change') ? [...el.children] : [el]));
  }
  function renderQuoteIsland(animate = true) {
    if (!quoteIslandOpen || trackDock) return;
    if (VIVO.tipo === 'rastreo' && S.tr?.guia) {
      // Los cambios con dirección usan el mismo mapa del seguimiento: el nodo se traslada (no se vuelve a crear) y solo se reencuadra.
      const oldWrap = floatIsland.element.querySelector('.af-trk-map:not(.af-chg-map) .af-map-wrap, .af-chg-dir .af-map-wrap');
      floatIsland.setContent(trackIslandHTML());
      const newWrap = floatIsland.element.querySelector('.af-chg-dir .af-map-wrap');
      if (oldWrap && newWrap && oldWrap !== newWrap && oldWrap.querySelector('.af-map[data-ready]')) {
        newWrap.replaceWith(oldWrap);
        requestAnimationFrame(() => oldWrap.querySelector('.af-map')?.dispatchEvent(new Event('antonia:panel')));
      }
      riseIsland();
      mountPointsMap();
      if (trackPanelH) { const trkEl = floatIsland.element.querySelector('.af-trk-map'); if (trkEl) sizeTrack(trkEl); }
      else if (floatIsland.element.querySelector('.af-chg-map')) requestAnimationFrame(fitTrackIsland);
      updateDockTitle();
      return;
    }
  }
  quoteIsland.addEventListener('click', event => {
    if (event.target.closest('.af-island-processes')) { processMenuAnchor = 'header'; processMenuOpen = !processMenuOpen; refreshProcessMenu(); placePin(); return; }
    const switchChip = event.target.closest('[data-switch-guia]');
    if (switchChip && S.tr?.guia) { if (switchChip.dataset.switchGuia !== S.tr.guia) switchTrackGuide(trackRootFromChip(switchChip), switchChip.dataset.switchGuia); return; }
    const addChip = event.target.closest('[data-add-guia]');
    if (addChip && S.tr?.guia) {
      // El input se activa para escribir las guías adicionales (se agregan a esta misma consulta).
      S.addingGuides = true;
      updateComposerLabel();
      input.focus({preventScroll: true});
      return;
    }
    const dropChip = event.target.closest('[data-drop-guia]');
    if (dropChip && S.tr?.guia) { dropTrackGuide(trackRootFromChip(dropChip), dropChip.dataset.dropGuia); return; }
    const historyToggle = event.target.closest('[data-history-toggle]');
    if (historyToggle && S.tr?.guia) { toggleTrackHistory(historyToggle.closest('.af-trk-history-wrap')); return; }
    const station = event.target.closest('[data-track-station]');
    if (station && S.tr?.guia) { showTrackStep(station.closest('[data-track-steps]'), Number(station.dataset.trackStation)); return; }
    // En la hoja inferior se despliega y se recoge desde la barrita o desde el encabezado.
    const sheetHandle = sheetGrip(event.target);
    if (sheetHandle && S.tr?.guia) {
      if (sheetSwiped) { sheetSwiped = false; return; } toggleTrackSheet(sheetHandle.closest('.af-trk')); return; }
    const tab = event.target.closest('[data-tab]');
    if (tab && S.tr?.guia) {
      const root = tab.closest('.af-trk');
      if (root) switchTrackTab(root, tab.dataset.tab);
      return;
    }
    if (event.target.closest('[data-modify]') && S.tr?.guia) {
      modify();
      return;
    }
    if (event.target.closest('[data-vermas-verify]') && S.tr?.guia && !S.busy) {
      S.tr.want = 'vermas';
      S.tr.auth = 'role';
      userBubble('Recibir código');
      agent('Para ver los datos completos del envío necesito validar tu identidad. Indícame si eres <b>remitente</b> o <b>destinatario</b>:', [], [{t: 'role-chips'}, {t: 'alert', html: 'Por seguridad, solo quien envía o recibe el paquete puede ver esta información.'}]);
      return;
    }
    if (event.target.closest('[data-toggle-envio]') && S.tr?.guia) {
      S.tr.envioOpen = S.tr.envioOpen === false;
      renderQuoteIsland(true);
      return;
    }
    const switchGuia = event.target.closest('[data-switch-guia]');
    if (switchGuia && S.tr) {
      S.tr.guia = switchGuia.dataset.switchGuia;
      renderQuoteIsland(true);
      return;
    }
    // Tocar un dato del resumen lo trae al input para corregirlo.
    const editRow = event.target.closest('[data-edit-field]');
    if (editRow && S.tr?.form && !S.busy) { syncFieldDock({edit: Number(editRow.dataset.editField)}); return; }
    const cityButton = event.target.closest('[data-island-city]');
    if (cityButton) { islandCityKey = islandCityKey === cityButton.dataset.islandCity ? null : cityButton.dataset.islandCity; islandCityQuery = ''; renderQuoteIsland(); quoteIsland.querySelector('[data-island-city-search]')?.focus(); return; }
    if (event.target.closest('[data-island-swap]')) { [routeDraft.o, routeDraft.d] = [routeDraft.d, routeDraft.o]; renderQuoteIsland(); return; }
    const city = event.target.closest('[data-island-city-value]');
    if (city && islandCityKey) { routeDraft[islandCityKey] = city.dataset.islandCityValue; islandCityKey = null; islandCityQuery = ''; if (routeDraft.o && routeDraft.d) completeRoute({...routeDraft}); else renderQuoteIsland(); return; }
    const parcel = event.target.closest('[data-island-parcel]');
    if (parcel && S.step === 2) { const size = PARCEL_SIZES.find(item => item.id === parcel.dataset.islandParcel); if (!size) return; const dims = size.dims?.slice() || null; const vol = dims ? dims[0] * dims[1] * dims[2] / 5000 : 0; finishParcel({name:size.label, kg:size.max, weightLabel:size.weight, dims, vol, bill:Math.max(size.max, vol)}); return; }
    if (event.target.closest('[data-island-continue]') && S.step === 3) { confirmQuoteDetails(Number(quoteIsland.querySelector('[data-island-value]').value)); return; }
    const service = event.target.closest('[data-island-service]');
    if (service && S.step === 4) choose(Number(service.dataset.islandService), false);
  });
  // Con cursor o teclado, la estación se consulta al pasar por ella y al salir vuelve el paso actual.
  for (const type of ['pointerover', 'focusin']) quoteIsland.addEventListener(type, event => {
    const station = event.pointerType !== 'touch' && event.target.closest?.('[data-track-station]');
    if (station) showTrackStep(station.closest('[data-track-steps]'), Number(station.dataset.trackStation));
  });
  for (const type of ['pointerout', 'focusout']) quoteIsland.addEventListener(type, event => {
    const root = event.pointerType !== 'touch' && event.target.closest?.('[data-track-steps]');
    if (root && !root.contains(event.relatedTarget)) showTrackStep(root);
  });
  quoteIsland.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[data-edit-field]')) { event.preventDefault(); event.target.click(); }
  });
  quoteIsland.addEventListener('input', event => {
    if (event.target.matches('[data-island-city-search]')) { islandCityQuery = event.target.value; quoteIsland.querySelector('.af-island-city-list').innerHTML = islandCityOptions(); }
    if (event.target.matches('[data-island-value]')) { S.d.value = Number(event.target.value); quoteIsland.querySelector('[data-island-value-output]').textContent = fmt(S.d.value); event.target.style.setProperty('--quote-progress', `${100 * (S.d.value - 45000) / (2000000 - 45000)}%`); }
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
  let processMenuAnchor = 'header';
  function vivoCardHTML() {
    if (VIVO.tipo === 'cotizacion' && S.d.route) {
      return cardHTML(S.quote ? 'result' : 'summary', true).replace('class="af-card af-quote-card', 'class="af-card af-quote-card af-vcard');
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
    if ((S.step > 0 || quoteSavedStep > 0) && !S.quote && quoteIsland.isConnected) {
      items.push({id: 'quote', title: 'Cotización', detail: S.d.route ? `${S.d.route.o} → ${S.d.route.d} · ${quoteStage()}` : 'Origen y destino', card: quoteIsland});
    }
    const t = S.tr;
    if (t?.guia && !t.modifying && PROCESS_REFS.trackingGuide === t.guia && PROCESS_REFS.tracking?.isConnected) {
      items.push({id: 'tracking', title: 'Seguimiento', detail: `Guía ${t.guia} · ${estado()[0]}`, card: PROCESS_REFS.tracking});
    }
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
    headerProcess?.setAttribute('aria-expanded', 'false');
  }
  function refreshProcessMenu() {
    const items = processItems();
    const tag = pinEl.querySelector('.af-pin-processes');
    tag.hidden = items.length < 2;
    tag.querySelector('[data-process-count]').textContent = String(items.length);
    if (headerProcess) {
      const count = headerProcess.querySelector('.header-process-count');
      count.hidden = items.length < 2;
      count.textContent = String(items.length);
      headerProcess.setAttribute('aria-expanded', String(processMenuOpen && items.length > 1));
    }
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
  function scrollIslandIntoView() {
    requestAnimationFrame(() => {
      if (floatIsland.element.hidden) return;
      followArtifact();
    });
  }
  // Cada artifact terminado se conserva en el chat: cuando llega otro, el anterior queda fijo en su lugar.
  let liveArtifactKey = '', liveArtifactLabel = '';
  function artifactKeyNow() {
    if (VIVO.tipo === 'rastreo' && S.tr?.form) return `change:${S.tr.guia}`;
    return '';
  }
  function artifactLabelNow() {
    return `Cambios · Guía ${S.tr?.guia || ''}`;
  }
  // Quita el artifact vivo sin conservar copia en el chat (para regenerarlo más abajo).
  function discardIsland() {
    trackLeaving?.();
    pointsMap = null;
    floatIsland.remember(null);
    floatIsland.setOpen(false);
    islandKeys = new Set();
    liveArtifactKey = '';
  }
  function retireIsland() {
    trackLeaving?.();
    pointsMap = null;
    const el = floatIsland.element;
    if (!el.hidden && el.isConnected && quoteIsland.childElementCount) {
      const kept = document.createElement('section');
      kept.className = 'float-island is-kept';
      kept.dataset.artifactLabel = liveArtifactLabel || artifactLabelNow();
      kept.setAttribute('aria-label', el.getAttribute('aria-label') || 'Artifact');
      kept.style.cssText = el.style.cssText;
      kept.innerHTML = '<div class="float-island__surface"><div class="float-island__content af-island-quote"></div></div>';
      kept.querySelector('.float-island__content').append(...quoteIsland.childNodes);
      el.before(kept);
    }
    floatIsland.remember(null);
    floatIsland.setOpen(false);
    islandKeys = new Set();
    liveArtifactKey = '';
  }
  function quoteInProgressCard() {
    if (!(S.step >= 1 && S.step < 5 && !S.quote)) return null;
    const cards = [...conv.querySelectorAll('.af-turn .af-quote-card[data-quote-step]')];
    return cards.at(-1) || null;
  }
  function chatArtifacts() {
    const list = [...conv.querySelectorAll('.float-island.is-kept')].map(el => ({el, label: el.dataset.artifactLabel}));
    if (!floatIsland.element.hidden && floatIsland.element.isConnected && liveArtifactKey) list.push({el: floatIsland.element, label: liveArtifactLabel});
    quoteRecs.forEach(rec => { if (rec.turn?.isConnected) list.push({el: rec.turn, rec, label: `Cotización · ${rec.d.route.o} → ${rec.d.route.d}`}); });
    trackRecs.forEach(rec => { if (rec.turn?.isConnected) list.push({el: rec.turn, rec, track: true, label: trackLabel(rec)}); });
    // La cotización en construcción también cuenta: lleva a su tarjeta más reciente en el chat.
    const building = quoteInProgressCard();
    if (building) list.push({el: building.closest('.af-turn') || building, label: `Cotización · ${S.d.route ? `${S.d.route.o} → ${S.d.route.d}` : routeDraft.o || routeDraft.d ? `${routeDraft.o || 'Origen'} → ${routeDraft.d || 'Destino'}` : 'En curso'} · en curso`});
    list.sort((a, b) => a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    return list;
  }
  function paintIsland() {
    syncSteps();
    syncQuotes();
    if (home.classList.contains('is-chat')) {
      const nextKey = artifactKeyNow();
      if (liveArtifactKey && nextKey !== liveArtifactKey) retireIsland();
      if (nextKey && nextKey !== liveArtifactKey) { liveArtifactKey = nextKey; liveArtifactLabel = artifactLabelNow(); }
    }
    if (!siteHeader || !headerProcess) return;
    const active = Boolean(VIVO.tipo && home.classList.contains('is-chat'));
    const quoteActive = active && VIVO.tipo === 'cotizacion' && S.step > 0;
    const trackActive = active && VIVO.tipo === 'rastreo' && Boolean(S.tr?.guia);
    // La cotización y el seguimiento viven sobre el input (openQuote, openTrack); aquí solo se muestran los cambios.
    const quoteReady = quoteActive && S.step >= 5 && Boolean(S.quote);
    const islandShouldOpen = trackActive && quoteIslandOpen && Boolean(S.tr.form);
    const wasIslandOpen = !floatIsland.element.hidden && floatIsland.element.dataset.morphing !== 'close';
    if (quoteActive) quoteSavedStep = S.step;
    const wasProcess = siteHeader.classList.contains('is-process');
    const fromWidth = siteHeader.getBoundingClientRect().width;
    // El header ya no se modifica en ningún momento (sin modo «proceso»); los artifacts se eligen desde el botón del input.
    const showProcessHeader = false;
    siteHeader.classList.toggle('is-process', showProcessHeader);
    floatIsland.setWidth(trackActive ? (S.tr?.form && S.tr.form !== 'dir' && !campos(S.tr.form).some(f => f[0] === 'dd' && /punto inter/i.test(f[1])) ? 496 : 656) : 560);
    floatIsland.setLabel(trackActive ? (S.tr?.form ? 'Cambio de envío' : 'Seguimiento de envío') : 'Cotización de envío');
    if (islandShouldOpen && trackDock) closePanel(false);
    if (islandShouldOpen) trackLeaving?.();
    if (!trackDock && !trackLeaving) floatIsland.setOpen(islandShouldOpen);
    // Cotización y cambios viven en el input: barra mínima que se despliega y se cierra.
    // Excepción: el seguimiento de envío se muestra en el chat, no en el input.
    // Sin artifact acoplado al input: cotización, seguimiento y cambios se muestran en el chat.
    const dockOpen = false;
    if (dockOpen) {
      islandSlot.remove();
      islandSlot.style.minHeight = '';
      const kind = dockKind();
      if (!islandDocked || kind !== lastDockKind) setDockExpanded(kind === 'change');
      lastDockKind = kind;
      composerDock.dataset.kind = kind;
      islandDocked = true;
      dockInner.append(floatIsland.element);
      drawDockFrame();
    } else {
      islandDocked = false;
      lastDockKind = null;
      islandSlot.style.minHeight = '';
      islandSlot.remove();
      setDockExpanded(false);
    }
    composerDock.hidden = !dockOpen;
    headerProcess.hidden = !showProcessHeader;
    // Botón del input: visible siempre que haya un artifact construido; lleva al punto del chat donde está.
    // Cada artifact nuevo (otra cotización, otra guía, un cambio) entra animado y deja el badge hasta que lo visitas.
    const artifactKey = trackActive || quoteReady ? (trackActive ? `${S.tr?.modifying ? 'change' : 'track'}:${S.tr?.guia}` : `quote:${S.quote?.svc?.name ? 'r' : ''}${quoteSerial}`) : '';
    const inChat = home.classList.contains('is-chat');
    headerArtifact.hidden = !inChat || !(trackActive || quoteRecs.length || trackRecs.length || conv.querySelector('.float-island.is-kept') || quoteInProgressCard());
    if (inChat) {
      if (artifactKey && artifactKey !== lastArtifactKey) {
        headerArtifact.classList.remove('is-new');
        void headerArtifact.offsetWidth;
        headerArtifact.classList.add('is-new', 'has-badge');
      } else if (!artifactKey) headerArtifact.classList.remove('is-new', 'has-badge');
      lastArtifactKey = artifactKey;
    } else headerArtifact.classList.remove('is-new');
    const goLabel = trackActive ? (S.tr?.modifying ? 'Ir al cambio de envío' : 'Ir al seguimiento de envío') : 'Ir a la cotización';
    headerArtifact.setAttribute('aria-label', goLabel);
    headerArtifact.title = goLabel;
    if (islandShouldOpen) renderQuoteIsland(wasIslandOpen);
    lastIslandBottom = 0;
    // Sin salto al artifact: la acción del usuario se queda siempre a la misma altura.
    conv.style.paddingTop = (active && !headerProcess.hidden) ? `${Math.ceil(siteHeader.getBoundingClientRect().bottom + 72)}px` : '';
    const animateWidth = () => {
      if (wasProcess === showProcessHeader || matchMedia('(prefers-reduced-motion: reduce)').matches || !siteHeader.animate) return;
      const toWidth = siteHeader.getBoundingClientRect().width;
      if (Math.abs(toWidth - fromWidth) > 2) {
        siteHeader.animate([{width: `${fromWidth}px`}, {width: `${toWidth}px`}], {duration: 420, easing: 'cubic-bezier(0.32, 0.72, 0, 1)'});
      }
      const targetContent = showProcessHeader ? headerProcess : siteHeader.querySelector('.header-nav');
      targetContent?.animate(
        [{opacity: 0, transform: 'scale(0.96)'}, {opacity: 1, transform: 'scale(1)'}],
        {duration: 220, delay: 80, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards'}
      );
    };
    if (!active) { animateWidth(); return; }
    const t = S.tr;
    let title, detail;
    if (VIVO.tipo === 'cotizacion') {
      title = 'Cotización';
      const route = S.d.route ? `${S.d.route.o} → ${S.d.route.d}` : 'Origen y destino';
      detail = `${route} · ${quoteStage()}`;
      if (S.quote) detail = `${route} · ${fmt(S.quote.p.total)}`;
    } else if (t?.modifying) {
      title = 'Cambio de envío';
      detail = `Guía ${t.guia} · ${t.changeDone ? 'Solicitud recibida' : changeStage()}`;
    } else {
      title = 'Seguimiento';
      detail = `Guía ${t?.guia || ''} · ${t?.addr ? 'Cambio de dirección solicitado' : estado()[0]}`;
    }
    headerProcess.querySelector('.header-process-title').textContent = title;
    headerProcess.querySelector('.header-process-detail').textContent = detail;
    headerProcess.setAttribute('aria-label', `${title}: ${detail}. Ver artifact en el chat`);
    animateWidth();
  }
  function paintVivo() {
    vivoEl.querySelector('.af-vivo-c').innerHTML = vivoCardHTML();
    pinEl.querySelector('.af-pin-t').innerHTML = pinText();
    pinEl.classList.toggle('is-quote', VIVO.tipo === 'cotizacion');
    pinEl.setAttribute('aria-label', 'Tu envío: ver detalle');
    refreshProcessMenu();
    paintIsland();
    if (vsheet.classList.contains('open')) vsheet.querySelector('.af-vs-c').innerHTML = vivoCardHTML();
  }
  function watchCard(card) {
    VIVO.card = card;
    VIVO.obs?.disconnect();
    if (!card) return;
    VIVO.obs = new IntersectionObserver(([en]) => {
      if (en.isIntersecting) VIVO.seen = true;
      pinEl.classList.toggle('visible', VIVO.tipo !== 'cotizacion' && !en.isIntersecting);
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
    pinEl.classList.remove('visible');
    placePin();
  }
  function sinVivo() {
    unmountRouteDock(false); unmountParcelDock(false); unmountValueDock(false); unmountFieldDock(false); unmountOtpDock(false); unmountRoleDock(false);
    VIVO.tipo = null; VIVO.card = null; VIVO.obs?.disconnect();
    quoteIslandOpen = false; quoteAutoOpened = false;
    closePanel(false);
    if (!conv.children.length) { quoteRecs = []; trackRecs = []; }
    PROCESS_REFS.quote = PROCESS_REFS.tracking = PROCESS_REFS.change = PROCESS_REFS.trackingGuide = PROCESS_REFS.changeGuide = null;
    closeProcessMenu(); processMenu.innerHTML = '';
    document.body.classList.remove('af-vivo-on'); pinEl.classList.remove('visible');
    vivoEl.querySelector('.af-vivo-c').innerHTML = '';
    paintIsland();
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
    if (processMenuOpen && processMenuAnchor === 'header' && siteHeader?.classList.contains('is-process')) {
      processMenu.style.top = `${siteHeader.getBoundingClientRect().bottom + 10}px`;
      processMenu.style.bottom = 'auto';
      processMenu.classList.add('from-header');
    } else {
      processMenu.style.top = 'auto';
      processMenu.style.bottom = `${Math.max(16, vh - pinRect.top + 8)}px`;
      processMenu.classList.remove('from-header');
    }
  }
  function syncChatSpacing() {
    if (!home.classList.contains('is-chat')) return;
    fitQuote();
    if (trackDock) fitTrackIsland();
    placePin();
    setBottomSpace();
    if (artifactHeld) followArtifact(500);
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
      processMenuAnchor = 'pin';
      processMenuOpen = !processMenuOpen;
      refreshProcessMenu(); placePin(); syncChatSpacing();
    } else irAlVivo();
  });
  // Con más de un artifact, el botón abre un menú para elegir a cuál ir en el chat.
  const artifactMenu = document.createElement('div');
  artifactMenu.className = 'artifact-menu';
  artifactMenu.setAttribute('role', 'menu');
  artifactMenu.setAttribute('aria-label', 'Ir a un artifact del chat');
  headerArtifact?.after(artifactMenu);
  const closeArtifactMenu = () => { artifactMenu.classList.remove('is-open'); headerArtifact?.setAttribute('aria-expanded', 'false'); };
  function goToArtifact({el, rec, track}) {
    closeArtifactMenu();
    if (rec) { if (!S.busy) (track ? openTrack : openQuote)(rec); return; }
    if (el === followEl()) return followArtifact();
    markProgramScroll(1200);
    el.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'});
  }
  headerArtifact?.addEventListener('click', () => {
    headerArtifact.classList.remove('has-badge');
    if (artifactMenu.classList.contains('is-open')) return closeArtifactMenu();
    const list = chatArtifacts();
    if (list.length <= 1) {
      if (list[0]) return goToArtifact(list[0]);
      if (!(VIVO.tipo === 'rastreo' && S.tr?.guia) && S.step > 0) VIVO.tipo = 'cotizacion';
      if (!quoteIslandOpen) { quoteIslandOpen = true; paintIsland(); }
      return scrollIslandIntoView();
    }
    artifactMenu.innerHTML = list.map((item, i) => {
      const [kind, ...rest] = String(item.label || 'Artifact').split(' · ');
      // Mismo componente que el proceso del header: punto accent, título, detalle y flecha.
      return `<button type="button" role="menuitem" data-artifact-index="${i}" style="--i:${i}"><span class="am-dot" aria-hidden="true"></span><span class="am-copy"><b>${esc(kind)}</b><span>${esc(rest.join(' · '))}</span></span><svg class="am-arrow" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></button>`;
    }).reverse().join('');
    artifactMenu._items = list;
    artifactMenu.classList.add('is-open');
    headerArtifact.setAttribute('aria-expanded', 'true');
    artifactMenu.querySelector('button')?.focus({preventScroll: true});
  });
  artifactMenu.addEventListener('click', event => {
    const item = event.target.closest('[data-artifact-index]');
    const target = item && artifactMenu._items?.[Number(item.dataset.artifactIndex)];
    if (target) goToArtifact(target);
  });
  artifactMenu.addEventListener('keydown', event => { if (event.key === 'Escape') { closeArtifactMenu(); headerArtifact.focus(); } });
  document.addEventListener('pointerdown', event => {
    if (artifactMenu.classList.contains('is-open') && !artifactMenu.contains(event.target) && !headerArtifact.contains(event.target)) closeArtifactMenu();
  });
  headerProcess?.addEventListener('click', () => {
    if (VIVO.tipo === 'cotizacion' && S.step > 0) { quoteIslandOpen = true; paintIsland(); return; }
    const items = processItems();
    if (items.length > 1) {
      processMenuAnchor = 'header';
      processMenuOpen = !processMenuOpen;
      refreshProcessMenu(); placePin(); syncChatSpacing();
    } else irAlVivo();
  });
  processMenu.addEventListener('click', event => {
    const option = event.target.closest('[data-process-index]');
    if (!option) return;
    const item = processItems()[Number(option.dataset.processIndex)];
    if (!item) return;
    if (item.id === 'quote') { S.step = quoteSavedStep || S.step || 1; VIVO.tipo = 'cotizacion'; quoteIslandOpen = true; paintIsland(); closeProcessMenu(); return; }
    setVivo('rastreo', item.card);
    irAlVivo(item.card);
  });
  const quoteInfoTimers = new WeakMap();
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-quote-info]');
    if (trigger) {
      const tooltip = trigger.parentElement.querySelector('.af-quote-tooltip');
      if (tooltip) {
        clearTimeout(quoteInfoTimers.get(trigger));
        tooltip.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        quoteInfoTimers.set(trigger, setTimeout(() => {
          tooltip.hidden = true;
          trigger.setAttribute('aria-expanded', 'false');
          quoteInfoTimers.delete(trigger);
        }, 2000));
      }
    }
    if (processMenuOpen && !event.target.closest('.af-pin') && !event.target.closest('.header-process') && !event.target.closest('.af-island-processes') && !event.target.closest('.af-process-menu')) {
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
  // Salir temporalmente del chat conserva el proceso; volver al inicio lo limpia.
  new MutationObserver(() => {
    if (conv.hidden || !conv.children.length) return sinVivo();
    if (!home.classList.contains('is-chat')) closeProcessMenu();
    syncKeyboard();
    paintIsland();
    syncChatSpacing();
    // De vuelta en el chat, la distancia al input se ajusta a los 24 px exactos.
    if (home.classList.contains('is-chat') && !artifactHeld && atChatEnd()) followArtifact(300);
  })
    .observe(home, {attributes: true, attributeFilter: ['class']});
  new MutationObserver(() => { if (!conv.children.length) sinVivo(); }).observe(conv, {childList: true});
  // Cada respuesta revisa si trae una tarjeta clave; si no, refresca el resumen actual (p. ej. tras un cambio de dirección).
  function syncVivo(block) {
    const trk = block.querySelector('.af-trk');
    if (trk) return setVivo('rastreo', trk);
    if (S.step > 0 && (VIVO.tipo === 'cotizacion' || !S.tr?.guia)) { VIVO.tipo = 'cotizacion'; document.body.classList.add('af-vivo-on'); paintVivo(); return; }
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
  updateComposerLabel();
  form.addEventListener('submit', () => {
    const text = input.value.trim();
    pending = text || null;
    S.voiceTurn = !!(text && S.voicePending); S.voicePending = false;
  }, true);
  form.addEventListener('submit', () => {
    if (!pending) return;
    const text = pending; pending = null;
    closePanel();
    setTimeout(() => handle(text), 0);
  });
  form.addEventListener('genui:voice-submit', () => { S.voicePending = true; });
  conv.addEventListener('click', e => {
    if (e.target.closest('.float-island')) return;
    const step = e.target.closest('.af-step');
    if (step) return stepClick(e, step);
    const accToggle = e.target.closest('[data-acc-toggle]');
    if (accToggle) {
      const card = accToggle.closest('.af-acc');
      const open = !card.classList.contains('is-open');
      card.classList.toggle('is-open', open);
      accToggle.setAttribute('aria-expanded', String(open));
      accToggle.setAttribute('aria-label', open ? 'Ocultar guías' : 'Mostrar guías');
      accToggle.querySelector('img').src = `${A}acc-chevron-${open ? 'up' : 'down'}.svg`;
      return;
    }
    const removeGuia = e.target.closest('[data-remove-guia]');
    if (removeGuia) {
      const card = removeGuia.closest('[data-guide-list]');
      removeGuia.closest('[data-guide-row]').remove();
      const left = card.querySelectorAll('[data-guide-row]').length;
      if (left) card.querySelector('[data-guide-count]').textContent = `Tus ${left} envío${left === 1 ? '' : 's'}`;
      else card.remove();
      return;
    }
    const trackGuia = e.target.closest('[data-track-guia]');
    if (trackGuia && !S.busy) {
      const guia = trackGuia.dataset.trackGuia;
      userBubble(`Mi guía es ${guia}`);
      handle(guia);
      return;
    }
    if (e.target.closest('[data-cancel-change]')) return cancelChangeForm();
    const svcCard = e.target.closest('[data-svc-card]');
    if (svcCard && !S.busy) {
      const idx = Number(svcCard.dataset.svcCard);
      const svc = SERVICES[idx];
      if (!svc) return;
      S.d.serviceIndex = idx;
      S.quote = {svc, p: price(svc, S.d)};
      svcCard.closest('.af-svc-cards')?.querySelectorAll('[data-svc-card]').forEach(btn => { btn.setAttribute('aria-pressed', String(btn === svcCard)); });
      quoteIslandOpen = true;
      paintVivo();
      return;
    }
    const parcelChoice = e.target.closest('[data-parcel-size]');
    if (parcelChoice && !parcelChoice.disabled && S.step >= 2 && !S.busy) {
      const size = PARCEL_SIZES.find(entry => entry.id === parcelChoice.dataset.parcelSize);
      if (!size) return;
      parcelChoice.closest('[data-parcel-options]').querySelectorAll('[data-parcel-size]').forEach(button => { button.setAttribute('aria-pressed', String(button === parcelChoice)); button.disabled = true; });
      return chooseParcel(parcelItem(size));
    }
    const routeCity = e.target.closest('[data-route-city]');
    if (routeCity) return openCityPicker(routeCity);
    const role = e.target.closest('[data-role]');
    if (role && !role.disabled && S.tr?.auth === 'role' && !S.busy) return pickRole(role.dataset.role);
    const next = e.target.closest('[data-quote-continue]');
    if (next && !next.disabled && S.step === 3) { const card = next.closest('.af-quote-controls'); return confirmQuoteDetails(Number(card.querySelector('[data-quote-range]').value), !!S.d.cod, card); }
    const feesToggle = e.target.closest('[data-toggle-fees="chat"]');
    if (feesToggle) {
      chatFeesOpen = !chatFeesOpen;
      const resultCard = feesToggle.closest('.af-quote-result');
      const feesEl = resultCard?.querySelector('.af-fees');
      if (feesEl) feesEl.hidden = !chatFeesOpen;
      feesToggle.setAttribute('aria-expanded', String(chatFeesOpen));
      return;
    }
    const opt = e.target.closest('[data-opt]'); if (opt && !opt.disabled && S.tr && S.tr.picking) return chooseOpt(opt.dataset.opt);
    const bubbleDd = e.target.closest('[data-bubble-dd]');
    if (bubbleDd && !bubbleDd.disabled && S.tr?.form && !S.busy) {
      bubbleDd.closest('.af-bubble-chips')?.querySelectorAll('[data-bubble-dd]').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn === bubbleDd));
      });
      return formReply(bubbleDd.dataset.ddVal || bubbleDd.textContent);
    }
    const tab = e.target.closest('[data-tab]');
    if (tab && S.tr) {
      const card = tab.closest('.af-trk');
      if (card) switchTrackTab(card, tab.dataset.tab);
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
      updateComposerLabel();
      return;
    }
    if (e.target.closest('[data-modify]')) modify();
  });
  // Mientras se digita en el chat una cifra válida, el monto y el slider suben animados hasta ella.
  input.addEventListener('input', () => {
    clearTimeout(valueTypingTimer);
    if (!valueDock || valueWriting || S.busy) return;
    const text = input.value.trim();
    if (!/^\$?\s*[\d.,\s]+$/.test(text)) return;
    const n = normalizeDeclaredAmount(text), {box} = valueDock;
    if (!Number.isFinite(n) || n < VMIN || n > VMAX) return;
    valueTypingTimer = setTimeout(() => animateValueSlider(box, n), 220);
  });
  const onField = e => {
    if (e.target.matches('[data-declared-input]')) {
      const errEl = e.target.closest('.af-value-card')?.querySelector('[data-value-error]');
      if (errEl) errEl.hidden = true;
      return;
    }
    if (e.target.matches('[data-otp-digit]')) {
      if (e.type !== 'input') return;
      const form = e.target.closest('[data-otp-form]'), digits = [...form.querySelectorAll('[data-otp-digit]')];
      const index = digits.indexOf(e.target), value = e.target.value.replace(/\D/g, '');
      if (value && form.classList.contains('is-error')) otpAlert(form);
      if (value.length > 1) {
        const start = value.length >= digits.length ? 0 : index;
        [...value].slice(0, digits.length - start).forEach((digit, i) => { digits[start + i].value = digit; });
        digits[Math.min(start + value.length, digits.length - 1)].focus();
      } else {
        e.target.value = value;
        window.AntoniaOtp?.digit(e.target);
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
    updateComposerLabel();
  };
  // Las casillas del código viven en el input o, con la voz activa, en la conversación.
  const onCode = (type, handler) => {
    conv.addEventListener(type, handler);
    interaction.addEventListener(type, e => { if (e.target.closest?.('[data-otp-form]')) handler(e); });
  };
  onCode('input', onField);
  onCode('change', onField);
  onCode('keydown', e => {
    if (!e.target.matches('[data-otp-digit]') || e.key !== 'Backspace' || e.target.value) return;
    const digits = [...e.target.closest('[data-otp-form]').querySelectorAll('[data-otp-digit]')];
    const previous = digits[digits.indexOf(e.target) - 1];
    if (previous) { previous.focus(); previous.value = ''; e.preventDefault(); }
  });
  onCode('paste', e => {
    if (!e.target.matches('[data-otp-digit]')) return;
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    const form = e.target.closest('[data-otp-form]'), digits = [...form.querySelectorAll('[data-otp-digit]')];
    const start = pasted.length >= digits.length ? 0 : digits.indexOf(e.target);
    [...pasted].slice(0, digits.length - start).forEach((value, i) => { digits[start + i].value = value; });
    otpAlert(form);
    digits[Math.min(start + pasted.length, digits.length - 1)].focus();
    verifyCompletedOtp(form);
  });
  // Código a medias: si la persona sale de las casillas (no de la pestaña), se avisa sin gastar un intento.
  function warnIncompleteOtp(form) {
    const inputs = [...form.querySelectorAll('[data-otp-digit]')], filled = inputs.filter(input => input.value).length;
    if (filled < inputs.length && !inputs[0].disabled && S.tr?.auth === 'otp' && !S.busy) otpAlert(form, 'Completa los 6 dígitos del código para continuar.');
  }
  onCode('focusout', e => {
    if (!e.target.matches('[data-otp-digit]')) return;
    const form = e.target.closest('[data-otp-form]');
    setTimeout(() => {
      if (!form.isConnected || !document.hasFocus() || form.contains(document.activeElement)) return;
      if ([...form.querySelectorAll('[data-otp-digit]')].some(input => input.value)) warnIncompleteOtp(form);
    }, 0);
  });
  function verifyCompletedOtp(form) {
    const inputs = [...form.querySelectorAll('[data-otp-digit]')];
    const code = inputs.map(input => input.value).join('');
    if (inputs.every(input => !input.disabled && /^\d$/.test(input.value)) && S.tr?.auth === 'otp' && !S.busy) otpStep(code);
  }
  onCode('submit', e => {
    if (e.target.matches('[data-otp-form]')) {
      e.preventDefault();
      warnIncompleteOtp(e.target);
      verifyCompletedOtp(e.target);
      return;
    }
    if (!e.target.closest('.af-frm')) return;
    e.preventDefault(); e.stopPropagation();
    if (S.tr && S.tr.form && formOk()) openConfirm();
  });
})();
