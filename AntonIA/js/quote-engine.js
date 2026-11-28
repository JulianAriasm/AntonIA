// Motor local y determinista. No consulta servicios ni representa tarifas reales.
(() => {
  'use strict';
  const STEPS = Object.freeze({LANDING: 'LANDING', CHAT_ACTIVE: 'CHAT_ACTIVE', COLLECTING_DATA: 'COLLECTING_DATA', SHOWING_RATES: 'SHOWING_RATES', SUMMARY: 'SUMMARY', SUCCESS: 'SUCCESS'});
  const CITIES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena', 'Bucaramanga', 'Pereira', 'Manizales', 'Aracataca', 'Santa Marta', 'Cúcuta', 'Pasto', 'Tunja', 'Villavicencio'];
  const DELIVERY_OPTIONS = Object.freeze([
    Object.freeze({value: 'PRISON', label: 'CENTROS PENITENCIARIOS', text: 'Centros penitenciarios'}),
    Object.freeze({value: 'ADDRESS', label: 'ENTREGA EN DIRECCION', text: 'Entrega en dirección'}),
    Object.freeze({value: 'MILITARY', label: 'GUARNICION MILITAR', text: 'Guarnición militar'}),
    Object.freeze({value: 'OFFICE', label: 'RECLAME EN OFICINA', text: 'Reclame en oficina'})
  ]);
  const VALUE_LIMITS = Object.freeze({min: 45000, max: 8754525});
  const RATE_SERVICES = Object.freeze([
    {id: 'express', name: 'Mensajería expresa', icon: 'truck-fast', multiplier: 1.35, days: '1 día hábil aprox.'},
    {id: 'standard', name: 'Entregas PRO', icon: 'box', multiplier: 1, days: '2–3 días hábiles'},
    {id: 'judicial', name: 'Notificaciones Judiciales', icon: 'judge', multiplier: 1.2, days: '1–2 días hábiles'},
    {id: 'filing', name: 'Radicado', icon: 'document', multiplier: 1.15, days: '2–3 días hábiles'},
    {id: 'ground', name: 'Carga terreste', icon: 'truck', multiplier: .9, days: '3–5 días hábiles'},
    {id: 'cargo-express', name: 'Carga Express', icon: 'truck-time', multiplier: 1.5, days: '1–2 días hábiles'}
  ].map(Object.freeze));
  // Referencias compartidas con las cards CAOS; son aproximaciones, nunca medidas reales inferidas.
  const PARCEL_REFERENCES = Object.freeze([
    {id: 'book', label: 'Libro', dimensions: [16, 15, 33]},
    {id: 'shoe-box', label: 'Caja de zapatos', dimensions: [42, 38, 50]},
    {id: 'mini-fridge', label: 'Mini nevera', dimensions: [20, 100, 164]}
  ].map(item => Object.freeze({...item, dimensions: Object.freeze(item.dimensions)})));
  function estimateParcel(data, patch = {}) {
    const keys = ['length', 'width', 'height'];
    const provided = new Set(data.dimensionsProvided || (data.dimensionsEstimated ? [] : keys.filter(key => data.dimensions[key] !== null)));
    for (const key of Object.keys(patch.dimensions || {})) provided.add(key);
    const product = normalize(data.contents);
    const preset = PARCEL_REFERENCES.find(item => item.id === (/nevera|minibar|frigobar|refrigerador/.test(product) ? 'mini-fridge' : /\b(libros?|documentos?|documentacion|sobre|cuadernos?|revistas?|carpeta)\b/.test(product) ? 'book' : 'shoe-box'));
    const dimensions = {...data.dimensions};
    if (product) keys.forEach((key, index) => { if (!provided.has(key)) dimensions[key] = preset.dimensions[index]; });
    const estimated = Boolean(product) && keys.some(key => !provided.has(key));
    const assumptions = (data.assumptions || []).filter(note => !/^Medidas (?:aproximadas|de ejemplo)/.test(note));
    if (estimated) assumptions.push(`Medidas aproximadas: referencia ${preset.label.toLowerCase()} (${keys.map(key => dimensions[key]).join(' × ')} cm). Puedes ajustarlas en el resumen.`);
    return {...data, dimensions, dimensionsProvided: [...provided], dimensionsEstimated: estimated, dimensionsPreset: estimated ? preset.id : null, assumptions};
  }
  const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // Conserva también números no finitos para que la validación no los convierta en datos ausentes.
  const clone = value => Array.isArray(value) ? value.map(clone) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)])) : value;
  const freeze = value => {
    if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
    return value;
  };
  const emptyData = () => ({origin: '', destination: '', zone: 'URBAN', packageType: 'PACKAGE', deliveryType: 'ADDRESS', contents: '', dimensions: {length: null, width: null, height: null}, weight: null, declaredValue: null, assumptions: []});
  const initial = () => ({currentStep: STEPS.LANDING, userType: 'INEXPERIENCED', quoteData: emptyData(), stage: 'route', rates: [], selectedRateId: null, issues: [], blocked: false, order: null, directSummary: false, revision: 0});
  const demoData = () => ({origin: 'Bogotá', destination: 'Medellín', zone: 'URBAN', packageType: 'PACKAGE', deliveryType: 'ADDRESS', contents: 'Ropa', dimensions: {length: 20, width: 15, height: 10}, weight: 3, declaredValue: 150000, assumptions: []});
  const restricted = /\b(explosivos?|armas?|municiones?|gasolina|inflamables?|drogas?|venenos?|mercancia prohibida|mercancia restringida)\b/;

  // Los límites, el divisor volumétrico y los importes son reglas EXCLUSIVAS de esta simulación.
  function assess(data) {
    const issues = [];
    if (data.declaredValue !== null && (!Number.isFinite(data.declaredValue) || data.declaredValue < VALUE_LIMITS.min || data.declaredValue > VALUE_LIMITS.max)) issues.push({code: 'VALUE', severity: 'error', blocking: true, title: 'Valor comercial inválido', description: 'Para esta simulación ingresa un valor entre $45.000 y $8.754.525 COP. Corrígelo antes de calcular tarifas.'});
    if (data.weight !== null && (!Number.isFinite(data.weight) || data.weight <= 0)) issues.push({code: 'WEIGHT_INPUT', severity: 'error', blocking: true, title: 'Peso inválido', description: 'El peso debe ser un número positivo y finito en kilogramos.'});
    if (Object.values(data.dimensions).some(n => n !== null && (!Number.isFinite(n) || n <= 0))) issues.push({code: 'SIZE_INPUT', severity: 'error', blocking: true, title: 'Medidas inválidas', description: 'Cada lado debe ser un número positivo y finito en centímetros.'});
    if (restricted.test(normalize(data.contents))) issues.push({code: 'RESTRICTED', severity: 'error', blocking: true, title: 'Mercancía restringida', description: 'El contenido indicado está bloqueado en esta simulación. Cambia la mercancía para poder cotizar; no se puede generar una guía con este contenido.'});
    if (data.weight > 30) issues.push({code: 'WEIGHT', severity: 'warning', blocking: true, title: 'Peso excedido', description: 'Esta demo admite paquetes de hasta 30 kg. Una carga mayor requiere una evaluación especial. Ajusta el peso para continuar en este flujo.'});
    const dims = Object.values(data.dimensions);
    const isMiniReference = PARCEL_REFERENCES[2].dimensions.every((value, i) => value === dims[i]);
    if ((!isMiniReference && dims.some(n => n > 150)) || dims.reduce((a, b) => a + Number(b || 0), 0) > 300) issues.push({code: 'SIZE', severity: 'warning', blocking: true, title: 'Carga sobredimensionada', description: 'El paquete supera los límites de simulación: 150 cm por lado o 300 cm al sumar sus lados. Ajusta las medidas para continuar.'});
    if (data.zone === 'RURAL') issues.push({code: 'RURAL', severity: 'warning', blocking: false, title: 'Entrega extendida', description: 'La estimación incluye $5.000 de recargo rural y un plazo mayor. La cobertura y la fecha son simuladas; no confirman un servicio real.'});
    return issues;
  }
  function stageFor(data) {
    if (!data.origin || !data.destination) return 'route';
    if (!data.contents || !(data.weight > 0) || Object.values(data.dimensions).some(n => !(n > 0))) return 'parcel';
    if (!(data.declaredValue >= VALUE_LIMITS.min) || (data.requireSchedule && !data.deliveryRequested)) return 'value';
    return null;
  }
  function calculateRates(data) {
    const volume = data.dimensions.length * data.dimensions.width * data.dimensions.height / 5000;
    const chargedWeight = Math.ceil(Math.max(data.weight, volume) * 10) / 10;
    const base = 12000 + Math.ceil(chargedWeight) * 1500 + (normalize(data.origin) === normalize(data.destination) ? 1800 : 4800);
    return RATE_SERVICES.map(service => {
      const freight = Math.round(base * service.multiplier / 100) * 100;
      const surcharge = data.zone === 'RURAL' ? 5000 : 0;
      const insurance = Math.max(900, Math.round(data.declaredValue * .006));
      const tax = Math.round((freight + surcharge) * .19);
      return {...service, delivery: data.zone === 'RURAL' ? (['express', 'cargo-express'].includes(service.id) ? '3–5 días hábiles' : '5–7 días hábiles') : service.days, freight, surcharge, insurance, tax, total: freight + surcharge + insurance + tax, chargedWeight};
    });
  }
  function advance(state, text) {
    state.issues = assess(state.quoteData);
    state.blocked = state.issues.some(i => i.blocking);
    state.selectedRateId = null; state.order = null; state.rates = [];
    const stage = stageFor(state.quoteData);
    if (state.blocked) {
      state.currentStep = STEPS.COLLECTING_DATA; state.userType = 'EDGE_CASE'; state.stage = stage || 'parcel';
      return {state, response: {view: 'blocked', text: text || 'Hay una condición que debemos corregir antes de cotizar. No generaré un envío mientras siga bloqueada.'}};
    }
    if (stage) {
      state.currentStep = STEPS.COLLECTING_DATA; state.stage = stage;
      const missing = stage === 'route' ? [!state.quoteData.origin && 'ciudad de origen', !state.quoteData.destination && 'ciudad de destino'] : stage === 'parcel' ? [!state.quoteData.contents && 'contenido', !(state.quoteData.weight > 0) && 'peso'] : [!(state.quoteData.declaredValue >= VALUE_LIMITS.min) && 'valor comercial', state.quoteData.requireSchedule && !state.quoteData.deliveryRequested && 'cuándo lo necesitas'];
      return {state, response: {view: stage, text: text || `Conservé los datos de tu solicitud. Falta completar: ${missing.filter(Boolean).join(', ')}.`}};
    }
    state.currentStep = STEPS.SHOWING_RATES; state.stage = 'rates'; state.rates = calculateRates(state.quoteData);
    if (state.directSummary) {
      state.selectedRateId = state.quoteData.requestedService || 'standard';
      state.currentStep = STEPS.SUMMARY;
      return {state, response: {view: 'summary', text: `Preparé el resumen con los datos de tu solicitud: ${state.quoteData.origin} → ${state.quoteData.destination}. La tarifa y el plazo son estimados; revisa los datos antes de generar el envío.${state.quoteData.dimensionsEstimated ? ' ' + state.quoteData.assumptions.find(note => note.startsWith('Medidas aproximadas')) : ''}`}};
    }
    return {state, response: {view: 'rates', text: text || `Esta es la cotización con los datos que me diste: ${state.quoteData.origin} → ${state.quoteData.destination} · ${state.quoteData.packageType === 'DOCUMENT' ? 'Documentos' : 'Paquete'} ${state.quoteData.weight} kg.`}};
  }

  function spokenNumbers(text) {
    const units = {cero:0, un:1, uno:1, una:1, dos:2, tres:3, cuatro:4, cinco:5, seis:6, siete:7, ocho:8, nueve:9, diez:10, once:11, doce:12, trece:13, catorce:14, quince:15, dieciseis:16, diecisiete:17, dieciocho:18, diecinueve:19, veinte:20, veintiuno:21, veintidos:22, veintitres:23, veinticuatro:24, veinticinco:25, veintiseis:26, veintisiete:27, veintiocho:28, veintinueve:29, treinta:30, cuarenta:40, cincuenta:50, sesenta:60, setenta:70, ochenta:80, noventa:90, cien:100, ciento:100, doscientos:200, trescientos:300, cuatrocientos:400, quinientos:500, seiscientos:600, setecientos:700, ochocientos:800, novecientos:900};
    const atom = '(?:' + Object.keys(units).join('|') + '|mil|millon|millones)';
    const value = phrase => { let total=0, part=0; for (const word of phrase.trim().split(/\s+/)) { if (word === 'mil') {total += (part || 1)*1000;part=0;} else if (/^millon/.test(word)) {total=(total+part || 1)*1000000;part=0;} else part += units[word] || 0; } return total+part; };
    text = text.replace(new RegExp('\\b(' + atom + '(?: (?:y )?' + atom + ')*) (?:coma|punto) (' + atom + ')\\b', 'g'), (_, a, b) => value(a) + '.' + value(b));
    return text.replace(new RegExp('\\b' + atom + '(?: (?:y )?' + atom + ')*\\b', 'g'), (phrase, offset) => /^(mil|millon|millones)$/.test(phrase) && /\d[.,\d]*\s*$/.test(text.slice(0, offset)) ? phrase : String(value(phrase)));
  }

  // Los números se leen según su contexto: 45,000 COP no son 45 kg ni una fecha.
  function readNumber(raw, money = false) {
    const value = String(raw).replace(/[.,]+$/, '');
    if (money || !/^[-+]?0[.,]/.test(value)) {
      if (/^[-+]?\d{1,3}(?:[.,]\d{3})+$/.test(value)) return Number(value.replace(/[.,]/g, ''));
    }
    return Number(value.replace(',', '.'));
  }
  function parsePrompt(text, context = {}) {
    const original = normalize(text), plain = spokenNumbers(original.replace(/(?:medio|media)\s+(?:kilogramo|kilo|kg)\b/g, '0.5 kg'));
    const result = {dimensions: {}}, data = context.data || {}, missing = key => data[key] === null || data[key] === undefined || data[key] === '';
    const last = (source, pattern) => [...source.matchAll(pattern)].at(-1);
    const cityName = value => CITIES.find(city => normalize(city) === value.trim()) || value.trim().replace(/\b\w/g, letter => letter.toUpperCase());
    // No se convierten números en nombres propios (Dosquebradas / Tres Esquinas).
    const route = original.match(/\bdesde\s+([a-zñ ]{2,60}?)\s+(?:a|hasta|hacia)\s+([a-zñ ]{2,60}?)(?=\s+(?:con|para|que|de \d|peso|pesa|quiero|necesito)|[,.;]|$)/) || original.match(/^de\s+([a-zñ ]{2,60}?)\s+(?:a|hasta|hacia)\s+([a-zñ ]{2,60}?)(?=\s+(?:con|para|que|de \d|peso|pesa)|[,.;]|$)/);
    if (route) { result.origin = cityName(route[1]); result.destination = cityName(route[2]); }
    const hits = [...original.matchAll(new RegExp('\\b(' + CITIES.map(normalize).join('|') + ')\\b', 'g'))].map(hit => ({city: CITIES.find(city => normalize(city) === hit[1]), index: hit.index}));
    for (const hit of hits) {
      const before = original.slice(Math.max(0, hit.index - 55), hit.index);
      if (/\b(?:origen(?:\s+(?:es|a|por|sera))?|desde|sale de|salgo de|recoger en|de)\s*[:=]?\s*$/.test(before)) result.origin = hit.city;
      else if (/\b(?:destino(?:\s+(?:es|a|por|sera))?|hasta|hacia|para|a)\s*[:=]?\s*$/.test(before)) result.destination = hit.city;
    }
    if (hits.length >= 2) { result.origin ||= hits[0].city; result.destination ||= hits[1].city; }
    else if (hits.length === 1 && !result.origin && !result.destination) result[data.destination && !data.origin ? 'origin' : 'destination'] = hits[0].city;
    // Respuestas breves al dato pendiente, sin volver a solicitar toda la ruta.
    if (!hits.length && !route && context.stage === 'route' && /^[a-zñ ]{2,60}$/.test(original.trim()) && !/\b(hola|enviar|envio|quiero|necesito|gracias|ropa|zapatos|flores|libros?|documentos?|juguetes|nevera|kg|kilos?)\b/.test(original)) {
      if (data.origin && !data.destination) result.destination = cityName(original);
      else if (data.destination && !data.origin) result.origin = cityName(original);
    }
    const weight = last(plain, /(-?\d+(?:[.,]\d+)?)\s*(kilogramos?|kilos?|kgs?|gramos?|grs?|g)\b(?:\s+y\s+(medio|media))?/g);
    if (weight) result.weight = (readNumber(weight[1]) + (weight[3] ? .5 : 0)) / (/^g/.test(weight[2]) ? 1000 : 1);
    if (!weight) { const stated = last(plain, /\b(?:pesan?|(?:el )?peso(?: del (?:paquete|envio))?)\s*(?:es |de )?(-?\d+(?:[.,]\d+)?)(?=\s*(?:y\b|[,.;]|$))/g); if (stated) result.weight = readNumber(stated[1]); }
    const mixedWeight = last(plain, /(\d+(?:[.,]\d+)?)\s*(?:kilos?|kilogramos?|kg)\s+(?:con|y)\s+(\d+)\s*(?:gramos?|gr|g)\b/g);
    const mixedStated = last(plain, /\bpeso\s*(?:es |de )?(\d+(?:[.,]\d+)?)\s+(?:con|y)\s+(\d+)\s*(?:gramos?|gr|g)\b/g);
    if (mixedStated) result.weight = readNumber(mixedStated[1]) + Number(mixedStated[2]) / 1000;
    if (mixedWeight) result.weight = readNumber(mixedWeight[1]) + Number(mixedWeight[2]) / 1000;
    if (!weight && /\b(?:un )?kilo y medio\b/.test(original)) result.weight = 1.5;
    const metric = (number, unit = 'cm') => readNumber(number) * (/^(m|metro|metros)$/.test(unit) ? 100 : /^(mm|milimetro|milimetros)$/.test(unit) ? .1 : 1);
    const dims = last(plain, /(-?\d+(?:[.,]\d+)?)\s*(cm|centimetros?|mm|milimetros?|m|metros?)?\s*(?:[x×*]|por)\s*(-?\d+(?:[.,]\d+)?)\s*(cm|centimetros?|mm|milimetros?|m|metros?)?\s*(?:[x×*]|por)\s*(-?\d+(?:[.,]\d+)?)\s*(cm|centimetros?|mm|milimetros?|m|metros?)?\b/g);
    if (dims) ['length', 'width', 'height'].forEach((key, i) => { result.dimensions[key] = metric(dims[1 + i*2], dims[2 + i*2] || dims[6] || 'cm'); });
    for (const [key, label] of [['length', 'largo'], ['width', 'ancho'], ['height', 'alto']]) {
      const before = last(plain, new RegExp(label + '\\s*(?:es|de|:|=)?\\s*(-?\\d+(?:[.,]\\d+)?)\\s*(cm|centimetros?|mm|milimetros?|m|metros?)?\\b', 'g'));
      const after = last(plain, new RegExp('(-?\\d+(?:[.,]\\d+)?)\\s*(cm|centimetros?|mm|milimetros?|m|metros?)?\\s*(?:de\\s+)?' + label + '\\b', 'g'));
      const match = !before || (after && after.index > before.index) ? after : before;
      if (match) result.dimensions[key] = metric(match[1], match[2]);
    }
    const declared = last(plain, /(?:\b(?:valor(?:\s+(?:declarado|comercial))?|valen?|cuestan?|cuesta|costo del producto|precio(?: del producto)?|valorad[oa]s? en|asegurar(?:lo)? por|declarar)\s*(?:(?:es|de|en|por)\s*)?[:=]?\s*\$?\s*|\$\s*)(-?\d[\d.,]*)(?:\s*(millones?|mil|k)\b)?/g);
    const currency = declared || last(plain, /(-?\d[\d.,]*)(?:\s*(millones?|mil|k))?\s*(?:pesos|cop)\b/g);
    if (currency) result.declaredValue = readNumber(currency[1], true) * (/^(mil|k)$/.test(currency[2]) ? 1000 : currency[2] ? 1000000 : 1);
    if (/\b(rural|vereda|finca|corregimiento)\b/.test(original)) result.zone = 'RURAL';
    if (/\b(urbano|urbana|en la ciudad|en ciudad|no (?:es )?rural)\b/.test(original)) result.zone = 'URBAN';
    if (/\b(sobre|documentos?|documentacion)\b/.test(original)) result.packageType = 'DOCUMENT';
    // Una corrección de producto sustituye la mención anterior; las mercancías restringidas siguen bloqueadas.
    const correction = original.split(/\b(?:sino|mas bien|en realidad|quise decir|mejor|perdon)\b/).at(-1);
    const productTerms = ['caja de zapatos', 'mini nevera', 'nevera pequena', 'minibar', 'frigobar', 'computador', 'computadora', 'portatil', 'laptop', 'flores', 'libros', 'libro', 'documentacion', 'documentos', 'sobre', 'celular', 'telefono', 'televisor', 'zapatos', 'tenis', 'repuestos', 'alimentos', 'juguetes', 'ropa', 'regalo'];
    const productText = new RegExp('\\b(' + productTerms.join('|') + ')\\b').test(correction) || restricted.test(correction) ? correction : original;
    const restrictedMatch = productText.match(restricted);
    if (restrictedMatch) result.contents = restrictedMatch[0];
    else {
      const products = [...productText.matchAll(new RegExp('\\b(' + productTerms.join('|') + ')\\b', 'g'))];
      if (products.length) result.contents = [...new Set(products.map(match => match[0]))].join(' y ');
      else {
        const product = productText.match(/\b(?:envi(?:ar|a|are|o)|mand(?:ar|a|are)|llevar|contenido(?: es)?)\s+(?:un |una |unos |unas |una caja (?:con|de) )?(.+?)(?=\s+(?:desde|de [a-z]+ a|a |para |que pes|pes[ao]|con (?:un )?peso|valor|valen?)|[,.;]|$)/);
        if (product && !/^(paquete|algo|envio|un paquete|una caja)$/.test(product[1])) result.contents = product[1].trim().slice(0, 120);
      }
    }
    const when = last(plain, /\b(pasado manana|manana|hoy|urgente|lo antes posible|esta semana|(?:el |este |proximo |para el )?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)|(?:en|dentro de) \d+ dias?|sin (?:prisa|afan)|cuando (?:puedan|sea posible)|(?:para |el )?\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|(?:para |el )?\d{1,2} de (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre))\b/g);
    if (when) result.deliveryRequested = when[0].replace('manana', 'mañana').replace('miercoles', 'miércoles').replace('sabado', 'sábado');
    if (/\b(sin prisa|sin afan|no (?:es )?urgente|economico|estandar|normal)\b/.test(plain)) result.requestedService = 'standard';
    else if (/\b(urgente|express|expres|rapido|hoy|manana|lo antes posible)\b/.test(plain)) result.requestedService = 'express';
    for (const [pattern, type] of [[/oficina/, 'OFFICE'], [/guarnicion|militar/, 'MILITARY'], [/penitenciari|carcel/, 'PRISON'], [/direccion|domicilio/, 'ADDRESS']]) if (pattern.test(plain)) result.deliveryType = type;
    const bare = plain.trim().replace(/^(?:son|es|pesa|pesan|el peso es|vale|valen)\s+/, '').replace(/[.!]$/, '');
    if (/^-?\d+(?:[.,]\d+)*\s*(?:mil|millones?)?$/.test(bare)) {
      if (context.stage === 'parcel' && missing('weight') && result.weight === undefined) result.weight = readNumber(bare);
      else if (context.stage === 'value' && missing('declaredValue') && result.declaredValue === undefined) {
        const amount = bare.match(/^(-?\d[\d.,]*)(?:\s*(mil|millones?))?$/);
        result.declaredValue = readNumber(amount[1], true) * (amount[2] === 'mil' ? 1000 : amount[2] ? 1000000 : 1);
      }
    }
    if (context.stage === 'parcel' && missing('contents') && !result.contents && !Object.keys(result.dimensions).length && !result.weight && /^[a-zñ ]{2,100}$/.test(original) && !when && !hits.length) result.contents = original.trim();
    return result;
  }
  function mergeData(data, patch) {
    return estimateParcel({...data, ...patch, dimensions: {...data.dimensions, ...patch.dimensions}, assumptions: data.assumptions || []}, patch);
  }
  function validation(stage, raw) {
    const data = {}, errors = {};
    if (stage === 'route') {
      for (const key of ['origin', 'destination']) {
        data[key] = String(raw[key] || '').trim();
        if (data[key].length < 2 || data[key].length > 80) errors[key] = 'Escribe una ciudad entre 2 y 80 caracteres.';
      }
      data.zone = raw.zone === 'RURAL' ? 'RURAL' : 'URBAN'; data.packageType = raw.packageType === 'DOCUMENT' ? 'DOCUMENT' : 'PACKAGE';
    } else if (stage === 'parcel') {
      data.contents = String(raw.contents || '').trim();
      if (data.contents.length < 2 || data.contents.length > 120) errors.contents = 'Describe el contenido entre 2 y 120 caracteres.';
      data.weight = Number(String(raw.weight ?? '').replace(',', '.')); data.dimensions = {};
      if (!Number.isFinite(data.weight) || data.weight <= 0 || data.weight > 10000) errors.weight = 'Ingresa un peso positivo válido, en kg.';
      for (const key of ['length', 'width', 'height']) {
        if (raw[key] === undefined || raw[key] === null || raw[key] === '') continue;
        data.dimensions[key] = Number(String(raw[key]).replace(',', '.'));
        if (!Number.isFinite(data.dimensions[key]) || data.dimensions[key] <= 0 || data.dimensions[key] > 10000) errors[key] = 'Ingresa una medida positiva en cm.';
      }
    } else if (stage === 'value') {
      data.declaredValue = Number(raw.declaredValue);
      if (!Number.isFinite(data.declaredValue) || data.declaredValue < VALUE_LIMITS.min || data.declaredValue > VALUE_LIMITS.max) errors.declaredValue = 'Usa un valor entre $45.000 y $8.754.525 COP para la simulación.';
      if (raw.deliveryType !== undefined) {
        if (DELIVERY_OPTIONS.some(option => option.value === raw.deliveryType)) data.deliveryType = raw.deliveryType;
        else errors.deliveryType = 'Selecciona una opción de entrega válida.';
      }
      if (raw.deliveryRequested !== undefined) { data.deliveryRequested = String(raw.deliveryRequested).trim().slice(0, 100); if (!data.deliveryRequested) errors.deliveryRequested = 'Indica cuándo quieres enviar.'; }
    } else errors.form = 'Este paso ya no está disponible.';
    return {data, errors};
  }
  function selected(state) { return state.rates.find(rate => rate.id === state.selectedRateId); }
  // Los modales editan un borrador completo y lo confirman de forma atómica.
  // Una entrada inválida conserva la cotización, la tarifa y su revisión anteriores.
  function updateSummary(previous, action) {
    if (previous.currentStep !== STEPS.SUMMARY) return {state: previous, stale: true};
    const values = action.values && typeof action.values === 'object' ? action.values : {};
    const current = previous.quoteData, owns = key => Object.prototype.hasOwnProperty.call(values, key);
    let patch = {}, errors = {};
    if (action.stage === 'route') {
      const raw = Object.fromEntries(['origin', 'destination', 'zone', 'packageType'].map(key => [key, owns(key) ? values[key] : current[key]]));
      const result = validation('route', raw); patch = result.data; errors = result.errors;
    } else if (action.stage === 'parcel') {
      const raw = {contents: current.contents, weight: current.weight, ...current.dimensions, declaredValue: current.declaredValue, deliveryType: current.deliveryType};
      if (owns('dimensions')) {
        if (!values.dimensions || typeof values.dimensions !== 'object' || Array.isArray(values.dimensions)) errors.dimensions = 'Ingresa medidas válidas para el paquete.';
        else for (const key of ['length', 'width', 'height']) if (Object.prototype.hasOwnProperty.call(values.dimensions, key)) raw[key] = values.dimensions[key];
      }
      for (const key of ['contents', 'weight', 'length', 'width', 'height', 'declaredValue', 'deliveryType']) if (owns(key)) raw[key] = values[key];
      const parcel = validation('parcel', raw), value = validation('value', raw);
      patch = {...parcel.data, ...value.data}; errors = {...errors, ...parcel.errors, ...value.errors};
    } else if (action.stage === 'service') {
      const result = validation('value', {declaredValue: current.declaredValue, deliveryType: owns('deliveryType') ? values.deliveryType : current.deliveryType});
      patch = {deliveryType: result.data.deliveryType}; errors = result.errors;
    } else errors.form = 'Esta sección del resumen no está disponible.';
    if (Object.keys(errors).length) return {state: previous, errors};

    if (current.dimensionsEstimated && patch.dimensions && Object.entries(patch.dimensions).every(([key, value]) => value === current.dimensions[key])) patch.dimensions = Object.fromEntries((current.dimensionsProvided || []).map(key => [key, current.dimensions[key]]));
    const data = mergeData(current, patch), issues = assess(data);
    const issueFields = {VALUE: 'declaredValue', WEIGHT_INPUT: 'weight', SIZE_INPUT: 'dimensions', RESTRICTED: 'contents', WEIGHT: 'weight', SIZE: 'dimensions'};
    for (const issue of issues.filter(issue => issue.blocking)) errors[issueFields[issue.code] || 'form'] = issue.description;
    if (stageFor(data)) errors.form = 'Completa los datos del envío antes de guardar el resumen.';
    if (Object.keys(errors).length) return {state: previous, errors};

    const rates = calculateRates(data);
    const rateId = action.stage === 'service' ? action.rateId ?? values.rateId ?? previous.selectedRateId : previous.selectedRateId;
    if (!rates.some(rate => rate.id === rateId)) return {state: previous, errors: {rateId: 'Selecciona una tarifa disponible para el envío.'}};
    const state = {...clone(previous), quoteData: data, rates, selectedRateId: rateId, issues, blocked: false, order: null};
    return {state, response: {view: 'summary', text: 'Actualicé el resumen con los datos que guardaste.'}};
  }
  function reduce(previous, action) {
    let state = clone(previous);
    if (action.type === 'RESET') return {state: initial(), response: null};
    if (action.type === 'START_CHAT') { if (state.currentStep === STEPS.LANDING) state.currentStep = STEPS.CHAT_ACTIVE; return {state, response: null}; }
    if (action.expectedRevision !== undefined && action.expectedRevision !== state.revision) return {state: previous, stale: true};
    if (action.type === 'UPDATE_SUMMARY') return updateSummary(previous, action);
    if (action.type === 'MESSAGE' || action.type === 'VOICE_MESSAGE') {
      if (action.type === 'VOICE_MESSAGE') state.directSummary = true;
      const text = String(action.text || '').trim(), plain = normalize(text), command = plain.split(/\s/)[0];
      if (['/power', '/step', '/rural', '/error'].includes(command)) {
        state = {...initial(), revision: previous.revision, currentStep: STEPS.CHAT_ACTIVE};
        if (command === '/step') return advance(state);
        state.quoteData = demoData(); state.userType = 'POWER_USER';
        if (command === '/rural') { state.userType = 'EDGE_CASE'; state.quoteData.zone = 'RURAL'; state.quoteData.destination = 'Aracataca'; }
        if (command === '/error') { state.userType = 'EDGE_CASE'; state.quoteData.contents = 'Explosivos'; }
        return advance(state);
      }
      if (/^\//.test(plain)) return {state, response: {view: 'help', text: 'Puedes probar /power, /step, /rural o /error. También puedes describir el envío con tus propias palabras.'}};
      if (state.currentStep === STEPS.SHOWING_RATES && /^(express|expres|estandar)$/.test(plain)) return reduce(state, {type: 'SELECT_RATE', rateId: plain.startsWith('exp') ? 'express' : 'standard'});
      if (state.currentStep === STEPS.SUMMARY && /^(generar|confirmar)/.test(plain)) return {state, response: {view: 'summary', text: 'Revisa el desglose y pulsa «Generar envío» para crear tu guía de demostración.'}};
      const fresh = state.currentStep === STEPS.SUCCESS || /^(hola[!. ]*|quiero enviar[!. ]*)$/.test(plain);
      if (fresh) state = {...initial(), revision: previous.revision, currentStep: STEPS.CHAT_ACTIVE};
      if (action.type === 'VOICE_MESSAGE') { state.directSummary = true; state.quoteData.requireSchedule = true; }
      delete state.editingStage;
      const patch = parsePrompt(text, {data: state.quoteData, stage: state.stage}); state.quoteData = mergeData(state.quoteData, patch);
      if (state.quoteData.origin && state.quoteData.destination && state.quoteData.weight > 0) state.userType = state.quoteData.zone === 'RURAL' || restricted.test(normalize(state.quoteData.contents)) || state.quoteData.weight > 30 ? 'EDGE_CASE' : 'POWER_USER';
      if (/\b(rural|vereda|finca|corregimiento)\b/.test(plain) || restricted.test(plain)) state.userType = 'EDGE_CASE';
      return advance(state);
    }
    if (action.type === 'SUBMIT_STEP') {
      if (state.currentStep !== STEPS.COLLECTING_DATA || state.stage !== action.stage) return {state: previous, stale: true};
      const result = validation(action.stage, action.values);
      if (Object.keys(result.errors).length) return {state: previous, errors: result.errors};
      state.quoteData = mergeData(state.quoteData, result.data); delete state.editingStage;
      return advance(state);
    }
    if (action.type === 'EDIT') {
      if (!['route', 'parcel', 'value'].includes(action.stage) || state.currentStep === STEPS.SUCCESS) return {state: previous, stale: true};
      state.currentStep = STEPS.COLLECTING_DATA; state.stage = action.stage; state.editingStage = action.stage; state.selectedRateId = null; state.rates = []; state.order = null;
      return {state, response: {view: action.stage, text: 'Actualicemos estos datos. Volveré a calcular las tarifas antes de generar el envío.'}};
    }
    if (action.type === 'SELECT_RATE') {
      if (state.currentStep !== STEPS.SHOWING_RATES || state.blocked || !state.rates.some(r => r.id === action.rateId)) return {state: previous, stale: true};
      state.selectedRateId = action.rateId; state.currentStep = STEPS.SUMMARY;
      return {state, response: {view: 'summary', text: `Elegiste ${selected(state).name}. Revisa tu envío y el desglose antes de generar la guía de demostración.`}};
    }
    if (action.type === 'RECALCULATE') {
      if (state.currentStep !== STEPS.SUMMARY) return {state: previous, stale: true};
      return advance(state, 'Puedes elegir otra alternativa para los mismos datos.');
    }
    if (action.type === 'GENERATE') {
      if (state.currentStep === STEPS.SUCCESS) return {state: previous, stale: true};
      if (state.currentStep !== STEPS.SUMMARY || state.blocked || assess(state.quoteData).some(i => i.blocking) || stageFor(state.quoteData) || !selected(state)) return {state: previous, stale: true};
      const random = new Uint32Array(2); crypto.getRandomValues(random);
      const date = new Date();
      const dateKey = new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit'}).format(date).replace(/\D/g, '');
      const guide = `GEN-${dateKey}-${Array.from(random, n => n.toString(36).toUpperCase()).join('').slice(0, 10)}`;
      state.order = {guide, createdAt: date.toISOString(), quoteData: clone(state.quoteData), rate: clone(selected(state)), qrPayload: `GENUI-DEMO:${guide}`, status: 'CREATED'};
      state.currentStep = STEPS.SUCCESS;
      return {state, response: {view: 'success', text: '¡Tu guía de demostración está lista! Puedes descargar la etiqueta, imprimirla y consultar su estado local.'}};
    }
    return {state: previous, stale: true};
  }

  // Una sola fuente de verdad; cada cambio invalida las acciones de widgets anteriores.
  function createStore() {
    let state = freeze(initial()); const listeners = new Set();
    return Object.freeze({
      getState: () => state,
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      dispatch(action) {
        const result = reduce(state, action);
        if (result.stale || result.errors) return result;
        state = freeze({...result.state, revision: state.revision + 1});
        for (const listener of listeners) listener(state);
        return {...result, state};
      }
    });
  }
  window.GenuiQuote = Object.freeze({STEPS, CITIES, DELIVERY_OPTIONS, VALUE_LIMITS, PARCEL_REFERENCES, createStore, validateStep: validation, parsePrompt, calculateRates, assess, selected});
})();
