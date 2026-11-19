/* TBS üyelik başvurusu — giriş zorunlu, çok adımlı form → Firestore (+ Google Form yedeği) */
import { fb, ready, authError, googleLogin, checkAdmin } from './fb.js?v=202611192206';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const form = $('#apForm');
const GFORM = form.getAttribute('action');
const ui = {
  noConfig: $('#noConfig'), gate: $('#gate'), verify: $('#verify'), already: $('#already'),
  userBar: $('#userBar'), wrap: $('#apWrap'), loading: $('#authLoading')
};
const show = which => {
  ['noConfig', 'gate', 'verify', 'already', 'wrap', 'loading'].forEach(k => { if (ui[k]) ui[k].hidden = k !== which; });
  ui.userBar.hidden = !['verify', 'already', 'wrap'].includes(which);
};
const msg = (el, text, ok) => { el.textContent = text || ''; el.className = 'auth-msg' + (text ? (ok ? ' ok' : ' bad') : ''); };

let F = null, user = null;

/* =================== GİRİŞ =================== */
async function boot() {
  if (!ready()) { show('noConfig'); return; }
  show('loading');
  try { F = await Promise.race([fb(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))]); }
  catch (e) { show('noConfig'); $('#noConfigText').textContent = 'Giriş sistemi yüklenemedi. İnternet bağlantını ya da tarayıcının reklam/izleyici engelleyicisini (Brave Shields vb.) kontrol edip sayfayı yenile.'; return; }
  F.A.getRedirectResult(F.auth).catch(e => msg($('#gMsg'), authError(e)));
  let first = true;
  setTimeout(() => { if (first && !ui.loading.hidden) show('gate'); }, 6000);
  F.A.onAuthStateChanged(F.auth, u => { first = false; onUser(u); });
}

async function onUser(u) {
  user = u;
  if (!u) { show('gate'); return; }
  $('#userEmail').textContent = u.email || '';
  const isPassword = u.providerData.some(p => p.providerId === 'password');
  if (isPassword && !u.emailVerified) { $('#vEmail').textContent = u.email; show('verify'); return; }
  show('loading');
  // Yönetici hesabıyla girildiyse otomatik olarak yönetim paneline geç (?basvuru ile atlanabilir)
  if (!new URLSearchParams(location.search).has('basvuru') && await checkAdmin(F, u)) { location.replace('yonetim'); return; }
  try {
    const snap = await F.F.getDoc(F.F.doc(F.db, 'basvurular', u.uid));
    if (snap.exists()) { renderAlready(snap.data()); show('already'); return; }
  } catch (e) { /* okunamadıysa formu yine de göster */ }
  startForm();
  show('wrap');
}

const DURUM = { yeni: ['Alındı', 'Başvurun bize ulaştı, sırada.'], inceleniyor: ['İnceleniyor', 'Başvurun ekibimiz tarafından değerlendiriliyor.'], kabul: ['Kabul edildi', 'Tebrikler! Ekibimiz seninle e-posta üzerinden iletişime geçecek.'], red: ['Sonuçlandı', 'Başvurun değerlendirildi. İlgin için teşekkür ederiz.'] };
function renderAlready(d) {
  const [t, s] = DURUM[d.durum] || DURUM.yeni;
  $('#alStatus').textContent = t; $('#alText').textContent = s;
  $('#alStatus').dataset.d = d.durum || 'yeni';
  const ts = d.olusturuldu && d.olusturuldu.toDate ? d.olusturuldu.toDate() : null;
  $('#alDate').textContent = ts ? ts.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
  const del = d.silinecek && d.silinecek.toDate ? d.silinecek.toDate() : null;
  $('#alDel').textContent = del ? del.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
}

/* sekmeler */
$$('.auth-tabs button').forEach(b => b.addEventListener('click', () => {
  $$('.auth-tabs button').forEach(x => x.setAttribute('aria-selected', String(x === b)));
  const reg = b.dataset.tab === 'kayit';
  $('#gEmailForm').dataset.mode = reg ? 'kayit' : 'giris';
  $('#gPass2Wrap').hidden = !reg; $('#gForgot').hidden = reg;
  $('#gSubmit .lbl').textContent = reg ? 'Hesap Oluştur' : 'Giriş Yap';
  $('#gPass').autocomplete = reg ? 'new-password' : 'current-password';
  msg($('#gMsg'), '');
}));

$('#gGoogle').addEventListener('click', async () => {
  msg($('#gMsg'), '');
  try { await googleLogin(F); } catch (e) { msg($('#gMsg'), authError(e)); }
});

$('#gEmailForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget, mail = $('#gMail').value.trim(), pw = $('#gPass').value, reg = f.dataset.mode === 'kayit';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) return msg($('#gMsg'), 'Geçerli bir e-posta adresi gir.');
  if (pw.length < 6) return msg($('#gMsg'), 'Şifre en az 6 karakter olmalı.');
  if (reg && pw !== $('#gPass2').value) return msg($('#gMsg'), 'Şifreler eşleşmiyor.');
  const btn = $('#gSubmit'); btn.disabled = true; btn.classList.add('loading');
  try {
    if (reg) {
      const cred = await F.A.createUserWithEmailAndPassword(F.auth, mail, pw);
      await F.A.sendEmailVerification(cred.user, { url: new URL('basvuru', location.href).href });
    } else {
      await F.A.signInWithEmailAndPassword(F.auth, mail, pw);
    }
  } catch (err) { msg($('#gMsg'), authError(err)); }
  btn.disabled = false; btn.classList.remove('loading');
});

$('#gForgot').addEventListener('click', async () => {
  const mail = $('#gMail').value.trim();
  if (!mail) return msg($('#gMsg'), 'Önce e-posta adresini yaz, sonra “Şifremi unuttum”a bas.');
  try { await F.A.sendPasswordResetEmail(F.auth, mail); msg($('#gMsg'), 'Şifre sıfırlama bağlantısı e-postana gönderildi.', true); }
  catch (e) { msg($('#gMsg'), authError(e)); }
});

$('#vResend').addEventListener('click', async () => {
  try { await F.A.sendEmailVerification(user, { url: new URL('basvuru', location.href).href }); msg($('#vMsg'), 'Doğrulama e-postası tekrar gönderildi. Spam klasörünü de kontrol et.', true); }
  catch (e) { msg($('#vMsg'), authError(e)); }
});
$('#vCheck').addEventListener('click', async () => {
  try { await user.reload(); } catch (e) {}
  if (F.auth.currentUser && F.auth.currentUser.emailVerified) { await F.auth.currentUser.getIdToken(true); onUser(F.auth.currentUser); }
  else msg($('#vMsg'), 'E-postan henüz doğrulanmamış görünüyor. Bağlantıya tıkladıktan sonra tekrar dene.');
});
$$('.js-logout').forEach(b => b.addEventListener('click', () => F && F.A.signOut(F.auth)));

/* =================== FORM =================== */
const steps = $$('.step', form);
const lis = $$('#stepper li');
const next = $('#nextBtn'), prev = $('#prevBtn'), prog = $('#prog'), status = $('#formStatus'), draftInfo = $('#draftInfo');
let cur = 0, maxReached = 0, started = false;
const KEY = () => 'tbs-basvuru-taslak-' + (user ? user.uid : 'anon');
const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY()) || 'null'); } catch (e) { return null; } },
  set(v) { try { localStorage.setItem(KEY(), JSON.stringify(v)); } catch (e) {} },
  clear() { try { localStorage.removeItem(KEY()); } catch (e) {} }
};

const setErr = (f, m) => {
  f.classList.toggle('invalid', !!m);
  const e = f.querySelector(':scope > .err'); if (e) e.lastChild.textContent = m || '';
  $$('input,textarea', f).forEach(i => i.setAttribute('aria-invalid', m ? 'true' : 'false'));
  return !m;
};
const phoneNorm = v => { let d = v.replace(/\D/g, ''); if (d.startsWith('90')) d = d.slice(2); if (d.startsWith('0')) d = d.slice(1); return d; };
const check = f => {
  const req = f.dataset.req === '1', kind = f.dataset.kind;
  if (kind === 'radio' || kind === 'checkbox') {
    const boxes = $$('input[type=radio],input[type=checkbox]', f), on = boxes.filter(b => b.checked), must = boxes.filter(b => b.dataset.must);
    if (must.length) { const miss = must.filter(b => !b.checked).length; return setErr(f, miss ? `Devam etmek için zorunlu ${miss} onayı da işaretlemelisin.` : ''); }
    if (req && !on.length) return setErr(f, kind === 'radio' ? 'Bir seçenek seç.' : 'En az bir seçenek işaretle.');
    if (on.find(b => b.value === '__other_option__') && !f.querySelector('.other-text').value.trim()) return setErr(f, '“Diğer” seçtin; kısa bir açıklama yaz.');
    return setErr(f, '');
  }
  const el = f.querySelector('input,textarea'), v = el.value.trim();
  if (!v) return setErr(f, req ? 'Bu soru zorunlu.' : '');
  if (kind === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return setErr(f, 'Geçerli bir e-posta adresi gir.');
  if (kind === 'age') { const n = +v; if (!/^\d{1,2}$/.test(v) || n < 10 || n > 99) return setErr(f, 'Yaşını rakamla yaz (ör. 17).'); }
  if (kind === 'phone' && !/^5\d{9}$/.test(phoneNorm(v))) return setErr(f, 'Telefonu +90 5xx xxx xx xx biçiminde yaz.');
  if (el.id === 'q-6109643' && !/\S+\s+\S+/.test(v)) return setErr(f, 'Adını ve soyadını birlikte yaz.');
  return setErr(f, '');
};
const fieldsOf = s => $$('.field[data-kind]', s);

function go(i) {
  cur = i; maxReached = Math.max(maxReached, i);
  steps.forEach((s, k) => s.hidden = k !== i);
  lis.forEach((l, k) => { l.classList.toggle('on', k === i); l.classList.toggle('done', k < maxReached && k !== i); l.classList.toggle('locked', k > maxReached); });
  prev.hidden = i === 0;
  next.querySelector('.lbl').textContent = i === steps.length - 1 ? 'Başvuruyu Gönder' : 'Devam Et';
  prog.style.width = (i / (steps.length - 1) * 100) + '%';
  status.className = 'form-status';
  const top = form.getBoundingClientRect().top + window.scrollY - 20;
  if (window.scrollY > top) window.scrollTo({ top, behavior: 'smooth' });
  save();
}
function validateStep(i) {
  const bad = fieldsOf(steps[i]).filter(f => !check(f));
  if (bad.length) {
    status.textContent = `Bu adımda ${bad.length} soru eksik ya da hatalı. Kırmızı işaretli alanlara bak.`;
    status.className = 'form-status show error';
    bad[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    const first = bad[0].querySelector('input:not([readonly]),textarea');
    setTimeout(() => first && first.focus({ preventScroll: true }), 350);
  }
  return !bad.length;
}

next.addEventListener('click', () => { if (!validateStep(cur)) return; if (cur < steps.length - 1) go(cur + 1); else submit(); });
prev.addEventListener('click', () => cur > 0 && go(cur - 1));
lis.forEach((l, k) => l.addEventListener('click', () => { if (k === cur || k > maxReached) return; if (k > cur && !validateStep(cur)) return; go(k); }));
form.addEventListener('input', e => {
  if (e.target.classList.contains('other-text') && e.target.value) { const r = e.target.parentElement.querySelector('input[value="__other_option__"]'); if (r) r.checked = true; }
  const f = e.target.closest('.field[data-kind]'); if (f && f.classList.contains('invalid')) check(f); save();
});
form.addEventListener('change', e => { const f = e.target.closest('.field[data-kind]'); if (f && f.classList.contains('invalid')) check(f); save(); });
form.addEventListener('focusout', e => { const f = e.target.closest('.field[data-kind]'); if (f && /^(TEXTAREA)$/.test(e.target.tagName) || (f && /text|email|tel/.test(e.target.type) && e.target.value)) f && check(f); });

let saveT;
function save() {
  if (!started) return;
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const d = { step: cur, max: maxReached, v: {} };
    $$('input,textarea', form).forEach(el => {
      if (!el.name || el.name === 'emailAddress') return;
      if (el.type === 'radio' || el.type === 'checkbox') { if (el.checked) (d.v[el.name] = d.v[el.name] || []).push(el.value); }
      else if (el.value) d.v[el.name] = el.value;
    });
    store.set(d); draftInfo.hidden = !Object.keys(d.v).length;
  }, 250);
}
function startForm() {
  const em = $('#q-email'); em.value = user.email || ''; em.readOnly = true;
  if (started) return;
  started = true;
  const d = store.get();
  if (d && d.v) {
    $$('input,textarea', form).forEach(el => {
      const v = d.v[el.name]; if (v == null) return;
      if (el.type === 'radio' || el.type === 'checkbox') el.checked = Array.isArray(v) && v.includes(el.value); else el.value = v;
    });
    maxReached = Math.min(d.max || 0, steps.length - 1);
    go(Math.min(d.step || 0, steps.length - 1));
  } else {
    const nm = $('#q-6109643'); if (!nm.value && user.displayName) nm.value = user.displayName;
    go(0);
  }
}
$('#clearDraft').addEventListener('click', () => {
  store.clear(); form.reset(); $('#q-email').value = user ? user.email : '';
  $$('.invalid', form).forEach(f => f.classList.remove('invalid')); maxReached = 0; go(0); draftInfo.hidden = true;
});

/* yanıtları topla */
function collect() {
  const ans = {}, gf = new URLSearchParams();
  $$('.field[data-kind]', form).forEach(f => {
    const kind = f.dataset.kind;
    if (kind === 'radio' || kind === 'checkbox') {
      const name = f.querySelector('input[type=radio],input[type=checkbox]').name, id = name.split('.')[1];
      const vals = [];
      $$('input[type=radio]:checked,input[type=checkbox]:checked', f).forEach(b => {
        gf.append(name, b.value);
        if (b.value === '__other_option__') { const t = f.querySelector('.other-text').value.trim(); gf.append(name + '.other_option_response', t); vals.push('Diğer: ' + t); }
        else vals.push(b.value);
      });
      if (vals.length) ans[id] = kind === 'radio' ? vals[0] : vals;
      return;
    }
    const el = f.querySelector('input,textarea'); let v = el.value.trim(); if (!v) return;
    if (kind === 'phone') { const d = phoneNorm(v); v = `+90 ${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}`; }
    gf.append(el.name, v);
    if (el.name !== 'emailAddress') ans[el.name.split('.')[1]] = v;
  });
  return { ans, gf };
}

async function submit() {
  for (let i = 0; i < steps.length; i++) if (!fieldsOf(steps[i]).every(check)) { go(i); validateStep(i); return; }
  next.disabled = true; next.classList.add('loading');
  const { ans, gf } = collect();
  const { F: S } = F;
  const in365 = new Date(Date.now() + 365 * 864e5);
  const consents = ans['1932735223'] || [];
  const data = {
    uid: user.uid,
    eposta: user.email,
    ad: ans['6109643'] || '',
    yas: parseInt(ans['702838644'], 10) || 0,
    telefon: ans['1962674173'] || '',
    il: ans['919107915'] || '',
    ogrenim: ans['645425596'] || '',
    okul: ans['733483787'] || '',
    bolum: ans['1754120364'] || '',
    calismaAlani: ans['319432584'] || '',
    fotoIzni: consents.some(c => c.startsWith('TBS faaliyetleri kapsamında çekilen')),
    yanitlar: ans,
    durum: 'yeni',
    olusturuldu: S.serverTimestamp(),
    silinecek: S.Timestamp.fromDate(in365),
    kaynak: 'web',
    surum: 1
  };
  try {
    await S.setDoc(S.doc(F.db, 'basvurular', user.uid), data);
  } catch (err) {
    status.textContent = err && err.code === 'permission-denied'
      ? 'Başvurun kaydedilemedi: bu hesapla daha önce başvuru yapılmış olabilir ya da oturumun süresi dolmuş olabilir. Sayfayı yenileyip tekrar dene.'
      : 'Başvuru gönderilemedi. Yanıtların bu tarayıcıda kayıtlı; internet bağlantını kontrol edip tekrar dene.';
    status.className = 'form-status show error';
    next.disabled = false; next.classList.remove('loading');
    return;
  }
  if (window.TBS_GFORM_MIRROR) { try { await fetch(GFORM, { method: 'POST', mode: 'no-cors', body: gf }); } catch (e) {} }
  try { localStorage.setItem('tbs-last-name', (data.ad.split(/\s+/)[0] || '')); } catch (e) {}
  store.clear();
  location.href = 'tesekkurler';
}

boot();
