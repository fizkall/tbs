/* TBS — İki adımlı doğrulama (TOTP: Google Authenticator, Microsoft Authenticator, 2FAS vb.)
   Giriş: solveMfa(F, hata) → kod sorar, girişi tamamlar
   Hesap: mountMfa(F, user, kutu) → aç / kapat arayüzü */
import { authError } from './fb.js?v=202612062226';
import { qrDataUrl } from './qr.js?v=202612062226';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- kod penceresi ---------- */
function askCode(title, text) {
  return new Promise(resolve => {
    const d = document.createElement('div');
    d.className = 'mfa-dlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<form class="mfa-box" novalidate><span class="eyebrow">Güvenlik</span><h3>${esc(title)}</h3><p>${esc(text)}</p>
      <input class="mfa-in" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="000000" aria-label="6 haneli kod">
      <p class="auth-msg mfa-msg" role="alert"></p>
      <div class="mfa-row"><button type="submit" class="btn-slant">Doğrula</button><button type="button" class="link mfa-no">Vazgeç</button></div></form>`;
    document.body.appendChild(d);
    const inp = d.querySelector('.mfa-in'), m = d.querySelector('.mfa-msg');
    setTimeout(() => inp.focus(), 30);
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); });
    const done = v => { d.remove(); resolve(v); };
    d.querySelector('.mfa-no').onclick = () => done(null);
    d.querySelector('form').onsubmit = e => {
      e.preventDefault();
      if (!/^\d{6}$/.test(inp.value)) { m.textContent = '6 haneli kodu yaz.'; m.className = 'auth-msg mfa-msg bad'; return; }
      d.remove(); resolve(inp.value);
    };
  });
}

/* ---------- girişte ikinci adım ---------- */
export async function solveMfa(F, err) {
  const A = F.A, resolver = A.getMultiFactorResolver(F.auth, err);
  const hint = resolver.hints.find(h => h.factorId === A.TotpMultiFactorGenerator.FACTOR_ID) || resolver.hints[0];
  let note = 'Doğrulama uygulamandaki (Google Authenticator vb.) 6 haneli kodu yaz.';
  for (let i = 0; i < 5; i++) {
    const code = await askCode('İki adımlı doğrulama', note);
    if (!code) throw Object.assign(new Error('mfa'), { code: 'auth/mfa-cancelled' });
    try { return await resolver.resolveSignIn(A.TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code)); }
    catch (e) { if (e.code !== 'auth/invalid-verification-code') throw e; note = 'Kod hatalı ya da süresi geçti. Uygulamadaki güncel kodu yaz.'; }
  }
  throw Object.assign(new Error('mfa'), { code: 'auth/too-many-requests' });
}

/* ---------- hesap sayfasında aç/kapat ---------- */
export function mountMfa(F, user, box) {
  const A = F.A;
  const factors = () => A.multiFactor(user).enrolledFactors;
  const err = e => (e && (e.code === 'auth/operation-not-allowed' || e.code === 'auth/admin-restricted-operation'))
    ? 'İki adımlı doğrulama henüz sitenin Firebase ayarlarında açılmamış. Yöneticiye haber ver.' : authError(e);
  function view() {
    const on = factors().length > 0;
    box.innerHTML = `<h2>İki adımlı doğrulama</h2>
      <p class="mfa-state ${on ? 'on' : ''}">${on ? '✓ Açık — girişte şifrenden sonra doğrulama uygulamandaki kod da istenir.' : 'Kapalı. Açarsan hesabına girmek için telefonundaki doğrulama uygulamasından bir kod da gerekir; şifren ele geçse bile hesabın korunur.'}</p>
      ${on ? `<button type="button" class="btn-line" id="mfaOff">2FA'yı kapat</button>` : `<button type="button" class="btn-slant navy" id="mfaOn" style="margin-left:12px">2FA'yı aç</button>`}
      <p class="auth-msg" id="mfaMsg" role="alert"></p><div id="mfaSetup"></div>`;
    const msg = (t, ok) => { const m = box.querySelector('#mfaMsg'); m.textContent = t || ''; m.className = 'auth-msg' + (t ? (ok ? ' ok' : ' bad') : ''); };
    const onB = box.querySelector('#mfaOn'), offB = box.querySelector('#mfaOff');
    if (onB) onB.onclick = async () => {
      onB.disabled = true; msg('');
      try {
        const session = await A.multiFactor(user).getSession();
        const secret = await A.TotpMultiFactorGenerator.generateSecret(session);
        const url = secret.generateQrCodeUrl(user.email || 'TBS üyesi', 'Türk Bilim Sevdalıları');
        const qr = await qrDataUrl(url, 5);
        const st = box.querySelector('#mfaSetup');
        st.innerHTML = `<ol class="mfa-steps">
          <li>Telefonuna <b>Google Authenticator</b>, <b>Microsoft Authenticator</b> ya da <b>2FAS</b> gibi bir doğrulama uygulaması kur.</li>
          <li>Uygulamada “karekod tara”yı seçip bu karekodu okut:<div class="mfa-qr"><img src="${qr}" alt="2FA karekodu"></div>
            Tarayamıyorsan bu anahtarı elle gir: <code class="mfa-key">${esc(secret.secretKey)}</code></li>
          <li>Uygulamanın gösterdiği 6 haneli kodu yaz:<div class="mfa-row"><input class="mfa-in" id="mfaCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="6 haneli kod"><button type="button" class="btn-slant" id="mfaVerify">Onayla ve aç</button></div></li></ol>`;
        const inp = st.querySelector('#mfaCode');
        inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); });
        st.querySelector('#mfaVerify').onclick = async () => {
          if (!/^\d{6}$/.test(inp.value)) return msg('6 haneli kodu yaz.');
          try { await A.multiFactor(user).enroll(A.TotpMultiFactorGenerator.assertionForEnrollment(secret, inp.value), 'Doğrulama uygulaması'); view(); box.querySelector('#mfaMsg').textContent = 'İki adımlı doğrulama açıldı.'; box.querySelector('#mfaMsg').className = 'auth-msg ok'; }
          catch (e) { msg(err(e)); }
        };
        inp.focus();
      } catch (e) { msg(err(e)); }
      onB.disabled = false;
    };
    if (offB) offB.onclick = async () => {
      if (!offB.classList.contains('armed')) { offB.classList.add('armed'); offB.textContent = 'Emin misin? Tekrar bas'; setTimeout(() => { if (offB.isConnected) { offB.classList.remove('armed'); offB.textContent = "2FA'yı kapat"; } }, 4000); return; }
      try { await A.multiFactor(user).unenroll(factors()[0]); view(); } catch (e) { msg(err(e)); }
    };
  }
  view();
}
