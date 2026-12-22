/* TBS üye kartı — sitenin tasarım diliyle kodla çizilir (Archivo, lacivert/kırmızı, yörünge deseni, kırmızı hilal logo).
   Ölçü: kredi kartı oranı (85,6 × 54 mm, ~600 dpi). Seviyeler: uye (beyaz), kidemli (altın), yonetim (siyah).
   kartlar/{kod} → { kod, uid, no, tur, ad, gecerli, verildi } */
import { loadQr } from './qr.js';

export const W = 2022, H = 1276;
const NAVY = '#121726', RED = '#e71b00';
let LOGO = null, STAR = null; // yollar turkbis-logo.svg'den okunur

export const TURLER = {
  uye: {
    ad: 'Üye', etiket: 'Üye', uzun: 'TBS Üyesi', bg: ['#ffffff', '#eceef3'], fg: NAVY, mute: '#6b7080', line: 'rgba(18,23,38,.08)',
    logo: RED, yildiz: '#ffffff', hayalet: NAVY, hayaletA: .045, vurgu: RED, chip: NAVY, chipFg: '#ffffff', bant: NAVY, bantFg: '#ffffff', bantLogo: RED, qrPanel: '#ffffff', qrModul: NAVY, imza: 'rgba(18,23,38,.05)'
  },
  kidemli: {
    ad: 'Kıdemli', etiket: 'Kıdemli Üye', uzun: 'Kıdemli Üye', bg: null, fg: '#2a1d05', mute: 'rgba(42,29,5,.68)', line: 'rgba(42,29,5,.13)',
    logo: '#2a1d05', yildiz: '#f1d27a', hayalet: '#2a1d05', hayaletA: .08, vurgu: '#2a1d05', chip: '#2a1d05', chipFg: '#f1d27a', bant: '#2a1d05', bantFg: '#f1d27a', bantLogo: '#f1d27a', qrPanel: '#fff8e2', qrModul: '#2a1d05', imza: 'rgba(42,29,5,.08)'
  },
  yonetim: {
    ad: 'Kurucu / Yönetim', etiket: 'Kurucu · Yönetim', uzun: 'Kurucu ve Üst Yönetim', bg: ['#0a0d16', '#1b2133'], fg: '#ffffff', mute: 'rgba(255,255,255,.58)', line: 'rgba(255,255,255,.075)',
    logo: RED, yildiz: '#ffffff', hayalet: '#ffffff', hayaletA: .05, vurgu: RED, chip: RED, chipFg: '#ffffff', bant: RED, bantFg: '#ffffff', bantLogo: '#ffffff', qrPanel: '#ffffff', qrModul: '#0a0d16', imza: 'rgba(255,255,255,.06)'
  }
};
export const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const yeniKod = () => { const b = new Uint8Array(10); crypto.getRandomValues(b); return [...b].map(x => ALPHA[x % 32]).join(''); };
export const noYaz = n => String(Math.max(0, n | 0)).padStart(3, '0');
export const dogrulaUrl = kod => new URL('kart?k=' + encodeURIComponent(kod), document.baseURI).href;
const kodYaz = k => String(k || '').replace(/(.{5})(.{5})/, '$1-$2');

/* ---------- yükleme ---------- */
let hazir = null;
function hazirla() {
  if (hazir) return hazir;
  const u = f => `url(${new URL('assets/fonts/' + f, document.baseURI).href})`;
  const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2212,U+FEFF,U+FFFD';
  const EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1E00-1E9F,U+20A0-20AB,U+20AD-20C0,U+2C60-2C7F,U+A720-A7FF';
  const fonts = [];
  for (const w of [500, 700, 800, 900]) {
    fonts.push(new FontFace('TBSKart', u(`archivo-latin-${w}-normal.woff2`), { weight: String(w), unicodeRange: LAT }));
    fonts.push(new FontFace('TBSKart', u(`archivo-latin-ext-${w}-normal.woff2`), { weight: String(w), unicodeRange: EXT }));
  }
  const logo = fetch(new URL('assets/img/turkbis-logo.svg', document.baseURI)).then(r => r.text()).then(t => {
    const d = (/ d="([^"]+)"/.exec(t) || [])[1] || ''; const parts = d.split('M').filter(Boolean).map(x => 'M' + x);
    LOGO = new Path2D(parts.slice(0, 2).join('')); STAR = new Path2D(parts[2] || '');
  }).catch(() => { LOGO = new Path2D(); STAR = new Path2D(); });
  hazir = Promise.all([...fonts.map(f => f.load().then(x => document.fonts.add(x)).catch(() => {})), logo]).then(() => document.fonts.ready);
  return hazir;
}
const F = (w, s) => `${w} ${s}px TBSKart, Archivo, "Segoe UI", Arial, sans-serif`;

/* ---------- çizim yardımcıları ---------- */
function logo(g, x, y, s, renk, yildiz) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  g.fillStyle = renk; g.fill(LOGO);
  if (yildiz) { g.fillStyle = yildiz; g.fill(STAR); }
  g.restore();
}
function yazi(g, t, x, y, { w = 700, s = 30, renk, ls = 0, hiza = 'left', ust = false, maxW } = {}) {
  let m = ust ? String(t ?? '').toLocaleUpperCase('tr') : String(t ?? '');
  g.font = F(w, s); g.letterSpacing = ls ? `${ls}px` : '0px'; g.fillStyle = renk; g.textAlign = hiza; g.textBaseline = 'alphabetic';
  if (maxW) while (g.measureText(m).width > maxW && m.length > 3) m = m.slice(0, -2) + '…';
  g.fillText(m, x, y); const wd = g.measureText(m).width; g.letterSpacing = '0px'; return wd;
}
function egik(g, x, y, w, h, renk, e = 18) { g.fillStyle = renk; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w - e, y + h); g.lineTo(x, y + h); g.closePath(); g.fill(); }
function rnd(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

function zemin(g, t, tur, seed) {
  if (tur === 'kidemli') {
    const gr = g.createLinearGradient(0, 0, W, H);
    [[0, '#9f6d1b'], [.22, '#d9ad48'], [.42, '#f6dd92'], [.55, '#e6bf5c'], [.78, '#c08d2c'], [1, '#8f5f14']].forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const r = rnd(seed + 9); g.globalAlpha = .05; // fırçalanmış metal dokusu
    for (let i = 0; i < 900; i++) { g.fillStyle = r() > .5 ? '#fff6d0' : '#5a3d08'; g.fillRect(0, r() * H, W, 1 + r() * 1.5); }
    g.globalAlpha = 1;
    const sh = g.createRadialGradient(W * .3, H * .15, 0, W * .3, H * .15, W * .7); sh.addColorStop(0, 'rgba(255,250,225,.35)'); sh.addColorStop(1, 'rgba(255,250,225,0)');
    g.fillStyle = sh; g.fillRect(0, 0, W, H);
  } else {
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, t.bg[0]); gr.addColorStop(1, t.bg[1]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  g.save(); g.strokeStyle = t.line; g.lineWidth = 3; // yörünge çizgileri (sitedeki motif)
  for (const [rx, ry, rot] of [[W * .6, H * .24, -.32], [W * .48, H * .15, .38]]) { g.beginPath(); g.ellipse(W * .8, H * .34, rx, ry, rot, 0, Math.PI * 2); g.stroke(); }
  g.restore();
  const r = rnd(seed); g.fillStyle = t.line;
  for (let i = 0; i < 70; i++) { g.beginPath(); g.arc(r() * W, r() * H, 1.6 + r() * 2.8, 0, Math.PI * 2); g.fill(); }
}
function kanvas() { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }
const P = 120;

/* ---------- ön yüz ---------- */
export async function onYuz(k) {
  await hazirla();
  const tur = k.tur in TURLER ? k.tur : 'uye', t = TURLER[tur];
  const c = kanvas(), g = c.getContext('2d');
  zemin(g, t, tur, 7);
  g.save(); g.globalAlpha = t.hayaletA; logo(g, W - 820, 150, 1240, t.hayalet); g.restore(); // büyük silik logo
  logo(g, P - 8, 104, 178, t.logo, t.yildiz);
  yazi(g, 'Türk Bilim', P + 196, 178, { w: 900, s: 58, renk: t.fg, ls: 7, ust: true });
  yazi(g, 'Sevdalıları', P + 196, 246, { w: 900, s: 58, renk: t.fg, ls: 7, ust: true });
  g.font = F(800, 30); g.letterSpacing = '6px'; const et = t.etiket.toLocaleUpperCase('tr'), ew = g.measureText(et).width + 80; g.letterSpacing = '0px';
  egik(g, W - P - ew, 132, ew, 72, t.chip, 16);
  yazi(g, et, W - P - ew + 36, 180, { w: 800, s: 30, renk: t.chipFg, ls: 6 });
  const ad = String(k.ad || '').toLocaleUpperCase('tr').trim() || 'AD SOYAD';
  let s = 112; g.font = F(900, s);
  while (g.measureText(ad).width > W - P * 2 - 40 && s > 52) { s -= 2; g.font = F(900, s); }
  egik(g, P, H - 412, 120, 14, t.vurgu, 6);
  yazi(g, 'Kart sahibi', P, H - 340, { w: 800, s: 28, renk: t.mute, ls: 6, ust: true });
  yazi(g, ad, P, H - 236, { w: 900, s, renk: t.fg, ls: 1 });
  g.fillStyle = t.line; g.fillRect(P, H - 196, W - P * 2, 3);
  const v = k.verildi && k.verildi.toDate ? k.verildi.toDate() : new Date();
  let x = P;
  x += yazi(g, 'No', x, H - 112, { w: 800, s: 26, renk: t.mute, ls: 5, ust: true }) + 22;
  x += yazi(g, noYaz(k.no), x, H - 112, { w: 800, s: 56, renk: t.fg, ls: 4 }) + 70;
  x += yazi(g, 'Veriliş', x, H - 112, { w: 800, s: 26, renk: t.mute, ls: 5, ust: true }) + 22;
  yazi(g, `${String(v.getMonth() + 1).padStart(2, '0')}/${v.getFullYear()}`, x, H - 112, { w: 800, s: 44, renk: t.fg, ls: 2 });
  yazi(g, 'türkbis.online', W - P, H - 112, { w: 700, s: 32, renk: t.mute, hiza: 'right', ls: 1 });
  if (tur === 'yonetim') { g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 4; g.strokeRect(34, 34, W - 68, H - 68); }
  return c;
}

/* ---------- arka yüz ---------- */
export async function arkaYuz(k) {
  const [qrcode] = await Promise.all([loadQr(), hazirla()]);
  const tur = k.tur in TURLER ? k.tur : 'uye', t = TURLER[tur];
  const c = kanvas(), g = c.getContext('2d');
  zemin(g, t, tur, 21);
  g.fillStyle = t.bant; g.fillRect(0, 0, W, 150);
  logo(g, P - 6, 30, 92, t.bantLogo, tur === 'yonetim' ? RED : tur === 'uye' ? '#ffffff' : '#2a1d05');
  yazi(g, 'Türk Bilim Sevdalıları · Üye kartı', P + 110, 96, { w: 800, s: 34, renk: t.bantFg, ls: 7, ust: true });
  yazi(g, t.etiket, W - P, 96, { w: 800, s: 30, renk: t.bantFg, ls: 5, ust: true, hiza: 'right' });
  const maddeler = ['Bu kart Türk Bilim Sevdalıları tarafından verilir ve imza karşılığı geçerlidir.', 'Kart sahibi anlaşmalı kurumlarda indirimlerden yararlanır.', 'Kart kişiye özeldir, başkasına devredilemez.'];
  let y = 300; const colW = 1180;
  for (const m of maddeler) {
    egik(g, P, y - 34, 26, 26, t.vurgu, 6);
    g.font = F(600, 44); const words = m.split(' '); let line = '', lines = [];
    for (const wd of words) { const tt = line ? line + ' ' + wd : wd; if (g.measureText(tt).width > colW - 60 && line) { lines.push(line); line = wd; } else line = tt; }
    lines.push(line);
    lines.forEach((l, i) => yazi(g, l, P + 56, y + i * 58, { w: 600, s: 44, renk: t.fg }));
    y += lines.length * 58 + 44;
  }
  const iy = H - 330;
  yazi(g, 'Kart sahibinin imzası', P, iy - 18, { w: 800, s: 24, renk: t.mute, ls: 5, ust: true });
  g.fillStyle = t.imza; g.fillRect(P, iy, 760, 150);
  g.strokeStyle = t.line; g.lineWidth = 3; g.beginPath(); g.moveTo(P + 30, iy + 112); g.lineTo(P + 730, iy + 112); g.stroke();
  yazi(g, 'türkbis.online/kart', P, H - 86, { w: 700, s: 30, renk: t.mute, ls: 1 });
  const q = qrcode(0, 'M'); q.addData(dogrulaUrl(k.kod)); q.make();
  const n = q.getModuleCount(), box = 480, pad = 34, qx = W - P - box, qy = 250, cell = (box - pad * 2) / n;
  g.fillStyle = t.qrPanel; g.beginPath(); g.roundRect ? g.roundRect(qx, qy, box, box, 28) : g.rect(qx, qy, box, box); g.fill();
  g.fillStyle = t.qrModul;
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) g.fillRect(Math.floor(qx + pad + col * cell), Math.floor(qy + pad + r * cell), Math.ceil(cell), Math.ceil(cell));
  yazi(g, 'Karekodu okut, doğrula', qx + box / 2, qy + box + 70, { w: 800, s: 26, renk: t.mute, ls: 4, ust: true, hiza: 'center' });
  yazi(g, kodYaz(k.kod), qx + box / 2, qy + box + 130, { w: 800, s: 46, renk: t.fg, ls: 6, hiza: 'center' });
  if (tur === 'yonetim') { g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 4; g.strokeRect(34, 34, W - 68, H - 68); }
  return c;
}

export function indir(c, ad) {
  return new Promise(res => c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = ad; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); res(); }, 'image/png'));
}
export const dosyaAdi = (k, yuz) => `TBS-kart-${noYaz(k.no)}-${String(k.ad || '').toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü]+/g, '-').replace(/^-|-$/g, '')}-${yuz}.png`;
