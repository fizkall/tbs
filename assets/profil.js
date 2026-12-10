/* TBS — herkese açık üye profili: profil?u=kullaniciadi  ya da  profil?k=UYEKODU */
import { fb, ready } from './fb.js?v=202612110023';
import { qrDataUrl } from './qr.js?v=202612110023';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const okUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
const box = $('#pvBox');
const empty = t => { box.innerHTML = `<div class="el-empty" style="max-width:760px">${t}</div>`; };

async function show(p) {
  const img = safeImg(p.foto), url = new URL('profil?k=' + encodeURIComponent(p.kod), document.baseURI).href;
  const links = (p.baglantilar || []).map(l => ({ ad: l.ad, url: okUrl(l.url) })).filter(l => l.url);
  box.innerHTML = `<article class="pv"><div class="pv-top"></div><div class="pv-body">
    <div class="avatar lg">${img ? `<img src="${img}" alt="${esc(p.ad)} ${esc(p.soyad)}">` : esc(((p.ad || '?')[0] + ((p.soyad || '')[0] || '')).toLocaleUpperCase('tr'))}</div>
    <h1>${esc(p.ad)} ${esc(p.soyad)}<span class="dot">.</span></h1>
    <div class="un">@${esc(p.kullaniciAdi)}</div>
    <span class="pv-badge">TBS üyesi</span>
    ${p.bio ? `<p class="bio">${esc(p.bio)}</p>` : ''}
    ${links.length ? `<div class="pv-links">${links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener nofollow ugc">${esc(l.ad)}<small>${esc(new URL(l.url).hostname.replace(/^www\./, ''))} ↗</small></a>`).join('')}</div>` : ''}
    <div class="pv-foot"><div class="qr" id="pvQr"></div><div><span class="eyebrow">Üye kodu</span><br><b class="code">${esc(p.kod)}</b></div></div>
  </div></article>`;
  document.title = `${p.ad} ${p.soyad} (@${p.kullaniciAdi}) — TBS`;
  try { $('#pvQr').innerHTML = `<img src="${await qrDataUrl(url, 6)}" alt="Profil karekodu">`; } catch (e) {}
}

async function find(q, mode) {
  const F = await fb(), S = F.F;
  let k = String(q || '').trim().replace(/^@/, '');
  if (!k) return empty('Bir kullanıcı adı ya da üye kodu yaz.');
  empty('Aranıyor…');
  const isKod = mode ? mode === 'k' : /^[A-Z2-9]{8}$/.test(k);
  const field = isKod ? 'kod' : 'kullaniciAdi'; k = isKod ? k.toUpperCase() : k.toLowerCase();
  try {
    let snap = await S.getDocs(S.query(S.collection(F.db, 'profiller'), S.where(field, '==', k), S.where('herkeseAcik', '==', true), S.limit(1)));
    if (snap.docs.length) return show(snap.docs[0].data());
    const u = F.auth.currentUser;
    if (u) { const own = await S.getDoc(S.doc(F.db, 'profiller', u.uid)); if (own.exists() && own.data()[field] === k) return show(own.data()); }
    empty('Bu kullanıcı adı ya da kodla herkese açık bir profil bulunamadı.');
  } catch (e) { empty('Profil yüklenemedi. Sayfayı yenileyip tekrar dene.'); }
}

$('#pfFind').addEventListener('submit', e => {
  e.preventDefault(); const v = $('#pfQ').value.trim(); if (!v) return;
  const u = new URL(location.href); u.search = ''; const m = /^[A-Z2-9]{8}$/.test(v) ? 'k' : 'u'; u.searchParams.set(m, v.replace(/^@/, ''));
  history.replaceState(null, '', u); find(v, m);
});

if (!ready()) empty('Profil sistemi şu an kullanılamıyor.');
else {
  const sp = new URLSearchParams(location.search), q = sp.get('u') || sp.get('k'), mode = sp.get('k') ? 'k' : 'u';
  if (q) { $('#pfQ').value = q; fb().then(F => new Promise(r => { const off = F.A.onAuthStateChanged(F.auth, () => { off(); r(); }); })).then(() => find(q, mode)); }
  else empty('Bir üyenin profilini görmek için kullanıcı adını ya da üye kodunu yaz, ya da karekodunu okut.');
}
