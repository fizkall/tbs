/* TBS — Hesabım: profil oluşturma/düzenleme
   profiller/{uid}            → herkese açık profil (e-posta SAKLANMAZ)
   kullaniciAdlari/{ad}       → { uid } — kullanıcı adının tekliğini kurallar garanti eder */
import { authError } from './fb.js?v=202612111411';
import { startAuth, msg } from './auth-ui.js?v=202612111411';
import { qrDataUrl } from './qr.js?v=202612111411';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const UN_RE = /^[a-z0-9._]{3,20}$/;
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const genKod = () => { const b = new Uint8Array(8); crypto.getRandomValues(b); return [...b].map(x => ALPHA[x % 32]).join(''); };
const initials = (a, b) => ((a || '?')[0] + ((b || '')[0] || '')).toLocaleUpperCase('tr');
const okUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
const profileUrl = kod => new URL('profil?k=' + encodeURIComponent(kod), document.baseURI).href; // kod değişmez → karekod hep geçerli

let F = null, user = null, prof = null, foto = '', links = [], unOk = false, unTimer = null;

function shrinkSquare(file, size = 360) {
  return new Promise((res, rej) => {
    if (!/^image\//.test(file.type)) return rej(new Error('Lütfen bir görsel seç.'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      let q = .85, out = c.toDataURL('image/jpeg', q);
      while (out.length > 150000 && q > .4) { q -= .1; out = c.toDataURL('image/jpeg', q); }
      res(out);
    };
    img.onerror = () => rej(new Error('Görsel okunamadı.'));
    img.src = url;
  });
}

const avatarHtml = () => foto ? `<img src="${foto}" alt="">` : esc(initials($('#pfAd').value, $('#pfSoyad').value));
function preview() {
  $('#pfAvatar').innerHTML = avatarHtml(); $('#pcAvatar').innerHTML = avatarHtml();
  $('#pfFotoDel').hidden = !foto;
  const ad = `${$('#pfAd').value.trim()} ${$('#pfSoyad').value.trim()}`.trim();
  $('#pcName').textContent = ad || 'Adın Soyadın';
  $('#pcUn').textContent = '@' + ($('#pfUn').value.trim() || 'kullaniciadi');
  $('#pfBioN').textContent = $('#pfBio').value.length;
}
async function drawCard() {
  const has = !!prof;
  $('#pcBtns').hidden = !has; $('#pcCode').textContent = has ? prof.kod : '—';
  if (!has) { $('#pcQr').innerHTML = ''; return; }
  const u = profileUrl(prof.kod);
  $('#pcView').href = 'profil?u=' + encodeURIComponent(prof.kullaniciAdi);
  try { const d = await qrDataUrl(u); $('#pcQr').innerHTML = `<img src="${d}" alt="Profil karekodu">`; $('#pcQrDl').href = d; $('#pcQrDl').download = `tbs-${prof.kullaniciAdi}-qr.png`; } catch (e) {}
}
function drawLinks() {
  $('#pfLinks').innerHTML = links.map((l, i) => `<div class="lk-row" data-i="${i}"><input class="l-ad" maxlength="30" placeholder="Başlık (ör. Instagram)" value="${esc(l.ad)}"><input class="l-url" maxlength="200" type="url" inputmode="url" placeholder="https://…" value="${esc(l.url)}"><button type="button" aria-label="Bağlantıyı sil">×</button></div>`).join('');
  $('#pfLinkAdd').hidden = links.length >= 5;
}
$('#pfLinks').addEventListener('input', e => { const r = e.target.closest('.lk-row'); if (!r) return; const l = links[+r.dataset.i]; if (e.target.classList.contains('l-ad')) l.ad = e.target.value; else l.url = e.target.value; });
$('#pfLinks').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; links.splice(+b.closest('.lk-row').dataset.i, 1); drawLinks(); });
$('#pfLinkAdd').addEventListener('click', () => { if (links.length < 5) { links.push({ ad: '', url: '' }); drawLinks(); $('#pfLinks .lk-row:last-child .l-ad').focus(); } });
['pfAd', 'pfSoyad', 'pfBio'].forEach(id => $('#' + id).addEventListener('input', preview));
$('#pfFoto').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { foto = await shrinkSquare(f); preview(); } catch (err) { msg($('#pfMsg'), err.message); } });
$('#pfFotoDel').addEventListener('click', () => { foto = ''; preview(); });

/* kullanıcı adı kontrolü */
function unCheck() {
  const el = $('#pfUnMsg'), v = $('#pfUn').value.trim().toLowerCase();
  if ($('#pfUn').value !== v) $('#pfUn').value = v;
  preview(); clearTimeout(unTimer); unOk = false;
  if (!UN_RE.test(v)) { el.textContent = '3–20 karakter: küçük harf, rakam, nokta ve alt çizgi.'; el.className = 'un-msg' + (v ? ' bad' : ''); return; }
  if (prof && prof.kullaniciAdi === v) { unOk = true; el.textContent = 'Mevcut kullanıcı adın.'; el.className = 'un-msg ok'; return; }
  el.textContent = 'Kontrol ediliyor…'; el.className = 'un-msg';
  unTimer = setTimeout(async () => {
    try {
      const d = await F.F.getDoc(F.F.doc(F.db, 'kullaniciAdlari', v));
      if ($('#pfUn').value.trim() !== v) return;
      unOk = !d.exists() || d.data().uid === user.uid;
      el.textContent = unOk ? `@${v} kullanılabilir.` : `@${v} alınmış, başka bir ad dene.`; el.className = 'un-msg ' + (unOk ? 'ok' : 'bad');
    } catch (e) { el.textContent = 'Kontrol edilemedi.'; el.className = 'un-msg bad'; }
  }, 350);
}
$('#pfUn').addEventListener('input', unCheck);

function fill(p) {
  prof = p;
  $('#pfTitle').textContent = p ? 'Profilini düzenle' : 'Profilini oluştur';
  $('#pfAd').value = p ? p.ad : ''; $('#pfSoyad').value = p ? p.soyad : ''; $('#pfUn').value = p ? p.kullaniciAdi : '';
  $('#pfBio').value = p ? p.bio : ''; $('#pfAcik').checked = p ? p.herkeseAcik !== false : true;
  foto = p ? p.foto || '' : ''; links = p ? (p.baglantilar || []).map(l => ({ ...l })) : [];
  $('#pfDelBox').hidden = !p; unOk = !!p;
  $('#pfUnMsg').textContent = p ? 'Mevcut kullanıcı adın.' : '3–20 karakter: küçük harf, rakam, nokta ve alt çizgi.'; $('#pfUnMsg').className = 'un-msg' + (p ? ' ok' : '');
  drawLinks(); preview(); drawCard();
}

$('#pfForm').addEventListener('submit', async e => {
  e.preventDefault(); msg($('#pfMsg'), '');
  const S = F.F, un = $('#pfUn').value.trim().toLowerCase(), ad = $('#pfAd').value.trim(), soyad = $('#pfSoyad').value.trim();
  if (!ad || !soyad) return msg($('#pfMsg'), 'Adını ve soyadını yaz.');
  if (!UN_RE.test(un)) return msg($('#pfMsg'), 'Kullanıcı adı 3–20 karakter olmalı: küçük harf, rakam, nokta, alt çizgi.');
  const bl = [];
  for (const l of links) {
    if (!l.ad.trim() && !l.url.trim()) continue;
    const u = okUrl(l.url.trim().match(/^https?:\/\//) ? l.url.trim() : 'https://' + l.url.trim());
    if (!u) return msg($('#pfMsg'), `Bağlantı geçersiz: ${l.url}`);
    bl.push({ ad: (l.ad.trim() || new URL(u).hostname).slice(0, 30), url: u.slice(0, 200) });
  }
  const btn = $('#pfSave'); btn.disabled = true; btn.classList.add('loading');
  try {
    const old = prof && prof.kullaniciAdi;
    if (un !== old) { const d = await S.getDoc(S.doc(F.db, 'kullaniciAdlari', un)); if (d.exists() && d.data().uid !== user.uid) throw Object.assign(new Error(), { mine: `@${un} alınmış, başka bir kullanıcı adı dene.` }); }
    const data = { kullaniciAdi: un, ad: ad.slice(0, 40), soyad: soyad.slice(0, 40), bio: $('#pfBio').value.trim().slice(0, 300), foto, baglantilar: bl, herkeseAcik: $('#pfAcik').checked, guncellendi: S.serverTimestamp() };
    const b = S.writeBatch(F.db), pref = S.doc(F.db, 'profiller', user.uid);
    if (prof) b.set(pref, { ...data, kod: prof.kod, olusturuldu: prof.olusturuldu });
    else b.set(pref, { ...data, kod: genKod(), olusturuldu: S.serverTimestamp() });
    if (un !== old) { b.set(S.doc(F.db, 'kullaniciAdlari', un), { uid: user.uid }); if (old) b.delete(S.doc(F.db, 'kullaniciAdlari', old)); }
    await b.commit();
    const d = await S.getDoc(pref); fill(d.data());
    msg($('#pfMsg'), 'Profilin kaydedildi.', true);
    const geri = new URLSearchParams(location.search).get('geri');
    if (geri && /^[a-z-]+(\?[\w=&%.-]*)?(#[\w-]*)?$/i.test(geri)) { $('#pcBack').hidden = false; $('#pcBack').innerHTML = `Profilin hazır. <a href="${esc(geri)}" style="text-decoration:underline;font-weight:700">Kaldığın sayfaya dön →</a>`; }
  } catch (err) { msg($('#pfMsg'), err.mine || authError(err)); }
  btn.disabled = false; btn.classList.remove('loading');
});

let delArmed = null;
$('#pfDel').addEventListener('click', async () => {
  const b = $('#pfDel');
  if (!delArmed) { b.classList.add('armed'); b.textContent = 'Emin misin? Tekrar bas'; delArmed = setTimeout(() => { delArmed = null; b.classList.remove('armed'); b.textContent = 'Profilimi sil'; }, 4000); return; }
  clearTimeout(delArmed); delArmed = null;
  try {
    const S = F.F, bt = S.writeBatch(F.db);
    bt.delete(S.doc(F.db, 'profiller', user.uid)); bt.delete(S.doc(F.db, 'kullaniciAdlari', prof.kullaniciAdi));
    await bt.commit(); fill(null); msg($('#pfMsg'), 'Profilin silindi.', true);
  } catch (err) { msg($('#pfMsg'), authError(err)); }
  b.classList.remove('armed'); b.textContent = 'Profilimi sil';
});
$('#pcCopy').addEventListener('click', async e => { try { await navigator.clipboard.writeText(profileUrl(prof.kod)); e.target.textContent = 'Kopyalandı ✓'; } catch (err) {} });

startAuth(async (u, Fb) => {
  F = Fb; user = u;
  $('#pfWrap').hidden = !u;
  if (!u) return;
  import('./mfa.js?v=202612111411').then(m => m.mountMfa(F, u, $('#mfaCard'))).catch(() => {});
  try { const d = await F.F.getDoc(F.F.doc(F.db, 'profiller', u.uid)); fill(d.exists() ? d.data() : null);
    const geri = new URLSearchParams(location.search).get('geri');
    if (d.exists() && geri && /^[a-z-]+(\?[\w=&%.-]*)?(#[\w-]*)?$/i.test(geri)) { $('#pcBack').hidden = false; $('#pcBack').innerHTML = `Giriş yaptın. <a href="${esc(geri)}" style="text-decoration:underline;font-weight:700">Kaldığın sayfaya dön →</a>`; } }
  catch (e) { fill(null); }
  if (!prof && u.displayName) { const p = u.displayName.trim().split(/\s+/); $('#pfSoyad').value = p.length > 1 ? p.pop() : ''; $('#pfAd').value = p.join(' '); preview(); }
});
