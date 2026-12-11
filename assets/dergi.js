/* TBS — Dergi (herkese açık): sayı arşivi, sayı ayrıntısı (/dergi#id), sitede okuma ve PDF indirme
   dergiler/{id}                → { sayi, baslik, donem, aciklama, kapak, icindekiler[], link, pdfParca, pdfBoyut, yayinda, tarih }
   dergiler/{id}/parcalar/{nnn} → { v: base64 parça }  (PDF, Firestore'un 1 MB belge sınırı yüzünden parçalı saklanır) */
import { fb, ready } from './fb.js?v=202612111740';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const okLink = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };
const driveId = u => { const m = /^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{10,})/.exec(u || ''); return m ? m[1] : ''; };
const trDate = ts => { const d = ts && ts.toDate ? ts.toDate() : null; return d ? d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
const mb = n => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB';
const isMobile = () => matchMedia('(max-width: 780px), (pointer: coarse)').matches;

let F = null, list = [];
const blobs = {}; // id → object URL (bir kez indirilir)
const root = $('#dgRoot');

function cover(d) {
  const img = safeImg(d.kapak);
  return `<div class="dg-cover">${img ? `<img src="${img}" alt="${esc(d.baslik)} kapağı" loading="lazy">` : `<div class="ph"><small>TBS Dergi · Sayı</small><b>${esc(d.sayi)}</b></div>`}</div>`;
}
const fname = d => `TBS-Dergi-Sayi-${d.sayi}.pdf`;
function feat(d, single) {
  const toc = Array.isArray(d.icindekiler) ? d.icindekiler.filter(x => x && x.baslik) : [];
  const link = okLink(d.link), hasPdf = d.pdfParca > 0;
  return `<div class="dg-feat">
    ${cover(d)}
    <div class="dg-info">
      <span class="eyebrow">${single ? '' : 'Son sayı · '}Sayı ${esc(d.sayi)}${d.donem ? ' · ' + esc(d.donem) : ''}</span>
      <h2>${esc(d.baslik)}<span class="dot">.</span></h2>
      <p class="dg-meta">${esc(trDate(d.tarih))}${hasPdf ? ` · PDF ${mb(d.pdfBoyut || 0)}` : ''}${toc.length ? ` · ${toc.length} yazı` : ''}</p>
      ${d.aciklama ? `<p class="dg-desc">${esc(d.aciklama)}</p>` : ''}
      <div class="dg-btns">
        ${hasPdf || driveId(link) ? `<button type="button" class="btn-slant js-read" data-id="${esc(d.id)}">Sitede oku</button>` : ''}
        ${hasPdf ? `<button type="button" class="btn-line js-dl" data-id="${esc(d.id)}">PDF indir ↓</button>` : ''}
        ${link && !hasPdf ? `<a class="btn-line" href="${esc(link)}" target="_blank" rel="noopener">${driveId(link) ? "Drive'da aç ↗" : 'Bağlantıyı aç ↗'}</a>` : ''}
        ${!single ? `<a class="link" href="#${esc(d.id)}">Sayı sayfası →</a>` : ''}
      </div>
      ${toc.length ? `<div class="dg-toc"><h3>İçindekiler</h3><ol>${toc.map(x => `<li><div><b>${esc(x.baslik)}</b>${x.yazar ? `<small>${esc(x.yazar)}</small>` : ''}</div>${x.sayfa ? `<em>${esc(x.sayfa)}</em>` : '<em></em>'}</li>`).join('')}</ol></div>` : ''}
    </div></div>
    <div class="dg-reader" id="dgReader-${esc(d.id)}" hidden></div>`;
}
function card(d) {
  return `<a class="dg-card" href="#${esc(d.id)}">${cover(d)}<b>${esc(d.baslik)}</b><small>Sayı ${esc(d.sayi)}${d.donem ? ' · ' + esc(d.donem) : ''}</small></a>`;
}
function render() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!list.length) { root.innerHTML = '<div class="dg-empty">Henüz yayımlanmış bir sayı yok. İlk sayımız yakında burada olacak.</div>'; return; }
  const one = id && list.find(d => d.id === id);
  if (one) {
    root.innerHTML = `<a class="dg-back link" href="#">← Tüm sayılar</a>${feat(one, true)}`;
    document.title = `Sayı ${one.sayi}: ${one.baslik} — TBS Dergi`;
    scrollTo({ top: root.getBoundingClientRect().top + scrollY - 100 });
    return;
  }
  document.title = 'TBS Dergi — Türk Bilim Sevdalıları';
  const [first, ...rest] = list;
  root.innerHTML = feat(first, false) + (rest.length ? `<div class="dg-all"><h2>Tüm sayılar</h2><div class="dg-grid">${rest.map(card).join('')}</div></div>` : '');
}

/* PDF parçalarını indirip birleştir */
async function pdfUrl(d, onProg) {
  if (blobs[d.id]) return blobs[d.id];
  const S = F.F, n = d.pdfParca;
  let done = 0;
  const parts = await Promise.all(Array.from({ length: n }, (_, i) =>
    S.getDoc(S.doc(F.db, 'dergiler', d.id, 'parcalar', String(i).padStart(3, '0'))).then(s => { onProg && onProg(++done / n); return s.exists() ? s.data().v : ''; })));
  if (parts.some(p => !p)) throw new Error('PDF eksik yüklenmiş.');
  const bytes = parts.map(b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; });
  const blob = new Blob(bytes, { type: 'application/pdf' });
  return (blobs[d.id] = URL.createObjectURL(blob));
}

async function openReader(d) {
  const box = $('#dgReader-' + CSS.escape(d.id)); if (!box) return;
  box.hidden = false;
  const bar = extra => `<div class="dg-rbar"><b>Sayı ${esc(d.sayi)} · ${esc(d.baslik)}</b>${extra}<button type="button" class="js-close" data-id="${esc(d.id)}">Kapat ×</button></div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (!(d.pdfParca > 0)) { // yalnızca Drive bağlantısı
    const id = driveId(okLink(d.link));
    box.innerHTML = bar(`<a href="${esc(okLink(d.link))}" target="_blank" rel="noopener">Drive'da aç ↗</a>`) + `<iframe src="https://drive.google.com/file/d/${esc(id)}/preview" title="${esc(d.baslik)}" allow="autoplay" loading="lazy"></iframe>`;
    return;
  }
  box.innerHTML = bar('') + `<div class="dg-prog">Dergi yükleniyor… <span>%0</span><i><s></s></i></div>`;
  try {
    const url = await pdfUrl(d, p => { const pr = box.querySelector('.dg-prog'); if (pr) { pr.querySelector('span').textContent = '%' + Math.round(p * 100); pr.querySelector('s').style.width = (p * 100) + '%'; } });
    const tools = `<a href="${url}" target="_blank" rel="noopener">Yeni sekmede aç ↗</a><a href="${url}" download="${esc(fname(d))}">İndir ↓</a>`;
    box.innerHTML = bar(tools) + (isMobile()
      ? `<div class="dg-mobile">Telefonda en rahat okuma için dergiyi tam ekran aç.<br><br><a class="btn-slant" href="${url}" target="_blank" rel="noopener">Dergiyi aç</a></div>`
      : `<iframe src="${url}#view=FitH" title="${esc(d.baslik)}"></iframe>`);
  } catch (e) { box.innerHTML = bar('') + `<div class="dg-prog">Dergi yüklenemedi. Sayfayı yenileyip tekrar dene.</div>`; }
}
async function download(d, btn) {
  const t = btn.textContent; btn.disabled = true;
  try {
    const url = await pdfUrl(d, p => { btn.textContent = `İndiriliyor %${Math.round(p * 100)}`; });
    const a = document.createElement('a'); a.href = url; a.download = fname(d); document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { alert('PDF indirilemedi. Sayfayı yenileyip tekrar dene.'); }
  btn.textContent = t; btn.disabled = false;
}

root.addEventListener('click', e => {
  const r = e.target.closest('.js-read'), dl = e.target.closest('.js-dl'), cl = e.target.closest('.js-close');
  const d = list.find(x => x.id === (r || dl || cl || {}).dataset?.id);
  if (r && d) openReader(d);
  if (dl && d) download(d, dl);
  if (cl) { const box = cl.closest('.dg-reader'); box.hidden = true; box.innerHTML = ''; }
});
addEventListener('hashchange', render);

(async () => {
  if (!ready()) { root.innerHTML = '<div class="dg-empty">Dergi şu an yüklenemedi.</div>'; return; }
  try {
    F = await fb(); const S = F.F;
    const snap = await S.getDocs(S.query(S.collection(F.db, 'dergiler'), S.where('yayinda', '==', true)));
    list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.sayi - a.sayi) || ((b.tarih?.toMillis?.() || 0) - (a.tarih?.toMillis?.() || 0)));
    render();
  } catch (e) { root.innerHTML = '<div class="dg-empty">Dergi sayıları yüklenemedi. Sayfayı yenile.</div>'; }
})();
