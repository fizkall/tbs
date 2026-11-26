/* TBS — Sertifika doğrulama (herkese açık): sertifikalar/{KOD} belgesini okur */
import { fb, ready } from './fb.js?v=202611262208';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const trDate = ts => { const d = ts && ts.toDate ? ts.toDate() : null; return d ? d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'; };
const okFile = s => typeof s === 'string' && /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/.test(s) ? s : '';

/* "tbs 7k2m x9pq", "TBS7K2MX9PQ", "7K2M-X9PQ" → "TBS-7K2M-X9PQ" */
export function normKod(v) {
  let s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.startsWith('TBS')) s = s.slice(3);
  if (s.length !== 8) return '';
  return `TBS-${s.slice(0, 4)}-${s.slice(4)}`;
}

const ICON_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>';
const ICON_NO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const ICON_WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>';

function show(kind, html) { $('#vResult').innerHTML = `<div class="vr vr-${kind}">${html}</div>`; $('#vResult').scrollIntoView({ behavior: 'smooth', block: 'start' }); }

function renderCert(kod, c) {
  const file = okFile(c.dosya), pdf = file.startsWith('data:application/pdf');
  const valid = c.gecerli !== false;
  const head = valid
    ? `<div class="vr-badge">${ICON_OK}</div><div><span class="eyebrow">Doğrulandı</span><h2>Bu sertifika geçerlidir<span class="dot">.</span></h2><p>Türk Bilim Sevdalıları kayıtlarında bulunan gerçek bir belgedir.</p></div>`
    : `<div class="vr-badge">${ICON_WARN}</div><div><span class="eyebrow">İptal edildi</span><h2>Bu sertifika geçerli değil<span class="dot">.</span></h2><p>Belge TBS tarafından düzenlenmiş ancak daha sonra iptal edilmiştir.</p></div>`;
  let doc = '';
  if (file && valid) {
    doc = pdf
      ? `<div class="vr-file"><object data="${file}" type="application/pdf" aria-label="Sertifika PDF"><p>PDF önizlemesi açılamadı.</p></object><a class="btn-line" href="${file}" download="${esc(kod)}.pdf">PDF'i indir ↓</a></div>`
      : `<div class="vr-file"><img src="${file}" alt="${esc(c.ad)} adına düzenlenmiş sertifika"><a class="btn-line" href="${file}" download="${esc(kod)}.jpg">Belgeyi indir ↓</a></div>`;
  }
  show(valid ? 'ok' : 'warn', `<div class="vr-head">${head}</div>
    <dl class="vr-meta">
     <div><dt>Alıcı</dt><dd>${esc(c.ad)}</dd></div>
     <div><dt>Sertifika</dt><dd>${esc(c.baslik)}</dd></div>
     ${c.aciklama ? `<div><dt>Açıklama</dt><dd>${esc(c.aciklama)}</dd></div>` : ''}
     <div><dt>Veriliş tarihi</dt><dd>${esc(trDate(c.tarih))}</dd></div>
     <div><dt>Veren</dt><dd>${esc(c.veren || 'Türk Bilim Sevdalıları')}</dd></div>
     <div><dt>Doğrulama kodu</dt><dd class="code">${esc(kod)}</dd></div>
    </dl>${doc}`);
}

let F = null;
async function check(raw) {
  const kod = normKod(raw);
  if (!kod) return show('no', `<div class="vr-head"><div class="vr-badge">${ICON_NO}</div><div><h2>Kod biçimi hatalı<span class="dot">.</span></h2><p>Kod <b>TBS-XXXX-XXXX</b> biçiminde olmalı (TBS ve 8 harf/rakam).</p></div></div>`);
  $('#vKod').value = kod;
  const btn = $('#vBtn'); btn.classList.add('loading'); btn.disabled = true;
  try {
    if (!F) F = await fb();
    const snap = await F.F.getDoc(F.F.doc(F.db, 'sertifikalar', kod));
    if (snap.exists()) renderCert(kod, snap.data());
    else show('no', `<div class="vr-head"><div class="vr-badge">${ICON_NO}</div><div><span class="eyebrow">Bulunamadı</span><h2>Bu kodla kayıtlı sertifika yok<span class="dot">.</span></h2><p><b class="code">${esc(kod)}</b> kodu TBS kayıtlarında bulunamadı. Kodu belgedeki gibi yazdığından emin ol. Belgenin sahteliğinden şüpheleniyorsan <a href="mailto:turkbisder@gmail.com">turkbisder@gmail.com</a> adresine bildir.</p></div></div>`);
    const u = new URL(location.href); u.searchParams.set('kod', kod); history.replaceState(null, '', u);
  } catch (e) {
    console.error(e);
    show('no', `<div class="vr-head"><div class="vr-badge">${ICON_NO}</div><div><h2>Doğrulama yapılamadı<span class="dot">.</span></h2><p>Bağlantı hatası oluştu. İnternet bağlantını kontrol edip tekrar dene.</p></div></div>`);
  }
  btn.classList.remove('loading'); btn.disabled = false;
}

$('#vForm').addEventListener('submit', e => { e.preventDefault(); check($('#vKod').value); });
$('#vKod').addEventListener('input', e => { const s = e.target.selectionStart === e.target.value.length; e.target.value = e.target.value.toUpperCase(); if (!s) return; });
if (!ready()) show('no', '<p>Doğrulama sistemi şu an kullanılamıyor.</p>');
const q = new URL(location.href).searchParams.get('kod');
if (q && ready()) check(q);
