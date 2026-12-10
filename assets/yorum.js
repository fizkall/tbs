/* TBS — Gönderi yorumları (haber + blog)
   yorumlar/{id}  → { hedef:'haber'|'blog', hedefId, uid, kullaniciAdi, adSoyad, metin, durum, olusturuldu }
   yorumSayac/{uid} → { son } — kurallar 30 sn'de en fazla 1 yorum izin verir (spam koruması)
   Yorum yazmak için giriş + profil gerekir; ad ve kullanıcı adı kurallarca profille eşleştirilir. */
import { fb, ready, authError } from './fb.js?v=202612102115';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const ago = ts => {
  const d = ts && ts.toDate ? ts.toDate() : null; if (!d) return 'şimdi';
  const s = (Date.now() - d) / 1000;
  if (s < 60) return 'şimdi'; if (s < 3600) return Math.floor(s / 60) + ' dk önce'; if (s < 86400) return Math.floor(s / 3600) + ' sa önce';
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
};
const photos = new Map();

export async function mountComments(box, hedef, hedefId) {
  if (!box || !ready()) return;
  const F = await fb(), S = F.F;
  let user = null, profil = null, list = [], unsub = null;
  box.innerHTML = '<h3 class="cm-h">Yorumlar</h3><div class="cm-form"></div><div class="cm-list"><p class="cm-empty">Yorumlar yükleniyor…</p></div>';
  const formBox = box.querySelector('.cm-form'), listBox = box.querySelector('.cm-list');
  const back = encodeURIComponent(location.pathname.split('/').pop() + location.search + location.hash);

  async function photo(uid) {
    if (photos.has(uid)) return photos.get(uid);
    const p = S.getDoc(S.doc(F.db, 'profiller', uid)).then(d => d.exists() ? safeImg(d.data().foto) : '').catch(() => '');
    photos.set(uid, p); return p;
  }
  function drawForm() {
    if (!user) { formBox.innerHTML = `<p class="cm-note">Yorum yazmak için <a href="hesap?geri=${back}">giriş yap</a>.</p>`; return; }
    if (!profil) { formBox.innerHTML = `<p class="cm-note">Yorum yazmak için önce <a href="hesap?geri=${back}">profilini oluştur</a>.</p>`; return; }
    formBox.innerHTML = `<form class="cm-new" novalidate><textarea maxlength="1000" rows="3" placeholder="@${esc(profil.kullaniciAdi)} olarak yorum yaz…" aria-label="Yorumun"></textarea>
      <div class="cm-row"><span class="cm-n">0 / 1000</span><button type="submit" class="btn-slant navy">Gönder</button></div><p class="auth-msg" role="alert"></p></form>`;
    const f = formBox.querySelector('form'), ta = f.querySelector('textarea'), m = f.querySelector('.auth-msg');
    ta.addEventListener('input', () => { f.querySelector('.cm-n').textContent = `${ta.value.length} / 1000`; });
    f.addEventListener('submit', async e => {
      e.preventDefault(); m.textContent = '';
      const metin = ta.value.trim();
      if (metin.length < 2) { m.textContent = 'Yorum çok kısa.'; m.className = 'auth-msg bad'; return; }
      const btn = f.querySelector('button'); btn.disabled = true;
      try {
        const b = S.writeBatch(F.db);
        b.set(S.doc(S.collection(F.db, 'yorumlar')), { hedef, hedefId, uid: user.uid, kullaniciAdi: profil.kullaniciAdi, adSoyad: `${profil.ad} ${profil.soyad}`, metin, durum: 'yayinda', olusturuldu: S.serverTimestamp() });
        b.set(S.doc(F.db, 'yorumSayac', user.uid), { son: S.serverTimestamp() });
        await b.commit();
        ta.value = ''; f.querySelector('.cm-n').textContent = '0 / 1000';
      } catch (err) {
        m.textContent = err.code === 'permission-denied' ? 'Yorum gönderilemedi. Çok sık yorum yazıyorsan 30 saniye bekleyip tekrar dene.' : authError(err);
        m.className = 'auth-msg bad';
      }
      btn.disabled = false;
    });
  }
  async function drawList() {
    if (!list.length) { listBox.innerHTML = '<p class="cm-empty">Henüz yorum yok. İlk yorumu sen yaz.</p>'; return; }
    listBox.innerHTML = list.map(c => `<div class="cm" data-id="${esc(c.id)}"><div class="cm-av" data-uid="${esc(c.uid)}">${esc((c.adSoyad || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toLocaleUpperCase('tr'))}</div>
      <div class="cm-b"><div class="cm-top"><b>${esc(c.adSoyad)}</b> <a href="profil?u=${encodeURIComponent(c.kullaniciAdi)}">@${esc(c.kullaniciAdi)}</a> · <time>${esc(ago(c.olusturuldu))}</time>
      ${user && c.uid === user.uid ? '<button type="button" class="cm-del">Sil</button>' : ''}</div><p>${esc(c.metin)}</p></div></div>`).join('');
    listBox.querySelectorAll('.cm-av').forEach(async el => { const p = await photo(el.dataset.uid); if (p) el.innerHTML = `<img src="${p}" alt="">`; });
  }
  listBox.addEventListener('click', async e => {
    const b = e.target.closest('.cm-del'); if (!b) return;
    if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Emin misin?'; return; }
    try { await S.deleteDoc(S.doc(F.db, 'yorumlar', b.closest('.cm').dataset.id)); } catch (err) { b.textContent = 'Silinemedi'; }
  });
  unsub = S.onSnapshot(S.query(S.collection(F.db, 'yorumlar'), S.where('hedef', '==', hedef), S.where('hedefId', '==', hedefId), S.where('durum', '==', 'yayinda')),
    snap => { list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.olusturuldu?.toMillis?.() || Date.now()) - (b.olusturuldu?.toMillis?.() || Date.now())); drawList(); },
    () => { listBox.innerHTML = '<p class="cm-empty">Yorumlar yüklenemedi.</p>'; });
  F.A.onAuthStateChanged(F.auth, async u => {
    user = u && (u.emailVerified || !u.providerData.some(p => p.providerId === 'password')) ? u : null; profil = null;
    if (user) { try { const d = await S.getDoc(S.doc(F.db, 'profiller', user.uid)); profil = d.exists() ? d.data() : null; } catch (e) {} }
    drawForm(); drawList();
  });
  const obs = new MutationObserver(() => { if (!box.isConnected) { unsub && unsub(); obs.disconnect(); } });
  obs.observe(document.body, { childList: true, subtree: true });
}
