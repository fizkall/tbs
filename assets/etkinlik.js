/* TBS — Etkinlikler ve webinarlar (herkese açık)
   etkinlikler/{id}                  → etkinlik bilgisi (yayinda olanlar herkese açık)
   etkinlikler/{id}/sayac/kayit      → { n } kayıtlı kişi sayısı (kontenjan kurallarla korunur)
   etkinlikler/{id}/kayitlar/{uid}   → { durum: kayitli|yedek, bilet, katildi, sertifikaKod … } yalnızca kişinin kendisi ve yöneticiler
   etkinlikler/{id}/gizli/baglanti   → { link } webinar linki, yalnızca kayıtlılar okuyabilir */
import { authError } from './fb.js?v=202612110542';
import { startAuth, isVerified } from './auth-ui.js?v=202612110542';
import { qrDataUrl } from './qr.js?v=202612110542';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const okFile = s => typeof s === 'string' && /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const okLink = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };
const D = ts => ts && ts.toDate ? ts.toDate() : null;
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const genBilet = () => { const b = new Uint8Array(8); crypto.getRandomValues(b); return [...b].map(x => ALPHA[x % 32]).join(''); };
const TUR = { webinar: 'Webinar', yuzyuze: 'Yüz yüze', hibrit: 'Hibrit' };
const fDay = d => d.toLocaleDateString('tr-TR', { day: 'numeric' });
const fMon = d => d.toLocaleDateString('tr-TR', { month: 'short' }).replace('.', '');
const fWd = d => d.toLocaleDateString('tr-TR', { weekday: 'short' });
const fTime = d => d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const fLong = d => d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
function fRange(a, b) {
  if (!a) return '';
  if (!b || a.toDateString() === b.toDateString()) return `${fLong(a)} · ${fTime(a)}${b ? '–' + fTime(b) : ''}`;
  return `${fLong(a)} ${fTime(a)} – ${fLong(b)} ${fTime(b)}`;
}
const paras = t => String(t || '').replace(/\r/g, '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');

let F = null, user = null, profil, uyeKabul = null, events = [], filt = '';
const sayac = {}, kayit = {}, baglanti = {}, certs = {}, qrCache = {};
let sayacUnsub = null, sayacFor = null;
const root = $('#evRoot'), authBox = $('#evAuth'), authHome = authBox.parentNode;

/* giriş kartını detaydaki kayıt kutusuna taşı / geri park et (dinleyiciler korunur) */
function parkAuth() { authBox.hidden = true; authHome.appendChild(authBox); }
function placeAuth() { const slot = $('#evAuthSlot'); if (slot) { slot.appendChild(authBox); authBox.hidden = false; } }

const nowMs = () => Date.now();
const isPast = e => D(e.bitis) && D(e.bitis).getTime() < nowMs();
const full = e => e.kontenjan > 0 && (sayac[e.id] || 0) >= e.kontenjan;

function capHtml(e) {
  const n = sayac[e.id] || 0;
  if (!(e.kontenjan > 0)) return `<div class="cap">${n} kayıt</div><small>Kontenjan sınırsız</small>`;
  const left = Math.max(0, e.kontenjan - n);
  return `<div class="cap">${n}/${e.kontenjan}</div><div class="capbar"><i style="width:${Math.min(100, n / e.kontenjan * 100)}%"></i></div><small>${left ? `${left} yer kaldı` : 'Doldu · yedek liste açık'}</small>`;
}
function card(e) {
  const a = D(e.baslangic), past = isPast(e), k = kayit[e.id];
  const tags = `<span class="ev-tag ${e.tur}">${TUR[e.tur] || ''}</span>${k ? `<span class="ev-tag ok">${k.durum === 'yedek' ? 'Yedektesin' : k.katildi ? 'Katıldın' : 'Kayıtlısın'}</span>` : ''}${!past && full(e) && !k ? '<span class="ev-tag full">Doldu</span>' : ''}`;
  return `<a class="ev-card ${e.tur}${past ? ' past' : ''}" href="#${esc(e.id)}">
    <div class="ev-date"><b>${a ? fDay(a) : '–'}</b><small>${a ? esc(fMon(a)) : ''}</small><em>${a ? esc(fWd(a)) + ' ' + fTime(a) : ''}</em></div>
    <div class="ev-body">${tags}<h3>${esc(e.baslik)}</h3><p>${e.tur === 'webinar' ? 'Çevrim içi' : esc(e.yer || '')}${e.tur === 'hibrit' ? ' + çevrim içi' : ''}</p></div>
    ${past ? '<div class="ev-side"><small>Sona erdi</small></div>' : `<div class="ev-side">${capHtml(e)}</div>`}</a>`;
}
function renderList() {
  parkAuth();
  const up = events.filter(e => !isPast(e) && (!filt || e.tur === filt || e.tur === 'hibrit'));
  const past = events.filter(e => isPast(e) && (!filt || e.tur === filt || e.tur === 'hibrit')).sort((a, b) => D(b.baslangic) - D(a.baslangic)).slice(0, 12);
  root.innerHTML = `<div class="ev-chips" role="group" aria-label="Filtre">${[['', 'Tümü'], ['webinar', 'Webinarlar'], ['yuzyuze', 'Yüz yüze']].map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${filt === k}">${l}</button>`).join('')}</div>
    <h2 class="ev-h">Yaklaşan etkinlikler</h2>
    <div class="ev-list">${up.length ? up.map(card).join('') : '<div class="ev-empty">Şu an planlanmış bir etkinlik yok. Yeni etkinlikler duyurulduğunda burada görünecek.</div>'}</div>
    ${past.length ? `<h2 class="ev-h">Geçmiş etkinlikler</h2><div class="ev-list">${past.map(card).join('')}</div>` : ''}`;
  document.title = 'Etkinlikler ve Webinarlar — Türk Bilim Sevdalıları';
}

/* ---------- takvim ---------- */
const icsDate = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const pageUrl = e => new URL('etkinlikler#' + e.id, location.href).href;
function icsFile(e) {
  const a = D(e.baslangic), b = D(e.bitis) || new Date(a.getTime() + 36e5);
  const t = s => String(s || '').replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TBS//Etkinlik//TR', 'BEGIN:VEVENT', `UID:${e.id}@turkbis.online`, `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(a)}`, `DTEND:${icsDate(b)}`, `SUMMARY:${t(e.baslik)}`, `DESCRIPTION:${t('Türk Bilim Sevdalıları etkinliği. Ayrıntılar ve katılım: ' + pageUrl(e))}`,
    `LOCATION:${t(e.tur === 'webinar' ? 'Çevrim içi' : e.yer)}`, `URL:${pageUrl(e)}`, 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Etkinlik 30 dakika sonra', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
}
function gcal(e) {
  const a = D(e.baslangic), b = D(e.bitis) || new Date(a.getTime() + 36e5);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.baslik, dates: `${icsDate(a)}/${icsDate(b)}`, details: 'Türk Bilim Sevdalıları etkinliği: ' + pageUrl(e), location: e.tur === 'webinar' ? 'Çevrim içi' : (e.yer || '') });
  return 'https://calendar.google.com/calendar/render?' + q;
}

/* ---------- detay ---------- */
function boxHtml(e) {
  const k = kayit[e.id], past = isPast(e), a = D(e.baslangic), started = a && a.getTime() <= nowMs();
  const head = `<span class="eyebrow">${past ? 'Sona erdi' : k ? 'Kaydın' : 'Kayıt'}</span>`;
  const auth = '<div id="evAuthSlot"></div>';
  if (!user) {
    if (past) return `${head}<h2>Etkinlik sona erdi<span class="dot">.</span></h2><p class="note">Katıldıysan sertifikanı görmek için giriş yap.</p>${auth}`;
    return `${head}<h2>${e.kayitAcik ? 'Yerini ayırt' : 'Kayıtlar kapalı'}<span class="dot">.</span></h2><p class="note">${e.kayitAcik ? 'Kayıt olmak için önce giriş yap. Kayıttan sonra QR biletin ve ' + (e.tur !== 'yuzyuze' ? 'webinar linkin ' : '') + 'burada görünür.' : 'Bu etkinlik için kayıt alınmıyor.'}</p>${auth}`;
  }
  if (profil === undefined || (user && kayit[e.id] === undefined)) return `${head}${auth}<p class="note">Kontrol ediliyor…</p>`;
  if (k && k.durum === 'kayitli') {
    const inWin = a && nowMs() > a.getTime() - 36e5 && nowMs() < (D(e.bitis) || a).getTime() + 2 * 864e5;
    const link = baglanti[e.id];
    let html = `${head}${auth}<h2>${k.katildi ? 'Katılımın onaylandı' : past ? 'Kayıtlıydın' : 'Kaydın tamam'}<span class="dot">.</span></h2>`;
    if (!past || !k.katildi) html += `<div class="tk"><img id="tkQr" alt="Bilet QR kodu"><div class="code">${esc(k.bilet)}</div><small>${esc(k.ad)} · ${e.tur === 'webinar' ? 'Webinar bileti' : 'Girişte bu QR\'ı göster'}</small></div>`;
    if (k.katildi) html += `<div class="el-msg ok">✓ Katılımın kaydedildi${k.yontem === 'kod' ? ' (yoklama kodu)' : k.yontem === 'qr' ? ' (QR)' : ''}.</div>`;
    html += '<div class="ev-acts">';
    if (e.tur !== 'yuzyuze' && !past) html += link ? `<a class="join" href="${esc(link)}" target="_blank" rel="noopener">${started ? 'Yayına katıl' : 'Katılım linki'} ↗</a>` : `<p class="note" style="margin:0">Katılım linki etkinlikten önce burada paylaşılacak.</p>`;
    if (!past) html += `<a href="${icsFile(e)}" download="TBS-etkinlik.ics">Takvime ekle (.ics)</a><a href="${esc(gcal(e))}" target="_blank" rel="noopener">Google Takvim'e ekle ↗</a>`;
    html += '</div>';
    if (!k.katildi && inWin) html += `<form class="ev-code" id="evKod"><input maxlength="6" placeholder="Yoklama kodu" autocomplete="off" aria-label="Yoklama kodu" required><button type="submit">Katıldım</button></form><p class="note" id="evKodMsg">Etkinlikte söylenen 6 haneli kodu yaz; katılımın ve sertifikan bu kodla onaylanır.</p>`;
    if (k.sertifikaKod) html += `<div class="ev-cert" id="evCert"><b>🎓 Sertifikan hazır</b><div class="note">Yükleniyor…</div></div>`;
    else if (k.katildi && e.sertifika) html += `<p class="note" style="margin-top:12px">Sertifikan etkinlikten sonra yönetim tarafından oluşturulup burada görünecek.</p>`;
    if (!started && !k.katildi) html += `<div class="ev-acts"><button type="button" class="cancel" id="evCancel">Kaydımı iptal et</button></div>`;
    return html;
  }
  if (k && k.durum === 'yedek') return `${head}${auth}<h2>Yedek listedesin<span class="dot">.</span></h2><p class="note">Kontenjan dolu. Bir yer açılırsa yönetim seni kayıtlı listesine alır; biletin o zaman burada görünür.</p>${!started ? '<div class="ev-acts"><button type="button" class="cancel" id="evCancel">Yedek kaydımı sil</button></div>' : ''}`;
  if (past) return `${head}${auth}<h2>Etkinlik sona erdi<span class="dot">.</span></h2><p class="note">Bu etkinliğe kaydın bulunmuyor.</p>`;
  if (!e.kayitAcik) return `${head}${auth}<h2>Kayıtlar kapalı<span class="dot">.</span></h2><p class="note">Bu etkinlik için şu an kayıt alınmıyor.</p>`;
  if (profil === null) return `${head}${auth}<h2>Önce profilini oluştur<span class="dot">.</span></h2><p class="note">Bilet ve sertifika adına düzenlenir; adın soyadın profilinden alınır.</p><a class="btn-slant" href="hesap?geri=${encodeURIComponent('etkinlikler#' + e.id)}">Profilini oluştur →</a>`;
  if (e.katilimci === 'uye' && uyeKabul === false) return `${head}${auth}<h2>Üyelere özel<span class="dot">.</span></h2><p class="note">Bu etkinliğe yalnızca üyeliği kabul edilmiş TBS üyeleri kayıt olabilir. <a href="basvuru" style="text-decoration:underline">Üyelik başvurusu →</a></p>`;
  const f = full(e);
  return `${head}${auth}<h2>${f ? 'Kontenjan doldu' : 'Yerini ayırt'}<span class="dot">.</span></h2>
    <p class="note">${f ? 'Yedek listeye yazılabilirsin; yer açılırsa kaydın onaylanır.' : `${esc(profil.ad)} ${esc(profil.soyad)} adına kayıt olacaksın. ${e.tur !== 'yuzyuze' ? 'Katılım linki kayıttan sonra görünür.' : 'Girişte QR biletini göstermen yeterli.'}`}</p>
    <button type="button" class="btn-slant" id="evReg" data-durum="${f ? 'yedek' : 'kayitli'}">${f ? 'Yedek listeye yazıl' : 'Kayıt ol'}</button><p class="auth-msg" id="evMsg" role="status"></p>`;
}
function renderDetail(e) {
  parkAuth();
  const a = D(e.baslangic), b = D(e.bitis), img = safeImg(e.kapak), spk = Array.isArray(e.konusmacilar) ? e.konusmacilar.filter(x => x && x.ad) : [];
  root.innerHTML = `<a class="ev-back link" href="#">← Tüm etkinlikler</a>
   <div class="ev-detail">
    <article class="ev-main">${img ? `<div class="ev-cover"><img src="${img}" alt=""></div>` : ''}
     <div class="in"><span class="ev-tag ${e.tur}">${TUR[e.tur]}</span>${e.katilimci === 'uye' ? '<span class="ev-tag">Üyelere özel</span>' : ''}${e.sertifika ? '<span class="ev-tag ok">Sertifikalı</span>' : ''}
      <h1>${esc(e.baslik)}<span class="dot">.</span></h1>
      <dl class="ev-facts"><div><dt>Tarih</dt><dd>${esc(fRange(a, b))}</dd></div>
       <div><dt>Yer</dt><dd>${e.tur === 'webinar' ? 'Çevrim içi · link kayıt olanlara gösterilir' : esc(e.yer || '—')}${e.tur === 'hibrit' ? '<br>+ çevrim içi katılım (link kayıt olanlara)' : ''}</dd></div>
       <div><dt>Kontenjan</dt><dd id="evCap">${e.kontenjan > 0 ? `${sayac[e.id] || 0} / ${e.kontenjan} kayıt` : `${sayac[e.id] || 0} kayıt · sınırsız`}</dd></div></dl>
      ${spk.length ? `<div class="ev-spk">${spk.map(s => `<div><b>${esc(s.ad)}</b>${s.unvan ? `<small>${esc(s.unvan)}</small>` : ''}</div>`).join('')}</div>` : ''}
      <div class="ev-desc">${paras(e.aciklama)}</div></div></article>
    <aside class="ev-box" id="evBox">${boxHtml(e)}</aside>
   </div>`;
  document.title = `${e.baslik} — TBS Etkinlikler`;
  afterBox(e);
  if (sayacFor !== e.id) {
    sayacUnsub && sayacUnsub(); sayacFor = e.id;
    sayacUnsub = F.F.onSnapshot(F.F.doc(F.db, 'etkinlikler', e.id, 'sayac', 'kayit'), d => {
      sayac[e.id] = d.exists() ? d.data().n || 0 : 0;
      const c = $('#evCap'); if (c) c.textContent = e.kontenjan > 0 ? `${sayac[e.id]} / ${e.kontenjan} kayıt` : `${sayac[e.id]} kayıt · sınırsız`;
      const r = $('#evReg'); if (r && (r.dataset.durum === 'yedek') !== full(e)) refreshBox(e);
    }, () => {});
  }
}
function refreshBox(e) { const box = $('#evBox'); if (!box) return; parkAuth(); box.innerHTML = boxHtml(e); afterBox(e); }
async function afterBox(e) {
  placeAuth();
  const k = kayit[e.id];
  const qi = $('#tkQr');
  if (qi && k) { const t = `TBS-ETK|${e.id}|${user.uid}|${k.bilet}`; qi.src = qrCache[t] || (qrCache[t] = await qrDataUrl(t, 6).catch(() => '')); }
  if (k && k.durum === 'kayitli' && e.tur !== 'yuzyuze' && baglanti[e.id] === undefined && !isPast(e)) {
    try { const d = await F.F.getDoc(F.F.doc(F.db, 'etkinlikler', e.id, 'gizli', 'baglanti')); baglanti[e.id] = d.exists() ? okLink(d.data().link) : ''; } catch (err) { baglanti[e.id] = ''; }
    if (baglanti[e.id]) refreshBox(e);
  }
  const cb = $('#evCert');
  if (cb && k.sertifikaKod) {
    try {
      const c = certs[k.sertifikaKod] || (certs[k.sertifikaKod] = (await F.F.getDoc(F.F.doc(F.db, 'sertifikalar', k.sertifikaKod))).data());
      const file = c ? okFile(c.dosya) : '';
      cb.innerHTML = `<b>🎓 Sertifikan hazır</b>${file && file.startsWith('data:image') ? `<img src="${file}" alt="Sertifika">` : ''}
        <div class="ev-acts">${file ? `<a href="${file}" download="${esc(k.sertifikaKod)}.${file.startsWith('data:application/pdf') ? 'pdf' : 'jpg'}">Sertifikayı indir ↓</a>` : ''}<a href="dogrula?kod=${encodeURIComponent(k.sertifikaKod)}" target="_blank">Doğrulama sayfası ↗</a></div><small class="note">Kod: ${esc(k.sertifikaKod)}</small>`;
    } catch (err) { cb.innerHTML = '<b>🎓 Sertifikan hazır</b><p class="note">Yüklenemedi, sayfayı yenile.</p>'; }
  }
}
function render() {
  const id = decodeURIComponent(location.hash.slice(1)), e = id && events.find(x => x.id === id);
  if (e) renderDetail(e); else { if (sayacUnsub) { sayacUnsub(); sayacUnsub = null; sayacFor = null; } renderList(); }
}
const current = () => { const id = decodeURIComponent(location.hash.slice(1)); return id && events.find(x => x.id === id); };

/* ---------- eylemler ---------- */
root.addEventListener('click', async ev => {
  const fb = ev.target.closest('[data-f]'); if (fb) { filt = fb.dataset.f; renderList(); return; }
  const e = current(); if (!e) return;
  const S = F.F;
  if (ev.target.closest('#evReg')) {
    const btn = $('#evReg'), m = $('#evMsg'), durum = btn.dataset.durum; btn.disabled = true; btn.classList.add('loading');
    const data = { uid: user.uid, ad: `${profil.ad} ${profil.soyad}`, kullaniciAdi: profil.kullaniciAdi, eposta: user.email, durum, bilet: genBilet(), katildi: false, olusturuldu: S.serverTimestamp() };
    try {
      const b = S.writeBatch(F.db);
      b.set(S.doc(F.db, 'etkinlikler', e.id, 'kayitlar', user.uid), data);
      if (durum === 'kayitli') b.update(S.doc(F.db, 'etkinlikler', e.id, 'sayac', 'kayit'), { n: S.increment(1) });
      await b.commit();
      kayit[e.id] = { ...data }; refreshBox(e);
    } catch (err) {
      btn.disabled = false; btn.classList.remove('loading');
      if (err.code === 'permission-denied') {
        try { const d = await S.getDoc(S.doc(F.db, 'etkinlikler', e.id, 'sayac', 'kayit')); sayac[e.id] = d.exists() ? d.data().n : 0; } catch (x) {}
        if (durum === 'kayitli' && full(e)) { refreshBox(e); const mm = $('#evMsg'); if (mm) { mm.textContent = 'Kontenjan az önce doldu. Yedek listeye yazılabilirsin.'; mm.className = 'auth-msg bad'; } return; }
        m.textContent = 'Kayıt yapılamadı: kayıtlar kapanmış ya da bu hesabın kayıt hakkı yok olabilir.'; m.className = 'auth-msg bad';
      } else { m.textContent = authError(err); m.className = 'auth-msg bad'; }
    }
    return;
  }
  const c = ev.target.closest('#evCancel');
  if (c) {
    if (!c.dataset.arm) { c.dataset.arm = 1; c.textContent = 'Emin misin? Tekrar bas'; setTimeout(() => { if (c.isConnected) { delete c.dataset.arm; c.textContent = 'Kaydımı iptal et'; } }, 4000); return; }
    c.disabled = true; const k = kayit[e.id];
    try {
      const b = S.writeBatch(F.db);
      b.delete(S.doc(F.db, 'etkinlikler', e.id, 'kayitlar', user.uid));
      if (k.durum === 'kayitli') b.update(S.doc(F.db, 'etkinlikler', e.id, 'sayac', 'kayit'), { n: S.increment(-1) });
      await b.commit(); kayit[e.id] = null; delete baglanti[e.id]; refreshBox(e);
    } catch (err) { c.disabled = false; c.textContent = authError(err); }
  }
});
root.addEventListener('submit', async ev => {
  const f = ev.target.closest('#evKod'); if (!f) return; ev.preventDefault();
  const e = current(), S = F.F, code = f.querySelector('input').value.trim().toUpperCase(), m = $('#evKodMsg'), btn = f.querySelector('button');
  if (!/^[A-Z2-9]{6}$/.test(code)) { m.textContent = 'Kod 6 karakter olmalı.'; return; }
  btn.disabled = true;
  try {
    await S.updateDoc(S.doc(F.db, 'etkinlikler', e.id, 'kayitlar', user.uid), { katildi: true, katilimZamani: S.serverTimestamp(), yontem: 'kod', yoklamaKodu: code });
    Object.assign(kayit[e.id], { katildi: true, yontem: 'kod' }); refreshBox(e);
  } catch (err) { btn.disabled = false; m.textContent = err.code === 'permission-denied' ? 'Kod hatalı ya da yoklama şu an açık değil.' : authError(err); }
});
addEventListener('hashchange', () => { render(); scrollTo({ top: 0 }); });

/* ---------- kullanıcı ---------- */
async function onUser(u, Fb) {
  F = Fb || F; user = u && isVerified(u) ? u : null; profil = undefined; uyeKabul = null;
  for (const k in kayit) delete kayit[k]; for (const k in baglanti) delete baglanti[k];
  if (user) {
    if (events.length) render();
    const S = F.F;
    try { const d = await S.getDoc(S.doc(F.db, 'profiller', user.uid)); profil = d.exists() ? d.data() : null; } catch (e) { profil = null; }
    if (events.some(e => e.katilimci === 'uye')) { try { const b = await S.getDoc(S.doc(F.db, 'basvurular', user.uid)); uyeKabul = b.exists() && b.data().durum === 'kabul'; } catch (e) { uyeKabul = false; } }
    await Promise.all(events.map(async e => { try { const d = await S.getDoc(S.doc(F.db, 'etkinlikler', e.id, 'kayitlar', user.uid)); kayit[e.id] = d.exists() ? d.data() : null; } catch (err) { kayit[e.id] = null; } }));
  }
  if (events.length) render();
}

(async () => {
  const Fb = await startAuth(onUser);
  if (!Fb) { root.innerHTML = '<div class="ev-empty">Etkinlikler şu an yüklenemedi. Sayfayı yenile.</div>'; return; }
  F = Fb; const S = F.F;
  try {
    const snap = await S.getDocs(S.query(S.collection(F.db, 'etkinlikler'), S.where('yayinda', '==', true)));
    events = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => D(a.baslangic) - D(b.baslangic));
    await Promise.all(events.filter(e => !isPast(e)).map(async e => { try { const d = await S.getDoc(S.doc(F.db, 'etkinlikler', e.id, 'sayac', 'kayit')); sayac[e.id] = d.exists() ? d.data().n || 0 : 0; } catch (x) { sayac[e.id] = 0; } }));
    if (user) await onUser(user, F); else render();
    if (!events.length) render();
  } catch (err) { root.innerHTML = `<div class="ev-empty">Etkinlikler yüklenemedi: ${esc(authError(err))}</div>`; }
})();
