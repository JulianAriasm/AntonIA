// Renderizadores GenUI locales. Los datos del usuario siempre se insertan con textContent.
(() => {
  'use strict';
  const E = window.GenuiQuote;
  const money = value => new Intl.NumberFormat('es-CO', {style: 'currency', currency: 'COP', maximumFractionDigits: 0}).format(value);
  let serial = 0;
  const widgetCleanups = new WeakMap();
  let activeSummaryEditor = null;
  const node = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; };
  const badge = (text, type = '') => node('span', `genui-badge ${type}`, text);
  function button(text, callback, secondary = false) {
    const b = node('button', `genui-button${secondary ? ' is-secondary' : ''}`, text); b.type = 'button'; b.addEventListener('click', callback); return b;
  }
  function alertBox(issue) {
    const box = node('aside', `genui-alert is-${issue.severity}`); box.setAttribute('role', issue.severity === 'error' ? 'alert' : 'note');
    const title = node('strong', '', issue.title), text = node('p', '', issue.description);
    box.append(title, text); return box;
  }
  function row(list, label, value, total = false) {
    const line = node('div', total ? 'genui-total' : 'genui-detail-row'); line.append(node('dt', '', label), node('dd', '', value)); list.append(line);
  }
  function costs(rate) {
    const list = node('dl', 'genui-details'); row(list, 'Flete', money(rate.freight));
    if (rate.surcharge) row(list, 'Recargo rural', money(rate.surcharge));
    row(list, 'Seguro', money(rate.insurance)); row(list, 'Impuestos simulados (19%)', money(rate.tax)); row(list, 'Total estimado', money(rate.total), true); return list;
  }
  function progress(stage) {
    const steps = ['route', 'parcel', 'value'], list = node('ol', 'genui-progress');
    ['Ruta', 'Paquete', 'Valor'].forEach((label, index) => { const item = node('li', '', `${index + 1}. ${label}`); if (steps.indexOf(stage) === index) item.setAttribute('aria-current', 'step'); list.append(item); }); return list;
  }
  function field(form, name, label, value, options = {}) {
    const wrap = node('label', 'genui-control'), caption = node('span', '', label); const id = `genui-${serial}-${name}`;
    wrap.htmlFor = id;
    let input;
    if (options.choices) { input = node('select'); for (const [val, text] of options.choices) { const option = node('option', '', text); option.value = val; input.append(option); } }
    else { input = node('input'); input.type = options.type || 'text'; input.maxLength = options.maxLength || 80; if (options.type === 'number') { input.min = options.min ?? '0.01'; input.step = options.step || 'any'; input.inputMode = 'decimal'; } }
    input.name = name; input.id = id; input.value = value ?? ''; input.required = true;
    if (options.placeholder) input.placeholder = options.placeholder;
    if (options.cities) input.setAttribute('list', `genui-${serial}-cities`);
    const error = node('small', 'genui-field-error'); error.id = `${id}-error`; error.hidden = true; input.setAttribute('aria-describedby', error.id);
    input.addEventListener('input', () => { input.setAttribute('aria-invalid', 'false'); error.hidden = true; });
    wrap.append(caption, input, error); form.append(wrap); return input;
  }
  function bindForm(form, stage, state, handlers, text) {
    form.noValidate = true;
    const message = node('p', 'genui-form-error'); message.setAttribute('role', 'alert'); message.hidden = true;
    const submit = node('button', 'genui-button', stage === 'value' ? 'Ver tarifas' : 'Continuar'); submit.type = 'submit';
    const actions = node('div', 'genui-actions');
    if (stage !== 'route') actions.append(button('Atrás', () => handlers.send({type: 'EDIT', stage: stage === 'value' ? 'parcel' : 'route', expectedRevision: state.revision}, 'Quiero revisar el paso anterior.'), true));
    actions.append(submit); form.append(message, actions);
    form.addEventListener('submit', event => {
      event.preventDefault(); if (handlers.busy()) return;
      const values = Object.fromEntries(new FormData(form));
      const validation = E.validateStep(stage, values);
      form.querySelectorAll('[aria-invalid]').forEach(i => i.setAttribute('aria-invalid', 'false'));
      form.querySelectorAll('.genui-field-error').forEach(e => { e.hidden = true; });
      if (Object.keys(validation.errors).length) {
        message.hidden = false; message.textContent = 'Revisa los campos marcados antes de continuar.';
        for (const [key, text] of Object.entries(validation.errors)) {
          const input = form.elements.namedItem(key); if (!input) continue;
          input.setAttribute('aria-invalid', 'true'); const error = document.getElementById(`${input.id}-error`); error.textContent = text; error.hidden = false;
        }
        form.querySelector('[aria-invalid="true"]')?.focus(); return;
      }
      message.hidden = true; handlers.send({type: 'SUBMIT_STEP', stage, values, expectedRevision: state.revision}, text(values));
    });
  }
  const cityKey = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const cityRegions = {'Bogotá': 'D.C.', 'Medellín': 'Antioquia', 'Cali': 'Valle del Cauca', 'Barranquilla': 'Atlántico', 'Cartagena': 'Bolívar', 'Bucaramanga': 'Santander', 'Pereira': 'Risaralda', 'Manizales': 'Caldas', 'Aracataca': 'Magdalena', 'Santa Marta': 'Magdalena', 'Cúcuta': 'Norte de Santander', 'Pasto': 'Nariño', 'Tunja': 'Boyacá', 'Villavicencio': 'Meta'};
  // Las cinco opciones iniciales reproducen la lista de ejemplo del nodo de Figma.
  const cityOptions = [
    {value: 'Abejorral', label: 'Abejorral, Antioquia'}, {value: 'Ábrego', label: 'Ábrego, Norte de Santander'},
    {value: 'Abejiras', label: 'Abejiras, Tierra Alta'}, {value: 'Acatlán', label: 'Acatlán, Tolima'}, {value: 'Acacías', label: 'Acacías, Meta'},
    ...E.CITIES.map(value => ({value, label: `${value}, ${cityRegions[value]}`}))
  ];
  const cityLabel = value => cityOptions.find(city => cityKey(city.value) === cityKey(value))?.label || value;
  function cityIcon(file) { const image = node('img'); image.src = `assets/city-${file}.svg`; image.alt = ''; image.width = 16; image.height = 16; return image; }

  // Selector CAOS con búsqueda local, teclado y popover que no queda recortado por el historial.
  function cityPicker(form, row, name, caption, value, onChange, onSelect = () => {}) {
    const id = `genui-city-${serial}-${name}`, control = node('div', 'genui-city-control');
    const stored = node('input'); stored.type = 'hidden'; stored.name = name; stored.value = value;
    const trigger = node('button', 'genui-city-trigger'); trigger.type = 'button'; trigger.setAttribute('role', 'combobox'); trigger.setAttribute('aria-label', caption); trigger.setAttribute('aria-haspopup', 'listbox'); trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-controls', `${id}-list`);
    const text = node('span', 'genui-city-text'), label = node('span', 'genui-city-caption', caption), selection = node('span', 'genui-city-value');
    selection.id = `${id}-value`; trigger.setAttribute('aria-describedby', selection.id); text.append(label, selection); trigger.append(text, cityIcon('chevron'));
    const popup = node('div', 'genui-city-popup'); popup.id = id; popup.setAttribute('popover', 'auto');
    trigger.setAttribute('popovertarget', id);
    const searchBox = node('div', 'genui-city-search'), search = node('input'); search.type = 'search'; search.placeholder = 'Buscar'; search.maxLength = 80; search.autocomplete = 'off'; search.setAttribute('autofocus', ''); search.setAttribute('aria-label', name === 'origin' ? 'Buscar ciudad de origen' : 'Buscar ciudad de destino'); search.setAttribute('aria-controls', `${id}-list`); searchBox.append(cityIcon('search'), search);
    const list = node('div', 'genui-city-list'); list.id = `${id}-list`; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', caption);
    const optionsBox = node('div', 'genui-city-options'), scroll = node('div', 'genui-city-scroll'), thumb = node('div', 'genui-city-thumb');
    scroll.setAttribute('aria-hidden', 'true'); scroll.append(thumb); optionsBox.append(list, scroll);
    popup.append(searchBox, optionsBox); control.append(stored, trigger, popup); row.append(control);
    let events = null;
    function syncScroll() {
      const range = list.scrollHeight - list.clientHeight;
      scroll.hidden = range <= 0;
      thumb.style.transform = `translateY(${range > 0 ? list.scrollTop / range * Math.max(0, scroll.clientHeight - thumb.offsetHeight) : 0}px)`;
    }
    list.addEventListener('scroll', syncScroll, {passive: true});
    let drag = null;
    thumb.addEventListener('pointerdown', event => { event.preventDefault(); drag = {y: event.clientY, top: list.scrollTop}; thumb.setPointerCapture(event.pointerId); });
    thumb.addEventListener('pointermove', event => {
      if (drag) list.scrollTop = drag.top + (event.clientY - drag.y) * (list.scrollHeight - list.clientHeight) / Math.max(1, scroll.clientHeight - thumb.offsetHeight);
    });
    thumb.addEventListener('pointerup', () => { drag = null; });
    thumb.addEventListener('lostpointercapture', () => { drag = null; });
    scroll.addEventListener('pointerdown', event => {
      if (event.target === scroll) {
        event.preventDefault();
        list.scrollTop = (event.clientY - scroll.getBoundingClientRect().top - thumb.offsetHeight / 2) / Math.max(1, scroll.clientHeight - thumb.offsetHeight) * (list.scrollHeight - list.clientHeight);
      }
    });
    function setValue(next) { stored.value = next; selection.textContent = next ? cityLabel(next) : 'Elige una'; selection.title = selection.textContent; onChange(); }
    function close() { if (popup.matches(':popover-open')) popup.hidePopover(); }
    function choose(city) { setValue(city.value); trigger.classList.add('is-filled'); close(); trigger.focus({preventScroll: true}); onSelect(); }
    function renderOptions() {
      const query = cityKey(search.value), matches = cityOptions.filter(city => cityKey(city.label).includes(query));
      list.replaceChildren();
      const values = matches.length ? matches : search.value.trim().length >= 2 ? [{value: search.value.trim(), label: `Usar «${search.value.trim()}»`}] : [];
      for (const city of values) {
        const option = node('button', 'genui-city-option', city.label); option.type = 'button'; option.tabIndex = -1; option.setAttribute('role', 'option'); option.setAttribute('aria-selected', String(cityKey(city.value) === cityKey(stored.value))); option.addEventListener('click', () => choose(city)); list.append(option);
      }
      if (!values.length) list.append(node('p', 'genui-city-empty', 'Escribe al menos dos caracteres.'));
      syncScroll();
    }
    function position(opening = false) {
      if (opening !== true && !popup.matches(':popover-open')) return;
      const rect = trigger.getBoundingClientRect(), bounds = row.getBoundingClientRect();
      const viewport = window.visualViewport, edge = 8;
      const vx = viewport?.offsetLeft || 0, vy = viewport?.offsetTop || 0;
      const right = vx + (viewport?.width || innerWidth), bottom = Math.min(vy + (viewport?.height || innerHeight), trigger.closest('dialog') ? Infinity : document.querySelector('#composer').getBoundingClientRect().top - 8);
      const width = Math.min(bounds.width + 1, right - vx - edge * 2);
      const below = bottom - rect.bottom - 8, above = rect.top - vy - edge - 8;
      const down = below >= 274 || below >= above;
      const height = Math.min(274, Math.max(96, down ? below : above));
      popup.style.width = `${width}px`; popup.style.height = `${height}px`;
      popup.style.left = `${Math.max(vx + edge, Math.min(bounds.left, right - width - edge))}px`;
      popup.style.top = `${Math.max(vy + edge, down ? rect.bottom + 8 : rect.top - height - 8)}px`;
    }
    function open() { if (trigger.matches(':disabled')) return; if (!popup.matches(':popover-open')) popup.showPopover({source: trigger}); search.focus({preventScroll: true}); }
    popup.addEventListener('beforetoggle', event => {
      const opened = event.newState === 'open'; trigger.setAttribute('aria-expanded', String(opened));
      if (opened) {
        search.value = ''; renderOptions(); position(true);
        events?.abort(); events = new AbortController(); const options = {passive: true, capture: true, signal: events.signal};
        window.addEventListener('resize', position, options); window.addEventListener('scroll', position, options);
        window.visualViewport?.addEventListener('resize', position, options); window.visualViewport?.addEventListener('scroll', position, options);
      } else { events?.abort(); events = null; }
    });
    popup.addEventListener('toggle', event => { if (event.newState === 'open') { position(); syncScroll(); } });
    popup.addEventListener('focusout', event => { if (!popup.contains(event.relatedTarget) && event.relatedTarget !== trigger) close(); });
    trigger.addEventListener('keydown', event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); open(); } });
    search.addEventListener('input', renderOptions);
    popup.addEventListener('keydown', event => {
      const options = [...list.querySelectorAll('[role="option"]')], current = options.indexOf(document.activeElement);
      if (event.key === 'Escape') { event.preventDefault(); close(); trigger.focus({preventScroll: true}); }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); const next = event.key === 'ArrowDown' ? (current + 1) % options.length : current <= 0 ? options.length - 1 : current - 1; options[next]?.focus();
      }
      if (event.key === 'Enter' && event.target === search) { event.preventDefault(); options[0]?.click(); }
    });
    setValue(value);
    return {stored, trigger, open, close, setValue};
  }
  function routeCard(body, state, handlers) {
    body.classList.add('genui-route-shell'); body.querySelector('legend').textContent = 'Datos del envío';
    const form = node('form', 'genui-route-form'), card = node('div', 'genui-route-card'), row = node('div', 'genui-city-row');
    let advancing = false;
    // Solo una selección explícita avanza: inicializar valores no envía ni confirma el formulario.
    function continueIfComplete() {
      if (advancing || handlers.busy() || !body.isConnected || body.closest('.genui-widget')?.classList.contains('is-archived')) return;
      const values = Object.fromEntries(new FormData(form));
      if (Object.keys(E.validateStep('route', values).errors).length) return;
      advancing = true;
      origin.close(); destination.close();
      handlers.send({type: 'SUBMIT_STEP', stage: 'route', values, expectedRevision: state.revision}, `Enviaré ${values.packageType === 'DOCUMENT' ? 'documentación' : 'un paquete'} de ${values.origin} a ${values.destination}, zona ${values.zone === 'RURAL' ? 'rural' : 'urbana'}.`);
    }
    const origin = cityPicker(form, row, 'origin', 'Ciudad origen', state.quoteData.origin, () => {}, continueIfComplete);
    const swap = node('button', 'genui-city-swap'); swap.type = 'button'; swap.setAttribute('aria-label', 'Intercambiar origen y destino'); swap.append(cityIcon('swap')); row.append(swap);
    const destination = cityPicker(form, row, 'destination', 'Ciudad destino', state.quoteData.destination, () => {}, continueIfComplete);
    for (const name of ['zone', 'packageType']) { const input = node('input'); input.type = 'hidden'; input.name = name; input.value = state.quoteData[name]; form.append(input); }
    card.append(row); form.append(card); body.append(form);
    // Intercambia ambos valores antes de comprobarlos, evitando envíos con una ruta intermedia.
    swap.addEventListener('click', () => { const from = origin.stored.value, to = destination.stored.value; origin.close(); destination.close(); origin.setValue(to); destination.setValue(from); origin.trigger.classList.toggle('is-filled', Boolean(to)); destination.trigger.classList.toggle('is-filled', Boolean(from)); continueIfComplete(); });
    form.addEventListener('submit', event => {
      event.preventDefault(); continueIfComplete();
    });
    // Los dos selectores comienzan en Default; se activan únicamente al interactuar.
  }
  const parcelSizes = E.PARCEL_REFERENCES;
  function parcelIcon(file, size = 16) {
    const image = node('img'); image.src = `assets/parcel-${file}.svg`; image.alt = ''; image.width = size; image.height = size; return image;
  }
  // Input CAOS de dos líneas. La ayuda se revela únicamente al activar su botón.
  function parcelWeightField(card, value) {
    const control = node('div', 'genui-weight-control'), row = node('div', 'genui-weight-row');
    const label = node('label', 'genui-weight-field'), input = node('input');
    input.id = `genui-${serial}-weight`; input.name = 'weight'; input.type = 'number'; input.inputMode = 'decimal';
    input.min = '.01'; input.max = '60'; input.step = 'any'; input.required = true; input.placeholder = 'Ej: 2'; input.value = value ?? '';
    label.htmlFor = input.id; label.append(node('span', 'genui-weight-caption', 'Peso (kg)'), input);
    const toggle = node('button', 'genui-weight-info'); toggle.type = 'button'; toggle.setAttribute('aria-label', 'Información sobre el peso máximo');
    const help = node('div', 'genui-weight-help'); help.id = `${input.id}-help`; help.hidden = true;
    help.append(parcelIcon('info-helper', 14), node('span', '', 'Máx. 60 kg por unidad'));
    toggle.setAttribute('aria-controls', help.id); toggle.setAttribute('aria-expanded', 'false'); toggle.append(parcelIcon('info'));
    const error = node('p', 'genui-field-error'); error.id = `${input.id}-error`; error.hidden = true; error.setAttribute('role', 'alert');
    input.setAttribute('aria-describedby', error.id);
    const setHelp = opened => { help.hidden = !opened; toggle.setAttribute('aria-expanded', String(opened)); input.setAttribute('aria-describedby', `${error.id}${opened ? ` ${help.id}` : ''}`); };
    toggle.addEventListener('click', () => setHelp(help.hidden));
    control.addEventListener('keydown', event => { if (event.key === 'Escape' && !help.hidden) { event.preventDefault(); setHelp(false); toggle.focus(); } });
    row.append(label, toggle); control.append(row, help, error); card.append(control);
    return {input, error};
  }
  function parcelCard(body, state, handlers) {
    body.classList.add('genui-parcel-shell'); body.querySelector('legend').textContent = 'Peso y medidas';
    const form = node('form', 'genui-parcel-form'), card = node('div', 'genui-parcel-card'); form.noValidate = true;
    const editing = state.editingStage === 'parcel';
    const needWeight = editing || !(state.quoteData.weight > 0 && state.quoteData.weight <= 30);
    const showSizes = editing || !state.quoteData.contents;
    const needContents = !state.quoteData.contents;
    card.append(node('h2', '', needWeight && !showSizes ? 'Peso del envío' : 'Datos del paquete'));
    let weight, error;
    if (needWeight) ({input: weight, error} = parcelWeightField(card, state.quoteData.weight));
    else { weight = node('input'); weight.type = 'hidden'; weight.name = 'weight'; weight.value = state.quoteData.weight; form.append(weight); error = node('p'); error.hidden = true; }

    const sizes = node('div', 'genui-package-sizes'); sizes.setAttribute('role', 'radiogroup'); sizes.setAttribute('aria-label', 'Tamaño del envío');
    // Las cards guardan las medidas reales sin añadir campos visuales a la referencia.
    const stored = {};
    for (const name of ['contents', 'length', 'width', 'height']) {
      const input = node('input'); input.type = 'hidden'; input.name = name;
      input.value = name === 'contents' ? state.quoteData.contents : state.quoteData.dimensions[name] ?? '';
      stored[name] = input; form.append(input);
    }
    const availableSizes = [...parcelSizes];
    if (Object.values(state.quoteData.dimensions).every(n => n > 0) && !availableSizes.some(size => size.dimensions.every((n, i) => n === Object.values(state.quoteData.dimensions)[i]))) availableSizes.unshift({id: 'recognized', label: state.quoteData.contents || 'Medidas indicadas', dimensions: Object.values(state.quoteData.dimensions)});
    const matching = availableSizes.find(size => size.dimensions.every((value, i) => value === state.quoteData.dimensions[['length', 'width', 'height'][i]]));
    const initial = matching || null;
    const choices = [];
    const submit = node('button', 'genui-button genui-parcel-next', 'Continuar'); submit.type = 'submit';
    const values = () => Object.fromEntries(new FormData(form));
    const weightError = () => !Number.isFinite(Number(weight.value)) || Number(weight.value) <= 0 ? 'Ingresa un peso mayor que 0 kg.' : Number(weight.value) > 60 ? 'Máx. 60 kg por unidad' : '';
    const sync = () => { submit.disabled = Boolean(weightError() || Object.keys(E.validateStep('parcel', values()).errors).length); };
    function selectSize(size) {
      if (needContents || !stored.contents.value) stored.contents.value = size.label;
      ['length', 'width', 'height'].forEach((key, i) => { stored[key].value = size.dimensions[i]; });
      sync();
    }
    for (const size of showSizes ? availableSizes : []) {
      const option = node('label', 'genui-package-option'), copy = node('span', 'genui-package-copy'), radio = node('input');
      radio.type = 'radio'; radio.name = 'parcelPreset'; radio.value = size.id; radio.required = true; radio.checked = initial === size;
      copy.append(node('span', 'genui-package-title', size.label), node('span', 'genui-package-measures', `${size.dimensions.join('x')} cm`));
      option.append(copy, radio); sizes.append(option); choices.push(radio);
      radio.addEventListener('change', () => { if (radio.checked) selectSize(size); });
    }
    if (showSizes) card.append(sizes);
    const actions = node('div', 'genui-parcel-actions');
    actions.append(submit);
    form.append(card, actions); body.append(form);
    if (initial) selectSize(initial); else sync();
    function showWeightError() { const text = weightError(); error.textContent = text; error.hidden = !text; weight.setAttribute('aria-invalid', String(Boolean(text))); weight.closest('.genui-weight-field')?.classList.toggle('is-filled', Boolean(weight.value)); }
    weight.addEventListener('input', () => { error.hidden = true; weight.setAttribute('aria-invalid', 'false'); sync(); });
    weight.addEventListener('blur', showWeightError);
    form.addEventListener('submit', event => {
      event.preventDefault(); if (handlers.busy()) return; sync();
      if (submit.disabled) { showWeightError(); if (weightError()) weight.focus(); else choices[0]?.focus(); return; }
      const data = values();
      if (!showSizes) for (const key of ['length', 'width', 'height']) delete data[key];
      handlers.send({type: 'SUBMIT_STEP', stage: 'parcel', values: data, expectedRevision: state.revision}, `El contenido es ${data.contents}; pesa ${data.weight} kg.${showSizes && choices.some(choice => choice.checked) ? ' Referencia de tamaño: ' + data.length + ' × ' + data.width + ' × ' + data.height + ' cm.' : ''}`);
    });
  }
  // Lista CAOS sin buscador: mismo popover, opciones, scroll y cierre que las ciudades.
  function deliveryPicker(container, boundsElement, value, onChange) {
    const id = `genui-delivery-${serial}`, control = node('div', 'genui-delivery-control');
    const stored = node('input'); stored.type = 'hidden'; stored.name = 'deliveryType';
    const trigger = node('button', 'genui-delivery-trigger'); trigger.type = 'button'; trigger.setAttribute('role', 'combobox'); trigger.setAttribute('aria-label', '¿Dónde lo quieres entregar?'); trigger.setAttribute('aria-haspopup', 'listbox'); trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-controls', `${id}-list`);
    const copy = node('span', 'genui-city-text'), selection = node('span', 'genui-city-value'); selection.id = `${id}-value`; trigger.setAttribute('aria-describedby', selection.id);
    copy.append(node('span', 'genui-city-caption', '¿Dónde lo quieres entregar?'), selection); trigger.append(copy, cityIcon('chevron'));
    const popup = node('div', 'genui-city-popup genui-delivery-popup'); popup.id = id; popup.setAttribute('popover', 'auto'); trigger.setAttribute('popovertarget', id);
    const list = node('div', 'genui-city-list'); list.id = `${id}-list`; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Tipo de entrega');
    const optionsBox = node('div', 'genui-city-options'), scroll = node('div', 'genui-city-scroll'), thumb = node('div', 'genui-city-thumb'); scroll.setAttribute('aria-hidden', 'true'); scroll.append(thumb); optionsBox.append(list, scroll); popup.append(optionsBox); control.append(stored, trigger, popup); container.append(control);
    const space = node('div', 'genui-delivery-space'); space.hidden = true; space.setAttribute('aria-hidden', 'true');
    let events = null, drag = null, query = '', queryTime = 0;
    const options = E.DELIVERY_OPTIONS.map(option => {
      const item = node('button', 'genui-city-option', option.text); item.type = 'button'; item.tabIndex = -1; item.setAttribute('role', 'option'); item.dataset.value = option.value;
      item.addEventListener('click', () => { setValue(option.value); container.classList.add('is-filled'); close(); trigger.focus({preventScroll: true}); }); list.append(item); return item;
    });
    function setValue(next) {
      const option = E.DELIVERY_OPTIONS.find(option => option.value === next) || E.DELIVERY_OPTIONS.find(option => option.value === 'ADDRESS');
      stored.value = option.value; selection.textContent = option.text; selection.title = option.text;
      options.forEach(item => item.setAttribute('aria-selected', String(item.dataset.value === option.value))); onChange();
    }
    function syncScroll() {
      const range = list.scrollHeight - list.clientHeight; scroll.hidden = range <= 0;
      thumb.style.transform = `translateY(${range > 0 ? list.scrollTop / range * Math.max(0, scroll.clientHeight - thumb.offsetHeight) : 0}px)`;
    }
    list.addEventListener('scroll', syncScroll, {passive: true});
    thumb.addEventListener('pointerdown', event => { event.preventDefault(); drag = {y: event.clientY, top: list.scrollTop}; thumb.setPointerCapture(event.pointerId); });
    thumb.addEventListener('pointermove', event => { if (drag) list.scrollTop = drag.top + (event.clientY - drag.y) * (list.scrollHeight - list.clientHeight) / Math.max(1, scroll.clientHeight - thumb.offsetHeight); });
    thumb.addEventListener('pointerup', () => { drag = null; }); thumb.addEventListener('lostpointercapture', () => { drag = null; });
    scroll.addEventListener('pointerdown', event => { if (event.target === scroll) { event.preventDefault(); list.scrollTop = (event.clientY - scroll.getBoundingClientRect().top - thumb.offsetHeight / 2) / Math.max(1, scroll.clientHeight - thumb.offsetHeight) * (list.scrollHeight - list.clientHeight); } });
    function position(opening = false) {
      if (opening !== true && !popup.matches(':popover-open')) return;
      const history = trigger.closest('.conversation'), viewport = window.visualViewport;
      const vx = viewport?.offsetLeft || 0, vy = viewport?.offsetTop || 0, right = vx + (viewport?.width || innerWidth);
      const historyBounds = history?.getBoundingClientRect();
      const bottom = Math.min(vy + (viewport?.height || innerHeight), document.querySelector('#composer').getBoundingClientRect().top - 8, historyBounds ? historyBounds.bottom - 8 : Infinity);
      const width = Math.min(boundsElement.getBoundingClientRect().width + 1, right - vx - 16); popup.style.width = `${width}px`;
      const preferred = Math.min(324, options.reduce((sum, item) => sum + Math.max(34, item.getBoundingClientRect().height), 0) + (options.length - 1) * 8 + 16);
      const height = Math.min(preferred, Math.max(68, (history?.clientHeight || preferred + 80) - boundsElement.offsetHeight - 24));
      // El espacio se reserva fuera de la card; el popover flota sin estirar su fondo.
      if (!space.parentElement) boundsElement.closest('.genui-value-card').after(space);
      space.hidden = false; space.style.height = `${height}px`;
      const clippedTop = historyBounds ? historyBounds.top + 8 - boundsElement.getBoundingClientRect().top : 0;
      if (history && clippedTop > 0) history.scrollTop -= clippedTop;
      const form = boundsElement.closest('.genui-value-form');
      const requiredBottom = form && (!history || form.offsetHeight + 16 <= history.clientHeight) ? form.getBoundingClientRect().bottom : boundsElement.getBoundingClientRect().bottom + 8 + height;
      const overflow = requiredBottom - bottom;
      if (history && overflow > 0) history.scrollTop += overflow;
      const bounds = boundsElement.getBoundingClientRect();
      popup.style.height = `${height}px`; popup.style.left = `${Math.max(vx + 8, Math.min(bounds.left, right - width - 8))}px`;
      popup.style.top = `${bounds.bottom + 8}px`; syncScroll();
    }
    function close() { if (popup.matches(':popover-open')) popup.hidePopover(); }
    function focusSelected() { options.find(item => item.dataset.value === stored.value)?.focus({preventScroll: true}); }
    function open() { if (trigger.matches(':disabled')) return; if (!popup.matches(':popover-open')) popup.showPopover({source: trigger}); focusSelected(); }
    popup.addEventListener('beforetoggle', event => {
      const opened = event.newState === 'open'; trigger.setAttribute('aria-expanded', String(opened));
      if (opened) {
        query = ''; position(true); events?.abort(); events = new AbortController(); const config = {passive: true, capture: true, signal: events.signal};
        window.addEventListener('resize', position, config); window.addEventListener('scroll', position, config); window.visualViewport?.addEventListener('resize', position, config); window.visualViewport?.addEventListener('scroll', position, config);
      } else { events?.abort(); events = null; space.hidden = true; }
    });
    popup.addEventListener('toggle', event => { if (event.newState === 'open') { position(); if (!list.contains(document.activeElement)) focusSelected(); } });
    popup.addEventListener('focusout', event => { if (!popup.contains(event.relatedTarget) && event.relatedTarget !== trigger) close(); });
    trigger.addEventListener('click', event => { event.preventDefault(); if (popup.matches(':popover-open')) close(); else open(); });
    trigger.addEventListener('keydown', event => { if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) { event.preventDefault(); open(); if (event.key === 'Home') options[0].focus(); if (event.key === 'End') options.at(-1).focus(); } });
    popup.addEventListener('keydown', event => {
      const current = options.indexOf(document.activeElement);
      if (event.key === 'Escape') { event.preventDefault(); close(); trigger.focus({preventScroll: true}); }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); options[(current + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length]?.focus(); }
      if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); (event.key === 'Home' ? options[0] : options.at(-1)).focus(); }
      if (event.key.length === 1 && /\S/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const now = performance.now(); query = (now - queryTime > 650 ? '' : query) + cityKey(event.key); queryTime = now;
        const match = options.find(item => cityKey(item.textContent).startsWith(query)); if (match) { event.preventDefault(); match.focus(); }
      }
    });
    setValue(value); return {stored, trigger, close};
  }
  function valueCard(body, state, handlers) {
    body.classList.add('genui-value-shell'); body.querySelector('legend').textContent = 'Valor y tipo de envío';
    const form = node('form', 'genui-value-form'), card = node('div', 'genui-value-card'), control = node('div', 'genui-value-control'); form.noValidate = true;
    const row = node('div', 'genui-value-row'), combined = node('div', 'genui-value-input');
    const value = state.quoteData.declaredValue ?? E.VALUE_LIMITS.min;
    const amount = node('input'); amount.type = 'hidden'; amount.name = 'declaredValue'; amount.value = value;
    const amountLabel = node('label', 'genui-value-amount'), display = node('input'); display.type = 'text'; display.inputMode = 'numeric'; display.maxLength = 20; display.placeholder = money(E.VALUE_LIMITS.min); display.value = state.quoteData.declaredValue === null ? '' : money(value); display.id = `genui-${serial}-declared-value`;
    amountLabel.htmlFor = display.id; amountLabel.append(node('span', 'genui-city-caption', 'Valor comercial'), display);
    const divider = node('span', 'genui-value-divider'); divider.setAttribute('aria-hidden', 'true'); combined.append(amountLabel, divider);
    const submit = node('button', 'genui-button genui-value-next', 'Cotizar envío'); submit.type = 'submit';
    const error = node('p', 'genui-form-error'); error.hidden = true; error.id = `${display.id}-error`; error.setAttribute('role', 'alert');
    const sync = () => { submit.disabled = Object.keys(E.validateStep('value', Object.fromEntries(new FormData(form))).errors).length > 0; };
    const delivery = deliveryPicker(combined, combined, state.quoteData.deliveryType, sync);
    const info = node('button', 'genui-weight-info'); info.type = 'button'; info.setAttribute('aria-label', 'Información sobre el valor comercial'); info.append(parcelIcon('info'));
    const formatLimit = value => `$${new Intl.NumberFormat('es-CO', {maximumFractionDigits: 0}).format(value)}`;
    const help = node('div', 'genui-weight-help genui-value-help'); help.id = `${display.id}-help`; help.hidden = true; help.append(parcelIcon('info-helper', 14), node('span', '', `Min: ${formatLimit(E.VALUE_LIMITS.min)} | Max: ${formatLimit(E.VALUE_LIMITS.max)}`));
    display.setAttribute('aria-describedby', error.id); info.setAttribute('aria-controls', help.id); info.setAttribute('aria-expanded', 'false');
    info.addEventListener('click', () => {
      help.hidden = !help.hidden; info.setAttribute('aria-expanded', String(!help.hidden));
      display.setAttribute('aria-describedby', `${error.id}${help.hidden ? '' : ` ${help.id}`}`);
    });
    row.append(combined, info); control.append(row, help, error); card.append(control);
    const actions = node('div', 'genui-parcel-actions genui-value-actions'); actions.append(submit);
    if (state.quoteData.requireSchedule && !state.quoteData.deliveryRequested) {
      const label = node('label', 'genui-weight-field genui-requested-date'), timing = node('input'); timing.type = 'text'; timing.name = 'deliveryRequested'; timing.placeholder = 'Ej: mañana o el lunes'; timing.required = true;
      if (state.quoteData.declaredValue >= E.VALUE_LIMITS.min && state.editingStage !== 'value') control.hidden = true;
      label.append(node('span', 'genui-weight-caption', '¿Para cuándo lo necesitas?'), timing); card.append(label); timing.addEventListener('input', () => { label.classList.toggle('is-filled', !!timing.value); sync(); });
    }
    form.append(amount, card, actions); body.append(form); sync();
    // Conserva el número sin formato para el motor y presenta COP al salir del campo.
    function parseAmount() {
      const raw = display.value.trim().replace(/^\$\s*/, '').replace(/\s/g, '');
      if (!raw) return E.VALUE_LIMITS.min;
      if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(raw)) return null;
      const number = Number(raw.replace(/\./g, '')); return Number.isSafeInteger(number) ? number : null;
    }
    display.addEventListener('input', () => { amount.value = parseAmount() ?? ''; error.hidden = true; display.setAttribute('aria-invalid', 'false'); sync(); });
    display.addEventListener('blur', () => {
      combined.classList.toggle('is-filled', Boolean(display.value));
      const number = parseAmount(), validation = E.validateStep('value', {declaredValue: number});
      if (validation.errors.declaredValue) { error.textContent = validation.errors.declaredValue; error.hidden = false; display.setAttribute('aria-invalid', 'true'); }
      else { if (display.value.trim()) display.value = money(number); display.setAttribute('aria-invalid', 'false'); }
    });
    form.addEventListener('submit', event => {
      event.preventDefault(); if (handlers.busy()) return;
      const values = Object.fromEntries(new FormData(form)), validation = E.validateStep('value', values);
      if (Object.keys(validation.errors).length) { error.textContent = Object.values(validation.errors).join(' '); error.hidden = false; return; }
      delivery.close(); handlers.send({type: 'SUBMIT_STEP', stage: 'value', values, expectedRevision: state.revision}, 'Cotizar envío');
    });
  }
  function rateIcon(file, size = 14) { const img = node('img'); img.src = `assets/rate-${file}.svg`; img.alt = ''; img.width = size; img.height = size; return img; }
  // Conserva radios y la esquina recortada al variar la altura durante Auto Animate.
  function rateSurface(card, radius = 32) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
    svg.classList.add('genui-rate-surface'); svg.setAttribute('aria-hidden', 'true'); svg.append(path); card.append(svg);
    const observer = new ResizeObserver(() => {
      const w = card.clientWidth, h = card.clientHeight; if (!w || !h) return;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      path.setAttribute('d', `M${radius} .5H${w - 72}C${w - 58.745} .5 ${w - 48} 11.245 ${w - 48} 24.5S${w - 37.255} 48.5 ${w - 24} 48.5S${w - .5} 59.245 ${w - .5} 72.5V${h - radius}Q${w - .5} ${h - .5} ${w - radius} ${h - .5}H${radius}Q.5 ${h - .5} .5 ${h - radius}V${radius}Q.5 .5 ${radius} .5Z`);
    }); observer.observe(card); return () => observer.disconnect();
  }
  function shippingRateCard(rate, index, onSelect, onToggle) {
    const card = node('article', 'genui-rate-card'); card.dataset.rateId = rate.id; card.setAttribute('aria-label', `${rate.name}, ${money(rate.total)}`);
    const cleanup = rateSurface(card), content = node('div', 'genui-rate-content');
    const corner = node('label', 'genui-rate-corner'), checkbox = node('input'); checkbox.type = 'checkbox'; checkbox.setAttribute('aria-label', `Seleccionar ${rate.name}`); corner.append(checkbox);
    const tag = node('span', 'genui-rate-tag'); tag.append(rateIcon(rate.icon), node('span', '', rate.name));
    const rest = node('div', 'genui-rate-rest'), details = node('div', 'genui-rate-breakdown'); details.id = `genui-rate-${serial}-${index}-details`; details.inert = true; details.setAttribute('aria-hidden', 'true');
    const inner = node('div', 'genui-rate-breakdown-inner'), list = node('dl', 'genui-rate-costs');
    row(list, 'Entrega del envío', rate.delivery);
    row(list, 'Valor del flete', money(rate.freight + rate.tax));
    list.lastElementChild.lastElementChild.title = `Incluye ${money(rate.tax)} de impuestos simulados.`;
    row(list, 'Valor franja', money(rate.surcharge)); row(list, 'Valor del seguro', money(rate.insurance)); inner.append(list); details.append(inner);
    const summary = node('div', 'genui-rate-summary'), total = node('div', 'genui-rate-total'); total.append(node('span', 'genui-rate-total-label', 'Costo aproximado'), node('span', 'genui-rate-amount', money(rate.total)));
    const toggle = node('button', 'genui-rate-toggle'); toggle.type = 'button'; toggle.setAttribute('aria-label', `Mostrar costos de ${rate.name}`); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-controls', details.id); toggle.append(rateIcon('chevron', 20));
    function setExpanded(expanded) {
      toggle.setAttribute('aria-expanded', String(expanded)); toggle.setAttribute('aria-label', `${expanded ? 'Ocultar' : 'Mostrar'} costos de ${rate.name}`);
      card.classList.toggle('is-expanded', expanded); details.inert = !expanded; details.setAttribute('aria-hidden', String(!expanded));
    }
    toggle.addEventListener('click', onToggle);
    checkbox.addEventListener('change', () => onSelect(rate.id, checkbox.checked));
    card.addEventListener('click', event => { if (!card.closest('[data-dragging="true"]') && !event.target.closest('button,input,label') && !checkbox.matches(':disabled')) checkbox.click(); });
    summary.append(total, toggle); rest.append(details, summary); content.append(tag, rest); card.append(content, corner);
    return {card, checkbox, cleanup, setExpanded};
  }
  function ratesCard(body, state, handlers) {
    body.classList.add('genui-rates-shell'); body.querySelector('legend').textContent = 'Opciones de cotización';
    state.issues.forEach(issue => body.append(alertBox(issue)));
    if (state.quoteData.assumptions.length) body.append(alertBox({severity: 'info', title: 'Tamaño aproximado', description: state.quoteData.assumptions.join(' ')}));
    const carousel = node('div', 'genui-rates-carousel'), viewport = node('div', 'genui-rates-viewport'), track = node('div', 'genui-rates-track'); track.tabIndex = 0; track.id = `genui-rates-${serial}`; track.setAttribute('role', 'region'); track.setAttribute('aria-label', 'Tarifas de envío'); track.setAttribute('aria-roledescription', 'carrusel');
    let expanded = false, selecting = false;
    // Todos los detalles comparten un estado, conservando la transición Auto Animate de cada card.
    const toggleAll = () => { expanded = !expanded; cards.forEach(item => item.setExpanded(expanded)); };
    const cards = state.rates.map((rate, index) => shippingRateCard(rate, index, (id, checked) => {
      if (selecting || handlers.busy() || !checked) return;
      selecting = true;
      cards.forEach(item => { item.checkbox.checked = item.card.dataset.rateId === id; item.card.classList.toggle('is-selected', item.checkbox.checked); });
      // Seleccionar una tarifa abre directamente su resumen; no requiere un segundo botón.
      handlers.send({type: 'SELECT_RATE', rateId: id, expectedRevision: state.revision}, `Elijo ${rate.name}.`);
    }, toggleAll));
    cards.forEach(item => track.append(item.card)); viewport.append(track); carousel.append(viewport);
    const scroll = direction => track.scrollBy({left: direction * (cards[0].card.getBoundingClientRect().width + 16), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    const previous = button('', () => scroll(-1)), next = button('', () => scroll(1));
    previous.className = 'genui-carousel-arrow is-previous'; next.className = 'genui-carousel-arrow is-next'; previous.setAttribute('aria-label', 'Tarifa anterior'); next.setAttribute('aria-label', 'Tarifa siguiente'); previous.setAttribute('aria-controls', track.id); next.setAttribute('aria-controls', track.id);
    for (const [control, direction] of [[previous, 'left'], [next, 'right']]) { const icon = node('img'); icon.src = `assets/carousel-arrow-${direction}.svg`; icon.alt = ''; icon.width = icon.height = 16; control.append(icon); }
    const controls = node('div', 'genui-carousel-controls'); controls.setAttribute('role', 'group'); controls.setAttribute('aria-label', 'Navegación de tarifas'); controls.append(previous, next); carousel.append(controls);
    // Las sombras cubren únicamente los bordes atravesados por una card parcialmente visible.
    const updateNavigation = () => {
      previous.disabled = track.scrollLeft <= 1; next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
      const bounds = track.getBoundingClientRect(), positions = cards.map(item => item.card.getBoundingClientRect());
      viewport.classList.toggle('has-cut-left', positions.some(rect => rect.left < bounds.left - .5 && rect.right > bounds.left + .5));
      viewport.classList.toggle('has-cut-right', positions.some(rect => rect.left < bounds.right - .5 && rect.right > bounds.right + .5));
    };
    track.addEventListener('scroll', updateNavigation, {passive: true});
    track.addEventListener('keydown', event => { if (event.target === track && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) { event.preventDefault(); if (event.key === 'Home' || event.key === 'End') track.scrollTo({left: event.key === 'Home' ? 0 : track.scrollWidth, behavior: 'instant'}); else scroll(event.key === 'ArrowRight' ? 1 : -1); } });
    let drag = null;
    track.addEventListener('pointerdown', event => { if (event.pointerType === 'mouse' && event.button === 0 && !event.target.closest('button,input,label')) drag = {x: event.clientX, left: track.scrollLeft, pointerId: event.pointerId}; });
    track.addEventListener('pointermove', event => { if (drag && Math.abs(event.clientX - drag.x) > 5) { track.dataset.dragging = 'true'; track.setPointerCapture(drag.pointerId); track.scrollLeft = drag.left - (event.clientX - drag.x); } });
    const stopDrag = () => { drag = null; setTimeout(() => { delete track.dataset.dragging; }, 0); };
    track.addEventListener('pointerup', stopDrag); track.addEventListener('pointercancel', stopDrag); track.addEventListener('lostpointercapture', stopDrag);
    const resize = new ResizeObserver(updateNavigation); resize.observe(track);
    widgetCleanups.set(body.closest('.genui-widget'), () => { resize.disconnect(); cards.forEach(item => item.cleanup()); });
    body.append(carousel, node('p', 'genui-rates-note', 'Este resultado es informativo y no convierte la cotización en envío.'));
  }
  function summaryIcon(name, size) {
    const icon = node('img'); icon.src = `assets/summary-${name}.svg`; icon.alt = ''; icon.width = icon.height = size; return icon;
  }
  // Dropdown CAOS sin buscador para los borradores del modal; su popover permanece en la capa superior.
  function modalChoice(form, fields, name, caption, choices, value, onChange) {
    const control = node('div', 'genui-modal-select'), stored = node('input'); stored.type = 'hidden'; stored.name = name; stored.value = value;
    const trigger = node('button', 'genui-city-trigger is-filled'); trigger.type = 'button'; trigger.setAttribute('role', 'combobox'); trigger.setAttribute('aria-label', caption); trigger.setAttribute('aria-haspopup', 'listbox'); trigger.setAttribute('aria-expanded', 'false');
    const text = node('span', 'genui-city-text'), selection = node('span', 'genui-city-value'); text.append(node('span', 'genui-city-caption', caption), selection); trigger.append(text, cityIcon('chevron'));
    const popup = node('div', 'genui-city-popup genui-edit-options'); popup.id = `genui-edit-${serial}-${name}`; popup.setAttribute('popover', 'auto'); trigger.setAttribute('popovertarget', popup.id);
    const list = node('div', 'genui-city-list'); list.id = `${popup.id}-list`; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', caption); trigger.setAttribute('aria-controls', list.id);
    const buttons = choices.map(choice => {
      const item = node('button', 'genui-city-option', choice.text); item.type = 'button'; item.tabIndex = -1; item.setAttribute('role', 'option');
      item.addEventListener('click', () => { setValue(choice.value); popup.hidePopover(); trigger.focus({preventScroll: true}); onChange(); }); list.append(item); return item;
    });
    function setValue(next) { stored.value = next; selection.textContent = choices.find(choice => choice.value === next)?.text || 'Elige una'; buttons.forEach((button, i) => button.setAttribute('aria-selected', String(choices[i].value === next))); }
    function position() {
      const rect = trigger.getBoundingClientRect(), view = window.visualViewport, left = view?.offsetLeft || 0, top = view?.offsetTop || 0;
      const right = left + (view?.width || innerWidth), bottom = top + (view?.height || innerHeight);
      const preferred = Math.min(274, choices.length * 42 + 8), below = bottom - rect.bottom - 16, above = rect.top - top - 16, down = below >= preferred || below >= above;
      const height = Math.min(preferred, Math.max(68, down ? below : above));
      popup.style.width = `${Math.min(rect.width + 1, right - left - 16)}px`; popup.style.height = `${height}px`;
      popup.style.left = `${Math.max(left + 8, Math.min(rect.left, right - popup.getBoundingClientRect().width - 8))}px`; popup.style.top = `${Math.max(top + 8, down ? rect.bottom + 8 : rect.top - height - 8)}px`;
    }
    let events = null, query = '', queryTime = 0;
    popup.addEventListener('beforetoggle', event => {
      const opened = event.newState === 'open'; trigger.setAttribute('aria-expanded', String(opened));
      if (opened) { position(); events?.abort(); events = new AbortController(); const config = {capture: true, passive: true, signal: events.signal}; window.addEventListener('resize', position, config); window.addEventListener('scroll', position, config); window.visualViewport?.addEventListener('resize', position, config); }
      else { events?.abort(); events = null; }
    });
    popup.addEventListener('toggle', event => { if (event.newState === 'open') { position(); buttons[choices.findIndex(choice => choice.value === stored.value)]?.focus({preventScroll: true}); } });
    trigger.addEventListener('keydown', event => { if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); if (!popup.matches(':popover-open')) popup.showPopover({source: trigger}); } });
    popup.addEventListener('keydown', event => {
      const index = buttons.indexOf(document.activeElement);
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); popup.hidePopover(); trigger.focus({preventScroll: true}); }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) { event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length; buttons[next]?.focus(); }
      if (event.key.length === 1 && /\S/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) { const now = performance.now(); query = (now - queryTime > 650 ? '' : query) + cityKey(event.key); queryTime = now; const match = choices.findIndex(choice => cityKey(choice.text).startsWith(query)); if (match >= 0) { event.preventDefault(); buttons[match].focus(); } }
    });
    popup.addEventListener('focusout', event => { if (!popup.contains(event.relatedTarget) && event.relatedTarget !== trigger && popup.matches(':popover-open')) popup.hidePopover(); });
    popup.append(list); control.append(trigger, popup); form.append(stored); fields.append(control); setValue(value);
    return {control, trigger, stored};
  }
  function closeSummaryEditor() { activeSummaryEditor?.close(); }

  // Cada modal trabaja sobre un borrador. Cerrar o pulsar Escape descarta los cambios.
  function openSummaryEditor(section, state, handlers, owner, invoker) {
    if (handlers.busy() || !handlers.updateSummary || owner.classList.contains('is-archived')) return;
    closeSummaryEditor(); serial++;
    const d = state.quoteData, dialog = node('dialog', 'genui-edit-dialog'); dialog.dataset.section = section; dialog.setAttribute('aria-modal', 'true');
    const surface = node('div', 'genui-edit-surface'), scroll = node('div', 'genui-edit-scroll'), header = node('header', 'genui-edit-header');
    const labels = {route: ['Ruta', 'Ajusta la ciudad de origen y de destino de tu envío.'], parcel: ['Paquete', 'Actualiza el peso, el contenido y el valor declarado.'], service: ['Servicio', 'Elige dónde se entrega y la modalidad de envío.']};
    const title = node('h2', '', labels[section][0]), description = node('p', '', labels[section][1]); title.id = `genui-edit-title-${serial}`; title.tabIndex = -1; description.id = `${title.id}-description`; dialog.setAttribute('aria-labelledby', title.id); dialog.setAttribute('aria-describedby', description.id); header.append(title, description);
    const form = node('form', 'genui-edit-form'), fields = node('div', 'genui-edit-fields'), error = node('p', 'genui-edit-error'); form.noValidate = true; error.hidden = true; error.setAttribute('role', 'alert');
    const footer = node('div', 'genui-edit-footer'), save = node('button', 'genui-button genui-edit-save', 'Guardar cambios'); save.type = 'submit'; footer.append(save);
    const targets = {}; let ready = false, readValues = () => ({});
    function basicErrors() {
      const values = readValues();
      if (section === 'route') return E.validateStep('route', {...d, ...values}).errors;
      if (section === 'parcel') return {...E.validateStep('parcel', {...d, ...d.dimensions, ...values}).errors, ...E.validateStep('value', {...d, ...values}).errors, ...(Number(values.weight) > 60 ? {weight: 'Máx. 60 kg por unidad'} : {})};
      return E.validateStep('value', {...d, ...values}).errors;
    }
    function sync() { if (!ready) return; error.hidden = true; Object.values(targets).forEach(input => input.setAttribute('aria-invalid', 'false')); save.disabled = Object.keys(basicErrors()).length > 0; }
    function help(container, message) { const row = node('div', 'genui-weight-help'); row.append(parcelIcon('info-helper', 14), node('span', '', message)); container.append(row); }
    if (section === 'route') {
      const row = node('div', 'genui-city-row'); fields.append(row);
      const origin = cityPicker(form, row, 'origin', 'Ciudad origen', d.origin, sync), swap = button('', () => { const current = origin.stored.value; origin.setValue(destination.stored.value); destination.setValue(current); }); swap.className = 'genui-city-swap'; swap.setAttribute('aria-label', 'Intercambiar origen y destino'); swap.append(cityIcon('swap')); row.append(swap);
      const destination = cityPicker(form, row, 'destination', 'Ciudad destino', d.destination, sync); origin.trigger.classList.add('is-filled'); destination.trigger.classList.add('is-filled'); targets.origin = origin.trigger; targets.destination = destination.trigger;
      readValues = () => ({origin: origin.stored.value, destination: destination.stored.value});
    } else if (section === 'parcel') {
      const weight = parcelWeightField(fields, d.weight); weight.input.closest('.genui-weight-field').classList.add('is-filled'); const weightHelp = fields.querySelector('.genui-weight-help'); weightHelp.hidden = false; const info = fields.querySelector('.genui-weight-info'); info.setAttribute('aria-expanded', 'true'); weight.input.setAttribute('aria-describedby', `${weight.error.id} ${weightHelp.id}`); targets.weight = weight.input;
      const matching = parcelSizes.find(size => size.dimensions.every((value, i) => value === d.dimensions[['length', 'width', 'height'][i]]) && size.label === d.contents);
      const presets = parcelSizes.map(size => ({value: size.id, text: `${size.label} · ${size.dimensions.join('x')} cm`, contents: size.label, dimensions: Object.fromEntries(['length', 'width', 'height'].map((key, i) => [key, size.dimensions[i]]))}));
      if (!matching) presets.unshift({value: 'current', text: `${d.contents} · ${Object.values(d.dimensions).join('x')} cm`, contents: d.contents, dimensions: {...d.dimensions}});
      const contents = modalChoice(form, fields, 'contents', 'Contenido', presets, matching?.id || 'current', sync); targets.contents = contents.trigger; targets.dimensions = contents.trigger;
      const valueControl = node('div', 'genui-modal-value-control'), label = node('label', 'genui-weight-field is-filled'), amount = node('input'); amount.type = 'text'; amount.inputMode = 'numeric'; amount.value = money(d.declaredValue); amount.id = `genui-edit-value-${serial}`; amount.maxLength = 20; amount.required = true; amount.placeholder = money(E.VALUE_LIMITS.min); label.htmlFor = amount.id; label.append(node('span', 'genui-weight-caption', 'Valor declarado'), amount); valueControl.append(label); help(valueControl, `Mín: ${money(E.VALUE_LIMITS.min)} | Máx: ${money(E.VALUE_LIMITS.max)}`); fields.append(valueControl); targets.declaredValue = amount;
      const parseAmount = () => { const raw = amount.value.replace(/^\$\s*/, '').replace(/\s/g, ''); return /^\d+(?:[.,]\d{3})*$/.test(raw) ? Number(raw.replace(/[.,]/g, '')) : NaN; };
      amount.addEventListener('blur', () => { const value = parseAmount(); if (Number.isFinite(value)) amount.value = money(value); });
      readValues = () => { const selected = presets.find(item => item.value === contents.stored.value); return {contents: selected.contents, ...selected.dimensions, weight: weight.input.value, declaredValue: parseAmount()}; };
      weight.input.addEventListener('input', sync); amount.addEventListener('input', sync);
    } else {
      const delivery = modalChoice(form, fields, 'deliveryType', '¿Dónde lo quieres entregar?', E.DELIVERY_OPTIONS.map(option => ({value: option.value, text: option.text})), d.deliveryType, sync);
      const mode = modalChoice(form, fields, 'rateId', 'Modalidad', state.rates.map(rate => ({value: rate.id, text: rate.name})), state.selectedRateId, sync); help(mode.control, 'Al cambiar la modalidad se recalcula el costo del envío.'); targets.deliveryType = delivery.trigger; targets.rateId = mode.trigger;
      readValues = () => ({deliveryType: delivery.stored.value, rateId: mode.stored.value});
    }
    form.append(fields, error, footer); scroll.append(header, form); surface.append(scroll); const detachSurface = rateSurface(surface, 24);
    const closeButton = button('', () => close()); closeButton.className = 'genui-edit-close'; closeButton.setAttribute('aria-label', 'Cerrar edición'); const closeIcon = node('img'); closeIcon.src = 'assets/modal-close.svg'; closeIcon.alt = ''; closeIcon.width = closeIcon.height = 16; closeButton.append(closeIcon); surface.append(closeButton); dialog.append(surface);
    let closed = false;
    function close() {
      if (closed) return; closed = true; dialog.querySelectorAll(':popover-open').forEach(popup => popup.hidePopover()); if (dialog.open) dialog.close(); detachSurface(); dialog.remove(); if (activeSummaryEditor?.dialog === dialog) activeSummaryEditor = null; if (invoker.isConnected) invoker.focus({preventScroll: true});
    }
    function showErrors(errors) { error.textContent = [...new Set(Object.values(errors))].join(' '); error.hidden = false; Object.entries(targets).forEach(([key, input]) => input.setAttribute('aria-invalid', String(Boolean(errors[key])))); Object.entries(targets).find(([key]) => errors[key])?.[1].focus({preventScroll: true}); }
    form.addEventListener('submit', event => {
      event.preventDefault(); if (handlers.busy()) return; const errors = basicErrors(); if (Object.keys(errors).length) { showErrors(errors); return; }
      const result = handlers.updateSummary({type: 'UPDATE_SUMMARY', stage: section, values: readValues(), expectedRevision: state.revision}, owner);
      if (!result || result.stale || result.errors) { showErrors(result?.errors || {form: 'La cotización cambió. Cierra el modal y vuelve a abrir la sección.'}); return; }
      close(); requestAnimationFrame(() => [...document.querySelectorAll('.genui-summary-edit')].findLast(button => button.dataset.summarySection === section)?.focus({preventScroll: true}));
    });
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const controls = [...dialog.querySelectorAll('button, input, select, textarea, [tabindex]')].filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
      const first = controls[0], last = controls.at(-1);
      if (!first) { event.preventDefault(); title.focus(); return; }
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    dialog.addEventListener('click', event => { if (event.target === dialog) { const rect = surface.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close(); } });
    dialog.addEventListener('close', close); activeSummaryEditor = {dialog, owner, close}; document.body.append(dialog); ready = true; sync(); dialog.showModal(); title.focus({preventScroll: true});
  }
  function summaryCard(body, state, handlers) {
    const d = state.quoteData, rate = E.selected(state);
    body.classList.add('genui-summary-shell'); body.querySelector('legend').textContent = 'Resumen del envío';
    const card = node('div', 'genui-summary-card'), surface = node('div', 'genui-summary-surface'), header = node('div', 'genui-summary-header');
    const title = node('h2', '', 'Resumen envío'); title.id = `genui-summary-${serial}`; surface.setAttribute('aria-labelledby', title.id);
    const info = node('button', 'genui-summary-info'); info.type = 'button'; info.setAttribute('aria-label', 'Información sobre la cotización'); info.append(summaryIcon('info', 16));
    const heading = node('div', 'genui-summary-heading'); heading.append(title, info);
    const tag = node('span', 'genui-rate-tag'); tag.append(rateIcon(rate.icon), node('span', '', rate.name)); header.append(heading, tag);
    const total = node('div', 'genui-summary-total'); total.append(node('span', '', 'Costo aproximado'), node('strong', '', money(rate.total)));
    function fact(label, value) { const list = node('dl', 'genui-summary-fact'); list.append(node('dt', '', label), node('dd', '', value)); return list; }
    function section(key, label, content) {
      const wrapper = node('section', 'genui-summary-section'); wrapper.setAttribute('aria-label', label);
      const edit = button('', () => openSummaryEditor(key, state, handlers, body.closest('.genui-widget'), edit)); edit.className = 'genui-summary-edit'; edit.dataset.summarySection = key; edit.setAttribute('aria-label', `Editar ${label.toLowerCase()}`); edit.title = `Editar ${label.toLowerCase()}`; edit.append(summaryIcon('edit', 16));
      wrapper.append(content, edit); return wrapper;
    }
    const route = node('div', 'genui-summary-route'), arrow = cityIcon('swap'); arrow.className = 'genui-summary-route-arrow'; arrow.src = 'assets/carousel-arrow-right.svg';
    route.append(fact('Origen', d.origin), arrow, fact('Destino', d.destination));
    const parcel = node('div', 'genui-summary-parcel'); parcel.append(fact('Peso', `${d.weight} Kg.`), fact('Contenido', d.contents), fact('Valor declarado', money(d.declaredValue)));
    const service = node('div', 'genui-summary-service'); service.append(fact('Tipo de entrega', E.DELIVERY_OPTIONS.find(option => option.value === d.deliveryType)?.text || 'Entrega en dirección'), fact('Modalidad', rate.name));
    const fees = node('dl', 'genui-summary-fees');
    const serviceName = {express: 'Express', standard: 'Estándar'}[rate.id] || rate.name;
    row(fees, 'Servicio', `${serviceName} · ${rate.delivery}`);
    if (d.deliveryRequested) row(fees, 'Fecha solicitada', d.deliveryRequested);
    row(fees, 'Flete', money(rate.freight + rate.surcharge + rate.tax));
    fees.lastElementChild.title = `Incluye ${money(rate.tax)} de impuestos simulados${rate.surcharge ? ` y ${money(rate.surcharge)} de recargo rural` : ''}.`;
    row(fees, 'Seguro', money(rate.insurance));
    const details = node('div', 'genui-summary-details'); details.append(section('route', 'Ruta', route), section('parcel', 'Paquete', parcel), section('service', 'Servicio', service), fees);
    const content = node('div', 'genui-summary-body'); content.append(details, total);
    const generate = button('Generar envío', () => { if (!handlers.busy()) handlers.send({type: 'GENERATE', expectedRevision: state.revision}, 'Generar envío'); }); generate.classList.add('genui-summary-generate');
    const submit = node('div', 'genui-summary-submit'); submit.append(generate); surface.append(header, content, submit);
    const reveal = node('div', 'genui-summary-notice-reveal'), clip = node('div', 'genui-summary-notice-clip'), notice = node('aside', 'genui-summary-notice'); reveal.id = `${title.id}-notice`; reveal.setAttribute('aria-hidden', 'true'); reveal.inert = true;
    notice.setAttribute('role', 'note'); notice.append(summaryIcon('notice-info', 20), node('p', '', 'Simulación local: no se realiza ningún cobro ni se solicita una recogida real.')); clip.append(notice); reveal.append(clip); card.append(surface, reveal); body.append(card);
    info.setAttribute('aria-expanded', 'false'); info.setAttribute('aria-controls', reveal.id);
    info.addEventListener('click', () => { const opened = info.getAttribute('aria-expanded') !== 'true'; info.setAttribute('aria-expanded', String(opened)); reveal.classList.toggle('is-open', opened); reveal.setAttribute('aria-hidden', String(!opened)); reveal.inert = !opened; });
  }
  const escapeXML = value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[c]));
  function labelSVG(order) {
    const d = order.quoteData, rate = order.rate, qr = window.GenuiQR.svg(order.qrPayload).replace('<svg ', '<svg x="20" y="310" ');
    const text = (y, value, size = 14) => `<text x="20" y="${y}" font-size="${size}">${escapeXML(value)}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600"><rect width="400" height="600" fill="white"/><g fill="black" font-family="Arial, sans-serif">${text(34, 'GENUI · ETIQUETA DE DEMOSTRACIÓN', 17)}${text(62, 'No válida para transportar mercancía ni acreditar pagos.', 12)}${text(102, order.guide, 17)}${text(142, `Origen: ${d.origin.slice(0, 38)}`)}${text(174, `Destino: ${d.destination.slice(0, 38)}`)}${text(206, `${rate.name} · ${d.zone === 'RURAL' ? 'Rural' : 'Urbana'}`)}${text(238, `${d.weight} kg · ${d.dimensions.length} × ${d.dimensions.width} × ${d.dimensions.height} cm`)}${text(270, `Total estimado: ${money(rate.total)}`)}${text(490, 'QR: identificador de seguimiento local de demostración.', 12)}${text(524, new Intl.DateTimeFormat('es-CO', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota'}).format(new Date(order.createdAt)), 12)}</g>${qr}</svg>`;
  }
  function downloadLabel(order) {
    const url = URL.createObjectURL(new Blob([labelSVG(order)], {type: 'image/svg+xml;charset=utf-8'}));
    const link = node('a'); link.href = url; link.download = `etiqueta-${order.guide}.svg`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function printLabel(order) {
    const frame = node('iframe', 'genui-print-frame'); frame.title = 'Imprimir etiqueta de demostración';
    const cleanup = () => frame.remove();
    frame.addEventListener('load', () => { frame.contentWindow.addEventListener('afterprint', cleanup, {once: true}); frame.contentWindow.focus(); frame.contentWindow.print(); }, {once: true});
    frame.srcdoc = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiqueta ${escapeXML(order.guide)}</title><style>@page{size:100mm 150mm;margin:0}body{margin:0}svg{display:block;width:100mm;height:150mm}</style></head><body>${labelSVG(order)}</body></html>`;
    document.body.append(frame); setTimeout(cleanup, 60000);
  }
  function successCard(body, state, handlers) {
    const order = state.order; body.closest('.genui-widget').dataset.orderId = order.guide;
    body.append(badge('Guía creada · Simulación', 'is-info'), node('h2', '', 'Tu envío está listo para revisar'), node('p', 'genui-guide', order.guide));
    const qr = node('div', 'genui-qr'); qr.innerHTML = window.GenuiQR.svg(order.qrPayload); body.append(qr);
    body.append(node('p', 'genui-muted', 'El QR contiene el identificador de seguimiento de esta demo. No se ha registrado un envío real.'));
    const route = node('p', 'genui-route', `${order.quoteData.origin} → ${order.quoteData.destination}`); body.append(route);
    const actions = node('div', 'genui-actions'); actions.append(button('Descargar etiqueta', () => downloadLabel(order)), button('Imprimir etiqueta', () => printLabel(order), true)); body.append(actions);
    const tracking = node('details', 'genui-tracking'); tracking.append(node('summary', '', 'Ver seguimiento'));
    const timeline = node('ol'); timeline.append(node('li', '', 'Guía creada · Simulación local'), node('li', 'genui-muted', 'Pendiente de recolección · No se ha solicitado un servicio real')); tracking.append(timeline); body.append(tracking);
    body.append(button('Nueva cotización', () => handlers.send({type: 'MESSAGE', text: '/step'}, 'Quiero hacer una nueva cotización.'), true));
  }
  function render(state, response, handlers) {
    serial++;
    const root = node('section', 'genui-widget'); root.dataset.quoteRevision = state.revision; root.setAttribute('aria-label', 'Asistente de cotización');
    const body = node('fieldset', 'genui-card'); body.append(node('legend', 'sr-only', 'Cotización simulada')); root.append(body);
    const views = {route: routeCard, parcel: parcelCard, value: valueCard, rates: ratesCard, summary: summaryCard, success: successCard};
    if (views[response.view]) views[response.view](body, state, handlers);
    else if (response.view === 'blocked') {
      body.append(node('h2', '', 'Revisemos tu envío')); state.issues.forEach(issue => body.append(alertBox(issue)));
      if (state.issues.some(issue => issue.code === 'VALUE')) body.append(button('Corregir valor comercial', () => handlers.send({type: 'EDIT', stage: 'value', expectedRevision: state.revision}, 'Quiero corregir el valor comercial.'), true));
      if (state.issues.some(issue => issue.blocking && issue.code !== 'VALUE')) body.append(button('Corregir datos del paquete', () => handlers.send({type: 'EDIT', stage: 'parcel', expectedRevision: state.revision}, 'Quiero corregir el contenido, peso o medidas.'), true));
    } else {
      body.append(node('h2', '', 'Prueba el simulador'), node('p', 'genui-muted', 'También puedes escribir: «De Bogotá a Medellín, ropa de 3 kg, 20×15×10 cm, valor $150.000».'));
      const actions = node('div', 'genui-actions'); for (const command of ['/power', '/step', '/rural', '/error']) actions.append(button(command, () => handlers.send({type: 'MESSAGE', text: command}, command), true)); body.append(actions);
    }
    return root;
  }
  function archive(container) {
    closeSummaryEditor();
    container.querySelectorAll('.genui-widget:not([data-order-id])').forEach(widget => {
      widget.querySelectorAll('.genui-city-popup:popover-open').forEach(popup => popup.hidePopover());
      widget.classList.add('is-archived'); widget.querySelector('fieldset').disabled = true;
    });
  }
  function dispose(container) { if (activeSummaryEditor && container.contains(activeSummaryEditor.owner)) closeSummaryEditor(); container.querySelectorAll('.genui-widget').forEach(widget => { widgetCleanups.get(widget)?.(); widgetCleanups.delete(widget); }); }
  window.GenuiWidgets = Object.freeze({render, archive, dispose, money, labelSVG, downloadLabel, printLabel});
})();
