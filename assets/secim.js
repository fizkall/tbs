/* TBS — Seçim sayfası: gizli oy (kimin kime oy verdiği tutulmaz)
   secimler/{id}                → seçim (adaylar, seçmen tipi, durum)
   secimler/{id}/katilim/{uid}  → bu hesap oy kullandı mı (içinde aday YOK)
   secimler/{id}/sayim/toplam   → { toplam, oylar: { a0: n, a1: n, … } }
   Oy = tek batch: katilim oluştur + sayımda bir adayı 1 artır (kurallar ikisini birlikte zorunlu kılar) */
import { authError } from './fb.js?v=202612111740';
import { startAuth, isVerified } from './auth-ui.js?v=202612111740';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toLocaleUpperCase('tr')).join('');
const fmtDT = ts => ts && ts.toDate ? ts.toDate().toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
const msg = (el, text, ok) => { el.textContent = text || ''; el.className = 'auth-msg' + (text ? (ok ? ' ok' : ' bad') : ''); };

let F = null, user = null, profil = undefined, elections = [], basv = [], state = {}, cagri = [], myApp = {}, uyeOk = null; // profil: undefined=bilinmiyor, null=yok
const unsubs = {};
const verified = () => isVerified(user);

let adayUnsub = null;
function adayPanel(u) {
  adayUnsub && adayUnsub(); adayUnsub = null;
  let box = $('#adayPanel');
  if (!box) { box = document.createElement('div'); box.id = 'adayPanel'; box.className = 'wrap'; $('#elList').before(box); }
  box.innerHTML = ''; box.dataset.key = '';
  if (!u) return;
  const S = F.F;
  adayUnsub = S.onSnapshot(S.query(S.collection(F.db, 'secimler'), S.where('adayUids', 'array-contains', u.uid)), async snap => {
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const key = list.map(x => x.id + ':' + x.durum).join('|');
    if (box.dataset.key === key) return; // düzenleme sürerken paneli boşuna yenileme
    box.dataset.key = key;
    box.innerHTML = list.map(x => `<section class="ap" id="ap-${esc(x.id)}"></section>`).join('');
    const m = list.length ? await import('./vaat.js?v=202612111740') : null;
    for (const x of list) m.mountEditor(F, u, x, box.querySelector('#ap-' + CSS.escape(x.id)));
  }, () => {});
}

async function onUser(u, Fb) {
  F = Fb; user = u; profil = undefined; uyeOk = null;
  adayPanel(u);
  if (!u) { Object.values(state).forEach(s => { s.voted = false; s.eligible = null; }); render(); return; }
  renderBasv();
  loadMyApps();
  try { const d = await F.F.getDoc(F.F.doc(F.db, 'profiller', u.uid)); profil = d.exists() ? d.data() : null; } catch (e) { profil = null; }
  await Promise.all([...elections, ...basv].map(e => checkVoter(e.id)));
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
  return `<div class="cand-w"><button type="button" class="cand" data-el="${esc(id)}" data-c="${esc(a.id)}" aria-pressed="${st.sel === a.id}" ${canVote ? '' : 'disabled'}>
    <div class="c-ph">${img ? `<img src="${img}" alt="">` : `<span>${esc(initials(a.ad))}</span>`}</div>
    <div class="c-b"><b>${esc(a.ad)}</b>${a.aciklama ? `<small>${esc(a.aciklama)}</small>` : ''}</div></button>
    ${a.uid ? `<button type="button" class="cand-more" data-el="${esc(id)}" data-c="${esc(a.id)}">Tanıtım ve vaatler →</button>` : ''}</div>`;
}
function resultsHtml(s, sayim) {
  if (!sayim) return '';
  const tot = sayim.toplam || 0, oy = sayim.oylar || {};
  const rows = s.adaylar.map(a => ({ a, n: oy[a.id] || 0 })).sort((x, y) => y.n - x.n);
  const max = rows.length ? rows[0].n : 0;
  return `<div class="res"><h3>Sonuçlar · ${tot} oy</h3>${rows.map(r => `<div class="res-row${r.n === max && max > 0 ? ' win' : ''}"><b>${esc(r.a.ad)}</b><div class="bar"><i style="width:${tot ? (r.n / tot * 100).toFixed(1) : 0}%"></i></div><em>${r.n} · %${tot ? Math.round(r.n / tot * 100) : 0}</em></div>`).join('')}</div>`;
}
function render() {
  renderCagri();
  renderBasv();
  const box = $('#elList');
  if (!elections.length) { box.innerHTML = (basv.length || cagri.length) ? '' : '<div class="el-empty">Şu an açık bir seçim yok. Seçim başladığında burada görünecek.</div>'; return; }
  box.innerHTML = elections.map(e => {
    const s = e, st = state[e.id], open = isOpen(s);
    const logged = user && verified();
    const canVote = open && logged && profil && st.eligible && !st.voted;
    let foot = '';
    if (!open) foot = `<div class="el-msg">Oylama ${s.durum === 'kapali' ? 'sona erdi' : 'süresi doldu'}.${s.sonucAcik ? '' : ' Sonuçlar açıklandığında burada görünecek.'}</div>`;
    else if (!user) foot = `<div class="el-msg">Oy kullanmak için yukarıdan giriş yap.</div>`;
    else if (!logged) foot = `<div class="el-msg">Oy kullanmak için önce e-postanı doğrula.</div>`;
    else if (profil === null) foot = `<div class="el-msg no">Oy kullanmak için önce TBS profilini oluşturman gerekiyor. <a href="hesap?geri=secim">Profilini oluştur →</a></div>`;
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
  const more = e.target.closest('.cand-more');
  if (more) { const st = state[more.dataset.el], a = st && st.secim.adaylar.find(x => x.id === more.dataset.c); if (a) import('./vaat.js?v=202612111740').then(m => m.showVaat(F, more.dataset.el, a)); return; }
  const c = e.target.closest('.cand'); if (c && !c.disabled) { state[c.dataset.el].sel = c.dataset.c; render(); return; }
  const v = e.target.closest('.js-vote'); if (v) openConfirm(v.dataset.el);
});

/* ---------------- adaylık başvurusu (seçimden bağımsız, yönetim onaylar) ---------------- */
const ACD = { beklemede: 'Beklemede', onaylandi: 'Onaylandı', reddedildi: 'Reddedildi' };
const acDraft = {};
/* adaylık başvuru formu alanları: [anahtar, etiket, tür, min, maks, ipucu] */
const AC_SEC = [
  ['Kişisel bilgiler', [
    ['sehir', 'Yaşadığın il', 'input', 2, 60, 'ör. İstanbul'],
    ['egitim', 'Okul, bölüm ve sınıf', 'input', 2, 200, 'ör. Ankara Fen Lisesi, 11. sınıf · ODTÜ Fizik, 2. sınıf'],
    ['telefon', 'Telefon', 'tel', 0, 20, 'İsteğe bağlı · 05xx xxx xx xx']]],
  ['Seni tanıyalım', [
    ['tanitim', 'Kendini tanıt', 'text', 10, 1000, 'Kimsin, hangi bilim alanlarıyla ilgileniyorsun, seni sen yapan neler?'],
    ['deneyim', "TBS'de ve başka topluluklarda neler yaptın?", 'text', 10, 1500, 'Katıldığın/düzenlediğin etkinlikler, projeler, gönüllü çalışmalar, yarışmalar…'],
    ['liderlik', 'Yönetim ya da liderlik deneyimin', 'text', 0, 1500, 'İsteğe bağlı · Kulüp başkanlığı, takım kaptanlığı, organizasyon ekibi…']]],
  ['Adaylığın', [
    ['neden', 'Neden aday olmak istiyorsun?', 'text', 10, 2000, 'Seni bu göreve iten ne? TBS için neyi değiştirmek istiyorsun?'],
    ['hedefler', 'Hedeflerin ve projelerin', 'text', 10, 2000, 'Madde madde yazabilirsin: ilk 3 ayda ne yapacaksın, bir yılın sonunda TBS nerede olacak?'],
    ['ekip', 'Ekip planın', 'text', 0, 1000, 'İsteğe bağlı · Hangi görevlere kimlerle çalışmak istersin?'],
    ['sure', "Haftada TBS'ye ne kadar zaman ayırabilirsin?", 'select', 1, 10, ''],
    ['link', 'Özgeçmiş, portfolyo ya da LinkedIn bağlantısı', 'url', 0, 300, 'İsteğe bağlı · https://…']]]
];
const AC_SURE = { '5': '5 saatten az', '5-10': '5–10 saat', '10-20': '10–20 saat', '20+': '20 saatten fazla' };
const AC_ALL = AC_SEC.flatMap(x => x[1]);
function acForm(c) {
  const d = acDraft[c.id] || {}, id = k => `ac-${esc(c.id)}-${k}`;
  const field = ([k, label, type, min, max, ph]) => {
    const req = min > 0 ? ' required' : '', lab = `<label for="${id(k)}">${esc(label)}${min > 0 ? ' *' : ''}${type === 'text' ? ` <small>(en fazla ${max} karakter)</small>` : ''}</label>`;
    if (type === 'text') return `<div class="ac-f">${lab}<textarea id="${id(k)}" data-k="${k}" maxlength="${max}" rows="${max > 1200 ? 5 : 4}"${req} placeholder="${esc(ph)}">${esc(d[k] || '')}</textarea><span class="ac-cnt" data-cnt="${k}">${(d[k] || '').length}/${max}</span></div>`;
    if (type === 'select') return `<div class="ac-f">${lab}<select id="${id(k)}" data-k="${k}"${req}><option value="">Seç…</option>${Object.entries(AC_SURE).map(([v, t]) => `<option value="${v}"${d[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`;
    return `<div class="ac-f">${lab}<input id="${id(k)}" data-k="${k}" type="${type === 'tel' ? 'tel' : type === 'url' ? 'url' : 'text'}" maxlength="${max}"${req} placeholder="${esc(ph)}" value="${esc(d[k] || '')}"${type === 'tel' ? ' inputmode="tel" autocomplete="tel"' : ''}></div>`;
  };
  return `<form class="ab-form ac-form" data-c="${esc(c.id)}" novalidate>
    <div class="ab-me">${safeImg(profil.foto) ? `<img src="${safeImg(profil.foto)}" alt="">` : `<span>${esc(initials(profil.ad + ' ' + profil.soyad))}</span>`}<div><b>${esc(profil.ad)} ${esc(profil.soyad)}</b><small>@${esc(profil.kullaniciAdi)} · ${esc(user.email)} · ad, fotoğraf ve e-posta hesabından alınır</small></div></div>
    ${AC_SEC.map(([h, fs], i) => `<fieldset class="ac-sec"><legend><span>${i + 1}</span>${esc(h)}</legend>${fs.map(field).join('')}</fieldset>`).join('')}
    <fieldset class="ac-sec"><legend><span>4</span>Onay</legend>
      <label class="ab-ok"><input type="checkbox" data-ok="1"><span>Verdiğim bilgilerin doğru olduğunu beyan ederim.</span></label>
      <label class="ab-ok"><input type="checkbox" data-ok="2"><span>TBS'nin amaçlarını, tüzüğünü ve etik ilkelerini benimsiyorum; seçilirsem görevimi bu ilkelere uygun yürüteceğim.</span></label>
      <label class="ab-ok"><input type="checkbox" data-ok="3"><span>Başvuru bilgilerimin adaylık değerlendirmesi için yönetim tarafından işlenmesini kabul ediyorum (<a href="kvkk" target="_blank">KVKK</a>).</span></label>
    </fieldset>
    <div class="vote-bar" style="margin-top:18px"><button type="submit" class="btn-slant">Başvurumu gönder</button><span class="note auth-msg" role="status"></span></div></form>`;
}
async function loadMyApps() {
  for (const k in myApp) delete myApp[k];
  if (!user || !verified() || !F) { renderCagri(); return; }
  const S = F.F;
  await Promise.all(cagri.map(async c => { try { const d = await S.getDoc(S.doc(F.db, 'adayCagrilari', c.id, 'basvurular', user.uid)); myApp[c.id] = d.exists() ? d.data() : null; } catch (e) { myApp[c.id] = null; } }));
  if (cagri.some(c => c.kimler === 'uye') && uyeOk === null) { try { const b = await S.getDoc(S.doc(F.db, 'basvurular', user.uid)); uyeOk = b.exists() && b.data().durum === 'kabul'; } catch (e) { uyeOk = false; } }
  renderCagri();
}
function cagriHtml(c) {
  const a = myApp[c.id];
  let foot;
  if (!user) foot = `<div class="el-msg">Aday olmak için yukarıdan giriş yap.</div>`;
  else if (!verified()) foot = `<div class="el-msg">Başvurmak için önce e-postanı doğrula.</div>`;
  else if (profil === undefined || a === undefined) foot = `<div class="el-msg">Kontrol ediliyor…</div>`;
  else if (a) {
    const msgs = { beklemede: 'Başvurun alındı. Yönetim değerlendirince sonucu burada göreceksin.', onaylandi: 'Adaylığın onaylandı. Seçim oluşturulduğunda aday listesine ekleneceksin; tanıtımını ve vaatlerini o zaman bu sayfadaki aday panelinden düzenleyebilirsin.', reddedildi: 'Başvurun bu kez onaylanmadı.' };
    foot = `<div class="el-msg ${a.durum === 'onaylandi' ? 'ok' : a.durum === 'reddedildi' ? 'no' : ''}"><span class="ac-st ${a.durum}">${ACD[a.durum] || ''}</span><br>${msgs[a.durum] || ''}${a.not ? `<br><b>Yönetimin notu:</b> ${esc(a.not)}` : ''}</div>
      ${a.durum === 'beklemede' ? `<div class="vote-bar"><button type="button" class="btn-line js-acgeri" data-c="${esc(c.id)}">Başvurumu geri çek</button><span class="note">Geri çekip yeniden başvurabilirsin.</span></div>` : ''}`;
  }
  else if (profil === null) foot = `<div class="el-msg no">Başvurmak için önce TBS profilini oluşturman gerekiyor; adın ve fotoğrafın profilinden alınır. <a href="hesap?geri=secim">Profilini oluştur →</a></div>`;
  else if (c.kimler === 'uye' && uyeOk === false) foot = `<div class="el-msg no">Bu adaylığa yalnızca üyeliği kabul edilmiş TBS üyeleri başvurabilir.</div>`;
  else foot = acForm(c);
  return `<article class="el ab" id="ac-${esc(c.id)}">
    <div class="el-head"><span class="eyebrow">Adaylık başvurusu</span><span class="el-badge basvuru">Başvuru açık</span></div>
    <h2>${esc(c.baslik)}<span class="dot">.</span></h2>
    ${c.aciklama ? `<p class="desc">${esc(c.aciklama)}</p>` : ''}
    <p class="meta">Başvurular yönetim tarafından değerlendirilir; onaylanan adaylar seçime eklenir.${c.kimler === 'uye' ? ' Yalnızca kabul edilmiş üyeler başvurabilir.' : ''}</p>
    ${foot}</article>`;
}
function renderCagri() {
  let box = $('#acPub');
  if (!box) { box = document.createElement('div'); box.id = 'acPub'; box.className = 'wrap'; $('#elList').before(box); }
  if (box.contains(document.activeElement) && document.activeElement.matches('textarea, input, select')) return;
  if (box.querySelector('.ac-form') && cagri.every(c => myApp[c.id] === null && box.querySelector(`.ac-form[data-c="${CSS.escape(c.id)}"]`))) return; // form açıkken yeniden çizip onay kutularını sıfırlama
  box.innerHTML = cagri.map(cagriHtml).join('');
}
$('#elList').parentNode.addEventListener('input', e => {
  const t = e.target.closest('.ac-form [data-k]'); if (!t) return;
  const c = t.closest('.ac-form').dataset.c; (acDraft[c] = acDraft[c] || {})[t.dataset.k] = t.value;
  const cnt = t.parentNode.querySelector(`[data-cnt="${t.dataset.k}"]`); if (cnt) cnt.textContent = `${t.value.length}/${t.maxLength}`;
});
$('#elList').parentNode.addEventListener('submit', async e => {
  const f = e.target.closest('.ac-form'); if (!f) return; e.preventDefault(); e.stopImmediatePropagation();
  const cid = f.dataset.c, d = acDraft[cid] || {}, btn = f.querySelector('[type=submit]'), m = f.querySelector('.auth-msg'), S = F.F;
  const v = k => String(d[k] || '').trim();
  for (const [k, label, type, min, max] of AC_ALL) {
    const x = v(k), el = f.querySelector(`[data-k="${k}"]`);
    let bad = '';
    if (min > 0 && !x) bad = `“${label}” alanını doldur.`;
    else if (type === 'text' && min > 0 && x.length < min) bad = `“${label}” için biraz daha yaz.`;
    else if (type === 'tel' && x && !/^\+?[0-9 ()-]{10,20}$/.test(x)) bad = 'Telefon numarasını kontrol et.';
    else if (type === 'url' && x && !/^https:\/\/[^\s"<>]+$/.test(x)) bad = 'Bağlantı https:// ile başlamalı.';
    if (bad) { el && el.focus(); el && el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return msg(m, bad); }
  }
  if ([...f.querySelectorAll('[data-ok]')].some(x => !x.checked)) return msg(m, 'Göndermek için onay kutularının üçünü de işaretle.');
  btn.disabled = true; btn.classList.add('loading'); msg(m, '');
  try {
    const data = { uid: user.uid, ad: `${profil.ad} ${profil.soyad}`, kullaniciAdi: profil.kullaniciAdi, eposta: user.email, foto: await smallFoto(profil.foto), durum: 'beklemede', olusturuldu: S.serverTimestamp() };
    for (const [k, , , , max] of AC_ALL) data[k] = v(k).slice(0, max);
    await S.setDoc(S.doc(F.db, 'adayCagrilari', cid, 'basvurular', user.uid), data);
    myApp[cid] = data; delete acDraft[cid]; document.activeElement && document.activeElement.blur(); renderCagri();
  } catch (err) { btn.disabled = false; btn.classList.remove('loading'); msg(m, err.code === 'permission-denied' ? 'Başvuru yapılamadı: başvurular kapanmış ya da bu hesabın başvuru hakkı yok olabilir.' : authError(err)); }
}, true);
$('#elList').parentNode.addEventListener('click', async e => {
  const b = e.target.closest('.js-acgeri'); if (!b) return;
  if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Emin misin? Tekrar bas'; setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = 'Başvurumu geri çek'; } }, 4000); return; }
  b.disabled = true;
  try { await F.F.deleteDoc(F.F.doc(F.db, 'adayCagrilari', b.dataset.c, 'basvurular', user.uid)); myApp[b.dataset.c] = null; renderCagri(); }
  catch (err) { b.disabled = false; b.textContent = authError(err); }
});

/* ---------------- aday ol (yönetici başvuruyu açtığı taslak seçimler) ---------------- */
const SLOTS = ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9'];
const abDraft = {}; // yazılan kısa tanıtım yeniden çizimde kaybolmasın
function smallFoto(src) {
  return new Promise(res => {
    if (!safeImg(src)) return res('');
    const im = new Image();
    im.onload = () => {
      const n = Math.min(240, im.naturalWidth, im.naturalHeight) || 240, c = document.createElement('canvas'); c.width = c.height = n;
      const k = Math.min(im.naturalWidth, im.naturalHeight), g = c.getContext('2d');
      g.drawImage(im, (im.naturalWidth - k) / 2, (im.naturalHeight - k) / 2, k, k, 0, 0, n, n);
      let q = .86, out = c.toDataURL('image/jpeg', q);
      while (out.length > 70000 && q > .3) { q -= .14; out = c.toDataURL('image/jpeg', q); }
      res(out.length <= 70000 ? out : '');
    };
    im.onerror = () => res(''); im.src = src;
  });
}
function basvHtml(s) {
  const st = state[s.id] || {}, ad = s.adaylar || [], mine = user && (s.adayUids || []).includes(user.uid);
  let foot = '';
  if (!user) foot = `<div class="el-msg">Aday olmak için yukarıdan giriş yap.</div>`;
  else if (!verified()) foot = `<div class="el-msg">Aday olmak için önce e-postanı doğrula.</div>`;
  else if (profil === undefined) foot = `<div class="el-msg">Kontrol ediliyor…</div>`;
  else if (profil === null) foot = `<div class="el-msg no">Aday olmak için önce TBS profilini oluşturman gerekiyor. Adlı soyadın ve fotoğrafın profilinden alınır. <a href="hesap?geri=secim">Profilini oluştur →</a></div>`;
  else if (mine) foot = `<div class="el-msg ok">✓ Bu seçimde adaysın. Tanıtımını, vaatlerini ve çalışmalarını aşağıdaki aday panelinden düzenleyebilirsin; oylama başlayınca seçmenler bunları görecek.</div>
    <div class="vote-bar"><button type="button" class="btn-line js-cekil" data-el="${esc(s.id)}">Adaylıktan çekil</button><span class="note">Oylama başlamadan önce istediğin zaman çekilebilirsin.</span></div>`;
  else if (st.eligible === false) foot = `<div class="el-msg no">Bu hesabın (${esc(user.email)}) bu seçimde oy hakkı yok; aday olabilmek için oy hakkın olmalı.${s.secmen === 'uye' ? ' Üyelik başvurunun kabul edilmiş olması gerekiyor.' : ''}</div>`;
  else if (ad.length >= 10) foot = `<div class="el-msg">Aday kontenjanı (10) doldu.</div>`;
  else if (st.eligible === true) foot = `<form class="ab-form" data-el="${esc(s.id)}">
      <div class="ab-me">${safeImg(profil.foto) ? `<img src="${safeImg(profil.foto)}" alt="">` : `<span>${esc(initials(profil.ad + ' ' + profil.soyad))}</span>`}<div><b>${esc(profil.ad)} ${esc(profil.soyad)}</b><small>@${esc(profil.kullaniciAdi)} · ad ve fotoğraf profilinden alınır</small></div></div>
      <label for="abT-${esc(s.id)}">Aday kartında görünecek kısa tanıtım <small>(isteğe bağlı, en fazla 300 karakter)</small></label>
      <textarea id="abT-${esc(s.id)}" class="ab-t" maxlength="300" rows="3" placeholder="Örn. Bilim iletişimi ekibinden; topluluğu okullara taşımak istiyorum.">${esc(abDraft[s.id] || '')}</textarea>
      <label class="ab-ok"><input type="checkbox" required> Bu seçimde aday olmak istiyorum.</label>
      <div class="vote-bar" style="margin-top:14px"><button type="submit" class="btn-slant">Aday ol</button><span class="note auth-msg" role="status"></span></div></form>`;
  else foot = `<div class="el-msg">Kontrol ediliyor…</div>`;
  return `<article class="el ab" id="ab-${esc(s.id)}">
    <div class="el-head"><span class="eyebrow">Aday başvurusu</span><span class="el-badge basvuru">Başvuru açık</span></div>
    <h2>${esc(s.baslik)}<span class="dot">.</span></h2>
    ${s.aciklama ? `<p class="desc">${esc(s.aciklama)}</p>` : ''}
    <p class="meta">${ad.length ? `${ad.length} aday` : 'Henüz aday yok, ilk sen ol'} · Yönetim oylamayı başlatınca aday başvuruları kapanır.</p>
    ${ad.length ? `<div class="ab-names">${ad.map(a => `<span>${safeImg(a.foto) ? `<img src="${safeImg(a.foto)}" alt="">` : `<i>${esc(initials(a.ad))}</i>`}${esc(a.ad)}</span>`).join('')}</div>` : ''}
    ${foot}</article>`;
}
function renderBasv() {
  let box = $('#abList');
  if (!box) { box = document.createElement('div'); box.id = 'abList'; box.className = 'wrap'; $('#elList').before(box); }
  if (box.contains(document.activeElement) && document.activeElement.matches('textarea, input')) return; // yazarken bozma
  box.innerHTML = basv.map(basvHtml).join('');
}
$('#elList').parentNode.addEventListener('input', e => { const t = e.target.closest('.ab-t'); if (t) abDraft[t.closest('.ab-form').dataset.el] = t.value; });
$('#elList').parentNode.addEventListener('submit', async e => {
  const f = e.target.closest('.ab-form'); if (!f) return; e.preventDefault();
  const id = f.dataset.el, btn = f.querySelector('[type=submit]'), m = f.querySelector('.auth-msg'), S = F.F;
  if (!user || !profil) return;
  btn.disabled = true; btn.classList.add('loading'); msg(m, '');
  try {
    const foto = await smallFoto(profil.foto);
    await S.runTransaction(F.db, async tx => {
      const ref = S.doc(F.db, 'secimler', id), snap = await tx.get(ref);
      const s = snap.exists() ? snap.data() : null;
      if (!s || s.durum !== 'taslak' || !s.adaylik) throw Object.assign(new Error('Bu seçimde aday başvurusu kapandı.'), { tbs: 1 });
      const ad = s.adaylar || [], uids = s.adayUids || [];
      if (uids.includes(user.uid)) return;
      if (ad.length >= 10) throw Object.assign(new Error('Aday kontenjanı doldu.'), { tbs: 1 });
      const used = new Set(ad.map(a => a.id)), slot = SLOTS.find(x => !used.has(x));
      tx.update(ref, {
        adaylar: [...ad, { id: slot, ad: `${profil.ad} ${profil.soyad}`, aciklama: (abDraft[id] || '').trim().slice(0, 300), foto, kullaniciAdi: profil.kullaniciAdi, uid: user.uid }],
        adayUids: [...uids, user.uid]
      });
    });
    delete abDraft[id]; document.activeElement && document.activeElement.blur(); renderBasv();
    $('#ab-' + CSS.escape(id))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    btn.disabled = false; btn.classList.remove('loading');
    msg(m, err.tbs ? err.message : err.code === 'permission-denied' ? 'Aday olunamadı: başvuru kapanmış ya da bu hesabın oy hakkı yok olabilir.' : authError(err));
  }
});
$('#elList').parentNode.addEventListener('click', async e => {
  const b = e.target.closest('.js-cekil'); if (!b) return;
  if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Emin misin? Tekrar bas'; setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = 'Adaylıktan çekil'; } }, 4000); return; }
  const id = b.dataset.el, S = F.F; b.disabled = true;
  try {
    await S.runTransaction(F.db, async tx => {
      const ref = S.doc(F.db, 'secimler', id), snap = await tx.get(ref), s = snap.exists() ? snap.data() : null;
      if (!s || s.durum !== 'taslak') throw Object.assign(new Error('Oylama başladığı için artık çekilemezsin.'), { tbs: 1 });
      tx.update(ref, { adaylar: (s.adaylar || []).filter(a => a.uid !== user.uid), adayUids: (s.adayUids || []).filter(u => u !== user.uid) });
    });
  } catch (err) { b.disabled = false; b.textContent = err.tbs ? err.message : authError(err); }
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
    await checkVoter(id);
    if (state[id].voted) { $('#voteModal').hidden = true; pending = null; render(); }
    else msg($('#vmMsg'), err.code === 'permission-denied' ? 'Oy kaydedilemedi: oylama kapanmış ya da bu hesabın oy hakkı yok olabilir.' : authError(err));
  }
  btn.disabled = false; btn.classList.remove('loading');
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#voteModal').hidden) $('#vmNo').click(); });

/* ---------------- başlat ---------------- */
async function boot() {
  const Fb = await startAuth(onUser);
  if (!Fb) { $('#elList').innerHTML = '<div class="el-empty">Seçim sistemi şu an yüklenemedi. Sayfayı yenile.</div>'; return; }
  F = Fb; const S = F.F;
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
  }, err => { $('#elList').innerHTML = `<div class="el-empty">Seçimler yüklenemedi: ${esc(authError(err))}</div>`; });
  S.onSnapshot(S.query(S.collection(F.db, 'adayCagrilari'), S.where('acik', '==', true)), snap => {
    cagri = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.olusturuldu?.toMillis?.() || 0) - (a.olusturuldu?.toMillis?.() || 0));
    loadMyApps(); render();
  }, () => {});
  S.onSnapshot(S.query(S.collection(F.db, 'secimler'), S.where('durum', '==', 'taslak'), S.where('adaylik', '==', true)), async snap => {
    basv = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    for (const e of basv) {
      const prev = state[e.id];
      state[e.id] = { voted: false, eligible: null, sel: null, sayim: null, ...(prev || {}), secim: e };
      if (!prev && user && verified()) await checkVoter(e.id);
    }
    render();
  }, () => {});
}
boot();
