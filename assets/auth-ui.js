/* Ortak giriş kartı (Google + e-posta/şifre + doğrulama) — secim, hesap sayfaları */
import { fb, ready, authError, googleLogin } from './fb.js?v=202612062158';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const msg = (el, text, ok) => { if (!el) return; el.textContent = text || ''; el.className = 'auth-msg' + (text ? (ok ? ' ok' : ' bad') : ''); };
export const isVerified = u => !!u && (u.emailVerified || !u.providerData.some(p => p.providerId === 'password'));

/* onUser(user|null, F) — user yalnızca doğrulanmış hesapsa verilir */
export async function startAuth(onUser) {
  const ui = { gate: $('#gate'), verify: $('#verify'), userBar: $('#userBar'), loading: $('#authLoading') };
  const show = w => { ['gate', 'verify', 'loading'].forEach(k => { if (ui[k]) ui[k].hidden = k !== w; }); };
  if (!ready()) { show(null); return null; }
  show('loading');
  let F;
  try { F = await Promise.race([fb(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 15000))]); }
  catch (e) { show('gate'); msg($('#gMsg'), 'Giriş sistemi yüklenemedi. İnternet bağlantını ya da reklam engelleyicini kontrol edip sayfayı yenile.'); return null; }
  let user = null;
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
    const u = F.auth.currentUser;
    if (isVerified(u)) { await u.getIdToken(true); handle(u); }
    else msg($('#vMsg'), 'E-postan henüz doğrulanmamış görünüyor. Bağlantıya tıkladıktan sonra tekrar dene.');
  });
  $$('.js-logout').forEach(b => b.addEventListener('click', () => F.A.signOut(F.auth)));
  function handle(u) {
    user = u;
    ui.userBar.hidden = !u;
    if (u) $('#userEmail').textContent = u.email || '';
    if (!u) { show('gate'); onUser(null, F); return; }
    if (!isVerified(u)) { $('#vEmail').textContent = u.email; show('verify'); onUser(null, F); return; }
    show(null); onUser(u, F);
  }
  F.A.getRedirectResult(F.auth).catch(e => msg($('#gMsg'), authError(e)));
  let first = true;
  setTimeout(() => { if (first) show('gate'); }, 6000);
  F.A.onAuthStateChanged(F.auth, u => { first = false; handle(u); });
  return F;
}
