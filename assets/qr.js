/* QR kod üretici (yerel kopya: assets/vendor/qrcode.js — qrcode-generator, MIT, Kazuhiko Arase) */
let lib = null;
export function loadQr() {
  if (lib) return lib;
  lib = new Promise((res, rej) => {
    if (window.qrcode) return res(window.qrcode);
    const s = document.createElement('script'); s.src = new URL('assets/vendor/qrcode.js', document.baseURI).href;
    s.onload = () => res(window.qrcode); s.onerror = () => { lib = null; rej(new Error('QR kütüphanesi yüklenemedi')); };
    document.head.appendChild(s);
  });
  return lib;
}
export async function qrDataUrl(text, cell = 8) {
  const qrcode = await loadQr(); const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createDataURL(cell, cell * 2);
}
