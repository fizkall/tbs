/* TBS — Seçim sayfası: gizli oy (kimin kime oy verdiği tutulmaz)
   secimler/{id}                → seçim (adaylar, seçmen tipi, durum)
   secimler/{id}/katilim/{uid}  → bu hesap oy kullandı mı (içinde aday YOK)
   secimler/{id}/sayim/toplam   → { toplam, oylar: { a0: n, a1: n, … } }
   Oy = tek batch: katilim oluştur + sayımda bir adayı 1 artır (kurallar ikisini birlikte zorunlu kılar) */
import { fb, ready, authError, googleLogin } from './fb.js?v=202612062136';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(s) ? s : '';
const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toLocaleUpperCase('tr')).join('');
const fmtDT = ts => ts && ts.toDate ? ts.toDate().toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
const msg = (el, text, ok) => { el.textContent = text || ''; el.className = 'auth-msg' + (text ? (ok ? ' ok' : ' bad') : ''); };

const ui = { gate: $('#gate'), verify: $('#verify'), userBar: $('#userBar'), loading: $('#authLoading') };
const showAuth = which => {
  ['gate', 'verify', 'loading'].forEach(k => { if (ui[k]) ui[k].hidden = k !== which; });
  ui.userBar.hidden = !(user && which !== 'gate');
};

let F = null, user = null, elections = [], state = {}; // state[id] = { secim, voted, eligible, sel, sayim }
const unsubs = {};

/* ---------------- giriş ---------------- */
$$('.auth-tabs button').forEach(b => b.addEventListener('click', () => {
  $$('.auth-tabs button').forEach(x => x.setAttribute('aria-selected', String(x === b)));
  const reg = b.dataset.tab === 'kayit';
  $('#gEmailForm').dataset.mode = reg ? 'kayit' : 'giris';
  $('#gPass2Wrap').hidden = !reg; $('#gForgot').hidden = reg;
  $('#gSubmit .lbl').textContent = reg ? 'Hesap Oluştur' : 'Giriş Yap';
  msg($('#gMsg'), '');
}));
$('#gGoogle').addEventListener('click', async () => { msg($('#gMsg'), ''); try { await googleLogin(F); } catch (e) { msg($('#gMsg'), authError(e)); } });
$('#gEmailForm').addEventListener('submit', async e => {
  e.preventDefault();
  const mail = $('#gMail').value.trim(), pw = $('#gPass').value, reg = e.currentTarget.dataset.mode === 'kayit';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) return msg($('#gMsg'), 'Geçerli bir e-posta adresi gir.');
  if (pw.length < 6) return msg($('#gMsg'), 'Şifre en az 6 karakter olmalı.');
  if (reg && pw !== $('#gPass2').value) return msg($('#gMsg'), 'Şifreler eşleşmiyor.');
  const btn = $('#gSubmit'); btn.disabled = true; btn.classList.add('loading');
  try {
    if (reg) { const c = await F.A.createUserWithEmailAndPassword(F.auth, mail, pw); await F.A.sendEmailVerification(c.user, { url: location.href }); }
    else await F.A.signInWithEmailAndPassword(F.auth, mail, pw);
  } catch (err) { msg($('#gMsg'), authError(err)); }
  btn.disabled = false; btn.classList.remove('loading');
});
$('#gForgot').addEventListener('click', async () => {
  const mail = $('#gMail').value.trim();
  if (!mail) return msg($('#gMsg'), 'Önce e-posta adresini yaz, sonra “Şifremi unuttum”a bas.');
  try { await F.A.sendPasswordResetEmail(F.auth, mail); msg($('#gMsg'), 'Şifre sıfırlama bağlantısı e-postana gönderildi.', true); } catch (e) { msg($('#gMsg'), authError(e)); }
});
$('#vResend').addEventListener('click', async () => {
  try { await F.A.sendEmailVerification(user, { url: location.href }); msg($('#vMsg'), 'Doğrulama e-postası tekrar gönderildi.', true); } catch (e) { msg($('#vMsg'), authError(e)); }
});
$('#vCheck').addEventListener('click', async () => {
  try { await user.reload(); } catch (e) {}
  if (F.auth.currentUser && F.auth.currentUser.emailVerified) { await F.auth.currentUser.getIdToken(true); onUser(F.auth.currentUser); }
  else msg($('#vMsg'), 'E-postan henüz doğrulanmamış görünüyor. Bağlantıya tıkladıktan sonra tekrar dene.');
});
$$('.js-logout').forEach(b => b.addEventListener('click', () => F && F.A.signOut(F.auth)));

const verified = () => user && (user.emailVerified || !user.providerData.some(p => p.providerId === 'password'));

async function onUser(u) {
  user = u;
  if (!u) { showAuth('gate'); Object.values(state).forEach(s => { s.voted = false; s.eligible = null; }); render(); return; }
  $('#userEmail').textContent = u.email || '';
  if (!verified()) { $('#vEmail').textContent = u.email; showAuth('verify'); render(); return; }
  ui.gate.hidden = ui.verify.hidden = ui.loading.hidden = true; ui.userBar.hidden = false;
  await Promise.all(elections.map(e => checkVoter(e.id)));
  render();
}

/* ---------------- oy hakkı ve katılım ---------------- */
async function checkVoter(id) {
  const st = state[id]; if (!st || !user || !verified()) return;
  const S = F.F;
  try { st.voted = (await S.getDoc(S.doc(F.db, 'secimler', id, 'katilim', user.uid))).exists(); } catch (e) { st.voted = false; }
  const tip = st.secim.secmen;
  try {
    if (tip === 'herkes') st.eligible = true;
    else if (tip === 'uye') { const b = await S.getDoc(S.doc(F.db, 'basvurular', user.uid)); st.eligible = b.exists() && b.data().durum === 'kabul'; }
    else st.eligible = (await S.getDoc(S.doc(F.db, 'secimler', id, 'secmenler', (user.email || '').toLowerCase()))).exists();
  } catch (e) { st.eligible = false; }
}

/* ---------------- görünüm ---------------- */
const isOpen = s => s.durum === 'acik' && !(s.bitis && s.bitis.toDate && s.bitis.toDate() <= new Date());
function cardHtml(id, a, st, canVote) {
  const img = safeImg(a.foto);
  return `<button type="button" class="cand" data-el="${esc(id)}" data-c="${esc(a.id)}" aria-pressed="${st.sel === a.id}" ${canVote ? '' : 'disabled'}>
    <div class="c-ph">${img ? `<img src="${img}" alt="">` : `<span>${esc(initials(a.ad))}</span>`}</div>
    <div class="c-b"><b>${esc(a.ad)}</b>${a.aciklama ? `<small>${esc(a.aciklama)}</small>` : ''}</div></button>`;
}
function resultsHtml(s, sayim) {
  if (!sayim) return '';
  const tot = sayim.toplam || 0, oy = sayim.oylar || {};
  const rows = s.adaylar.map(a => ({ a, n: oy[a.id] || 0 })).sort((x, y) => y.n - x.n);
  const max = rows.length ? rows[0].n : 0;
  return `<div class="res"><h3>Sonuçlar · ${tot} oy</h3>${rows.map(r => `<div class="res-row${r.n === max && max > 0 ? ' win' : ''}"><b>${esc(r.a.ad)}</b><div class="bar"><i style="width:${tot ? (r.n / tot * 100).toFixed(1) : 0}%"></i></div><em>${r.n} · %${tot ? Math.round(r.n / tot * 100) : 0}</em></div>`).join('')}</div>`;
}
function render() {
  const box = $('#elList');
  if (!elections.length) { box.innerHTML = '<div class="el-empty">Şu an açık bir seçim yok. Seçim başladığında burada görünecek.</div>'; return; }
  box.innerHTML = elections.map(e => {
    const s = e, st = state[e.id], open = isOpen(s);
    const logged = user && verified();
    const canVote = open && logged && st.eligible && !st.voted;
    let foot = '';
    if (!open) foot = `<div class="el-msg">Oylama ${s.durum === 'kapali' ? 'sona erdi' : 'süresi doldu'}.${s.sonucAcik ? '' : ' Sonuçlar açıklandığında burada görünecek.'}</div>`;
    else if (!user) foot = `<div class="el-msg">Oy kullanmak için yukarıdan giriş yap.</div>`;
    else if (!logged) foot = `<div class="el-msg">Oy kullanmak için önce e-postanı doğrula.</div>`;
    else if (st.voted) foot = `<div class="el-msg ok">✓ Bu seçimde oyunu kullandın. Teşekkürler!</div>`;
    else if (st.eligible === false) foot = `<div class="el-msg no">Bu hesabın (${esc(user.email)}) bu seçimde oy hakkı görünmüyor. ${s.secmen === 'uye' ? 'Oy kullanabilmek için üyelik başvurunun kabul edilmiş olması gerekiyor.' : 'TBS\'ye kayıtlı e-posta adresinle giriş yaptığından emin ol.'} Bir hata olduğunu düşünüyorsan <a href="mailto:turkbisder@gmail.com">turkbisder@gmail.com</a> adresine yaz.</div>`;
    else if (canVote) {
      const a = s.adaylar.find(x => x.id === st.sel);
      foot = `<div class="vote-bar"><button type="button" class="btn-slant js-vote" data-el="${esc(e.id)}" ${a ? '' : 'disabled'}>Oyumu kullan</button><span class="note">${a ? `Seçimin: <b>${esc(a.ad)}</b>` : 'Bir aday seç.'} Oy verdikten sonra değiştirilemez.</span></div>`;
    }
    return `<article class="el" id="el-${esc(e.id)}">
      <div class="el-head"><span class="eyebrow">Seçim</span><span class="el-badge ${open ? 'acik' : 'kapali'}">${open ? 'Oylama açık' : 'Oylama kapandı'}</span></div>
      <h2>${esc(s.baslik)}<span class="dot">.</span></h2>
      ${s.aciklama ? `<p class="desc">${esc(s.aciklama)}</p>` : ''}
      <p class="meta">${s.adaylar.length} aday${open && s.bitis ? ` · Son oy: ${esc(fmtDT(s.bitis))}` : ''}</p>
      <div class="cands">${s.adaylar.map(a => cardHtml(e.id, a, st, canVote)).join('')}</div>
      ${foot}
      ${s.sonucAcik ? resultsHtml(s, st.sayim) : ''}
    </article>`;
  }).join('');
}

$('#elList').addEventListener('click', e => {
  const c = e.target.closest('.cand'); if (c && !c.disabled) { state[c.dataset.el].sel = c.dataset.c; render(); return; }
  const v = e.target.closest('.js-vote'); if (v) openConfirm(v.dataset.el);
});

/* ---------------- oy verme ---------------- */
let pending = null;
function openConfirm(id) {
  const st = state[id], a = st.secim.adaylar.find(x => x.id === st.sel); if (!a) return;
  pending = { id, aday: a.id };
  $('#vmText').innerHTML = `<b>${esc(st.secim.baslik)}</b> seçiminde oyunu <b>${esc(a.ad)}</b> adayına vereceksin. Oy gizlidir ve gönderdikten sonra değiştirilemez.`;
  msg($('#vmMsg'), ''); $('#voteModal').hidden = false; $('#vmOk').focus();
}
$('#vmNo').addEventListener('click', () => { $('#voteModal').hidden = true; pending = null; });
$('#voteModal').addEventListener('click', e => { if (e.target.id === 'voteModal') $('#vmNo').click(); });
$('#vmOk').addEventListener('click', async () => {
  if (!pending) return;
  const { id, aday } = pending, S = F.F, btn = $('#vmOk');
  btn.disabled = true; btn.classList.add('loading');
  try {
    const b = S.writeBatch(F.db);
    b.set(S.doc(F.db, 'secimler', id, 'katilim', user.uid), { oy: true });
    b.update(S.doc(F.db, 'secimler', id, 'sayim', 'toplam'), { toplam: S.increment(1), ['oylar.' + aday]: S.increment(1) });
    await b.commit();
    state[id].voted = true; state[id].sel = null;
    $('#voteModal').hidden = true; pending = null; render();
    $('#el-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (err) {
    console.error(err);
    await checkVoter(id);
    if (state[id].voted) { $('#voteModal').hidden = true; pending = null; render(); }
    else msg($('#vmMsg'), err.code === 'permission-denied' ? 'Oy kaydedilemedi: oylama kapanmış ya da bu hesabın oy hakkı yok olabilir.' : authError(err));
  }
  btn.disabled = false; btn.classList.remove('loading');
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#voteModal').hidden) $('#vmNo').click(); });

/* ---------------- başlat ---------------- */
async function boot() {
  if (!ready()) { $('#elList').innerHTML = '<div class="el-empty">Seçim sistemi şu an kullanılamıyor.</div>'; return; }
  showAuth('loading');
  try { F = await Promise.race([fb(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 15000))]); }
  catch (e) { $('#elList').innerHTML = '<div class="el-empty">Seçim sistemi yüklenemedi. İnternet bağlantını ya da reklam engelleyicini kontrol edip sayfayı yenile.</div>'; showAuth('gate'); return; }
  const S = F.F;
  F.A.getRedirectResult(F.auth).catch(e => msg($('#gMsg'), authError(e)));
  S.onSnapshot(S.query(S.collection(F.db, 'secimler'), S.where('durum', 'in', ['acik', 'kapali'])), async snap => {
    elections = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (isOpen(b) - isOpen(a)) || ((b.olusturuldu?.toMillis?.() || 0) - (a.olusturuldu?.toMillis?.() || 0)));
    for (const e of elections) {
      const prev = state[e.id];
      state[e.id] = { voted: false, eligible: null, sel: null, sayim: null, ...(prev || {}), secim: e };
      if (e.sonucAcik && !unsubs[e.id]) unsubs[e.id] = S.onSnapshot(S.doc(F.db, 'secimler', e.id, 'sayim', 'toplam'), d => { state[e.id].sayim = d.exists() ? d.data() : null; render(); }, () => {});
      if (!e.sonucAcik && unsubs[e.id]) { unsubs[e.id](); delete unsubs[e.id]; state[e.id].sayim = null; }
      if (!prev && user && verified()) await checkVoter(e.id);
    }
    render();
  }, err => { console.error(err); $('#elList').innerHTML = `<div class="el-empty">Seçimler yüklenemedi: ${esc(authError(err))}</div>`; });
  let first = true;
  setTimeout(() => { if (first) showAuth('gate'); }, 6000);
  F.A.onAuthStateChanged(F.auth, u => { first = false; onUser(u); });
}
boot();
