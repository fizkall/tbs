/* TBS — Firebase yükleyici (modüler SDK, CDN) */
const V = '10.12.2';
const BASE = `https://www.gstatic.com/firebasejs/${V}`;
let cache = null;

export const ready = () => !!window.TBS_FIREBASE;

/* Yönetici kontrolü: e-posta listesi istemci kodunda TUTULMAZ (F12'de görünmesin).
   Yalnızca yöneticilerin okuyabildiği koleksiyona küçük bir okuma denemesi yapılır; asıl yetkiyi firestore.rules verir. */
const adminCache = new Map();
export async function checkAdmin(F, u) {
  if (!u || !u.email) return false;
  const pw = u.providerData.some(p => p.providerId === 'password');
  if (pw && !u.emailVerified) return false;
  if (adminCache.has(u.uid)) return adminCache.get(u.uid);
  let ok = false;
  try { await F.F.getDocs(F.F.query(F.F.collection(F.db, 'yoneticiler'), F.F.limit(1))); ok = true; } catch (e) { ok = false; }
  adminCache.set(u.uid, ok);
  return ok;
}

export async function fb() {
  if (!window.TBS_FIREBASE) return null;
  if (cache) return cache;
  const [appM, authM, fsM] = await Promise.all([
    import(`${BASE}/firebase-app.js`),
    import(`${BASE}/firebase-auth.js`),
    import(`${BASE}/firebase-firestore.js`)
  ]);
  const app = appM.initializeApp(window.TBS_FIREBASE);
  /* App Check (isteğe bağlı): firebase-config.js içinde TBS_APPCHECK_KEY (reCAPTCHA v3 site anahtarı) tanımlıysa,
     Firestore'a yalnızca bu siteden gelen istekler kabul edilir (Console → App Check → Enforce). */
  if (window.TBS_APPCHECK_KEY) {
    try {
      const ac = await import(`${BASE}/firebase-app-check.js`);
      ac.initializeAppCheck(app, { provider: new ac.ReCaptchaV3Provider(window.TBS_APPCHECK_KEY), isTokenAutoRefreshEnabled: true });
    } catch (e) { /* App Check yüklenemezse site çalışmaya devam eder */ }
  }
  const auth = authM.getAuth(app);
  try { auth.languageCode = 'tr'; } catch (e) {}
  const db = fsM.getFirestore(app);
  cache = { app, auth, db, A: authM, F: fsM };
  return cache;
}

/* Türkçe hata mesajları */
export function authError(e) {
  const c = (e && e.code) || '';
  const m = {
    'auth/invalid-email': 'E-posta adresi geçersiz.',
    'auth/missing-password': 'Şifreni yaz.',
    'auth/weak-password': 'Şifre en az 6 karakter olmalı.',
    'auth/email-already-in-use': 'Bu e-postayla zaten bir hesap var. “Giriş yap” sekmesini kullan.',
    'auth/invalid-credential': 'E-posta ya da şifre hatalı.',
    'auth/wrong-password': 'E-posta ya da şifre hatalı.',
    'auth/user-not-found': 'Bu e-postayla kayıtlı hesap yok. “Kayıt ol” sekmesini kullan.',
    'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.',
    'auth/popup-closed-by-user': 'Giriş penceresi kapatıldı.',
    'auth/cancelled-popup-request': 'Giriş penceresi kapatıldı.',
    'auth/popup-blocked': 'Tarayıcı giriş penceresini engelledi. Tekrar dene.',
    'auth/network-request-failed': 'İnternet bağlantısı yok gibi görünüyor.',
    'auth/unauthorized-domain': 'Bu alan adı Firebase’de yetkili değil (Authentication → Settings → Authorized domains).',
    'auth/account-exists-with-different-credential': 'Bu e-posta başka bir giriş yöntemiyle kayıtlı. O yöntemle giriş yap.',
    'permission-denied': 'Bu işlem için yetkin yok.',
    'auth/operation-not-allowed': 'Bu giriş yöntemi Firebase’de kapalı (Authentication → Sign-in method).',
    'auth/configuration-not-found': 'Firebase Authentication henüz etkinleştirilmemiş (Authentication → Get started).',
    'auth/invalid-verification-code': 'Doğrulama kodu hatalı. Uygulamadaki güncel 6 haneli kodu yaz.',
    'auth/requires-recent-login': 'Güvenlik için çıkış yapıp tekrar giriş yap, sonra yeniden dene.',
    'auth/unverified-email': 'Önce e-posta adresini doğrulaman gerekiyor.',
    'auth/admin-restricted-operation': 'İki adımlı doğrulama henüz Firebase’de açılmamış.',
    'auth/mfa-cancelled': 'Doğrulama iptal edildi.',
    'auth/internal-error': 'Firebase giriş hatası. Sayfayı yenileyip tekrar dene.'
  };
  return m[c] || ('Bir hata oluştu' + (c ? ` (${c})` : '') + '. Tekrar dene.');
}

/* İki adımlı doğrulama (TOTP): hesapta 2FA açıksa girişte kod istenir */
export async function mfaGuard(F, promise) {
  try { return await promise; }
  catch (e) {
    if (e && e.code === 'auth/multi-factor-auth-required') { const m = await import('./mfa.js?v=202612110023'); return m.solveMfa(F, e); }
    throw e;
  }
}
export const emailLogin = (F, mail, pw) => mfaGuard(F, F.A.signInWithEmailAndPassword(F.auth, mail, pw));
export const redirectResult = F => mfaGuard(F, F.A.getRedirectResult(F.auth));

export async function googleLogin(F) {
  const { auth, A } = F;
  const p = new A.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try { return await mfaGuard(F, A.signInWithPopup(auth, p)); }
  catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') return A.signInWithRedirect(auth, p);
    throw e;
  }
}
