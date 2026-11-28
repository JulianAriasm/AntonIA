// Dictado de hasta 25 segundos: Web Speech transcribe y Web Audio mide la voz real.
// No se almacenan archivos de audio ni se envía ningún mensaje sin pulsar Enviar/Enter.
(() => {
  'use strict';
  const input = document.querySelector('#message'), form = document.querySelector('#composer');
  const field = document.querySelector('#message-field'), microphone = document.querySelector('#expand');
  const panel = document.querySelector('#voice-capture'), pauseButton = document.querySelector('#voice-pause');
  const deleteButton = document.querySelector('#voice-delete'), sendButton = form.querySelector('.send');
  const canvas = document.querySelector('#voice-waveform'), time = document.querySelector('#voice-time');
  const transcript = document.querySelector('#voice-transcript'), status = document.querySelector('#status');
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const LIMIT_MS = 25000, SAMPLE_MS = 100, FINAL_RESULT_WAIT_MS = 4000;
  const originalTabIndex = input.getAttribute('tabindex');
  let session = null, writing = false, noticeTimer = 0;

  function announce(text) {
    clearTimeout(noticeTimer); status.classList.add('voice-status'); status.textContent = text;
    noticeTimer = setTimeout(() => { status.textContent = ''; status.classList.remove('voice-status'); }, 5000);
  }
  function elapsed(current) {
    return Math.min(LIMIT_MS, current.elapsed + (current.startedAt === null ? 0 : performance.now() - current.startedAt));
  }
  function setText(value) {
    writing = true;
    try { input.value = value; input.dispatchEvent(new Event('input', {bubbles: true})); }
    finally { writing = false; }
  }
  // Las alternativas parciales sustituyen al resultado anterior; cada reinicio añade un solo segmento.
  function updateTranscript(current) {
    const speech = [...current.segments, current.run?.text || ''].filter(Boolean).join(' ').trim();
    const before = current.prefix && !/\s$/.test(current.prefix) ? current.prefix + ' ' : current.prefix;
    const after = current.suffix && !/^\s/.test(current.suffix) ? ' ' + current.suffix : current.suffix;
    const value = speech ? before + speech + after : current.original;
    const max = input.maxLength > 0 ? input.maxLength : Infinity;
    current.text = value.slice(0, max);
    transcript.textContent = speech;
    transcript.title = speech;
    sendButton.setAttribute('aria-disabled', String(current.phase === 'finishing'));
    if (value.length >= max && current.phase === 'recording') pause('Alcanzaste el límite de caracteres. Puedes enviar o eliminar el dictado.');
  }
  function syncControls() {
    const current = session, active = !!current;
    panel.hidden = !active; field.classList.toggle('is-dictating', active);
    microphone.setAttribute('aria-pressed', String(current?.phase === 'recording'));
    if (active) {
      input.tabIndex = -1; panel.dataset.state = current.phase;
      const paused = current.phase === 'paused';
      const label = paused ? 'Continuar grabación' : 'Pausar grabación';
      pauseButton.setAttribute('aria-label', label); pauseButton.title = label;
      pauseButton.querySelector('img').src = 'assets/voice-' + (paused ? 'play' : 'pause') + '.svg';
      sendButton.setAttribute('aria-disabled', String(current.phase === 'finishing'));
    } else {
      if (originalTabIndex === null) input.removeAttribute('tabindex'); else input.setAttribute('tabindex', originalTabIndex);
      sendButton.removeAttribute('aria-disabled'); delete panel.dataset.state;
    }
    syncDisabled();
  }
  // Detiene todas las pistas incluso si el usuario cancela mientras el permiso está pendiente.
  function releaseAudio(current) {
    cancelAnimationFrame(current.frame); current.frame = 0;
    if (current.stream) {
      current.stream.getTracks().forEach(track => { track.onended = null; track.stop(); }); current.stream = null;
    }
    current.source?.disconnect(); current.source = null; current.analyser = null;
    if (current.context) { void current.context.close().catch(() => {}); current.context = null; }
  }
  function clearTimers(current) {
    clearTimeout(current.limit); clearTimeout(current.restart); clearTimeout(current.watchdog);
  }
  // Invalida antes de abortar: los resultados tardíos nunca restauran un dictado eliminado/enviado.
  function dispose(restore = false) {
    const current = session; session = null;
    if (current) {
      clearTimers(current); releaseAudio(current);
      try { current.run?.recognition.abort(); } catch {}
      if (restore) {
        setText(current.original);
        input.setSelectionRange(current.selectionStart, current.selectionEnd);
      }
    }
    syncControls();
  }
  function sealRun(current, run) {
    if (run.text) current.segments.push(run.text);
    current.run = null;
    updateTranscript(current);
  }
  // Espera brevemente el último resultado del navegador antes de enviar por el flujo existente.
  function finishPause(current) {
    if (session !== current) return;
    clearTimeout(current.watchdog);
    if (current.run) {
      const run = current.run; sealRun(current, run);
      try { run.recognition.abort(); } catch {}
    }
    current.phase = 'paused'; syncControls(); drawWaveform(current);
    if (current.sendAfterPause && current.text?.trim()) {
      const text = current.text;
      // Entrega atómica al chat: la transcripción nunca pasa por el textarea visible.
      dispose();
      form.dispatchEvent(new CustomEvent('genui:voice-submit', {detail: {text}}));
      return;
    }
    const wantedSend = current.sendAfterPause; current.sendAfterPause = false;
    if (wantedSend || current.pauseMessage) announce(current.pauseMessage || 'Dictado pausado. Puedes continuar, enviar o eliminarlo.');
    if (!pauseButton.disabled) pauseButton.focus({preventScroll: true});
    else sendButton.focus({preventScroll: true});
  }
  function pause(message = '', send = false) {
    const current = session; if (!current) return;
    if (current.phase === 'finishing') { if (send) current.sendAfterPause = true; return; }
    current.sendAfterPause = send; current.pauseMessage = message;
    current.elapsed = elapsed(current); current.startedAt = null; current.phase = 'finishing';
    clearTimers(current); releaseAudio(current); syncControls(); drawWaveform(current);
    transcript.textContent = current.run?.text || current.segments.join(' ');
    if (!current.run) { finishPause(current); return; }
    current.watchdog = setTimeout(() => finishPause(current), send && current.text?.trim() ? 700 : FINAL_RESULT_WAIT_MS);
    try { current.run.recognition.stop(); } catch { finishPause(current); }
  }

  // Barras CAOS: historial de amplitud real sobre 25s; el espacio futuro queda gris y plano.
  function drawWaveform(current) {
    const width = canvas.clientWidth, height = 26, dpr = Math.min(devicePixelRatio || 1, 2);
    if (!width) return;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== height * dpr) {
      canvas.width = Math.round(width * dpr); canvas.height = height * dpr;
    }
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height);
    const duration = elapsed(current), bars = Math.max(1, Math.floor(width / 6));
    const now = performance.now(), dt = Math.min(64, Math.max(0, now - (current.drawTime ?? now)));
    current.drawTime = now;
    if (current.visualLevels?.length !== bars) current.visualLevels = new Float32Array(bars);
    for (let i = 0; i < bars; i++) {
      const from = Math.floor(i / bars * current.levels.length);
      const to = Math.max(from + 1, Math.ceil((i + 1) / bars * current.levels.length));
      let level = 0;
      for (let j = from; j < to; j++) level = Math.max(level, current.levels[j]);
      const progress = Math.max(0, Math.min(1, (duration - i / bars * LIMIT_MS) / 220));
      const exposure = progress * progress * (3 - 2 * progress);
      const target = level * exposure, previous = current.visualLevels[i];
      const blend = 1 - Math.exp(-dt / (target > previous ? 85 : 200));
      const smooth = previous + (target - previous) * blend;
      current.visualLevels[i] = smooth;
      const h = 3 + smooth * 23;
      ctx.beginPath(); ctx.roundRect(i * 6, (height - h) / 2, 3, h, 1.5);
      ctx.fillStyle = current.neutral; ctx.fill();
      ctx.globalAlpha = exposure; ctx.fillStyle = current.accent; ctx.fill(); ctx.globalAlpha = 1;
    }
    const seconds = Math.floor(duration / 1000);
    if (current.displayedSecond !== seconds) {
      current.displayedSecond = seconds; time.textContent = '0:' + String(seconds).padStart(2, '0') + ' / 0:25';
      time.setAttribute('aria-valuenow', String(seconds));
    }
  }
  function sampleAudio(current) {
    if (session !== current || current.phase !== 'recording') return;
    const analyser = current.analyser;
    analyser.getByteTimeDomainData(current.wave); analyser.getByteFrequencyData(current.frequencies);
    let energy = 0, band = 0, bins = 0;
    for (const byte of current.wave) energy += ((byte - 128) / 128) ** 2;
    // Combina amplitud RMS con energía espectral de la voz (80–4000 Hz).
    const binHz = current.context.sampleRate / analyser.fftSize;
    for (let i = Math.ceil(80 / binHz); i < Math.min(current.frequencies.length, Math.ceil(4000 / binHz)); i++) {
      band += current.frequencies[i] / 255; bins++;
    }
    const level = Math.min(1, Math.sqrt(energy / current.wave.length) * 5 + (bins ? band / bins : 0) * .25);
    const now = performance.now(), dt = Math.min(64, Math.max(1, now - (current.sampleTime ?? now - 16)));
    current.sampleTime = now;
    const blend = 1 - Math.exp(-dt / (level > (current.smoothedLevel || 0) ? 70 : 180));
    current.smoothedLevel = (current.smoothedLevel || 0) + (level - (current.smoothedLevel || 0)) * blend;
    const slot = Math.min(current.levels.length - 1, Math.floor(elapsed(current) / SAMPLE_MS));
    current.levels[slot] = Math.max(current.levels[slot], current.smoothedLevel);
    drawWaveform(current);
    current.frame = requestAnimationFrame(() => sampleAudio(current));
  }

  // Un fin por silencio reinicia solo Web Speech; el micrófono, reloj e historial continúan.
  function startRecognition(current) {
    if (session !== current || current.phase !== 'recording') return;
    let recognition;
    try { recognition = new Recognition(); }
    catch { pause('No se pudo iniciar el reconocimiento. Puedes volver a intentarlo.'); return; }
    recognition.lang = 'es-CO'; recognition.continuous = true;
    recognition.interimResults = true; recognition.maxAlternatives = 1;
    const run = {recognition, text: ''}; current.run = run;
    recognition.onresult = event => {
      if (session !== current || current.run !== run || input.disabled) return;
      run.text = Array.from(event.results, result => result[0]?.transcript || '').filter(Boolean).join(' ').trim();
      updateTranscript(current);
      if (current.phase === 'finishing' && current.sendAfterPause && Array.from(event.results).every(result => result.isFinal)) finishPause(current);
    };
    recognition.onerror = event => {
      if (session !== current || current.run !== run || current.phase === 'finishing') return;
      // Silencio y cierres transitorios no terminan la captura: onend retoma la escucha.
      if (['no-speech', 'aborted'].includes(event.error)) return;
      if (event.error === 'network') { announce('La transcripción necesita conexión. Intentando recuperar el reconocimiento…'); return; }
      const messages = {
        'not-allowed': 'No se autorizó el micrófono. Revisa el permiso del navegador.',
        'service-not-allowed': 'El navegador bloqueó el dictado. Revisa sus permisos.',
        'audio-capture': 'El micrófono dejó de estar disponible. Revisa su conexión.',
        'language-not-supported': 'El servicio no tiene disponible el reconocimiento en español.'
      };
      pause(messages[event.error] || 'No se pudo transcribir. Puedes reintentar o eliminar el dictado.');
    };
    recognition.onend = () => {
      if (session !== current || current.run !== run) return;
      sealRun(current, run);
      if (current.phase === 'finishing') finishPause(current);
      else if (current.phase === 'recording') current.restart = setTimeout(() => startRecognition(current), 180);
    };
    try { recognition.start(); }
    catch { current.run = null; pause('No se pudo activar el dictado. Revisa los permisos del navegador.'); }
  }
  async function record(current) {
    if (elapsed(current) >= LIMIT_MS) { announce('Alcanzaste los 25 segundos. Envía o elimina el dictado.'); return; }
    current.phase = 'preparing'; current.sendAfterPause = false; current.sampleTime = null; current.drawTime = null;
    const acquisition = ++current.acquisition;
    syncControls(); transcript.textContent = '';
    clearTimeout(noticeTimer); status.textContent = ''; status.classList.remove('voice-status');
    try {
      // Crea el contexto en el gesto del usuario, sin reproducir el micrófono por los altavoces.
      const context = new AudioContext(); current.context = context;
      void context.resume().catch(() => {});
      const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}});
      if (session !== current || current.phase !== 'preparing' || acquisition !== current.acquisition) {
        stream.getTracks().forEach(track => track.stop()); return;
      }
      current.stream = stream;
      void context.resume().catch(() => {});
      if (session !== current || current.phase !== 'preparing' || acquisition !== current.acquisition) return;
      current.analyser = context.createAnalyser(); current.analyser.fftSize = 1024;
      current.analyser.smoothingTimeConstant = .75;
      current.wave = new Uint8Array(current.analyser.fftSize);
      current.frequencies = new Uint8Array(current.analyser.frequencyBinCount);
      current.source = context.createMediaStreamSource(stream); current.source.connect(current.analyser);
      stream.getAudioTracks().forEach(track => { track.onended = () => { if (session === current) pause('El micrófono se desconectó. Puedes enviar lo transcrito o volver a intentarlo.'); }; });
      current.phase = 'recording'; current.startedAt = performance.now(); syncControls(); updateTranscript(current);
      if (current.phase !== 'recording') return;
      current.limit = setTimeout(() => {
        if (session !== current || current.phase !== 'recording') return;
        // Evita mostrar 0:19 por el redondeo de milisegundos del temporizador.
        current.elapsed = LIMIT_MS; current.startedAt = null;
        pause('Límite de 25 segundos alcanzado. Puedes enviar o eliminar el dictado.');
      }, LIMIT_MS - current.elapsed);
      startRecognition(current); sampleAudio(current);
      if (!pauseButton.disabled) pauseButton.focus({preventScroll: true});
    } catch (error) {
      if (session !== current || acquisition !== current.acquisition || current.phase !== 'preparing') return;
      const denied = ['NotAllowedError', 'PermissionDeniedError'].includes(error.name);
      dispose(); announce(denied ? 'No se autorizó el micrófono. Permite su acceso en el navegador e inténtalo de nuevo.' : 'No se pudo acceder al micrófono. Revisa su conexión y los permisos.');
      microphone.focus({preventScroll: true});
    }
  }
  function start() {
    if (input.disabled || sendButton.disabled || document.querySelector('dialog[open]') || session) return;
    if (!Recognition) { announce('Este navegador no admite dictado. Usa un navegador compatible o escribe tu mensaje.'); return; }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { announce('Para usar el micrófono, abre Genui desde localhost o una conexión HTTPS.'); return; }
    if (!AudioContext) { announce('Este navegador no admite la visualización de audio. Puedes escribir tu mensaje.'); return; }
    const selectionStart = input.selectionStart ?? input.value.length, selectionEnd = input.selectionEnd ?? selectionStart;
    const colors = getComputedStyle(field);
    const current = {
      original: input.value, selectionStart, selectionEnd,
      prefix: input.value.slice(0, selectionStart), suffix: input.value.slice(selectionEnd),
      text: input.value, segments: [], run: null, elapsed: 0, startedAt: null, acquisition: 0,
      levels: new Float32Array(LIMIT_MS / SAMPLE_MS), displayedSecond: -1,
      accent: colors.getPropertyValue('--background-accent-thiertiary').trim(),
      neutral: colors.getPropertyValue('--background-general-gray-fifth-unicolor').trim()
    };
    session = current; void record(current); drawWaveform(current);
  }

  microphone.addEventListener('click', start);
  pauseButton.addEventListener('click', () => { if (session?.phase === 'paused') void record(session); else pause(); });
  deleteButton.addEventListener('click', () => { dispose(true); announce('Grabación eliminada.'); (input.value ? input : microphone).focus({preventScroll: true}); });
  function submitVoice(event) {
    if (!session) return;
    if (event.type === 'pointerdown' && (event.button !== 0 || !event.isPrimary)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    pause('No se detectó texto para enviar. Puedes continuar o eliminar el dictado.', true);
  }
  sendButton.addEventListener('pointerdown', submitVoice, {capture: true});
  sendButton.addEventListener('click', submitVoice, {capture: true});
  // Enter/Enviar solicita el último resultado antes de utilizar el envío original del chat.
  form.addEventListener('submit', event => {
    if (!session) return;
    event.preventDefault(); event.stopImmediatePropagation();
    pause('No se detectó texto para enviar. Puedes continuar o eliminar el dictado.', true);
  }, {capture: true});
  input.addEventListener('input', () => { if (session && !writing) { dispose(); announce('Dictado cerrado para editar el mensaje.'); } });
  document.querySelector('.header-brand').addEventListener('click', () => { if (session) dispose(); });
  document.addEventListener('click', event => { if (session && event.target.closest('[data-prompt], #attachment-toggle')) dispose(); }, {capture: true});
  function syncDisabled() {
    const blocked = input.disabled || sendButton.disabled;
    for (const [button, disabled] of [[microphone, blocked], [deleteButton, blocked], [pauseButton, blocked || session?.phase === 'finishing' || (session?.phase === 'paused' && session.elapsed >= LIMIT_MS)]]) {
      if (button.disabled !== !!disabled) button.disabled = !!disabled;
    }
    if (session && blocked) dispose();
  }
  new MutationObserver(syncDisabled).observe(form, {subtree: true, attributes: true, attributeFilter: ['disabled']});
  new ResizeObserver(() => { if (session) drawWaveform(session); }).observe(canvas);
  window.addEventListener('pagehide', () => { dispose(); clearTimeout(noticeTimer); });
  syncControls();
})();
