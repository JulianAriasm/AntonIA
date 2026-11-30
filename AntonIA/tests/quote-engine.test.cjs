// Pruebas opcionales, sin paquetes: node --test tests/quote-engine.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const sandbox = {window: {}, crypto: require('node:crypto').webcrypto, TextEncoder, Date, Intl};
vm.createContext(sandbox);
for (const file of ['quote-engine.js', 'qr.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', file), 'utf8'), sandbox);
const engine = sandbox.window.GenuiQuote;
const start = () => { const s = engine.createStore(); s.dispatch({type: 'START_CHAT'}); return s; };
const dispatch = (s, type, extra = {}) => s.dispatch({type, ...extra, expectedRevision: s.getState().revision});
const parcel = {contents: 'Ropa', weight: '3', length: '20', width: '15', height: '10'};

test('ciclo completo guiado y totales consistentes', () => {
  const s = engine.createStore(); assert.equal(s.getState().currentStep, 'LANDING'); s.dispatch({type: 'START_CHAT'}); assert.equal(s.getState().currentStep, 'CHAT_ACTIVE');
  s.dispatch({type: 'MESSAGE', text: '/step'}); assert.equal(s.getState().stage, 'route');
  dispatch(s, 'SUBMIT_STEP', {stage: 'route', values: {origin: 'Bogotá', destination: 'Medellín', zone: 'URBAN', packageType: 'PACKAGE'}}); assert.equal(s.getState().stage, 'parcel');
  dispatch(s, 'SUBMIT_STEP', {stage: 'parcel', values: parcel}); assert.equal(s.getState().stage, 'value');
  dispatch(s, 'SUBMIT_STEP', {stage: 'value', values: {declaredValue: '150000'}}); assert.equal(s.getState().currentStep, 'SHOWING_RATES');
  for (const r of s.getState().rates) assert.equal(r.total, r.freight + r.surcharge + r.insurance + r.tax);
  dispatch(s, 'SELECT_RATE', {rateId: 'express'}); assert.equal(s.getState().currentStep, 'SUMMARY');
  dispatch(s, 'GENERATE'); const order = s.getState().order; assert.equal(s.getState().currentStep, 'SUCCESS'); assert.ok(order.guide.startsWith('GEN-')); assert.equal(order.rate.name, 'Mensajería expresa');
  assert.ok(s.dispatch({type: 'GENERATE'}).stale); assert.equal(s.getState().order.guide, order.guide);
});
test('power y extracción natural conservan datos explícitos sin inventar valor ni contenido', () => {
  const s = start(); s.dispatch({type: 'MESSAGE', text: '/power'}); assert.equal(s.getState().userType, 'POWER_USER'); assert.equal(s.getState().rates.length, 6);
  s.dispatch({type: 'MESSAGE', text: '/step'}); s.dispatch({type: 'MESSAGE', text: 'Desde Bogotá a Medellín, ropa de 3kg, 20x15x10 cm, valor $150.000'});
  const d = s.getState().quoteData; assert.equal(d.origin, 'Bogotá'); assert.equal(d.destination, 'Medellín'); assert.equal(d.weight, 3); assert.equal(d.declaredValue, 150000); assert.equal(d.assumptions.length, 0); assert.equal(s.getState().currentStep, 'SHOWING_RATES');
  const minimal = start(); minimal.dispatch({type: 'MESSAGE', text: 'Bogotá a Medellín, 3kg'}); assert.equal(minimal.getState().currentStep, 'COLLECTING_DATA'); assert.equal(minimal.getState().quoteData.contents, ''); assert.equal(minimal.getState().quoteData.declaredValue, null);
  minimal.dispatch({type: 'MESSAGE', text: 'valor $200000, ropa, 10x10x10 cm'}); assert.equal(minimal.getState().quoteData.declaredValue, 200000); assert.equal(minimal.getState().quoteData.assumptions.length, 0);
  assert.equal(engine.parsePrompt('Desde Medellín, una caja de calidad de 3kg').destination, undefined);
});
test('cobertura rural conserva recargo y amplía entrega', () => {
  const s = start(); s.dispatch({type: 'MESSAGE', text: '/rural'}); assert.equal(s.getState().userType, 'EDGE_CASE'); assert.equal(s.getState().blocked, false); assert.ok(s.getState().issues.some(i => i.code === 'RURAL'));
  s.getState().rates.forEach(r => { assert.equal(r.surcharge, 5000); assert.equal(r.total, r.freight + r.surcharge + r.insurance + r.tax); });
});
test('mercancía prohibida, exceso de peso y medidas bloquean generación', () => {
  for (const text of ['/error', 'Bogotá a Medellín, 40kg, ropa', 'Bogotá a Medellín, 3kg, 200x20x20 cm']) {
    const s = start(); s.dispatch({type: 'MESSAGE', text}); assert.equal(s.getState().blocked, true); assert.equal(s.getState().rates.length, 0); assert.ok(dispatch(s, 'GENERATE').stale); assert.equal(s.getState().order, null);
  }
  const s = start(); s.dispatch({type: 'MESSAGE', text: '/error'}); dispatch(s, 'EDIT', {stage: 'parcel'}); dispatch(s, 'SUBMIT_STEP', {stage: 'parcel', values: parcel}); assert.equal(s.getState().blocked, false); assert.equal(s.getState().rates.length, 6);
});
test('validaciones no avanzan y revisiones invalidan widgets antiguos', () => {
  const s = start(); s.dispatch({type: 'MESSAGE', text: '/step'}); const revision = s.getState().revision;
  const invalid = dispatch(s, 'SUBMIT_STEP', {stage: 'route', values: {origin: '', destination: 'M'}}); assert.ok(invalid.errors.origin); assert.ok(invalid.errors.destination); assert.equal(s.getState().revision, revision);
  s.dispatch({type: 'MESSAGE', text: '/power'}); const old = s.getState().revision; dispatch(s, 'SELECT_RATE', {rateId: 'standard'}); assert.ok(s.dispatch({type: 'SELECT_RATE', rateId: 'express', expectedRevision: old}).stale);
  assert.ok(Object.isFrozen(s.getState().quoteData.dimensions)); assert.ok(Object.isFrozen(s.getState().rates));
  s.dispatch({type: 'RESET'}); assert.equal(s.getState().currentStep, 'LANDING'); assert.equal(s.getState().order, null); assert.equal(s.getState().quoteData.origin, '');
});
test('peso volumétrico y validación de valores no finitos', () => {
  const s = start(); s.dispatch({type: 'MESSAGE', text: 'Bogotá a Medellín, 1kg, ropa, 40x30x20 cm, valor $100000'}); assert.equal(s.getState().rates[0].chargedWeight, 4.8);
  for (const v of ['0', '-1', 'Infinity', 'NaN', '50000001']) assert.ok(engine.validateStep('value', {declaredValue: v}).errors.declaredValue);
  assert.ok(engine.validateStep('parcel', {...parcel, weight: 'NaN'}).errors.weight);
});
test('el parser no sustituye por defaults números explícitos inválidos', () => {
  for (const text of ['Bogotá Medellín 3kg valor $0', 'Bogotá Medellín 3kg valor $50000001', 'Bogotá Medellín -3kg', 'Bogotá Medellín 3kg 0x20x10 cm', `Bogotá Medellín 3kg valor $${'9'.repeat(400)}`]) {
    const s = start(); s.dispatch({type: 'MESSAGE', text}); assert.equal(s.getState().blocked, true); assert.equal(s.getState().rates.length, 0); assert.ok(dispatch(s, 'GENERATE').stale);
    s.dispatch({type: 'MESSAGE', text: 'Generar envío'}); assert.equal(s.getState().blocked, true); assert.equal(s.getState().order, null);
  }
  assert.equal(engine.parsePrompt('valor 1,5 millones').declaredValue, 1500000);
});
test('QR tiene módulos funcionales, zona de formato y límite de capacidad', () => {
  const qr = sandbox.window.GenuiQR; const m = qr.matrix('GENUI-DEMO:GEN-20261028-1234567890'); assert.equal(m.length, 29); assert.equal(m[0].length, 29); assert.equal(m[0][0], true); assert.equal(m[1][1], false); assert.equal(m[3][3], true); assert.equal(m[21][8], true); assert.match(qr.svg('GENUI-DEMO:123'), /viewBox="0 0 37 37"/); assert.throws(() => qr.matrix('a'.repeat(54)), /53 bytes/);
});

test('valor comercial respeta los límites mostrados y bloquea valores fuera del rango', () => {
  for (const declaredValue of [45000, 8754525]) assert.equal(engine.validateStep('value', {declaredValue}).errors.declaredValue, undefined);
  for (const declaredValue of [44999, 8754526]) {
    assert.ok(engine.validateStep('value', {declaredValue}).errors.declaredValue);
    const s = start(); s.dispatch({type: 'MESSAGE', text: `Bogotá Medellín 3kg valor $${declaredValue}`});
    assert.equal(s.getState().blocked, true); assert.equal(s.getState().rates.length, 0);
  }
});
test('tipo de entrega se valida, conserva al editar y llega a la orden', () => {
  for (const option of engine.DELIVERY_OPTIONS) {
    const s = start(); s.dispatch({type: 'MESSAGE', text: '/power'}); assert.equal(s.getState().quoteData.deliveryType, 'ADDRESS');
    dispatch(s, 'EDIT', {stage: 'value'}); const revision = s.getState().revision;
    assert.ok(dispatch(s, 'SUBMIT_STEP', {stage: 'value', values: {declaredValue: 45000, deliveryType: 'INVALID'}}).errors.deliveryType);
    assert.equal(s.getState().revision, revision);
    dispatch(s, 'SUBMIT_STEP', {stage: 'value', values: {declaredValue: 45000, deliveryType: option.value}});
    assert.equal(s.getState().quoteData.deliveryType, option.value);
    dispatch(s, 'EDIT', {stage: 'value'}); dispatch(s, 'SUBMIT_STEP', {stage: 'value', values: {declaredValue: 150000}});
    assert.equal(s.getState().quoteData.deliveryType, option.value);
    dispatch(s, 'SELECT_RATE', {rateId: 'standard'}); dispatch(s, 'GENERATE'); assert.equal(s.getState().order.quoteData.deliveryType, option.value);
    s.dispatch({type: 'RESET'}); assert.equal(s.getState().quoteData.deliveryType, 'ADDRESS');
  }
});
test('seis servicios únicos conservan desglose y generan una sola orden con la tarifa elegida', () => {
  const s = start(); s.dispatch({type: 'MESSAGE', text: '/power'});
  const rates = s.getState().rates; assert.equal(new Set(rates.map(rate => rate.id)).size, 6);
  for (const rate of rates) {
    assert.equal(rate.total, rate.freight + rate.surcharge + rate.insurance + rate.tax);
    s.dispatch({type: 'MESSAGE', text: '/power'}); dispatch(s, 'SELECT_RATE', {rateId: rate.id}); dispatch(s, 'GENERATE');
    assert.equal(s.getState().order.rate.id, rate.id); assert.equal(s.getState().order.rate.total, rate.total);
  }
});

const summary = (rateId = 'express') => {
  const s = start(); s.dispatch({type: 'MESSAGE', text: '/power'}); dispatch(s, 'SELECT_RATE', {rateId}); return s;
};
test('el modal de ruta actualiza el resumen sin perder los demás datos ni la tarifa', () => {
  const s = summary('judicial'), before = s.getState();
  const result = dispatch(s, 'UPDATE_SUMMARY', {stage: 'route', values: {origin: 'Medellín'}});
  const state = s.getState(), rate = engine.selected(state);
  assert.equal(result.response.view, 'summary'); assert.equal(state.currentStep, 'SUMMARY'); assert.equal(state.revision, before.revision + 1);
  assert.equal(state.quoteData.origin, 'Medellín'); assert.equal(state.quoteData.destination, before.quoteData.destination);
  assert.deepEqual(state.quoteData.dimensions, before.quoteData.dimensions); assert.equal(state.quoteData.declaredValue, before.quoteData.declaredValue);
  assert.equal(state.selectedRateId, 'judicial'); assert.notEqual(rate.total, engine.selected(before).total);
  assert.equal(rate.total, rate.freight + rate.surcharge + rate.insurance + rate.tax);
  dispatch(s, 'GENERATE'); assert.equal(s.getState().order.quoteData.origin, 'Medellín'); assert.equal(s.getState().order.rate.id, 'judicial');
});
test('el modal de paquete fusiona cambios parciales y recalcula el resumen en una sola revisión', () => {
  const s = summary('standard'), before = s.getState();
  dispatch(s, 'UPDATE_SUMMARY', {stage: 'parcel', values: {weight: '5,5', dimensions: {length: 40}, width: 25, declaredValue: 300000, deliveryType: 'OFFICE'}});
  const state = s.getState(), rate = engine.selected(state);
  assert.equal(state.revision, before.revision + 1); assert.equal(state.currentStep, 'SUMMARY'); assert.equal(state.selectedRateId, 'standard');
  assert.equal(state.quoteData.weight, 5.5); assert.equal(state.quoteData.contents, before.quoteData.contents);
  assert.equal(state.quoteData.dimensions.length, 40); assert.equal(state.quoteData.dimensions.width, 25); assert.equal(state.quoteData.dimensions.height, before.quoteData.dimensions.height);
  assert.equal(state.quoteData.declaredValue, 300000); assert.equal(state.quoteData.deliveryType, 'OFFICE'); assert.equal(state.quoteData.origin, before.quoteData.origin);
  assert.equal(rate.insurance, 1800); assert.equal(rate.total, rate.freight + rate.surcharge + rate.insurance + rate.tax);
  dispatch(s, 'GENERATE'); assert.equal(s.getState().order.quoteData.weight, 5.5); assert.equal(s.getState().order.quoteData.deliveryType, 'OFFICE');
});
test('el modal de servicio puede cambiar modalidad y entrega sin volver al carrusel del chat', () => {
  const s = summary();
  let result = dispatch(s, 'UPDATE_SUMMARY', {stage: 'service', values: {rateId: 'ground', deliveryType: 'MILITARY'}});
  assert.equal(result.response.view, 'summary'); assert.equal(s.getState().currentStep, 'SUMMARY'); assert.equal(s.getState().selectedRateId, 'ground'); assert.equal(s.getState().quoteData.deliveryType, 'MILITARY');
  result = dispatch(s, 'UPDATE_SUMMARY', {stage: 'service', values: {deliveryType: 'PRISON'}});
  assert.equal(s.getState().selectedRateId, 'ground'); assert.equal(s.getState().quoteData.deliveryType, 'PRISON');
  result = dispatch(s, 'UPDATE_SUMMARY', {stage: 'service', rateId: 'cargo-express'});
  assert.equal(s.getState().selectedRateId, 'cargo-express'); assert.equal(s.getState().quoteData.deliveryType, 'PRISON');
});
test('los borradores inválidos o bloqueados nunca destruyen el resumen confirmado', () => {
  const s = summary('filing'); let notifications = 0; s.subscribe(() => notifications++);
  const cases = [
    {stage: 'route', values: {origin: ''}, error: 'origin'},
    {stage: 'parcel', values: {weight: 40}, error: 'weight'},
    {stage: 'parcel', values: {contents: 'Explosivos'}, error: 'contents'},
    {stage: 'parcel', values: {dimensions: {length: 151}}, error: 'dimensions'},
    {stage: 'parcel', values: {length: 120, width: 120, height: 120}, error: 'dimensions'},
    {stage: 'parcel', values: {weight: Infinity}, error: 'weight'},
    {stage: 'parcel', values: {dimensions: null}, error: 'dimensions'},
    {stage: 'parcel', values: {declaredValue: 44999}, error: 'declaredValue'},
    {stage: 'service', values: {deliveryType: 'INVALID'}, error: 'deliveryType'},
    {stage: 'service', rateId: 'unknown', error: 'rateId'},
    {stage: 'unknown', values: {}, error: 'form'}
  ];
  for (const item of cases) {
    const before = s.getState(), {error, ...action} = item;
    const result = dispatch(s, 'UPDATE_SUMMARY', action);
    assert.ok(result.errors[error], JSON.stringify(item)); assert.equal(s.getState(), before); assert.equal(s.getState().currentStep, 'SUMMARY'); assert.equal(s.getState().selectedRateId, 'filing');
  }
  assert.equal(notifications, 0);
});
test('los modales solo confirman revisiones vigentes de un resumen sin orden generada', () => {
  const fresh = start(); fresh.dispatch({type: 'MESSAGE', text: '/power'});
  const ratesState = fresh.getState(); assert.ok(dispatch(fresh, 'UPDATE_SUMMARY', {stage: 'route', values: {origin: 'Cali'}}).stale); assert.equal(fresh.getState(), ratesState);
  const s = summary(), revision = s.getState().revision;
  dispatch(s, 'UPDATE_SUMMARY', {stage: 'route', values: {origin: 'Cali'}}); const updated = s.getState();
  assert.ok(s.dispatch({type: 'UPDATE_SUMMARY', stage: 'route', values: {origin: 'Pasto'}, expectedRevision: revision}).stale); assert.equal(s.getState(), updated);
  dispatch(s, 'GENERATE'); const completed = s.getState();
  assert.ok(dispatch(s, 'UPDATE_SUMMARY', {stage: 'route', values: {origin: 'Pasto'}}).stale); assert.equal(s.getState(), completed);
});

test('voz: números hablados, ruta en orden inverso y resumen directo sin datos inventados', () => {
  const s = start(); const result = s.dispatch({type: 'VOICE_MESSAGE', text: 'Quiero enviar ropa para Medellín desde Bogotá, tres kilos, veinte por quince por diez cm, valor ciento cincuenta mil, para mañana'});
  const d = s.getState().quoteData;
  assert.equal(d.origin, 'Bogotá'); assert.equal(d.destination, 'Medellín'); assert.equal(d.weight, 3); assert.equal(d.declaredValue, 150000);
  assert.equal(d.deliveryRequested, 'mañana'); assert.equal(s.getState().selectedRateId, 'express'); assert.equal(result.response.view, 'summary'); assert.equal(d.assumptions.length, 0);
});
test('voz: conserva datos parciales y pide únicamente las variables pendientes', () => {
  const s = start(); let r = s.dispatch({type:'VOICE_MESSAGE', text:'Desde Bogotá a Cali quiero enviar flores de dos kilos para el lunes'});
  assert.equal(r.response.view,'value'); assert.equal(s.getState().quoteData.declaredValue,null); assert.match(r.response.text,/valor comercial/); assert.doesNotMatch(r.response.text,/medidas/); assert.doesNotMatch(r.response.text,/Falta completar: peso/);
  r=s.dispatch({type:'MESSAGE',text:'Mide 20x15x10 cm, valor $45000'}); assert.equal(r.response.view,'summary'); assert.equal(s.getState().quoteData.contents,'flores');
});
test('voz: solicita fecha cuando falta, respeta datos y no omite bloqueos', () => {
  const s=start(); let r=s.dispatch({type:'VOICE_MESSAGE',text:'Bogotá a Medellín ropa 3kg 20x15x10 cm valor $150000'});assert.equal(r.response.view,'value');
  r=dispatch(s,'SUBMIT_STEP',{stage:'value',values:{declaredValue:150000,deliveryRequested:'El viernes',deliveryType:'ADDRESS'}});assert.equal(r.response.view,'summary');assert.equal(s.getState().quoteData.deliveryRequested,'El viernes');
  const blocked=start();blocked.dispatch({type:'VOICE_MESSAGE',text:'Bogotá a Cali explosivos 3kg 20x15x10 cm valor $45000 mañana'});assert.equal(blocked.getState().blocked,true);assert.equal(blocked.getState().rates.length,0);
});
test('voz: admite municipios explícitos y decimales dictados', () => {
  const d=engine.parsePrompt('Desde Abejorral a Dosquebradas, libros, dos coma cinco kilos, 20x15x10 cm, valor doscientos mil, mañana');
  assert.equal(d.origin,'Abejorral');assert.equal(d.destination,'Dosquebradas');assert.equal(d.weight,2.5);assert.equal(d.declaredValue,200000);
});

test('caso del usuario: zapatos, valen 45,000 y miércoles cotizan sin formulario', () => {
  const text = 'envía unos zapatos de Bogotá a Barranquilla que pesan 2 kg y valen 45,000 si lo necesito el miércoles en la ciudad';
  for (const type of ['VOICE_MESSAGE', 'MESSAGE']) {
    const s=start(), result=s.dispatch({type,text}), d=s.getState().quoteData;
    assert.equal(d.origin,'Bogotá'); assert.equal(d.destination,'Barranquilla'); assert.equal(d.contents,'zapatos');
    assert.equal(d.weight,2); assert.equal(d.declaredValue,45000); assert.equal(d.deliveryRequested,'el miércoles'); assert.equal(d.zone,'URBAN');
    assert.equal(d.dimensionsPreset,'shoe-box'); assert.equal(d.dimensionsEstimated,true);
    assert.deepEqual(Array.from(Object.values(d.dimensions)),[42,38,50]);
    assert.equal(result.response.view,type==='VOICE_MESSAGE'?'summary':'rates');
    assert.equal(s.getState().rates.length,6); assert.equal(s.getState().blocked,false);
  }
});
test('las tres referencias CAOS estiman tamaño por producto sin inventar peso ni valor', () => {
  for (const [contents, preset, dimensions] of [['un libro','book',[16,15,33]],['unos zapatos','shoe-box',[42,38,50]],['una mini nevera','mini-fridge',[20,100,164]]]) {
    const s=start(),r=s.dispatch({type:'VOICE_MESSAGE',text:`Desde Bogotá a Cali envía ${contents} de 2kg que valen $45000 el miércoles`});
    assert.equal(r.response.view,'summary');assert.equal(s.getState().quoteData.dimensionsPreset,preset);assert.deepEqual(Array.from(Object.values(s.getState().quoteData.dimensions)),dimensions);
    assert.match(r.response.text,/Medidas aproximadas/);assert.equal(s.getState().rates[0].chargedWeight,Math.ceil(Math.max(2,dimensions.reduce((a,b)=>a*b,1)/5000)*10)/10);
  }
  const s=start();s.dispatch({type:'VOICE_MESSAGE',text:'Quiero mandar zapatos de Bogotá a Cali el miércoles'});
  assert.equal(s.getState().stage,'parcel');assert.equal(s.getState().quoteData.weight,null);assert.equal(s.getState().quoteData.declaredValue,null);
});
test('números cotidianos, gramos y precios con sinónimos', () => {
  for (const [text, weight, value] of [
    ['pesa dos kilos y medio y cuesta un millón doscientos mil pesos',2.5,1200000],
    ['pesa medio kilo y vale cuarenta y cinco mil',.5,45000],
    ['peso 2 con 500 gramos, cuesta 50.000',2.5,50000],
    ['750 gramos; están valorados en 80 mil pesos',.75,80000],
    ['2.000 gramos, valen 45,000 COP',2,45000]
  ]) { const patch=engine.parsePrompt(text);assert.equal(patch.weight,weight,text);assert.equal(patch.declaredValue,value,text); }
});
test('correcciones y respuestas breves aprovechan datos del chat', () => {
  const s=start();s.dispatch({type:'VOICE_MESSAGE',text:'Necesito enviar zapatos de Bogotá a Barranquilla el miércoles'});
  let r=s.dispatch({type:'MESSAGE',text:'son dos'});assert.equal(s.getState().quoteData.weight,2);assert.equal(r.response.view,'value');assert.doesNotMatch(r.response.text,/peso|medidas/);
  r=s.dispatch({type:'MESSAGE',text:'45,000'});assert.equal(r.response.view,'summary');assert.equal(s.getState().quoteData.declaredValue,45000);assert.equal(s.getState().quoteData.origin,'Bogotá');
  r=s.dispatch({type:'MESSAGE',text:'Me equivoqué, destino a Cali, tres kilos, perdón dos kilos y medio, mejor el viernes'});
  assert.equal(s.getState().quoteData.destination,'Cali');assert.equal(s.getState().quoteData.origin,'Bogotá');assert.equal(s.getState().quoteData.weight,2.5);assert.match(s.getState().quoteData.deliveryRequested,/viernes/);
});
test('las medidas explícitas prevalecen y la estimación se actualiza al corregir el producto', () => {
  const s=start();s.dispatch({type:'VOICE_MESSAGE',text:'Desde Bogotá a Cali unos zapatos 2kg valen 45000 el miércoles'});
  s.dispatch({type:'MESSAGE',text:'El contenido es un libro'});assert.equal(s.getState().quoteData.dimensionsPreset,'book');
  s.dispatch({type:'MESSAGE',text:'largo 30 cm ancho 20 cm alto 10 cm'});assert.equal(s.getState().quoteData.dimensionsEstimated,false);assert.deepEqual(Array.from(Object.values(s.getState().quoteData.dimensions)),[30,20,10]);
  s.dispatch({type:'MESSAGE',text:'Mejor zapatos'});assert.deepEqual(Array.from(Object.values(s.getState().quoteData.dimensions)),[30,20,10]);
  assert.equal(s.getState().quoteData.assumptions.length,0);
});
test('completar ciudad pendiente no invierte la ruta ni reemplaza el producto', () => {
  const s=start();s.dispatch({type:'VOICE_MESSAGE',text:'Quiero mandar un libro para Barranquilla de 1kg que cuesta 45 mil el miércoles'});
  assert.equal(s.getState().quoteData.destination,'Barranquilla');assert.equal(s.getState().quoteData.origin,'');
  s.dispatch({type:'MESSAGE',text:'Bogotá'});assert.equal(s.getState().quoteData.origin,'Bogotá');assert.equal(s.getState().quoteData.destination,'Barranquilla');assert.equal(s.getState().currentStep,'SUMMARY');
});
