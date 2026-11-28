// QR Model 2, versión 3, corrección L, máscara 0 y modo byte (hasta 53 bytes).
// Implementación local: no genera imágenes en servicios externos.
(() => {
  'use strict';
  const SIZE = 29, DATA_WORDS = 55, ECC_WORDS = 15;
  const exp = new Uint8Array(512), log = new Uint8Array(256);
  let value = 1;
  for (let i = 0; i < 255; i++) { exp[i] = value; log[value] = i; value <<= 1; if (value & 256) value ^= 0x11d; }
  for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
  const multiply = (a, b) => a && b ? exp[log[a] + log[b]] : 0;

  function codewords(text) {
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > 53) throw new RangeError('El identificador QR supera los 53 bytes permitidos.');
    const bits = [], add = (n, count) => { for (let i = count - 1; i >= 0; i--) bits.push((n >>> i) & 1); };
    add(4, 4); add(bytes.length, 8); bytes.forEach(b => add(b, 8));
    add(0, Math.min(4, DATA_WORDS * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
    for (let i = 0; data.length < DATA_WORDS; i++) data.push(i % 2 ? 0x11 : 0xec);
    // Reed–Solomon sobre GF(256), un bloque para versión 3-L.
    let generator = [1];
    for (let i = 0; i < ECC_WORDS; i++) {
      const next = Array(generator.length + 1).fill(0);
      generator.forEach((n, j) => { next[j] ^= n; next[j + 1] ^= multiply(n, exp[i]); }); generator = next;
    }
    const remainder = [...data, ...Array(ECC_WORDS).fill(0)];
    for (let i = 0; i < DATA_WORDS; i++) { const factor = remainder[i]; generator.forEach((n, j) => { remainder[i + j] ^= multiply(n, factor); }); }
    return [...data, ...remainder.slice(-ECC_WORDS)];
  }
  function matrix(text) {
    const modules = Array.from({length: SIZE}, () => Array(SIZE).fill(false));
    const reserved = Array.from({length: SIZE}, () => Array(SIZE).fill(false));
    const set = (x, y, dark) => { if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) { modules[y][x] = Boolean(dark); reserved[y][x] = true; } };
    // Localizadores, separadores, sincronización y alineación.
    for (const [ox, oy] of [[0, 0], [SIZE - 7, 0], [0, SIZE - 7]]) {
      for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) {
        const d = Math.max(Math.abs(x - 3), Math.abs(y - 3)); set(ox + x, oy + y, d === 3 || d <= 1);
      }
    }
    for (let i = 8; i < SIZE - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(22 + x, 22 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    // Información BCH: nivel L (01) y máscara 0, duplicada en las dos bandas.
    const data = 1 << 3; let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const format = ((data << 10) | rem) ^ 0x5412, bit = i => (format >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(SIZE - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, SIZE - 15 + i, bit(i));
    set(8, SIZE - 8, true);
    const words = codewords(text); let index = 0, up = true;
    for (let right = SIZE - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vertical = 0; vertical < SIZE; vertical++) {
        const y = up ? SIZE - 1 - vertical : vertical;
        for (let j = 0; j < 2; j++) {
          const x = right - j; if (reserved[y][x]) continue;
          const dark = index < words.length * 8 ? (words[index >>> 3] >>> (7 - index % 8)) & 1 : 0;
          modules[y][x] = Boolean(dark ^ Number((x + y) % 2 === 0)); index++;
        }
      }
      up = !up;
    }
    return modules;
  }
  function svg(text) {
    const modules = matrix(text); let path = '';
    modules.forEach((row, y) => row.forEach((dark, x) => { if (dark) path += `M${x + 4} ${y + 4}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="148" height="148" viewBox="0 0 37 37" role="img" aria-label="Código QR del identificador de seguimiento de demostración" shape-rendering="crispEdges"><rect width="37" height="37" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
  }
  window.GenuiQR = Object.freeze({matrix, svg});
})();
