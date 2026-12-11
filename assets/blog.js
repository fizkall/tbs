/* TBS — Blog ve Makaleler (herkese açık): liste + okuma görünümü (/blog#yazi-id) */
import { fb, ready } from './fb.js?v=202612111411';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => { try { const x = new URL(u, location.href); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const trDate = ts => { const d = ts && ts.toDate ? ts.toDate() : null; return d ? d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
const minutes = t => Math.max(1, Math.round(String(t || '').split(/\s+/).length / 200));

/* Basit ve güvenli biçimlendirme: önce kaçış, sonra sınırlı işaretleme */
function inline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => { const h = safeUrl(u.replace(/&amp;/g, '&')); return h ? `<a href="${esc(h)}" target="_blank" rel="noopener">${t}</a>` : t; });
}
export function md(text) {
  const blocks = String(text || '').replace(/\r/g, '').split(/\n{2,}/);
  return blocks.map(b => {
    const t = b.trim(); if (!t) return '';
    if (/^###\s/.test(t)) return `<h3>${inline(t.replace(/^###\s+/, ''))}</h3>`;
    if (/^##?\s/.test(t)) return `<h2>${inline(t.replace(/^##?\s+/, ''))}</h2>`;
    const lines = t.split('\n');
    if (lines.every(l => /^\s*[-*]\s+/.test(l))) return '<ul>' + lines.map(l => `<li>${inline(l.replace(/^\s*[-*]\s+/, ''))}</li>`).join('') + '</ul>';
    if (lines.every(l => /^\s*\d+[.)]\s+/.test(l))) return '<ol>' + lines.map(l => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>`).join('') + '</ol>';
    if (lines.every(l => /^>\s?/.test(l))) return `<blockquote>${lines.map(l => inline(l.replace(/^>\s?/, ''))).join('<br>')}</blockquote>`;
    return `<p>${lines.map(inline).join('<br>')}</p>`;
  }).join('');
}

let posts = [], cat = '';
function card(p) {
  const img = safeImg(p.foto);
  return `<article class="news-card reveal in">
    <a href="#${esc(p.id)}" class="nc-link" aria-label="${esc(p.baslik)} — yazıyı oku">
      <div class="nc-img">${img ? `<img src="${img}" alt="" loading="lazy">` : '<span class="nc-ph" aria-hidden="true">¶</span>'}</div>
      <div class="nc-b"><time>${esc(trDate(p.tarih))}${p.kategori ? ' · ' + esc(p.kategori) : ''}</time><h3>${esc(p.baslik)}</h3><p>${esc(p.ozet)}</p><span class="nc-more">${esc(p.yazar || 'TBS')} · ${minutes(p.icerik)} dk okuma →</span></div>
    </a></article>`;
}
function renderList() {
  const grid = $('#blogGrid');
  const list = cat ? posts.filter(p => p.kategori === cat) : posts;
  grid.innerHTML = list.length ? list.map(card).join('') : '<p class="news-empty">Yakında burada TBS üyelerinin makaleleri ve yazıları yer alacak.</p>';
  const cats = [...new Set(posts.map(p => p.kategori).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  const box = $('#blogCats');
  box.hidden = cats.length < 2;
  box.innerHTML = [['', 'Tümü'], ...cats.map(c => [c, c])].map(([v, l]) => `<button type="button" data-cat="${esc(v)}" aria-pressed="${v === cat}">${esc(l)}</button>`).join('');
}
function renderPost(p) {
  const img = safeImg(p.foto);
  const read = $('#blogRead');
  read.innerHTML = `<div class="post-head"><div class="wrap narrow">
      <a class="post-back" href="blog">← Tüm yazılar</a>
      <span class="eyebrow">${esc(p.kategori || 'Blog')} · ${esc(trDate(p.tarih))}</span>
      <h1>${esc(p.baslik)}<span class="dot">.</span></h1>
      <p class="post-lead">${esc(p.ozet)}</p>
      <p class="post-by"><b>${esc(p.yazar || 'Türk Bilim Sevdalıları')}</b> · ${minutes(p.icerik)} dk okuma</p>
    </div></div>
    ${img ? `<div class="wrap narrow"><img class="post-img" src="${img}" alt="${esc(p.baslik)}"></div>` : ''}
    <div class="wrap narrow post-body">${md(p.icerik)}
      <div class="post-foot"><button type="button" class="btn-line" id="postShare">Bağlantıyı kopyala</button><a class="btn-line" href="blog">Tüm yazılar →</a></div>
      <section class="cm-wrap" id="postCm" aria-label="Yorumlar"></section>
    </div>`;
  import('./yorum.js?v=202612111411').then(mod => mod.mountComments(read.querySelector('#postCm'), 'blog', p.id)).catch(() => {});
  $('#postShare').onclick = async e => {
    const url = location.href;
    try { if (navigator.share) await navigator.share({ title: p.baslik, url }); else { await navigator.clipboard.writeText(url); e.target.textContent = 'Kopyalandı ✓'; } } catch (err) {}
  };
  document.title = p.baslik + ' — TBS Blog';
}
const baseTitle = document.title;
function route() {
  const id = decodeURIComponent(location.hash.slice(1));
  const p = id && posts.find(x => x.id === id);
  $('#blogHero').hidden = $('#blogList').hidden = !!p;
  $('#blogRead').hidden = !p;
  if (p) { renderPost(p); window.scrollTo(0, 0); } else { document.title = baseTitle; }
}

async function init() {
  let F = null;
  if (ready()) { try { F = await fb(); } catch (e) {} }
  if (F) {
    try {
      const snap = await F.F.getDocs(F.F.query(F.F.collection(F.db, 'makaleler'), F.F.where('yayinda', '==', true)));
      posts = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.tarih?.toMillis?.() || 0) - (a.tarih?.toMillis?.() || 0));
    } catch (e) { /* sessiz */ }
  }
  renderList(); route();
  $('#blogCats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; cat = b.dataset.cat; renderList(); });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href="blog"]'); if (!a || !location.hash) return;
    e.preventDefault(); history.pushState(null, '', location.pathname); route();
  });
  window.addEventListener('hashchange', route);
  window.addEventListener('popstate', route);
}
init();
