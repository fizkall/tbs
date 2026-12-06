/* TBS — Yönetim paneli: başvuruları listele, incele, durum güncelle, CSV indir */
import { fb, ready, authError, googleLogin, checkAdmin } from './fb.js?v=202612062136';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const Q = window.TBS_Q || [];
const DURUM = { yeni: 'Yeni', inceleniyor: 'İnceleniyor', kabul: 'Kabul', red: 'Red' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = ts => { const d = ts && ts.toDate ? ts.toDate() : null; return d ? d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'; };
const fmtD = ts => { const d = ts && ts.toDate ? ts.toDate() : null; return d ? d.toLocaleDateString('tr-TR') : '—'; };
const views = ['admLoading', 'admNoConfig', 'admLogin', 'admDenied', 'admApp'];
const view = v => views.forEach(k => { const el = $('#' + k); if (el) el.hidden = k !== v; });
const toast = t => { const el = $('#admToast'); el.textContent = t; el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2400); };

let F, unsub = null, rows = [], openId = null, contentInit = false;

/* ---------- sekmeler ---------- */
const TABS = { basvurular: 'tabBasvuru', temsilcilikler: 'tabTem', haberler: 'tabHaber', sertifikalar: 'tabSert', gorusler: 'tabGorus', secimler: 'tabSecim', yoneticiler: 'tabYon' };
function setKind(kind) {
  $$('[data-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === kind)));
  $('#kindHaber').hidden = kind !== 'haber'; $('#kindBlog').hidden = kind !== 'blog';
}
$$('[data-kind]').forEach(b => b.addEventListener('click', () => setKind(b.dataset.kind)));
function setTab(k) {
  if (k === 'blog') { setKind('blog'); k = 'haberler'; }
  if (!TABS[k]) k = 'basvurular';
  Object.entries(TABS).forEach(([n, id]) => { $('#' + id).hidden = n !== k; });
  $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === k)));
  if (location.hash.slice(1) !== k) history.replaceState(null, '', '#' + k);
  window.dispatchEvent(new Event('resize'));
}
$$('[data-tab]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
window.addEventListener('hashchange', () => setTab(location.hash.slice(1)));
setTab(location.hash.slice(1));

async function boot() {
  if (!ready()) return view('admNoConfig');
  view('admLoading');
  try { F = await Promise.race([fb(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))]); }
  catch (e) { $('#admNoConfig h1').innerHTML = 'Firebase yüklenemedi<span class="dot">.</span>'; $('#admNoConfig p').textContent = 'Firebase kütüphanesi indirilemedi. İnternet bağlantını ya da tarayıcının reklam/izleyici engelleyicisini (Brave Shields vb.) kontrol edip sayfayı yenile.'; return view('admNoConfig'); }
  // getRedirectResult bazı tarayıcılarda (Brave, 3. taraf çerez engeli) asılı kalabiliyor → beklemeden çalıştır
  F.A.getRedirectResult(F.auth).catch(e => { $('#lMsg').textContent = authError(e); });
  let first = true;
  const fallback = setTimeout(() => { if (first && !$('#admLoading').hidden) view('admLogin'); }, 6000);
  F.A.onAuthStateChanged(F.auth, async u => {
    first = false; clearTimeout(fallback);
    if (unsub) { unsub(); unsub = null; }
    if (!u) return view('admLogin');
    $$('.admEmail').forEach(e => e.textContent = u.email);
    const pw = u.providerData.some(p => p.providerId === 'password');
    if (pw && !u.emailVerified) { $('#deniedWhy').textContent = 'E-posta adresin doğrulanmamış. Google ile giriş yap ya da e-postandaki doğrulama bağlantısına tıkla.'; return view('admDenied'); }
    if (!(await checkAdmin(F, u))) { $('#deniedWhy').innerHTML = `<b>${esc(u.email)}</b> yönetici listesinde değil.`; return view('admDenied'); }
    view('admApp'); listen(); initBakim();
  });
}

/* ---------- giriş ---------- */
$('#lGoogle').addEventListener('click', async () => {
  $('#lMsg').textContent = '';
  if (!F) { $('#lMsg').textContent = 'Firebase henüz yüklenmedi, birkaç saniye sonra tekrar dene.'; return; }
  try { await googleLogin(F); } catch (e) { $('#lMsg').textContent = authError(e) + (e && e.code ? '' : ' ' + (e && e.message || '')); console.error(e); }
});
$('#lForm').addEventListener('submit', async e => {
  e.preventDefault(); $('#lMsg').textContent = '';
  try { await F.A.signInWithEmailAndPassword(F.auth, $('#lMail').value.trim(), $('#lPass').value); }
  catch (err) { $('#lMsg').textContent = authError(err); }
});
$('#lForgot').addEventListener('click', async () => {
  const m = $('#lMail').value.trim(); if (!m) { $('#lMsg').textContent = 'Önce e-posta adresini yaz.'; return; }
  try { await F.A.sendPasswordResetEmail(F.auth, m); $('#lMsg').textContent = 'Şifre sıfırlama bağlantısı gönderildi.'; } catch (e) { $('#lMsg').textContent = authError(e); }
});
$$('.js-out').forEach(b => b.addEventListener('click', () => F.A.signOut(F.auth)));

/* ---------- bakım modu ---------- */
let bakimInit = false, bakimState = { bakim: false };
function initBakim() {
  if (bakimInit) return; bakimInit = true;
  const box = $('#siteStatus'), btn = $('#ssToggle');
  const paint = () => {
    const on = !!bakimState.bakim;
    box.dataset.on = on ? '1' : '0';
    $('#ssTitle').textContent = on ? 'Site bakımda' : 'Site yayında';
    $('#ssSub').textContent = on
      ? 'Ziyaretçiler bakım ekranını görüyor. Yöneticiler siteyi görmeye devam eder.' + (bakimState.guncelleyen ? ' · Açan: ' + bakimState.guncelleyen : '')
      : 'Ziyaretçiler siteyi normal şekilde görüyor.';
    btn.textContent = on ? 'Siteyi yayına al' : 'Siteyi bakıma al';
    if (document.activeElement !== $('#ssMesaj')) $('#ssMesaj').value = bakimState.mesaj || '';
    if (document.activeElement !== $('#ssDonus')) $('#ssDonus').value = bakimState.donus || '';
  };
  F.F.onSnapshot(F.F.doc(F.db, 'ayarlar', 'site'), snap => { bakimState = snap.exists() ? snap.data() : { bakim: false }; paint(); },
    err => { $('#ssSub').textContent = 'Bakım durumu okunamadı: ' + authError(err); });
  let armed = false, t;
  btn.addEventListener('click', async () => {
    const next = !bakimState.bakim;
    if (next && !armed) { armed = true; btn.classList.add('armed'); btn.textContent = 'Emin misin? Tekrar bas'; t = setTimeout(() => { armed = false; btn.classList.remove('armed'); paint(); }, 3500); return; }
    clearTimeout(t); armed = false; btn.classList.remove('armed');
    btn.disabled = true;
    try {
      await F.F.setDoc(F.F.doc(F.db, 'ayarlar', 'site'), {
        bakim: next, mesaj: $('#ssMesaj').value.trim().slice(0, 300), donus: $('#ssDonus').value.trim().slice(0, 60),
        guncelleyen: F.auth.currentUser ? F.auth.currentUser.email : '', guncellendi: F.F.serverTimestamp()
      });
      toast(next ? 'Site bakıma alındı' : 'Site yeniden yayında');
    } catch (e) { toast(authError(e)); }
    btn.disabled = false;
  });
  ['#ssMesaj', '#ssDonus'].forEach(id => $(id).addEventListener('change', async () => {
    if (!bakimState.bakim) return;
    try { await F.F.setDoc(F.F.doc(F.db, 'ayarlar', 'site'), { ...bakimState, mesaj: $('#ssMesaj').value.trim().slice(0, 300), donus: $('#ssDonus').value.trim().slice(0, 60), guncellendi: F.F.serverTimestamp() }); toast('Bakım mesajı güncellendi'); }
    catch (e) { toast(authError(e)); }
  }));
}

/* ---------- canlı liste ---------- */
function listen() {
  const q = F.F.query(F.F.collection(F.db, 'basvurular'), F.F.orderBy('olusturuldu', 'desc'));
  unsub = F.F.onSnapshot(q, snap => {
    rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (!contentInit) { contentInit = true; import('./yonetim-icerik.js?v=202612062136').then(m => m.initContent(F, toast, authError)).catch(e => { console.error(e); toast('İçerik editörü yüklenemedi'); }); import('./yonetim-ek.js?v=202612062136').then(m => m.initEk(F, toast, authError)).catch(e => { console.error(e); toast('Ek sekmeler yüklenemedi'); }); }
    fillAreas(); render();
    if (openId) { const r = rows.find(x => x.id === openId); r ? openDetail(r.id, true) : closeDetail(); }
  }, err => {
    if (err && err.code === 'permission-denied') {
      unsub && unsub(); unsub = null;
      $('#deniedWhy').innerHTML = `<b>${esc(F.auth.currentUser && F.auth.currentUser.email)}</b> ile giriş yapıldı ama Firestore başvuruları okumaya izin vermedi (permission-denied). Firestore kurallarının yayınlandığından emin ol.`;
      return view('admDenied');
    }
    $('#admList').innerHTML = `<tr><td colspan="7" class="empty">Liste yüklenemedi: ${esc(authError(err))}</td></tr>`;
  });
  initMap();
}
function fillAreas() {
  const sel = $('#fArea'), cur = sel.value;
  const set = [...new Set(rows.map(r => r.calismaAlani).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  sel.innerHTML = '<option value="">Tüm alanlar</option>' + set.map(a => `<option${a === cur ? ' selected' : ''}>${esc(a)}</option>`).join('');
}
function filtered() {
  const t = $('#fSearch').value.trim().toLocaleLowerCase('tr'), d = $('#fDurum').value, a = $('#fArea').value;
  return rows.filter(r => (!d || (r.durum || 'yeni') === d) && (!a || r.calismaAlani === a) &&
    (!t || [r.ad, r.eposta, r.telefon, r.il, r.okul, r.bolum].join(' ').toLocaleLowerCase('tr').includes(t)));
}
function render() {
  const c = { all: rows.length, yeni: 0, inceleniyor: 0, kabul: 0, red: 0 };
  rows.forEach(r => c[r.durum || 'yeni']++);
  Object.entries(c).forEach(([k, v]) => { const el = $(`[data-stat="${k}"]`); if (el) el.textContent = v; });
  const list = filtered();
  $('#fCount').textContent = `${list.length} kayıt`;
  drawMap();
  $('#admList').innerHTML = list.length ? list.map(r => `
    <tr data-id="${esc(r.id)}" tabindex="0">
      <td><b>${esc(r.ad)}</b><small>${esc(r.eposta)}</small></td>
      <td>${esc(r.yas || '')}</td>
      <td>${esc(r.il)}</td>
      <td>${esc(r.ogrenim)}<small>${esc(r.okul)}</small></td>
      <td>${esc(r.calismaAlani)}</td>
      <td><span class="pill" data-d="${esc(r.durum || 'yeni')}">${DURUM[r.durum || 'yeni']}</span></td>
      <td>${fmt(r.olusturuldu)}</td>
    </tr>`).join('') : `<tr><td colspan="7" class="empty">${rows.length ? 'Filtreye uyan başvuru yok.' : 'Henüz başvuru yok.'}</td></tr>`;
}
/* ---------- harita ---------- */
let map = null, layer = null;
const norm = t => String(t || '').trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ').replace(/^(il|şehir)\s*:\s*/, '');
const where = il => {
  if (norm(il) === 'kktc' || norm(il).includes('kıbrıs')) return ['kktc', [35.25, 33.6]];
  const Y = window.TBS_YERLER || {}, n = norm(il);
  if (Y[n]) return [n, Y[n]];
  const first = n.split(/[\s,/-]+/)[0];
  if (Y[first]) return [first, Y[first]];
  const k = Object.keys(Y).find(k => n.includes(k));
  return k ? [k, Y[k]] : null;
};
async function initMap() {
  if (map || !window.L) return;
  map = L.map('admMap', { worldCopyJump: false, scrollWheelZoom: false, minZoom: 1.5, zoomSnap: 0.25, attributionControl: false }).setView([39, 35], 5);
  try {
    const { loadGeo } = await import('./harita.js?v=202612062136');
    const { tr, dunya } = await loadGeo();
    L.geoJSON(dunya, { style: { color: '#ffffff', weight: 0.6, fillColor: '#d5d8df', fillOpacity: 1 }, interactive: false }).addTo(map);
    L.geoJSON(tr, { style: f => ({ color: '#ffffff', weight: 0.8, fillColor: f.properties.bg ? '#e7e9ee' : '#c9cdd6', fillOpacity: 1 }), interactive: false }).addTo(map);
  } catch (e) { console.error(e); }
  layer = L.layerGroup().addTo(map);
  map.on('click', () => map.scrollWheelZoom.enable());
  $('#mapWorld').addEventListener('click', () => map.fitBounds([[-50, -165], [75, 190]]));
  $('#mapTr').addEventListener('click', () => map.setView([39, 35], 5));
  drawMap();
}
function drawMap() {
  if (!map) return;
  layer.clearLayers();
  const g = {}, miss = [];
  filtered().forEach(r => { const w = where(r.il); if (!w) { if (r.il) miss.push(r.il); return; } (g[w[0]] = g[w[0]] || { ll: w[1], n: 0, names: [], label: r.il }).n++; g[w[0]].names.push(r.ad); });
  const max = Math.max(1, ...Object.values(g).map(x => x.n));
  Object.entries(g).forEach(([k, x]) => {
    const rad = 7 + 18 * Math.sqrt(x.n / max);
    const m = L.circleMarker(x.ll, { radius: rad, color: '#c01a20', weight: 2, fillColor: '#e3242b', fillOpacity: .55 }).addTo(layer);
    m.bindTooltip(`<b>${esc(x.label)}</b> · ${x.n} başvuru`, { direction: 'top' });
    m.on('click', () => { $('#fSearch').value = x.label; render(); document.querySelector('.tbl-wrap').scrollIntoView({ behavior: 'smooth' }); });
    if (x.n > 1) L.marker(x.ll, { icon: L.divIcon({ className: 'map-n', html: x.n, iconSize: [24, 24] }), interactive: false }).addTo(layer);
  });
  $('#mapInfo').textContent = `${Object.keys(g).length} konum` + (miss.length ? ` · konumu bulunamayan ${miss.length} kayıt (${[...new Set(miss)].slice(0, 4).join(', ')}${miss.length > 4 ? '…' : ''})` : '');
}
['#fSearch', '#fDurum', '#fArea'].forEach(s => $(s).addEventListener('input', render));
$$('[data-filter]').forEach(b => b.addEventListener('click', () => { $('#fDurum').value = b.dataset.filter; render(); }));
$('#admList').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) openDetail(tr.dataset.id); });
$('#admList').addEventListener('keydown', e => { if (e.key === 'Enter') { const tr = e.target.closest('tr[data-id]'); if (tr) openDetail(tr.dataset.id); } });

/* ---------- detay ---------- */
function answerHtml(v) {
  if (Array.isArray(v)) return '<ul>' + v.map(x => `<li>${esc(x.replace(/^\* /, ''))}</li>`).join('') + '</ul>';
  return esc(v).replace(/\n/g, '<br>');
}
function openDetail(id, keepScroll) {
  const r = rows.find(x => x.id === id); if (!r) return;
  openId = id;
  const p = $('#drawer');
  $('#dName').textContent = r.ad || '—';
  $('#dMail').textContent = r.eposta; $('#dMail').href = 'mailto:' + r.eposta;
  $('#dTel').textContent = r.telefon || '—'; $('#dTel').href = 'tel:' + (r.telefon || '').replace(/\s/g, '');
  $('#dDurum').value = r.durum || 'yeni';
  if (document.activeElement !== $('#dNot')) $('#dNot').value = r.not || '';
  $('#dMeta').innerHTML = `<div><dt>Başvuru</dt><dd>${fmt(r.olusturuldu)}</dd></div><div><dt>Güncelleme</dt><dd>${fmt(r.guncellendi)}</dd></div><div><dt>Otomatik silinme</dt><dd>${fmtD(r.silinecek)}</dd></div><div><dt>Fotoğraf/video izni</dt><dd>${r.fotoIzni ? 'Var' : 'Yok'}</dd></div>`;
  const y = r.yanitlar || {};
  let html = '', lastStep = null;
  Q.forEach(q => {
    if (q.step !== lastStep) { html += `<h4>${esc(q.step)}</h4>`; lastStep = q.step; }
    const v = y[q.id];
    html += `<div class="qa"><dt>${esc(q.title)}</dt><dd>${v == null || v === '' ? '<span class="na">—</span>' : answerHtml(v)}</dd></div>`;
  });
  $('#dAnswers').innerHTML = html;
  p.hidden = false; document.body.classList.add('drawer-open');
  if (!keepScroll) $('#drawer .dr-body').scrollTop = 0;
}
function closeDetail() { openId = null; $('#drawer').hidden = true; document.body.classList.remove('drawer-open'); }
$$('.js-close').forEach(b => b.addEventListener('click', closeDetail));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#drawer').hidden) closeDetail(); });

async function update(fields, ok) {
  try { await F.F.updateDoc(F.F.doc(F.db, 'basvurular', openId), { ...fields, guncellendi: F.F.serverTimestamp() }); toast(ok); }
  catch (e) { toast(authError(e)); }
}
$('#dDurum').addEventListener('change', e => update({ durum: e.target.value }, 'Durum güncellendi'));
$('#dSaveNot').addEventListener('click', () => update({ not: $('#dNot').value.slice(0, 2000) }, 'Not kaydedildi'));

/* silme (KVKK silme talebi) — sayfa içi onay */
$('#dDelete').addEventListener('click', () => { $('#confirm').hidden = false; $('#cName').textContent = $('#dName').textContent; $('#cInput').value = ''; $('#cInput').focus(); });
$('#cCancel').addEventListener('click', () => $('#confirm').hidden = true);
$('#cOk').addEventListener('click', async () => {
  if ($('#cInput').value.trim().toLocaleUpperCase('tr') !== 'SİL') { $('#cInput').focus(); return; }
  try { await F.F.deleteDoc(F.F.doc(F.db, 'basvurular', openId)); $('#confirm').hidden = true; closeDetail(); toast('Başvuru silindi'); }
  catch (e) { toast(authError(e)); }
});

/* ---------- CSV ---------- */
$('#csvBtn').addEventListener('click', () => {
  const list = filtered();
  const head = ['Başvuru tarihi', 'Durum', 'Ad Soyad', 'E-posta', 'Telefon', 'Yaş', 'İl', 'Öğrenim', 'Okul', 'Bölüm', 'Çalışma alanı', 'Fotoğraf izni', 'Not', ...Q.map(q => q.title)];
  const cell = v => { v = Array.isArray(v) ? v.join(' | ') : (v ?? ''); v = String(v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const lines = [head.map(cell).join(';')].concat(list.map(r => [fmt(r.olusturuldu), DURUM[r.durum || 'yeni'], r.ad, r.eposta, r.telefon, r.yas, r.il, r.ogrenim, r.okul, r.bolum, r.calismaAlani, r.fotoIzni ? 'Var' : 'Yok', r.not, ...Q.map(q => (r.yanitlar || {})[q.id])].map(cell).join(';')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `tbs-basvurular-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

boot();
