/* TBS — herkese açık dinamik içerik: temsilcilik haritası + Bizden Haberler */
import { fb, ready } from './fb.js?v=202612111405';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const trDate = ts => { const d = ts && ts.toDate ? ts.toDate() : null; return d ? d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };

let F = null;
let repBadge = () => '', flagUrl = () => '';
async function getF() { if (!ready()) return null; if (!F) F = await fb(); return F; }

/* ================= HARİTA ================= */
const IC = {
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14"/><path d="M3 7l9 6 9-6"/></svg>',
  tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 3h4l2 5-3 2a12 12 0 006 6l2-3 5 2v4a2 2 0 01-2 2A17 17 0 013 5a2 2 0 012-2"/></svg>',
  ig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/></svg>',
  in: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3a2 2 0 110 4 2 2 0 010-4zM3 9h3v12H3zM9 9h3v1.7c.5-.9 1.7-1.9 3.6-1.9 3.4 0 4.4 2 4.4 5.2V21h-3v-6.2c0-1.6-.3-3-2-3s-2.3 1.3-2.3 2.9V21H9z"/></svg>',
  web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/></svg>'
};
function contactLinks(y) {
  const out = [];
  if (y.eposta) out.push(`<a href="mailto:${esc(y.eposta)}" title="E-posta">${IC.mail}<span>${esc(y.eposta)}</span></a>`);
  if (y.telefon) out.push(`<a href="tel:${esc(y.telefon.replace(/[^\d+]/g, ''))}" title="Telefon">${IC.tel}<span>${esc(y.telefon)}</span></a>`);
  if (y.instagram) { const h = y.instagram.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, ''); out.push(`<a href="https://instagram.com/${encodeURIComponent(h)}" target="_blank" rel="noopener" title="Instagram">${IC.ig}<span>@${esc(h)}</span></a>`); }
  if (y.linkedin && safeUrl(y.linkedin)) out.push(`<a href="${esc(safeUrl(y.linkedin))}" target="_blank" rel="noopener" title="LinkedIn">${IC.in}<span>LinkedIn</span></a>`);
  if (y.web && safeUrl(y.web)) out.push(`<a href="${esc(safeUrl(y.web))}" target="_blank" rel="noopener" title="Web">${IC.web}<span>${esc(new URL(safeUrl(y.web)).hostname)}</span></a>`);
  return out.join('');
}
function personCard(t) {
  const y = t.yetkili || {};
  const img = safeImg(y.foto);
  const initials = (y.ad || '?').split(/\s+/).map(x => x[0]).slice(0, 2).join('').toLocaleUpperCase('tr');
  return `<article class="rep">
    <div class="rep-ph${img ? '' : ' badge'}">${img ? `<img src="${img}" alt="${esc(y.ad)} fotoğrafı" loading="lazy">` : repBadge(t)}${flagUrl(t.ulke) ? `<img class="rep-flag" src="${flagUrl(t.ulke)}" alt="${esc(t.ulke)} bayrağı" loading="lazy">` : ''}</div>
    <div class="rep-b"><small>${esc(t.tur === 'bolge' ? t.bolge + ' Bölgesi · ' : (t.il ? t.il + ' · ' : ''))}${esc(y.unvan || (t.tur === 'bolge' ? 'Bölge Temsilcisi' : 'Temsilci'))}</small><b>${esc(y.ad)}</b><div class="rep-c">${contactLinks(y)}</div></div>
  </article>`;
}

async function initHarita() {
  const el = $('#tbsMap'); if (!el) return;
  const panel = $('#hPanel');
  const H = await import('./harita.js?v=202612111405');
  const { createMap, ulkeAd, bolgeOf } = H; repBadge = H.repBadge; flagUrl = H.flagUrl;
  let list = [];
  const ctl = await createMap(el, {
    onIl: il => showIl(il),
    onUlke: a2 => showUlke(a2),
    onMode: m => setTab(m)
  });
  const setTab = m => document.querySelectorAll('[data-hmode]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.hmode === m)));
  document.querySelectorAll('[data-hmode]').forEach(b => b.addEventListener('click', () => { ctl.setMode(b.dataset.hmode); setTab(b.dataset.hmode); intro(); }));

  function intro() {
    const ils = new Set(list.filter(t => t.ulke === 'TR' && t.tur !== 'bolge' && t.il).map(t => t.il));
    const bls = new Set(list.filter(t => t.tur === 'bolge').map(t => t.bolge)), uls = new Set(list.map(t => t.ulke));
    panel.innerHTML = `<span class="eyebrow">Temsilciliklerimiz</span>
      <div class="h-stats four"><div><b>${ils.size}</b><span>İl</span></div><div><b>${bls.size}</b><span>Bölge</span></div><div><b>${uls.size}</b><span>Ülke</span></div><div><b>${list.length}</b><span>Temsilci</span></div></div>
      <p>Temsilcinin bilgilerini görmek için haritada bir ${ctl.mode === 'tr' ? 'ile' : 'ülkeye'} tıkla.</p>
      <ul class="h-legend"><li><i class="l1"></i>İl temsilciliği</li><li><i class="l2"></i>Bölge temsilciliği</li><li><i class="l3"></i>Henüz yok</li></ul>`;
  }
  function empty(where) {
    return `<p>${esc(where)} için henüz bir temsilcimiz yok.</p><p class="h-cta">TBS'yi şehrine sen getirmek ister misin?</p><a class="btn-slant" href="basvuru">Temsilci Ol</a>`;
  }
  function showIl(il) {
    const b = bolgeOf(il);
    const items = list.filter(t => t.ulke === 'TR' && t.tur !== 'bolge' && t.il === il);
    const regs = b ? list.filter(t => t.tur === 'bolge' && t.bolge === b) : [];
    panel.innerHTML = `<button type="button" class="h-back">← Tüm temsilcilikler</button><span class="eyebrow">Türkiye${b ? ' · ' + esc(b) + ' Bölgesi' : ''}</span><h3>${esc(il)}<span class="dot">.</span></h3>` +
      (items.length ? `<p class="h-sub">İl temsilcisi</p>` + items.map(personCard).join('') : '') +
      (regs.length ? `<p class="h-sub">${esc(b)} bölge temsilcisi</p>` + regs.map(personCard).join('') : '') +
      (!items.length && !regs.length ? empty(il) : (!items.length ? `<p class="h-cta" style="margin-top:16px">${esc(il)} için henüz il temsilcimiz yok.</p><a class="btn-slant" href="basvuru">Temsilci Ol</a>` : ''));
    panel.querySelector('.h-back').onclick = () => { ctl.select(null); ctl.fit(); intro(); };
    if (window.matchMedia('(max-width:900px)').matches) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function showUlke(a2) {
    const items = list.filter(t => t.ulke === a2);
    panel.innerHTML = `<button type="button" class="h-back">← Tüm temsilcilikler</button><span class="eyebrow">Ülke</span><h3>${esc(ulkeAd(a2))}<span class="dot">.</span></h3>` +
      (items.length ? items.map(personCard).join('') : empty(ulkeAd(a2)));
    panel.querySelector('.h-back').onclick = () => { ctl.select(null); intro(); };
    if (window.matchMedia('(max-width:900px)').matches) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  const F = await getF().catch(() => null);
  if (F) {
    try {
      const snap = await F.F.getDocs(F.F.collection(F.db, 'temsilcilikler'));
      list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.sira || 0) - (b.sira || 0));
    } catch (e) { list = []; }
  }
  ctl.setData(list);
  intro();
}

/* ================= HABERLER ================= */
function newsCard(n) {
  const img = safeImg(n.foto);
  return `<article class="news-card reveal in">
    <a href="haberler#${esc(n.id)}" class="nc-link" data-news="${esc(n.id)}" aria-label="${esc(n.baslik)} — haberi oku">
      <div class="nc-img">${img ? `<img src="${img}" alt="" loading="lazy">` : '<span class="nc-ph" aria-hidden="true">TBS</span>'}</div>
      <div class="nc-b"><time>${esc(trDate(n.tarih))}</time><h3>${esc(n.baslik)}</h3><p>${esc(n.ozet)}</p><span class="nc-more">Devamını oku →</span></div>
    </a></article>`;
}
function openNews(n) {
  let m = $('#newsModal');
  if (!m) {
    m = document.createElement('div'); m.id = 'newsModal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    document.body.appendChild(m);
    m.addEventListener('click', e => { if (e.target === m || e.target.closest('.nm-x')) closeNews(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && m.classList.contains('open')) closeNews(); });
  }
  const img = safeImg(n.foto);
  const body = String(n.icerik || n.ozet || '').split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const links = (n.linkler || []).map(l => ({ ad: l.ad, url: safeUrl(l.url) })).filter(l => l.url);
  m.innerHTML = `<article class="nm-box" aria-labelledby="nmT">
    <button type="button" class="nm-x" aria-label="Kapat"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 5l14 14M19 5L5 19"/></svg></button>
    ${img ? `<img class="nm-img" src="${img}" alt="${esc(n.baslik)}">` : ''}
    <div class="nm-b"><span class="eyebrow">Bizden Haberler · ${esc(trDate(n.tarih))}</span><h2 id="nmT">${esc(n.baslik)}<span class="dot">.</span></h2>
    <p class="nm-lead">${esc(n.ozet)}</p>${n.icerik ? body : ''}
    ${links.length ? `<div class="nm-links">${links.map(l => `<a class="btn-line" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.ad || new URL(l.url).hostname)} ↗</a>`).join('')}</div>` : ''}
    <button type="button" class="nm-share btn-line" data-id="${esc(n.id)}">Bağlantıyı kopyala</button>
    <section class="cm-wrap" id="nmCm" aria-label="Yorumlar"></section></div></article>`;
  import('./yorum.js?v=202612111405').then(mod => mod.mountComments(m.querySelector('#nmCm'), 'haber', n.id)).catch(() => {});
  m.querySelector('.nm-share').onclick = async e => {
    const url = new URL('haberler#' + n.id, location.href).href;
    try { await navigator.clipboard.writeText(url); e.target.textContent = 'Kopyalandı ✓'; } catch (err) { e.target.textContent = url; }
  };
  m.classList.add('open'); document.body.style.overflow = 'hidden';
  if (/\/haberler(\.html)?$/.test(location.pathname) && location.hash !== '#' + n.id) history.replaceState(null, '', '#' + n.id);
  m.querySelector('.nm-x').focus();
}
function closeNews() {
  const m = $('#newsModal'); if (!m) return;
  m.classList.remove('open'); document.body.style.overflow = '';
  if (/\/haberler(\.html)?$/.test(location.pathname) && location.hash) history.replaceState(null, '', location.pathname);
}

async function initHaberler() {
  const grid = $('#newsGrid'); if (!grid) return;
  const limit = +grid.dataset.limit || 0;
  const F = await getF().catch(() => null);
  let news = [];
  if (F) {
    try {
      const q = F.F.query(F.F.collection(F.db, 'haberler'), F.F.where('yayinda', '==', true));
      const snap = await F.F.getDocs(q);
      news = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ((b.tarih && b.tarih.toMillis ? b.tarih.toMillis() : 0) - (a.tarih && a.tarih.toMillis ? a.tarih.toMillis() : 0)));
    } catch (e) { news = []; }
  }
  if (!news.length) { grid.innerHTML = '<p class="news-empty">Yakında burada TBS’den haberler, duyurular ve gelişmeler yer alacak.</p>'; const more = $('#newsMore'); if (more) more.hidden = true; return; }
  const shown = limit ? news.slice(0, limit) : news;
  grid.innerHTML = shown.map(newsCard).join('');
  const more = $('#newsMore'); if (more) more.hidden = !(limit && news.length > 0);
  grid.addEventListener('click', e => {
    const a = e.target.closest('[data-news]'); if (!a) return;
    e.preventDefault(); const n = news.find(x => x.id === a.dataset.news); if (n) openNews(n);
  });
  const fromHash = () => { const id = location.hash.slice(1); const n = id && news.find(x => x.id === id); if (n) openNews(n); };
  if (/\/haberler(\.html)?$/.test(location.pathname)) { fromHash(); window.addEventListener('hashchange', fromHash); }
}

async function initEtkHome() {
  const box = $('#evHome'); if (!box) return;
  const F = await getF().catch(() => null); if (!F) return;
  try {
    const snap = await F.F.getDocs(F.F.query(F.F.collection(F.db, 'etkinlikler'), F.F.where('yayinda', '==', true)));
    const now = Date.now(), list = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(e => e.bitis && e.bitis.toDate && e.bitis.toDate().getTime() > now)
      .sort((a, b) => a.baslangic.toDate() - b.baslangic.toDate()).slice(0, 3);
    if (!list.length) return;
    const TUR = { webinar: 'Webinar', yuzyuze: 'Yüz yüze', hibrit: 'Hibrit' };
    box.innerHTML = `<div class="eh-top reveal in"><div><span class="eyebrow">Etkinlikler</span><h2>Yaklaşan etkinlikler<span class="dot">.</span></h2></div><a class="btn-line" href="etkinlikler">Tüm etkinlikler →</a></div>
      <div class="eh-list">${list.map(e => { const d = e.baslangic.toDate(); return `<a class="eh" href="etkinlikler#${esc(e.id)}"><div><b class="d">${d.getDate()}</b><small class="m">${esc(d.toLocaleDateString('tr-TR', { month: 'short' }).replace('.', ''))}</small></div><div><strong>${esc(e.baslik)}</strong><span>${TUR[e.tur] || ''} · ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}${e.tur !== 'webinar' && e.yer ? ' · ' + esc(e.yer) : ''}</span></div></a>`; }).join('')}</div>`;
    box.hidden = false;
  } catch (e) {}
}

initHaberler();
initEtkHome();
initHarita().catch(e => { const p = $('#hPanel'); if (p) p.innerHTML = '<p>Harita yüklenemedi.</p>'; });
