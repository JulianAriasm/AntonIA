// Genui: interacciones del formulario y retícula.
// La aurora se anima en style.css; aquí se conserva el comportamiento del DOM.
(() => {
  'use strict';
  // Referencias del formulario y estado local de los archivos adjuntos.
  const form = document.querySelector('#composer');
  const input = document.querySelector('#message');
  const field = document.querySelector('#message-field');
  const error = document.querySelector('#message-error');
  const preview = document.querySelector('#preview');
  const attached = [];
  // Sincroniza el estado Filled y limpia el error cuando hay contenido válido.
  function syncField() {
    field.classList.toggle('filled', input.value.length > 0);
    if (input.value.trim()) setInvalid(false);
  }
  // Activa el estilo de error, el aviso y el atributo accesible aria-invalid.
  function setInvalid(invalid) {
    field.classList.toggle('invalid', invalid);
    input.setAttribute('aria-invalid', String(invalid));
    error.hidden = !invalid;
  }
  // Habilita o bloquea el input y sus acciones mientras se revisa el resumen.
  function setDisabled(disabled) {
    input.disabled = disabled;
    form.querySelectorAll('button').forEach(button => { button.disabled = disabled; });
    // Habilita o bloquea también los chips de sugerencias.
  document.querySelectorAll('[data-prompt]').forEach(button => { button.disabled = disabled; });
  }
  // Actualiza los estados al escribir y permite enviar con Enter; Shift+Enter conserva el salto de línea.
  input.addEventListener('input', syncField);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault(); form.requestSubmit();
    }
  });
  // Valida el mensaje e inicia la conversación local, conservando el texto exacto.
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (input.disabled || chat.busy) return;
    if (!input.value.trim()) { setInvalid(true); input.focus(); return; }
    void chat.send(input.value);
  });
  // El dictado entrega su texto directamente; send crea la burbuja y limpia el compositor.
  form.addEventListener('genui:voice-submit', event => {
    if (input.disabled || chat.busy) return;
    const text = event.detail?.text;
    if (typeof text === 'string' && text.trim()) void chat.send(text, null, 'voice');
  });
  // Al cerrar el resumen, restaura los controles y devuelve el foco al mensaje.
  preview.addEventListener('close', () => { setDisabled(false); input.focus(); });
  document.querySelectorAll('[data-prompt]').forEach(button => button.addEventListener('click', () => {
    input.value = button.dataset.prompt;
    input.dispatchEvent(new Event('input', {bubbles: true})); input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }));
  // El control de micrófono se conecta al dictado en js/voice-input.js.
  // Regenera las etiquetas de los adjuntos y permite quitar cada archivo.
  function renderAttachments() {
    const container = document.querySelector('#attachments');
    container.replaceChildren(); container.hidden = !attached.length;
    attached.forEach((file, index) => {
      const chip = document.createElement('div'); chip.className = 'attachment';
      const name = document.createElement('span'); name.textContent = file.name;
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = container.dataset.removeSymbol;
      remove.setAttribute('aria-label', container.dataset.removeLabel + file.name);
      remove.addEventListener('click', () => { attached.splice(index, 1); renderAttachments(); });
      chip.append(name, remove); container.append(chip);
    });
  }
  // Conserva el manejo de archivos del selector nativo.
  const picker = document.querySelector('#file-picker');
  picker.addEventListener('change', () => {
    attached.push(...picker.files); renderAttachments(); picker.value = '';
    input.focus({preventScroll: true});
  });
  picker.addEventListener('cancel', () => input.focus({preventScroll: true}));

  // Dropdown de adjuntos: usa la capa superior del navegador para no recortar la aurora.
  const attachmentMenu = document.querySelector('#attachment-menu');
  const attachmentToggle = document.querySelector('#attachment-toggle');
  const attachmentItems = [...attachmentMenu.querySelectorAll('[role="menuitem"]')];
  attachmentItems.forEach(item => { item.tabIndex = -1; });

  function closeAttachmentMenu() {
    if (attachmentMenu.matches(':popover-open')) attachmentMenu.hidePopover();
  }
  // Abre hacia abajo en el inicio y hacia arriba si el compositor está junto al borde inferior.
  function positionAttachmentMenu(opening = false) {
    if (opening !== true && !attachmentMenu.matches(':popover-open')) return;
    const anchor = form.querySelector('.composer-row').getBoundingClientRect();
    const menu = attachmentMenu.getBoundingClientRect();
    const menuStyle = getComputedStyle(attachmentMenu);
    const menuWidth = menu.width || parseFloat(menuStyle.width);
    const menuHeight = menu.height || parseFloat(menuStyle.height);
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0;
    const right = left + (viewport?.width || innerWidth);
    const bottom = top + (viewport?.height || innerHeight);
    const below = anchor.bottom + 4;
    const y = below + menuHeight <= bottom - 8 ? below : anchor.top - menuHeight - 4;
    attachmentMenu.style.left = `${Math.max(left + 8, Math.min(anchor.left, right - menuWidth - 8))}px`;
    attachmentMenu.style.top = `${Math.max(top + 8, Math.min(y, bottom - menuHeight - 8))}px`;
  }
  function openAttachmentMenu(index = 0) {
    if (input.disabled) return;
    if (!attachmentMenu.matches(':popover-open')) attachmentMenu.showPopover();
    positionAttachmentMenu();
    attachmentItems[index].focus({preventScroll: true});
  }
  attachmentToggle.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); openAttachmentMenu(event.key === 'ArrowUp' ? attachmentItems.length - 1 : 0);
    }
  });
  attachmentMenu.addEventListener('beforetoggle', event => {
    attachmentToggle.setAttribute('aria-expanded', String(event.newState === 'open'));
    if (event.newState === 'open') positionAttachmentMenu(true);
  });
  attachmentMenu.addEventListener('toggle', event => {
    if (event.newState === 'open') {
      positionAttachmentMenu();
    }
  });
  attachmentMenu.addEventListener('keydown', event => {
    const current = attachmentItems.indexOf(document.activeElement);
    let next;
    if (event.key === 'ArrowDown') next = (current + 1) % attachmentItems.length;
    if (event.key === 'ArrowUp') next = (current - 1 + attachmentItems.length) % attachmentItems.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = attachmentItems.length - 1;
    if (next !== undefined) { event.preventDefault(); attachmentItems[next].focus(); }
    if (event.key === 'Escape') {
      event.preventDefault(); closeAttachmentMenu(); attachmentToggle.focus({preventScroll: true});
    }
  });
  attachmentMenu.addEventListener('focusout', event => {
    if (!attachmentMenu.contains(event.relatedTarget) && event.relatedTarget !== attachmentToggle) closeAttachmentMenu();
  });
  attachmentItems.forEach(item => item.addEventListener('click', () => {
    picker.accept = item.dataset.accept;
    closeAttachmentMenu();
    picker.click();
  }));
  form.addEventListener('submit', closeAttachmentMenu);
  window.addEventListener('resize', positionAttachmentMenu, {passive: true});
  window.addEventListener('scroll', positionAttachmentMenu, {passive: true, capture: true});
  window.visualViewport?.addEventListener('resize', positionAttachmentMenu, {passive: true});
  window.visualViewport?.addEventListener('scroll', positionAttachmentMenu, {passive: true});
  // Cierra los menús abiertos cuando el clic ocurre fuera de ellos.
  document.addEventListener('click', event => {
    document.querySelectorAll('details[open]').forEach(detail => { if (!detail.contains(event.target)) detail.open = false; });
  });
  // Escape cierra los menús y devuelve el foco al control que los abre.
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') document.querySelectorAll('details[open]').forEach(detail => { detail.open = false; detail.querySelector('summary').focus(); });
  });
  // Inicializa los estados del formulario con el valor actual del input.
  syncField();

  // Estado central del MVP; los módulos de cálculo y widgets no alteran el Home.
  const quoteStore = window.GenuiQuote.createStore();

  // === Conversación local: conserva el formulario y sus listeners originales ===
  function initConversation() {
    const main = document.querySelector('#home');
    const intro = main.querySelector('.intro');
    const suggestions = document.querySelector('#suggestions');
    const conversation = document.querySelector('#conversation');
    const messages = document.querySelector('#conversation-messages');
    const announcement = document.querySelector('#conversation-announcement');
    const sendButton = form.querySelector('.send');
    const scrollbar = document.querySelector('#chat-scrollbar'), scrollThumb = scrollbar.querySelector('.chat-scrollbar-thumb');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let active = false, busy = false, generation = 0, typingFrame = 0;
    let waitTimer = 0, finishWait = null, finishTyping = null, animations = [];
    let stickToBottom = true;
    let scrollDrag = null, scrollHideTimer = 0;
    // Muestra el rail mientras se usa y programa su ocultación tras 1,5 s de reposo.
    function showChatScrollbar() {
      clearTimeout(scrollHideTimer); scrollHideTimer = 0;
      if (scrollbar.hidden) return;
      scrollbar.classList.remove('is-idle');
      if (!scrollDrag) scrollHideTimer = setTimeout(() => { scrollbar.classList.add('is-idle'); scrollHideTimer = 0; }, 1500);
    }
    // Solo calcula la posición del mismo input una vez activado el chat.
    function positionConversation() {
      if (!active) return;
      const bounds = main.getBoundingClientRect(), style = getComputedStyle(main);
      const panelPadding = parseFloat(style.getPropertyValue('--chat-panel-padding'));
      const available = bounds.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - panelPadding * 2;
      const maxWidth = parseFloat(style.getPropertyValue('--chat-content-max-width'));
      const width = Math.min(maxWidth, Math.max(0, available));
      main.style.setProperty('--chat-left', `${bounds.left + (bounds.width - width) / 2}px`);
      main.style.setProperty('--chat-width', `${width}px`);
      main.style.setProperty('--chat-composer-height', `${form.getBoundingClientRect().height}px`);
      const viewport = window.visualViewport;
      const keyboard = viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
      main.style.setProperty('--chat-viewport-inset', `${keyboard}px`);
      scrollToLatest();
    }

    function scrollToLatest(force = false) {
      if (force || stickToBottom) conversation.scrollTop = conversation.scrollHeight;
      syncChatScrollbar();
    }
    // Scrollbar de 6px: sigue el historial, admite arrastre, clic en el rail y teclado.
    function syncChatScrollbar() {
      const range = conversation.scrollHeight - conversation.clientHeight;
      const wasHidden = scrollbar.hidden;
      scrollbar.hidden = !active || range <= 1 || conversation.clientHeight < 38;
      if (scrollbar.hidden) { clearTimeout(scrollHideTimer); scrollHideTimer = 0; scrollbar.classList.remove('is-idle'); return; }
      const height = scrollbar.clientHeight, thumbHeight = Math.min(height, Math.max(38, height * conversation.clientHeight / conversation.scrollHeight));
      scrollThumb.style.height = `${thumbHeight}px`;
      scrollThumb.style.transform = `translateY(${conversation.scrollTop / range * (height - thumbHeight)}px)`;
      scrollbar.setAttribute('aria-valuenow', String(Math.round(conversation.scrollTop / range * 100)));
      if (wasHidden) showChatScrollbar();
    }
    scrollbar.addEventListener('pointerdown', event => {
      event.preventDefault();
      if (event.target === scrollThumb) { scrollDrag = {y: event.clientY, top: conversation.scrollTop}; scrollbar.setPointerCapture(event.pointerId); }
      else {
        const travel = scrollbar.clientHeight - scrollThumb.offsetHeight;
        conversation.scrollTop = (event.clientY - scrollbar.getBoundingClientRect().top - scrollThumb.offsetHeight / 2) / Math.max(1, travel) * (conversation.scrollHeight - conversation.clientHeight);
      }
      showChatScrollbar();
      scrollbar.focus({preventScroll: true});
    });
    scrollbar.addEventListener('pointermove', event => {
      if (scrollDrag) conversation.scrollTop = scrollDrag.top + (event.clientY - scrollDrag.y) * (conversation.scrollHeight - conversation.clientHeight) / Math.max(1, scrollbar.clientHeight - scrollThumb.offsetHeight);
    });
    const finishScrollDrag = () => { scrollDrag = null; showChatScrollbar(); };
    scrollbar.addEventListener('pointerup', finishScrollDrag); scrollbar.addEventListener('lostpointercapture', finishScrollDrag);
    scrollbar.addEventListener('focus', showChatScrollbar);
    scrollbar.addEventListener('wheel', event => { event.preventDefault(); showChatScrollbar(); conversation.scrollTop += event.deltaY; }, {passive: false});
    scrollbar.addEventListener('keydown', event => {
      const delta = {ArrowDown: 40, ArrowUp: -40, PageDown: conversation.clientHeight * .9, PageUp: -conversation.clientHeight * .9};
      if (event.key in delta || ['Home', 'End'].includes(event.key)) {
        event.preventDefault(); showChatScrollbar(); conversation.scrollTop = event.key === 'Home' ? 0 : event.key === 'End' ? conversation.scrollHeight : conversation.scrollTop + delta[event.key];
      }
    });
    new ResizeObserver(() => scrollToLatest()).observe(messages);
    new ResizeObserver(syncChatScrollbar).observe(conversation);
    conversation.addEventListener('scroll', () => {
      stickToBottom = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 48;
      syncChatScrollbar();
      showChatScrollbar();
    }, {passive: true});
    conversation.addEventListener('wheel', showChatScrollbar, {passive: true});

    // La clase solo cambia el estado de conversación; el inicio conserva sus efectos.
    function setAmbientChatMode(enabled) {
      document.body.classList.toggle('chat-mode-active', enabled);
    }

    // Congela únicamente los elementos que salen para que no cambien de sitio al desvanecerse.
    async function enterConversation(startRect, welcomeRects, run) {
      const style = getComputedStyle(main);
      const duration = motion.matches ? 0 : parseFloat(style.getPropertyValue('--chat-transition-duration'));
      const easing = style.getPropertyValue('--chat-easing').trim();
      for (const [element, rect] of welcomeRects) {
        element.style.setProperty('--welcome-left', `${rect.left}px`);
        element.style.setProperty('--welcome-top', `${rect.top}px`);
        element.style.setProperty('--welcome-width', `${rect.width}px`);
        element.inert = true;
        element.setAttribute('aria-hidden', 'true');
      }
      active = true;
      main.classList.add('is-chat', 'is-entering-chat');
      setAmbientChatMode(true);
      conversation.hidden = false;
      positionConversation();
      const endRect = form.getBoundingClientRect();
      animations = [
        ...welcomeRects.map(([element]) => element.animate([
          {opacity: 1, filter: 'blur(0px)'},
          {opacity: 0, filter: 'blur(6px)'}
        ], {duration, easing, fill: 'both'})),
        // FLIP: se mueve el formulario, sin escalar ni recrear el componente Input.
        form.animate([
          {transform: `translate(${startRect.left - endRect.left}px, ${startRect.top - endRect.top}px)`, width: `${startRect.width}px`},
          {transform: 'translate(0px, 0px)', width: `${endRect.width}px`}
        ], {duration, easing}),
        conversation.animate([
          {opacity: 0, transform: 'translateY(8px)'},
          {opacity: 1, transform: 'translateY(0px)'}
        ], {duration: duration * .7, easing, delay: duration * .3, fill: 'both'})
      ];
      await Promise.allSettled(animations.map(animation => animation.finished));
      if (!active || run !== generation) return;
      intro.hidden = true;
      suggestions.hidden = true;
      main.classList.remove('is-entering-chat');
      for (const animation of animations) animation.cancel();
      animations = [];
    }

    // Las plantillas guardan todo el texto y la estructura nuevos en index.html.
    function appendExchange(text, files) {
      const user = document.querySelector('#chat-user-template').content.cloneNode(true);
      user.querySelector('.chat-user-text').textContent = text;
      const time = user.querySelector('time'), now = new Date();
      time.dateTime = now.toISOString();
      time.textContent = new Intl.DateTimeFormat('es-CO', {hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Bogota'}).format(now);
      const attachments = user.querySelector('.chat-user-files');
      if (files.length) {
        attachments.hidden = false;
        attachments.textContent = `${document.querySelector('#files-preview').dataset.label}${files.join(', ')}`;
      }
      messages.append(user);
      const fragment = document.querySelector('#chat-assistant-template').content.cloneNode(true);
      const assistant = fragment.querySelector('.chat-assistant');
      const responseTime = assistant.querySelector('time');
      responseTime.dateTime = time.dateTime;
      responseTime.textContent = time.textContent;
      messages.append(fragment);
      scrollToLatest(true);
      return assistant;
    }

    function pause(milliseconds) {
      return new Promise(resolve => {
        finishWait = resolve;
        waitTimer = setTimeout(() => { finishWait = null; waitTimer = 0; resolve(); }, milliseconds);
      });
    }

    // Revela texto por tiempo transcurrido; el lector de pantalla recibe el bloque completo al terminar.
    function typeReply(element, text, run) {
      return new Promise(resolve => {
        finishTyping = resolve;
        if (motion.matches) { element.textContent = text; finishTyping = null; resolve(); return; }
        const characters = Array.from(text), start = performance.now();
        const speed = parseFloat(getComputedStyle(main).getPropertyValue('--chat-typing-speed'));
        let count = 0;
        function tick(now) {
          if (run !== generation) { finishTyping = null; resolve(); return; }
          const next = motion.matches ? characters.length : Math.min(characters.length, Math.floor((now - start) / 1000 * speed));
          if (next !== count) {
            element.textContent = characters.slice(0, next).join(''); count = next; scrollToLatest();
          }
          if (count < characters.length) typingFrame = requestAnimationFrame(tick);
          else { typingFrame = 0; finishTyping = null; resolve(); }
        }
        typingFrame = requestAnimationFrame(tick);
      });
    }

    // Los modales confirman el borrador y actualizan la misma card sin crear otro turno de chat.
    function widgetHandlers() { return {busy: () => busy, send: (action, message) => send(message, action), updateSummary}; }
    function updateSummary(action, widget) {
      if (busy || !widget.isConnected || widget.classList.contains('is-archived')) return {stale: true};
      const result = quoteStore.dispatch(action);
      if (result.stale || result.errors) return result;
      const assistant = widget.closest('.chat-assistant');
      const replacement = window.GenuiWidgets.render(result.state, result.response, widgetHandlers());
      widget.replaceWith(replacement);
      assistant.querySelector('.chat-reply').textContent = result.response.text;
      announcement.textContent = result.response.text;
      scrollToLatest();
      return result;
    }
    async function send(text, action = null, source = 'text') {
      if (busy) return;
      if (action?.expectedRevision !== undefined && action.expectedRevision !== quoteStore.getState().revision) return;
      if (action?.type === 'SUBMIT_STEP' && Object.keys(window.GenuiQuote.validateStep(action.stage, action.values).errors).length) return;
      busy = true;
      const run = ++generation;
      const first = !active;
      if (first) quoteStore.dispatch({type: 'START_CHAT'});
      window.GenuiWidgets.archive(messages);
      const startRect = form.getBoundingClientRect();
      const welcomeRects = first ? [intro, suggestions].map(element => [element, element.getBoundingClientRect()]) : [];
      const files = action ? [] : attached.map(file => file.name);
      setInvalid(false);
      if (!action) {
        input.value = '';
        attached.length = 0;
        renderAttachments();
      }
      syncField();
      sendButton.disabled = true;
      announcement.textContent = '';
      const assistant = appendExchange(text, files);
      try {
        if (first) await enterConversation(startRect, welcomeRects, run);
        if (run !== generation) return;
        scrollToLatest(true);
        input.focus({preventScroll: true});
        const delay = motion.matches ? 0 : parseFloat(getComputedStyle(main).getPropertyValue('--chat-thinking-delay'));
        await pause(delay);
        if (run !== generation) return;
        assistant.querySelector('.chat-thinking').hidden = true;
        assistant.querySelector('.chat-answer').hidden = false;
        // Conserva el espacio final al cambiar la altura del indicador por la burbuja de texto.
        scrollToLatest();
        const reply = assistant.querySelector('.chat-reply');
        const result = quoteStore.dispatch(action || {type: source === 'voice' ? 'VOICE_MESSAGE' : 'MESSAGE', text});
        const response = result.response || {view: 'help', text: 'Usa la cotización más reciente o escribe /step para empezar de nuevo.'};
        await typeReply(reply, response.text, run);
        if (run !== generation) return;
        assistant.append(window.GenuiWidgets.render(result.state || quoteStore.getState(), response, widgetHandlers()));
        assistant.setAttribute('aria-busy', 'false');
        assistant.querySelector('.chat-example-label').hidden = false;
        announcement.textContent = reply.textContent;
        scrollToLatest();
      } finally {
        if (run === generation) { busy = false; sendButton.disabled = false; }
      }
    }

    // Inicio restaura la bienvenida y cancela cualquier respuesta local pendiente.
    function resetConversation() {
      if (!active && !busy) return;
      quoteStore.dispatch({type: 'RESET'});
      generation++;
      active = false; busy = false;
      for (const animation of animations) animation.cancel();
      animations = [];
      clearTimeout(waitTimer); waitTimer = 0;
      if (finishWait) { finishWait(); finishWait = null; }
      cancelAnimationFrame(typingFrame); typingFrame = 0;
      if (finishTyping) { finishTyping(); finishTyping = null; }
      main.classList.remove('is-chat', 'is-entering-chat');
      setAmbientChatMode(false);
      for (const element of [intro, suggestions]) {
        element.hidden = false; element.inert = false; element.removeAttribute('aria-hidden');
        for (const name of ['--welcome-left', '--welcome-top', '--welcome-width']) element.style.removeProperty(name);
      }
      for (const name of ['--chat-left', '--chat-width', '--chat-composer-height', '--chat-viewport-inset']) main.style.removeProperty(name);
      conversation.hidden = true;
      window.GenuiWidgets.dispose(messages);
      messages.replaceChildren();
      syncChatScrollbar();
      announcement.textContent = '';
      sendButton.disabled = false;
      stickToBottom = true;
      syncField();
    }
    document.querySelectorAll('.site-header a[href="#home"]').forEach(link => link.addEventListener('click', resetConversation));
    new ResizeObserver(positionConversation).observe(main);
    new ResizeObserver(positionConversation).observe(form);
    window.visualViewport?.addEventListener('resize', positionConversation, {passive: true});
    window.visualViewport?.addEventListener('scroll', positionConversation, {passive: true});
    motion.addEventListener('change', () => {
      if (motion.matches) for (const animation of animations) animation.finish();
    });
    return {send, get busy() { return busy; }};
  }
  const chat = initConversation();

  // API de inspección y simulación. Todas las acciones recorren el mismo flujo de Enter.
  window.GenuiMVP = Object.freeze({getState: quoteStore.getState, simulate: command => chat.send(command)});
  if (new URLSearchParams(location.search).get('dev') === '1') {
    const panel = document.createElement('details'); panel.className = 'genui-dev-panel';
    const title = document.createElement('summary'); title.textContent = 'Simulador GenUI · Dev';
    const actions = document.createElement('div'); actions.className = 'genui-actions';
    for (const command of ['/power', '/step', '/rural', '/error']) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'genui-button is-secondary'; button.textContent = command;
      button.addEventListener('click', () => chat.send(command)); actions.append(button);
    }
    const stateView = document.createElement('pre');
    const showState = state => { stateView.textContent = `${state.currentStep}\n${state.userType}\nRevisión ${state.revision}`; };
    showState(quoteStore.getState()); quoteStore.subscribe(showState); panel.append(title, actions, stateView); document.body.append(panel);
  }

  // El estado nativo Disabled bloquea todos los controles del campo; el menú conserva su lógica.
  function syncDisabledControls() {
    const disabled = input.disabled;
    field.querySelectorAll('button').forEach(button => {
      button.disabled = disabled || (button.classList.contains('send') && chat.busy);
    });
    attachmentItems.forEach(item => { item.disabled = disabled; });
    if (disabled) closeAttachmentMenu();
  }
  new MutationObserver(syncDisabledControls).observe(input, {attributes: true, attributeFilter: ['disabled']});
  syncDisabledControls();

  // === Interacción SpecularButton adaptada a la aurora existente ===
  // Solo dirige movimiento y pulsación: no pinta capas ni cambia colores/alfa.
  function initSpecularInput() {
    const aura = field.querySelector('.input-aura');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const mouse = {x: 0, y: 0, known: false};
    const view = {width: field.offsetWidth, height: field.offsetHeight, radius: 16};
    const state = {spot: 0, level: .35, press: 0, angle: 0, controlled: false};
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const wrap = value => value - Math.floor(value);
    let frameId = 0, last = 0, visible = true, flow = null;

    // Coordenada continua del perímetro redondeado, con el mismo cálculo del adjunto.
    function loopPosition(x, y, halfX, halfY, radius) {
      const innerX = halfX - radius, innerY = halfY - radius;
      const arc = Math.PI / 2 * radius, quarter = innerX + innerY + arc;
      const ax = Math.abs(x), ay = Math.abs(y), qx = ax - innerX, qy = ay - innerY;
      let position = qx > 0 && qy > 0
        ? innerY + Math.atan2(qy, qx) * radius
        : qx > qy ? Math.min(ay, innerY) : innerY + arc + innerX - Math.min(ax, innerX);
      if (x < 0) position = y >= 0 ? 2 * quarter - position : 2 * quarter + position;
      else if (y < 0) position = 4 * quarter - position;
      return wrap(position / Math.max(4 * quarter, .0001));
    }

    // Recupera el punto físico del borde para dirigir la luz sin dibujar otro halo.
    function rimPoint(position) {
      const halfX = view.width / 2, halfY = view.height / 2;
      const r = Math.min(view.radius, halfX, halfY);
      const innerX = halfX - r, innerY = halfY - r;
      const arc = Math.PI / 2 * r, quarter = innerX + innerY + arc;
      let distance = wrap(position) * 4 * quarter, signX = 1, signY = 1;
      if (distance > 3 * quarter) { distance = 4 * quarter - distance; signY = -1; }
      else if (distance > 2 * quarter) { distance -= 2 * quarter; signX = signY = -1; }
      else if (distance > quarter) { distance = 2 * quarter - distance; signX = -1; }
      let x = innerX - (distance - innerY - arc), y = halfY;
      if (distance <= innerY) { x = halfX; y = distance; }
      else if (distance <= innerY + arc) {
        const angle = (distance - innerY) / Math.max(r, .0001);
        x = innerX + Math.cos(angle) * r; y = innerY + Math.sin(angle) * r;
      }
      return [x * signX, y * signY];
    }

    function restSpot() {
      const r = Math.min(view.radius, view.width / 2, view.height / 2);
      const inset = r * (1 - Math.SQRT1_2);
      return loopPosition(inset - view.width / 2, view.height / 2 - inset, view.width / 2, view.height / 2, r);
    }

    // Suaviza la entrada en 250px y evita que la luz salte al cruzar el centro.
    function aim() {
      if (input.disabled || field.classList.contains('invalid')) return null;
      if (!mouse.known) return field.matches(':focus-within') ? {spot: restSpot(), near: 1} : null;
      const rect = field.getBoundingClientRect(), scale = rect.width / view.width || 1;
      const halfX = view.width / 2, halfY = view.height / 2;
      const x = (mouse.x - rect.left - rect.width / 2) / scale;
      const y = (rect.top + rect.height / 2 - mouse.y) / scale;
      const distance = Math.hypot(Math.max(Math.abs(x) - halfX, 0), Math.max(Math.abs(y) - halfY, 0));
      const t = clamp(1 - distance / 250, 0, 1), near = t * t * (3 - 2 * t);
      const radius = Math.min(view.radius, halfX, halfY);
      const nearest = loopPosition(x, y, halfX, halfY, radius);
      if (distance > 0) return {spot: nearest, near};
      const depth = clamp(Math.min(halfX - Math.abs(x), halfY - Math.abs(y)) / (halfY * .8), 0, 1);
      const sway = restSpot() - x / halfX * .06 - y / halfY * .02;
      const offset = sway - nearest - Math.round(sway - nearest);
      return {spot: wrap(nearest + offset * depth * depth * (3 - 2 * depth)), near};
    }

    // Usa los relojes CSS actuales: se conservan sus degradados y sus fotogramas.
    function animations() {
      return aura.getAnimations({subtree: true});
    }
    function orbitPhase() {
      const orbit = animations().find(animation => animation.animationName === 'shimmer-orbit');
      return wrap(Number(orbit?.currentTime || 0) / 20000);
    }
    function releaseFlow() {
      if (flow && state.controlled && flow.playState === 'paused') flow.play();
      state.controlled = false; flow = null;
    }
    function clearMovement() {
      for (const name of ['--specular-x', '--specular-y', '--specular-scale-x', '--specular-scale-y']) field.style.removeProperty(name);
    }
    function stop() {
      cancelAnimationFrame(frameId); frameId = 0; last = 0;
      if (field.classList.contains('is-pressed')) field.classList.remove('is-pressed');
      state.press = 0; state.level = .35;
      releaseFlow(); clearMovement();
    }
    function wake() {
      if (reduce.matches || document.hidden || !visible || input.disabled || field.classList.contains('invalid')) { stop(); return; }
      if (!frameId) frameId = requestAnimationFrame(frame);
    }

    // Interpola por el camino más corto del perímetro; la amortiguación es temporal.
    function frame(now) {
      frameId = 0;
      if (reduce.matches || document.hidden || !visible || input.disabled || field.classList.contains('invalid')) { stop(); return; }
      const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const target = aim(), near = target?.near || 0;
      const level = .35 + .65 * near;
      state.level += (level - state.level) * (1 - Math.exp(-dt * 7));
      state.press *= Math.exp(-dt * 5);
      const weight = clamp((state.level - .35) / .65, 0, 1);
      if (!state.controlled && (near > .001 || state.press > .002)) {
        flow = animations().find(animation => animation.animationName === 'shimmer-flow');
        if (flow) {
          state.angle = wrap(Number(flow.currentTime || 0) / 5000 + orbitPhase());
          const ray = (state.angle + 195 / 360) * Math.PI * 2;
          state.spot = loopPosition(Math.sin(ray) * view.width, Math.cos(ray) * view.width, view.width / 2, view.height / 2, view.radius);
          flow.pause(); state.controlled = true;
        }
      }
      let difference = (near > 0 ? target.spot : restSpot()) - state.spot;
      difference -= Math.round(difference);
      state.spot = wrap(state.spot + difference * (1 - Math.exp(-dt * 8)));
      const [rimX, rimY] = rimPoint(state.spot);
      if (state.controlled && flow) {
        // El centro 43%/64% y la parada luminosa de 195° ya existen en el CSS.
        const angle = wrap(Math.atan2(rimX + view.width * .07, rimY + view.height * .14) / (Math.PI * 2) - 195 / 360);
        let delta = angle - state.angle; delta -= Math.round(delta);
        state.angle = wrap(state.angle + delta * (1 - Math.exp(-dt * 8)) * weight);
        flow.currentTime = wrap(state.angle - orbitPhase()) * 5000;
      }
      field.style.setProperty('--specular-x', `${(rimX / (view.width / 2) * 3 * weight).toFixed(3)}px`);
      field.style.setProperty('--specular-y', `${(-rimY / (view.height / 2) * 2 * weight).toFixed(3)}px`);
      field.style.setProperty('--specular-scale-x', (1 + state.press * .015).toFixed(4));
      field.style.setProperty('--specular-scale-y', (1 + state.press * .08).toFixed(4));
      const settling = Math.abs(difference) > .0002 || Math.abs(level - state.level) > .001 || state.press > .002;
      if (near > .001 || settling) frameId = requestAnimationFrame(frame);
      else { last = 0; releaseFlow(); clearMovement(); }
    }

    function move(event) { mouse.x = event.clientX; mouse.y = event.clientY; mouse.known = true; wake(); }
    function leave() { mouse.known = false; field.classList.remove('is-pressed'); wake(); }
    function press(event) {
      if (input.disabled || (event.button !== undefined && event.button !== 0)) return;
      mouse.x = event.clientX; mouse.y = event.clientY; mouse.known = true;
      state.press = 1;
      if (!reduce.matches) field.classList.add('is-pressed');
      wake();
    }
    function release(event) {
      field.classList.remove('is-pressed');
      if (event?.pointerType && event.pointerType !== 'mouse') mouse.known = false;
      wake();
    }

    // No se captura el puntero ni se cancela ningún evento nativo del formulario.
    window.addEventListener('pointermove', move, {passive: true});
    field.addEventListener('pointerdown', press, {passive: true});
    window.addEventListener('pointerup', release, {passive: true});
    window.addEventListener('pointercancel', release, {passive: true});
    document.documentElement.addEventListener('pointerleave', leave);
    window.addEventListener('blur', () => { leave(); stop(); });
    field.addEventListener('focusin', wake);
    field.addEventListener('focusout', () => requestAnimationFrame(wake));
    field.addEventListener('keydown', event => {
      if (!event.repeat && event.target.matches('button') && ['Enter', ' '].includes(event.key) && !input.disabled) {
        state.press = 1; if (!reduce.matches) field.classList.add('is-pressed'); wake();
      }
    });
    window.addEventListener('keyup', event => { if (['Enter', ' '].includes(event.key)) release(); });
    new MutationObserver(wake).observe(field, {attributes: true, subtree: true, attributeFilter: ['disabled', 'class']});
    new ResizeObserver(() => {
      view.width = field.offsetWidth; view.height = field.offsetHeight;
      view.radius = parseFloat(getComputedStyle(field).borderRadius) || 16; wake();
    }).observe(field);
    new IntersectionObserver(entries => { visible = entries.some(entry => entry.isIntersecting); wake(); }).observe(field);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else wake(); });
    reduce.addEventListener('change', wake);
  }
  initSpecularInput();

  // === Grid de puntos: spotlight, atracción magnética y ondas de opacidad ===
  const background = document.querySelector('.background');
  const canvas = document.querySelector('#dots-background');
  const context = canvas.getContext('2d');
  if (!context) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const baseCanvas = document.createElement('canvas');
  const baseContext = baseCanvas.getContext('2d');
  if (!baseContext) return;
  const pointer = {x: -500, y: -500, targetX: -500, targetY: -500, active: false, level: 0};
  const settings = {};
  let dots = [], ripples = [], width = 0, height = 0, ratio = 1;
  let raf = 0, lastFrame = 0;

  // Dibuja únicamente círculos de radio fijo: la onda nunca añade geometría.
  function paintDot(target, x, y) {
    target.moveTo(x + settings.radius, y);
    target.arc(x, y, settings.radius, 0, Math.PI * 2);
  }

  // Programa fotogramas solo mientras existe movimiento, transición u onda.
  function wakeBackground() {
    if (!raf && !document.hidden) raf = requestAnimationFrame(animateBackground);
  }

  // Reconstruye el grid y su capa estática al cambiar el viewport o el DPR.
  function sizeBackground() {
    const rect = background.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    width = rect.width; height = rect.height;
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    const styles = getComputedStyle(background);
    settings.color = styles.getPropertyValue('--dot-color').trim();
    settings.spacing = parseFloat(styles.getPropertyValue('--dot-spacing'));
    settings.radius = parseFloat(styles.getPropertyValue('--dot-radius'));
    settings.baseAlpha = parseFloat(styles.getPropertyValue('--dot-opacity'));
    settings.activeAlpha = parseFloat(styles.getPropertyValue('--dot-active-opacity'));
    settings.influence = parseFloat(styles.getPropertyValue('--dot-influence'));
    settings.attraction = parseFloat(styles.getPropertyValue('--dot-attraction'));
    settings.rippleSpeed = parseFloat(styles.getPropertyValue('--dot-ripple-speed'));
    settings.rippleAlpha = parseFloat(styles.getPropertyValue('--dot-ripple-opacity'));
    for (const surface of [canvas, baseCanvas]) {
      surface.width = Math.round(width * ratio);
      surface.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    baseContext.setTransform(ratio, 0, 0, ratio, 0, 0);
    const columns = Math.ceil(width / settings.spacing);
    const rows = Math.ceil(height / settings.spacing);
    const left = (width - (columns - 1) * settings.spacing) / 2;
    const top = (height - (rows - 1) * settings.spacing) / 2;
    dots = [];
    baseContext.fillStyle = settings.color;
    baseContext.globalAlpha = settings.baseAlpha;
    baseContext.beginPath();
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const x = left + column * settings.spacing;
        const y = top + row * settings.spacing;
        dots.push({x, y, offsetX: 0, offsetY: 0, velocityX: 0, velocityY: 0});
        paintDot(baseContext, x, y);
      }
    }
    baseContext.fill();
    lastFrame = 0;
    wakeBackground();
  }

  // Conserva el seguimiento interpolado del puntero, sin capturar sus eventos.
  function locatePointer(event) {
    if (event.pointerType === 'touch') return;
    pointer.targetX = event.clientX;
    pointer.targetY = event.clientY;
    if (!pointer.active) {
      pointer.x = pointer.targetX;
      pointer.y = pointer.targetY;
    }
    pointer.active = true;
    wakeBackground();
  }

  // Desactiva la atracción; los muelles devuelven cada punto a su lugar.
  function releasePointer() {
    pointer.active = false;
    wakeBackground();
  }

  // Cada clic añade una onda escalar: no cambia posiciones ni velocidades.
  function addOpacityRipple(event) {
    if (event.detail === 0) return; // Los clics de teclado no tienen origen espacial.
    ripples.push({x: event.clientX, y: event.clientY, start: performance.now()});
    if (ripples.length > 8) ripples.shift();
    wakeBackground();
  }

  // Devuelve solo luminosidad. La propagación es radial, con una caída suave.
  function rippleOpacity(x, y, now) {
    let light = 0;
    for (const ripple of ripples) {
      const age = (now - ripple.start) / 1000;
      const lifetime = reducedMotion.matches ? .45 : 3.2;
      if (age < 0 || age >= lifetime) continue;
      const distance = Math.hypot(x - ripple.x, y - ripple.y);
      const radius = reducedMotion.matches ? 0 : age * settings.rippleSpeed;
      const band = reducedMotion.matches ? 65 : 32 + radius * .025;
      const envelope = Math.pow(1 - age / lifetime, 1.4);
      const brightness = Math.exp(-Math.pow((distance - radius) / band, 2)) * envelope;
      light = Math.max(light, brightness);
    }
    return light;
  }

  // Integra la física con tiempo real; spotlight y ondas solo afectan al alfa.
  function animateBackground(now) {
    raf = 0;
    if (document.hidden) { lastFrame = 0; return; }
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 1 / 30) : 1 / 60;
    lastFrame = now;
    const follow = reducedMotion.matches ? 1 : 1 - Math.pow(1 - .14, dt * 60);
    pointer.x += (pointer.targetX - pointer.x) * follow;
    pointer.y += (pointer.targetY - pointer.y) * follow;
    pointer.level += ((pointer.active ? 1 : 0) - pointer.level) * follow;
    if (Math.abs((pointer.active ? 1 : 0) - pointer.level) < .001) pointer.level = pointer.active ? 1 : 0;
    const lifetime = reducedMotion.matches ? .45 : 3.2;
    ripples = ripples.filter(ripple => now - ripple.start < lifetime * 1000);
    let moving = Math.abs((pointer.active ? 1 : 0) - pointer.level) > .001;
    moving ||= pointer.active && Math.hypot(pointer.targetX - pointer.x, pointer.targetY - pointer.y) > .05;
    context.clearRect(0, 0, width, height);
    context.globalAlpha = 1;
    context.drawImage(baseCanvas, 0, 0, width, height);
    context.fillStyle = settings.color;
    const damping = Math.exp(-18 * dt);
    for (const dot of dots) {
      const dx = pointer.x - dot.x, dy = pointer.y - dot.y;
      const distance = Math.hypot(dx, dy);
      let targetX = 0, targetY = 0;
      if (!reducedMotion.matches && distance > 0 && distance < settings.influence) {
        const strength = settings.attraction * Math.pow(1 - distance / settings.influence, 3) * pointer.level;
        targetX = dx / distance * strength;
        targetY = dy / distance * strength;
      }
      if (reducedMotion.matches) {
        dot.offsetX = dot.offsetY = dot.velocityX = dot.velocityY = 0;
      } else {
        dot.velocityX = (dot.velocityX + (targetX - dot.offsetX) * 140 * dt) * damping;
        dot.velocityY = (dot.velocityY + (targetY - dot.offsetY) * 140 * dt) * damping;
        dot.offsetX += dot.velocityX * dt;
        dot.offsetY += dot.velocityY * dt;
        const settling = Math.abs(targetX - dot.offsetX) + Math.abs(targetY - dot.offsetY) + Math.abs(dot.velocityX) + Math.abs(dot.velocityY);
        if (settling > .015) moving = true;
        else {
          dot.offsetX = targetX; dot.offsetY = targetY;
          dot.velocityX = dot.velocityY = 0;
        }
      }
      const x = dot.x + dot.offsetX, y = dot.y + dot.offsetY;
      const t = Math.max(0, Math.min(1, (1 - Math.hypot(x - pointer.x, y - pointer.y) / settings.influence) / .7));
      const spotlight = t * t * (3 - 2 * t) * pointer.level;
      const ripple = rippleOpacity(dot.x, dot.y, now);
      const light = Math.max(spotlight, ripple);
      const alpha = settings.baseAlpha + Math.max((settings.activeAlpha - settings.baseAlpha) * spotlight, (settings.rippleAlpha - settings.baseAlpha) * ripple);
      if (Math.abs(dot.offsetX) + Math.abs(dot.offsetY) > .001 || light > .001) {
        const padding = settings.radius + 1;
        context.clearRect(dot.x - padding, dot.y - padding, padding * 2, padding * 2);
        context.globalAlpha = alpha;
        context.beginPath();
        paintDot(context, x, y);
        context.fill();
      }
    }
    context.globalAlpha = 1;
    if (moving || ripples.length) wakeBackground();
    else lastFrame = 0;
  }

  // Los eventos son pasivos: el canvas no bloquea inputs, botones ni selección.
  window.addEventListener('pointermove', locatePointer, {passive: true});
  window.addEventListener('click', addOpacityRipple, {passive: true});
  document.documentElement.addEventListener('pointerleave', releasePointer);
  window.addEventListener('blur', releasePointer);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(raf); raf = 0; lastFrame = 0;
      pointer.active = false; ripples = [];
    } else wakeBackground();
  });
  reducedMotion.addEventListener('change', () => { ripples = []; wakeBackground(); });
  new ResizeObserver(sizeBackground).observe(background);
  window.addEventListener('resize', sizeBackground, {passive: true});
  sizeBackground();
})();
