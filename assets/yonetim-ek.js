/* TBS Yönetim — Blog, Sertifikalar, Görüşler, Yöneticiler sekmeleri */
import { shrinkImage, armDelete } from './yonetim-icerik.js?v=202612111740';
import { qrDataUrl } from './qr.js?v=202612111740';

const $ = (s, r = document) => r.querySelector(s);
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);
const tsToInput = ts => ts && ts.toDate ? new Date(ts.toDate().getTime() - ts.toDate().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) : today();
const fmtD = ts => ts && ts.toDate ? ts.toDate().toLocaleDateString('tr-TR') : '—';
const fmtDT = ts => ts && ts.toDate ? ts.toDate().toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const inputToTs = (S, v) => S.Timestamp.fromDate(v ? new Date(v + 'T12:00:00') : new Date());
const trLower = s => String(s || '').toLocaleLowerCase('tr');
function downloadCsv(name, rows) {
  const csv = '﻿' + rows.map(r => r.map(v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }).join(';')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function initEk(F, toast, authError) {
  const S = F.F, me = () => (F.auth.currentUser && F.auth.currentUser.email || '').toLowerCase();
  initBlog(F, S, toast, authError, me);
  initCert(F, S, toast, authError, me);
  initGorus(F, S, toast, authError);
  initYon(F, S, toast, authError, me);
  initSecim(F, toast, authError);
  initPrf(F, toast, authError);
  initYrm(F, toast, authError);
  import('./yonetim-dergi.js?v=202612111740').then(m => { m.initDergi(F, toast, authError); m.initIst(F, toast, authError); }).catch(() => toast('Dergi/İstatistik sekmesi yüklenemedi'));
  import('./yonetim-kart.js?v=202612111740').then(m => m.initKart(F, toast, authError)).catch(() => toast('Kart sekmesi yüklenemedi'));
  import('./yonetim-aday.js?v=202612111740').then(m => m.initAday(F, toast, authError)).catch(() => toast('Aday başvuruları yüklenemedi'));
  import('./yonetim-etkinlik.js?v=202612111740').then(m => m.initEtk(F, toast, authError)).catch(() => toast('Etkinlik sekmesi yüklenemedi'));
}

/* =============== BLOG =============== */
function initBlog(F, S, toast, authError, me) {
  const form = $('#blogForm');
  let posts = [], edit = null, foto = '';
  const setFoto = v => { foto = safeImg(v); $('#bFotoPrev').innerHTML = foto ? `<img src="${foto}" alt="Önizleme">` : '<span>Kapak görseli yok</span>'; $('#bFotoDel').hidden = !foto; };
  function fresh() {
    edit = null; form.reset(); $('#bTarih').value = today(); $('#bYayinda').checked = true; setFoto('');
    $('#bDel').hidden = true; $('#bView').hidden = true; $('#blogFormTitle').textContent = 'Yeni yazı'; render();
  }
  function fill(p) {
    edit = p.id;
    $('#bBaslik').value = p.baslik || ''; $('#bOzet').value = p.ozet || ''; $('#bIcerik').value = p.icerik || '';
    $('#bYazar').value = p.yazar || ''; $('#bKategori').value = p.kategori || ''; $('#bTarih').value = tsToInput(p.tarih);
    $('#bYayinda').checked = !!p.yayinda; setFoto(p.foto);
    $('#bDel').hidden = false; $('#bView').hidden = !p.yayinda; $('#bView').href = 'blog#' + p.id;
    $('#blogFormTitle').textContent = 'Yazıyı düzenle'; render();
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function render() {
    $('#bKatList').innerHTML = [...new Set(posts.map(p => p.kategori).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('');
    $('#blogAdmList').innerHTML = posts.length ? posts.map(p => `<tr data-id="${esc(p.id)}" tabindex="0" class="${edit === p.id ? 'on' : ''}">
      <td>${safeImg(p.foto) ? `<img class="mini wide" src="${safeImg(p.foto)}" alt="">` : '<span class="mini wide"></span>'}</td>
      <td><b>${esc(p.baslik)}</b><small>${esc(p.yazar || '')}${p.kategori ? ' · ' + esc(p.kategori) : ''}</small></td>
      <td>${fmtD(p.tarih)}</td>
      <td><span class="pill" data-d="${p.yayinda ? 'kabul' : 'red'}">${p.yayinda ? 'Yayında' : 'Taslak'}</span></td></tr>`).join('')
      : '<tr><td colspan="4" class="empty">Henüz yazı yok.</td></tr>';
  }
  $('#blogAdmList').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) fill(posts.find(p => p.id === tr.dataset.id)); });
  $('#bNew').addEventListener('click', fresh);
  $('#bFoto').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { setFoto(await shrinkImage(f, { max: 1600, limit: 700000 })); } catch (err) { toast(err.message); }
    e.target.value = '';
  });
  $('#bFotoDel').addEventListener('click', () => setFoto(''));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const baslik = $('#bBaslik').value.trim(), ozet = $('#bOzet').value.trim(), icerik = $('#bIcerik').value.trim(), yazar = $('#bYazar').value.trim();
    if (baslik.length < 3) return toast('Başlık yaz.');
    if (ozet.length < 10) return toast('Özet en az 10 karakter olmalı.');
    if (icerik.length < 50) return toast('Makale metni en az 50 karakter olmalı.');
    if (yazar.length < 2) return toast('Yazar adını yaz.');
    const data = {
      baslik, ozet, icerik, yazar, kategori: $('#bKategori').value.trim().slice(0, 40), foto,
      tarih: inputToTs(S, $('#bTarih').value), yayinda: $('#bYayinda').checked,
      ekleyen: me(), guncellendi: S.serverTimestamp()
    };
    const btn = $('#bSave'); btn.disabled = true;
    try {
      if (edit) await S.updateDoc(S.doc(F.db, 'makaleler', edit), data);
      else { const r = await S.addDoc(S.collection(F.db, 'makaleler'), { ...data, olusturuldu: S.serverTimestamp() }); edit = r.id; }
      toast(data.yayinda ? 'Yazı yayınlandı' : 'Taslak kaydedildi');
      $('#bDel').hidden = false; $('#bView').hidden = !data.yayinda; $('#bView').href = 'blog#' + edit; $('#blogFormTitle').textContent = 'Yazıyı düzenle';
    } catch (err) { toast(authError(err)); }
    btn.disabled = false;
  });
  armDelete($('#bDel'), async () => {
    try { await S.deleteDoc(S.doc(F.db, 'makaleler', edit)); toast('Yazı silindi'); fresh(); } catch (err) { toast(authError(err)); }
  });
  S.onSnapshot(S.collection(F.db, 'makaleler'), snap => {
    posts = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.tarih?.toMillis?.() || 0) - (a.tarih?.toMillis?.() || 0));
    render();
  }, err => { $('#blogAdmList').innerHTML = `<tr><td colspan="4" class="empty">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</td></tr>`; });
  fresh();
}

/* =============== SERTİFİKALAR =============== */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 0/O, 1/I karışmasın
function genKod() {
  const b = new Uint8Array(8); crypto.getRandomValues(b);
  const s = [...b].map(x => ALPHA[x % 32]).join('');
  return `TBS-${s.slice(0, 4)}-${s.slice(4)}`;
}
const verifyUrl = kod => new URL('dogrula?kod=' + kod, location.href).href;
function initCert(F, S, toast, authError, me) {
  const form = $('#certForm');
  let certs = [], edit = null, kod = '', file = '', search = '';
  const setFile = v => {
    file = v || '';
    $('#cFilePrev').innerHTML = !file ? '<span>Belge yok</span>' : file.startsWith('data:application/pdf') ? '<span style="font-weight:800;color:var(--text)">PDF ✓</span>' : `<img src="${safeImg(file)}" alt="Önizleme">`;
    $('#cFileDel').hidden = !file;
  };
  async function setKod(k) {
    kod = k; $('#cKod').textContent = k; $('#cView').href = 'dogrula?kod=' + k; $('#cQrDl').download = k + '-qr.png';
    $('#cQr').innerHTML = '';
    try { const u = await qrDataUrl(verifyUrl(k)); if (kod !== k) return; $('#cQr').innerHTML = `<img src="${u}" alt="QR: ${esc(k)}">`; $('#cQrDl').href = u; $('#cQrDl').hidden = false; }
    catch (e) { $('#cQrDl').hidden = true; }
  }
  function fresh() {
    edit = null; form.reset(); $('#cTarih').value = today(); $('#cVeren').value = 'Türk Bilim Sevdalıları'; $('#cGecerli').checked = true; setFile('');
    setKod(genKod()); $('#cRegen').hidden = false; $('#cDel').hidden = true; $('#cView').hidden = true; $('#certFormTitle').textContent = 'Yeni sertifika'; render();
  }
  function fill(c) {
    edit = c.id; setKod(c.id); $('#cRegen').hidden = true;
    $('#cAd').value = c.ad || ''; $('#cBaslik').value = c.baslik || ''; $('#cAciklama').value = c.aciklama || '';
    $('#cTarih').value = tsToInput(c.tarih); $('#cVeren').value = c.veren || ''; $('#cGecerli').checked = c.gecerli !== false; setFile(c.dosya);
    $('#cDel').hidden = false; $('#cView').hidden = false; $('#certFormTitle').textContent = 'Sertifikayı düzenle'; render();
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function render() {
    const q = trLower(search);
    const list = q ? certs.filter(c => trLower(`${c.id} ${c.ad} ${c.baslik}`).includes(q)) : certs;
    $('#certList').innerHTML = list.length ? list.slice(0, 500).map(c => `<tr data-id="${esc(c.id)}" tabindex="0" class="${edit === c.id ? 'on' : ''}">
      <td class="code">${esc(c.id)}</td><td><b>${esc(c.ad)}</b><small>${esc(c.baslik)}</small></td><td>${fmtD(c.tarih)}</td>
      <td><span class="pill" data-d="${c.gecerli === false ? 'red' : 'kabul'}">${c.gecerli === false ? 'İptal' : 'Geçerli'}</span>${c.dosya ? '' : '<small>belge yok</small>'}</td></tr>`).join('')
      : `<tr><td colspan="4" class="empty">${certs.length ? 'Eşleşen sertifika yok.' : 'Henüz sertifika yok.'}</td></tr>`;
  }
  $('#certList').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) fill(certs.find(c => c.id === tr.dataset.id)); });
  $('#cSearch').addEventListener('input', e => { search = e.target.value; render(); });
  $('#cNew').addEventListener('click', fresh);
  $('#cRegen').addEventListener('click', () => setKod(genKod()));
  $('#cCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(verifyUrl(kod)); toast('Doğrulama bağlantısı kopyalandı'); } catch (e) { toast(verifyUrl(kod)); } });
  $('#cFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.type === 'application/pdf') {
      if (f.size > 650 * 1024) return toast('PDF en fazla 650 KB olmalı. Daha küçük kaydet ya da PNG/JPG yükle.');
      const r = new FileReader(); r.onload = () => setFile(r.result); r.onerror = () => toast('PDF okunamadı'); r.readAsDataURL(f);
      return;
    }
    try { setFile(await shrinkImage(f, { max: 2000, limit: 850000 })); } catch (err) { toast(err.message); }
  });
  $('#cFileDel').addEventListener('click', () => setFile(''));
  const base = () => ({
    baslik: $('#cBaslik').value.trim(), aciklama: $('#cAciklama').value.trim(),
    tarih: inputToTs(S, $('#cTarih').value), veren: $('#cVeren').value.trim() || 'Türk Bilim Sevdalıları'
  });
  async function freeKod(k) { for (let i = 0; i < 5; i++) { if (!(await S.getDoc(S.doc(F.db, 'sertifikalar', k))).exists()) return k; k = genKod(); } throw new Error('Kod üretilemedi, tekrar dene.'); }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const ad = $('#cAd').value.trim(), b = base();
    if (ad.length < 2) return toast('Alıcının adını yaz.');
    if (b.baslik.length < 2) return toast('Sertifika adını yaz.');
    const btn = $('#cSave'); btn.disabled = true;
    try {
      const data = { ...b, ad, dosya: file, gecerli: $('#cGecerli').checked, guncelleyen: me(), guncellendi: S.serverTimestamp() };
      if (edit) await S.updateDoc(S.doc(F.db, 'sertifikalar', edit), data);
      else {
        const k = await freeKod(kod); if (k !== kod) await setKod(k);
        await S.setDoc(S.doc(F.db, 'sertifikalar', k), { ...data, kod: k, olusturan: me(), olusturuldu: S.serverTimestamp() });
        edit = k; $('#cRegen').hidden = true;
      }
      toast('Sertifika kaydedildi: ' + edit);
      $('#cDel').hidden = false; $('#cView').hidden = false; $('#certFormTitle').textContent = 'Sertifikayı düzenle';
    } catch (err) { toast(err.code ? authError(err) : err.message); }
    btn.disabled = false;
  });
  armDelete($('#cDel'), async () => {
    try { await S.deleteDoc(S.doc(F.db, 'sertifikalar', edit)); toast('Sertifika silindi'); fresh(); } catch (err) { toast(authError(err)); }
  });
  $('#cBulkGo').addEventListener('click', async () => {
    const names = $('#cBulk').value.split('\n').map(s => s.trim().replace(/\s+/g, ' ')).filter(s => s.length >= 2);
    const b = base();
    if (!names.length) return toast('Her satıra bir isim yaz.');
    if (b.baslik.length < 2) return toast('Önce yukarıya sertifika adını yaz.');
    if (names.length > 300) return toast('Tek seferde en fazla 300 kişi.');
    const btn = $('#cBulkGo'), msg = $('#cBulkMsg'); btn.disabled = true;
    const out = [['Ad Soyad', 'Sertifika', 'Kod', 'Doğrulama bağlantısı']];
    try {
      for (let i = 0; i < names.length; i++) {
        msg.textContent = `${i + 1} / ${names.length} oluşturuluyor…`;
        const k = await freeKod(genKod());
        await S.setDoc(S.doc(F.db, 'sertifikalar', k), { ...b, ad: names[i].slice(0, 120), kod: k, dosya: '', gecerli: true, olusturan: me(), guncelleyen: me(), olusturuldu: S.serverTimestamp(), guncellendi: S.serverTimestamp() });
        out.push([names[i], b.baslik, k, verifyUrl(k)]);
      }
      msg.textContent = `${names.length} sertifika oluşturuldu, liste indirildi.`; $('#cBulk').value = '';
    } catch (err) { msg.textContent = `Hata: ${err.code ? authError(err) : err.message} (${out.length - 1} tanesi oluşturuldu)`; }
    if (out.length > 1) downloadCsv(`sertifika-kodlari-${today()}.csv`, out);
    btn.disabled = false;
  });
  $('#cCsv').addEventListener('click', () => downloadCsv(`sertifikalar-${today()}.csv`, [['Kod', 'Ad Soyad', 'Sertifika', 'Tarih', 'Durum', 'Belge', 'Doğrulama bağlantısı'],
    ...certs.map(c => [c.id, c.ad, c.baslik, fmtD(c.tarih), c.gecerli === false ? 'İptal' : 'Geçerli', c.dosya ? 'Var' : 'Yok', verifyUrl(c.id)])]));
  S.onSnapshot(S.collection(F.db, 'sertifikalar'), snap => {
    certs = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.olusturuldu?.toMillis?.() || Date.now()) - (a.olusturuldu?.toMillis?.() || Date.now()));
    render();
  }, err => { $('#certList').innerHTML = `<tr><td colspan="4" class="empty">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</td></tr>`; });
  fresh();
}

/* =============== GÖRÜŞLER =============== */
const TUR = { oneri: 'Öneri', sikayet: 'Şikâyet', etkinlik: 'Etkinlik', site: 'Site / teknik', tesekkur: 'Teşekkür', diger: 'Diğer' };
const GDUR = { yeni: 'Okunmamış', okundu: 'Okundu', yanitlandi: 'Yanıtlandı' };
function initGorus(F, S, toast, authError) {
  let list = [], openId = null;
  $('#grTur').innerHTML = '<option value="">Tüm konular</option>' + Object.entries(TUR).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  const setDurum = async (id, durum) => { try { await S.updateDoc(S.doc(F.db, 'gorusler', id), { durum }); } catch (err) { toast(authError(err)); } };
  function render() {
    const fd = $('#grFilter').value, ft = $('#grTur').value;
    const rows = list.filter(g => (!fd || g.durum === fd) && (!ft || g.tur === ft));
    $('#grCount').textContent = `${rows.length} kayıt`;
    const unread = list.filter(g => g.durum === 'yeni').length;
    $('#grBadge').textContent = unread || '';
    $('#grList').innerHTML = rows.length ? rows.map(g => `<tr data-id="${esc(g.id)}" tabindex="0" class="${g.durum === 'yeni' ? 'unread' : ''}${openId === g.id ? ' on' : ''}">
      <td><b>${esc(g.mesaj.slice(0, 90))}${g.mesaj.length > 90 ? '…' : ''}</b></td><td>${esc(TUR[g.tur] || g.tur)}</td>
      <td>${esc(g.ad || 'Anonim')}<small>${esc(g.eposta || '')}</small></td><td>${fmtDT(g.olusturuldu)}</td></tr>`).join('')
      : '<tr><td colspan="4" class="empty">Görüş yok.</td></tr>';
    if (openId) { const g = list.find(x => x.id === openId); g ? detail(g) : ($('#grDetail').hidden = true); }
  }
  function detail(g) {
    const box = $('#grDetail'); box.hidden = false;
    const mail = g.eposta ? `<a class="adm-btn" href="mailto:${esc(g.eposta)}?subject=${encodeURIComponent('TBS — görüşün hakkında')}">E-postayla yanıtla</a>` : '';
    box.innerHTML = `<div class="meta"><b>${esc(TUR[g.tur] || g.tur)}</b> · ${esc(g.ad || 'Anonim')}${g.eposta ? ' · ' + esc(g.eposta) : ''} · ${fmtDT(g.olusturuldu)}${g.sayfa ? ' · geldiği sayfa: ' + esc(g.sayfa) : ''}</div>
      <p class="msg">${esc(g.mesaj)}</p>
      <div class="row">${mail}<select id="grDur" aria-label="Durum">${Object.entries(GDUR).map(([k, v]) => `<option value="${k}"${g.durum === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
      <button type="button" class="link" id="grClose">Kapat</button><button type="button" class="del" id="grDel">Sil</button></div>`;
    $('#grDur').onchange = e => setDurum(g.id, e.target.value);
    $('#grClose').onclick = () => { openId = null; box.hidden = true; render(); };
    armDelete($('#grDel'), async () => { try { await S.deleteDoc(S.doc(F.db, 'gorusler', g.id)); openId = null; box.hidden = true; toast('Görüş silindi'); } catch (err) { toast(authError(err)); } });
  }
  $('#grList').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const g = list.find(x => x.id === tr.dataset.id); if (!g) return;
    openId = g.id; detail(g); render();
    if (g.durum === 'yeni') setDurum(g.id, 'okundu');
    $('#grDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#grFilter').addEventListener('change', render); $('#grTur').addEventListener('change', render);
  S.onSnapshot(S.collection(F.db, 'gorusler'), snap => {
    list = snap.docs.map(d => ({ id: d.id, mesaj: '', ...d.data() })).sort((a, b) => (b.olusturuldu?.toMillis?.() || Date.now()) - (a.olusturuldu?.toMillis?.() || Date.now()));
    render();
  }, err => { $('#grList').innerHTML = `<tr><td colspan="4" class="empty">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</td></tr>`; });
}

/* =============== YÖNETİCİLER =============== */
function initYon(F, S, toast, authError, me) {
  let extra = [];
  function render() {
    const main = '<div class="adm-list-item"><div><b>Ana yetkililer</b><small>Firestore kurallarında tanımlı hesaplar — güvenlik için sitede gösterilmez</small></div><span class="tag main">Ana</span></div>';
    const ex = extra.map(y => `<div class="adm-list-item" data-id="${esc(y.id)}"><div><b>${esc(y.id)}</b><small>${esc(y.ad || '')}${y.ekleyen ? (y.ad ? ' · ' : '') + 'ekleyen: ' + esc(y.ekleyen) : ''}</small></div><span class="tag">Yönetici</span><button type="button" class="del">Kaldır</button></div>`);
    $('#yonList').innerHTML = main + ex.join('') + (extra.length ? '' : '<p class="adm-list-item"><small>Henüz ek yönetici yok.</small></p>');
    $('#yonList').querySelectorAll('[data-id] .del').forEach(b => armDelete(b, async () => {
      const id = b.closest('[data-id]').dataset.id;
      try { await S.deleteDoc(S.doc(F.db, 'yoneticiler', id)); toast(id + ' yöneticilikten çıkarıldı'); } catch (err) { toast(err.code === 'permission-denied' ? 'Yönetici çıkarma yetkisi yalnızca ana yetkililerde.' : authError(err)); }
    }));
  }
  $('#yNote').textContent = 'Yönetici ekleme/çıkarma yalnızca ana yetkililere açıktır.';
  $('#yonForm').addEventListener('submit', async e => {
    e.preventDefault();
    const eposta = $('#yEposta').value.trim().toLowerCase(), ad = $('#yAd').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(eposta)) return toast('Geçerli bir e-posta yaz.');
    if (extra.some(y => y.id === eposta)) return toast('Bu kişi zaten yönetici.');
    const btn = $('#ySave'); btn.disabled = true;
    try {
      await S.setDoc(S.doc(F.db, 'yoneticiler', eposta), { eposta, ad: ad.slice(0, 80), ekleyen: me(), eklendi: S.serverTimestamp() });
      toast(eposta + ' yönetici olarak eklendi'); $('#yonForm').reset();
    } catch (err) { toast(err.code === 'permission-denied' ? 'Yönetici ekleme yetkisi yalnızca ana yetkililerde.' : authError(err)); }
    btn.disabled = false;
  });
  render();
  S.onSnapshot(S.collection(F.db, 'yoneticiler'), snap => { extra = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id)); render(); },
    err => { $('#yonList').innerHTML = `<p class="adm-list-item">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</p>`; });
}

/* =============== SEÇİMLER =============== */
const SLOTS = ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9'];
const SDUR = { taslak: 'Taslak', acik: 'Oylama açık', kapali: 'Oylama kapandı' };
const ini = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toLocaleUpperCase('tr')).join('') || '?';
export function initSecim(F, toast, authError) {
  const S = F.F, me = () => (F.auth.currentUser && F.auth.currentUser.email || '').toLowerCase();
  let list = [], edit = null, adaylar = [], sayimUnsub = null, katUnsub = null, cur = null, kat = 0, sayim = null;
  const form = $('#secForm');
  const locked = () => cur && cur.durum !== 'taslak';
  function drawAdaylar() {
    const lk = locked();
    $('#sAdaylar').innerHTML = adaylar.length ? adaylar.map((a, i) => `<div class="aday-row${lk ? ' locked' : ''}" data-i="${i}">
      <label class="ap" title="Fotoğraf seç">${safeImg(a.foto) ? `<img src="${safeImg(a.foto)}" alt="">` : esc(ini(a.ad))}${lk ? '' : '<input type="file" accept="image/*" aria-label="Aday fotoğrafı">'}</label>
      <div><input type="text" class="a-ad" maxlength="80" placeholder="Aday adı soyadı" value="${esc(a.ad)}" ${lk ? 'readonly' : ''}><textarea class="a-ac" rows="2" maxlength="300" placeholder="Kısa tanıtım (isteğe bağlı)" ${lk ? 'readonly' : ''}>${esc(a.aciklama)}</textarea><input type="text" class="a-un" maxlength="21" placeholder="@kullanıcı adı (vaatlerini kendisi düzenlesin)" value="${a.kullaniciAdi ? '@' + esc(a.kullaniciAdi) : ''}" ${lk ? 'readonly' : ''} autocapitalize="off" spellcheck="false"></div>
      ${lk ? '<span></span>' : '<button type="button" class="x" aria-label="Adayı çıkar">×</button>'}</div>`).join('') : '<p class="hint">Henüz aday yok.</p>';
    $('#sAdayEkle').hidden = lk || adaylar.length >= 10;
  }
  $('#sAdaylar').addEventListener('input', e => {
    const r = e.target.closest('.aday-row'); if (!r) return; const a = adaylar[+r.dataset.i];
    if (e.target.classList.contains('a-ad')) a.ad = e.target.value; if (e.target.classList.contains('a-ac')) a.aciklama = e.target.value;
    if (e.target.classList.contains('a-un')) a.kullaniciAdi = e.target.value.trim().replace(/^@/, '').toLowerCase();
  });
  $('#sAdaylar').addEventListener('change', async e => {
    if (e.target.type !== 'file') return; const r = e.target.closest('.aday-row'), f = e.target.files[0]; if (!f) return;
    try { adaylar[+r.dataset.i].foto = await shrinkImage(f, { max: 360, limit: 70000 }); drawAdaylar(); } catch (err) { toast(err.message); }
  });
  $('#sAdaylar').addEventListener('click', e => { const x = e.target.closest('.x'); if (!x) return; adaylar.splice(+x.closest('.aday-row').dataset.i, 1); drawAdaylar(); });
  $('#sAdayEkle').addEventListener('click', () => {
    const used = new Set(adaylar.map(a => a.id)); const id = SLOTS.find(s => !used.has(s)); if (!id) return;
    adaylar.push({ id, ad: '', aciklama: '', foto: '' }); drawAdaylar();
    $('#sAdaylar .aday-row:last-child .a-ad')?.focus();
  });
  const toInputDT = ts => { if (!ts || !ts.toDate) return ''; const d = ts.toDate(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

  function stopLive() { sayimUnsub && sayimUnsub(); katUnsub && katUnsub(); sayimUnsub = katUnsub = null; sayim = null; kat = 0; }
  function fresh() {
    stopLive(); edit = null; cur = null; form.reset(); adaylar = []; $('#sAdaylikCb').checked = true; $('#sAdaylikCb').disabled = false;
    $('#secFormTitle').textContent = 'Yeni seçim'; $('#sDel').hidden = true; $('#sCtrl').hidden = true; $('#sListeBox').hidden = true;
    drawAdaylar(); renderList();
  }
  function fill(s) {
    const same = edit === s.id; edit = s.id; cur = s;
    $('#sBaslik').value = s.baslik || ''; $('#sAciklama').value = s.aciklama || ''; $('#sSecmen').value = s.secmen || 'liste'; $('#sBitis').value = toInputDT(s.bitis);
    $('#sAdaylikCb').checked = !!s.adaylik; $('#sAdaylikCb').disabled = (s.durum || 'taslak') !== 'taslak';
    adaylar = (s.adaylar || []).map(a => ({ ...a })); drawAdaylar();
    $('#secFormTitle').textContent = 'Seçimi düzenle'; $('#sDel').hidden = false; $('#sCtrl').hidden = false;
    $('#sListeBox').hidden = s.secmen !== 'liste';
    ctrl(); renderList();
    if (!same) {
      stopLive();
      sayimUnsub = S.onSnapshot(S.doc(F.db, 'secimler', s.id, 'sayim', 'toplam'), d => { sayim = d.exists() ? d.data() : null; ctrl(); }, () => {});
      katUnsub = S.onSnapshot(S.collection(F.db, 'secimler', s.id, 'katilim'), q => { kat = q.size; ctrl(); }, () => {});
      if (s.secmen === 'liste') loadListe(s.id);
    }
  }
  async function loadListe(id) {
    try { const q = await S.getDocs(S.collection(F.db, 'secimler', id, 'secmenler')); $('#sListe').value = q.docs.map(d => d.id).sort().join('\n'); $('#sListeCount').textContent = `(${q.size} kişi)`; }
    catch (e) { $('#sListeMsg').textContent = authError(e); }
  }
  function ctrl() {
    if (!cur) return;
    const d = cur.durum;
    $('#sDurum').textContent = SDUR[d] + (d === 'taslak' && cur.adaylik ? ' · aday başvurusu açık' : ''); $('#sDurum').className = 'el-badge ' + d;
    $('#sAdaylik').hidden = d !== 'taslak'; if (document.activeElement !== $('#sAdaylikCb')) { $('#sAdaylikCb').checked = !!cur.adaylik; $('#sAdaylikCb').disabled = d !== 'taslak'; } $('#sAdaylik').textContent = cur.adaylik ? 'Aday başvurusunu kapat' : 'Aday başvurusunu aç';
    $('#sKatilim').textContent = `${sayim ? sayim.toplam || 0 : 0} oy · ${kat} katılım`;
    $('#sAc').hidden = d === 'acik'; $('#sAc').textContent = d === 'kapali' ? 'Oylamayı yeniden aç' : 'Oylamayı başlat';
    $('#sKapat').hidden = d !== 'acik';
    $('#sTutanak').hidden = d === 'taslak';
    $('#sSonuc').hidden = d === 'taslak'; $('#sSonuc').textContent = cur.sonucAcik ? 'Sonuçları gizle' : 'Sonuçları yayınla';
    const oy = (sayim && sayim.oylar) || {}, tot = (sayim && sayim.toplam) || 0;
    $('#sRes').innerHTML = d === 'taslak' ? '<p class="hint">Oylama başlayınca oylar burada canlı görünür.</p>' : cur.adaylar.map(a => ({ a, n: oy[a.id] || 0 })).sort((x, y) => y.n - x.n)
      .map(r => `<div class="res-row"><b>${esc(r.a.ad)}</b><div class="bar"><i style="width:${tot ? r.n / tot * 100 : 0}%"></i></div><em>${r.n}</em></div>`).join('');
  }
  function renderList() {
    $('#secList').innerHTML = list.length ? list.map(s => `<tr data-id="${esc(s.id)}" tabindex="0" class="${edit === s.id ? 'on' : ''}"><td><b>${esc(s.baslik)}</b><small>${(s.adaylar || []).length} aday</small></td><td><span class="el-badge ${s.durum}">${SDUR[s.durum]}</span>${s.durum === 'taslak' && s.adaylik ? '<small>Başvuru açık</small>' : ''}</td><td>${s.sonucAcik ? 'Yayında' : '—'}</td><td><button type="button" class="del s-del">Sil</button></td></tr>`).join('')
      : '<tr><td colspan="4" class="empty">Henüz seçim yok.</td></tr>';
    $('#secList').querySelectorAll('.s-del').forEach(b => armDelete(b, () => deleteSecim(b.closest('tr').dataset.id)));
  }
  $('#secList').addEventListener('click', e => { if (e.target.closest('.s-del')) return; const tr = e.target.closest('tr[data-id]'); if (tr) { fill(list.find(s => s.id === tr.dataset.id)); form.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  $('#sNew').addEventListener('click', fresh);
  $('#sSecmen').addEventListener('change', e => { $('#sListeBox').hidden = !edit || e.target.value !== 'liste'; });

  addEventListener('tbs-secim-prefill', e => {
    fresh(); $('#sBaslik').value = e.detail.baslik || ''; adaylar = e.detail.adaylar.map(a => ({ ...a })); drawAdaylar();
    $('#sAdaylikCb').checked = false; form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast(`${adaylar.length} onaylı aday seçim formuna eklendi. Seçmenleri seçip Kaydet'e bas.`);
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const baslik = $('#sBaslik').value.trim();
    const ad = adaylar.filter(a => (a.ad || '').trim() || (a.kullaniciAdi || '').trim() || a.foto).map(a => ({ id: a.id, ad: a.ad.trim(), aciklama: (a.aciklama || '').trim(), foto: safeImg(a.foto), kullaniciAdi: (a.kullaniciAdi || '').trim(), uid: a.uid || '' }));
    if (baslik.length < 3) return toast('Seçimin adını yaz.');
    if (ad.some(a => a.ad.length < 2)) return toast('Her adayın adını yaz.');
    if (!locked()) {
      /* @kullanıcı adı → hesap (uid): aday kendi vaatlerini düzenleyebilsin */
      for (const a of ad) {
        if (!a.kullaniciAdi) { a.uid = ''; continue; }
        if (!/^[a-z0-9._]{3,20}$/.test(a.kullaniciAdi)) return toast(`Geçersiz kullanıcı adı: @${a.kullaniciAdi}`);
        try { const d = await S.getDoc(S.doc(F.db, 'kullaniciAdlari', a.kullaniciAdi)); if (!d.exists()) return toast(`@${a.kullaniciAdi} adında bir profil yok. Aday önce sitede profil oluşturmalı.`); a.uid = d.data().uid; }
        catch (err) { return toast(authError(err)); }
      }
      const uids = ad.map(a => a.uid).filter(Boolean);
      if (new Set(uids).size !== uids.length) return toast('Aynı hesap iki adaya bağlanamaz.');
    }
    const bv = $('#sBitis').value;
    const data = { baslik, aciklama: $('#sAciklama').value.trim(), secmen: $('#sSecmen').value, bitis: bv ? S.Timestamp.fromDate(new Date(bv)) : null, guncellendi: S.serverTimestamp() };
    if (!locked()) { data.adaylar = ad; data.adayUids = ad.map(a => a.uid).filter(Boolean); data.adaylik = $('#sAdaylikCb').checked; }
    const btn = $('#sSave'); btn.disabled = true;
    try {
      if (edit) await S.updateDoc(S.doc(F.db, 'secimler', edit), data);
      else { const r = await S.addDoc(S.collection(F.db, 'secimler'), { ...data, adaylar: ad, adayUids: ad.map(a => a.uid).filter(Boolean), durum: 'taslak', sonucAcik: false, olusturan: me(), olusturuldu: S.serverTimestamp() }); edit = r.id; const s2 = list.find(x => x.id === r.id); if (s2) { edit = null; fill(s2); } }
      toast('Seçim kaydedildi');
      $('#secFormTitle').textContent = 'Seçimi düzenle'; $('#sDel').hidden = false; $('#sListeBox').hidden = data.secmen !== 'liste';
    } catch (err) { toast(authError(err)); }
    btn.disabled = false;
  });

  $('#sAc').addEventListener('click', async () => {
    if (!cur) return;
    if (cur.secmen === 'liste' && !$('#sListe').value.trim()) return toast('Önce seçmen listesini kaydet.');
    if (!(cur.adaylar || []).length) return toast('Oylamayı başlatmak için en az bir aday olmalı.');
    const btn = $('#sAc'); btn.disabled = true;
    try {
      const b = S.writeBatch(F.db);
      if (cur.durum === 'taslak') b.set(S.doc(F.db, 'secimler', cur.id, 'sayim', 'toplam'), { toplam: 0, oylar: Object.fromEntries(cur.adaylar.map(a => [a.id, 0])) });
      b.update(S.doc(F.db, 'secimler', cur.id), { durum: 'acik', adaylik: false, guncellendi: S.serverTimestamp() });
      await b.commit(); toast('Oylama başladı');
    } catch (err) { toast(authError(err)); }
    btn.disabled = false;
  });
  const setF = async (patch, ok) => { try { await S.updateDoc(S.doc(F.db, 'secimler', cur.id), { ...patch, guncellendi: S.serverTimestamp() }); toast(ok); } catch (err) { toast(authError(err)); } };
  $('#sKapat').addEventListener('click', () => cur && setF({ durum: 'kapali' }, 'Oylama bitti'));
  /* Yazdırılabilir seçim tutanağı */
  $('#sTutanak').addEventListener('click', async () => {
    if (!cur) return;
    const w = window.open('', '_blank'); if (!w) return toast('Açılır pencere engellendi. Tarayıcıda bu siteye izin ver.');
    w.document.write('<p style="font:16px system-ui;padding:40px">Tutanak hazırlanıyor…</p>');
    const s = cur, oy = (sayim && sayim.oylar) || {}, tot = (sayim && sayim.toplam) || 0;
    let secmen = null;
    try {
      if (s.secmen === 'liste') secmen = (await S.getDocs(S.collection(F.db, 'secimler', s.id, 'secmenler'))).size;
      else if (s.secmen === 'uye') secmen = (await S.getDocs(S.query(S.collection(F.db, 'basvurular'), S.where('durum', '==', 'kabul')))).size;
      else secmen = (await S.getDocs(S.collection(F.db, 'profiller'))).size;
    } catch (e) { secmen = null; }
    const rows = s.adaylar.map(a => ({ a, n: oy[a.id] || 0 })).sort((x, y) => y.n - x.n);
    const top = rows.length ? rows[0].n : 0, winners = rows.filter(r => r.n === top && top > 0);
    const now = new Date(), dt = d => d ? d.toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
    const TIP = { herkes: 'Sitede profili olan tüm doğrulanmış hesaplar', uye: 'Üyelik başvurusu kabul edilmiş üyeler', liste: 'Yönetimin belirlediği seçmen listesi' };
    const payload = JSON.stringify({ id: s.id, baslik: s.baslik, oylar: rows.map(r => [r.a.ad, r.n]), toplam: tot, katilim: kat, secmen, zaman: now.toISOString() });
    let ozet = '';
    try { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload)); ozet = [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{4}/g).join('-'); } catch (e) {}
    const no = 'TBS-SEC-' + now.getFullYear() + '-' + s.id.slice(0, 6).toUpperCase();
    const sonuc = s.durum === 'acik' ? 'Oylama henüz sürüyor; bu belge ara sonuç tutanağıdır.' : !tot ? 'Hiç oy kullanılmamıştır.'
      : winners.length > 1 ? `Adaylar ${winners.map(r => esc(r.a.ad)).join(' ve ')} eşit oy (${top}) almıştır; seçim sonucu eşitlik nedeniyle kesinleşmemiştir.`
      : `En çok oyu (${top} oy, %${Math.round(top / tot * 100)}) alan <b>${esc(winners[0].a.ad)}</b> seçimi kazanmıştır.`;
    w.document.open(); w.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Seçim Tutanağı — ${esc(s.baslik)}</title><style>
      @page{size:A4;margin:18mm 16mm}*{box-sizing:border-box}body{font:11pt/1.5 'Segoe UI',Arial,sans-serif;color:#121726;margin:0;padding:28px;max-width:800px;margin:auto}
      .top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #121726;padding-bottom:12px}
      .top b{font-size:13pt;letter-spacing:.08em}.top small{display:block;color:#555}.no{text-align:right;font-size:9pt;color:#555}
      h1{font-size:20pt;margin:22px 0 4px;letter-spacing:.02em}h1 span{color:#d42a2a}.sub{color:#555;margin:0 0 18px}
      table{width:100%;border-collapse:collapse;margin:10px 0 18px}th,td{border:1px solid #c9ccd4;padding:7px 10px;text-align:left}th{background:#f0f1f4;font-size:9pt;text-transform:uppercase;letter-spacing:.06em}
      td.n{text-align:right;font-variant-numeric:tabular-nums}tr.win td{font-weight:700;background:#fdf1f1}
      .info td:first-child{width:38%;color:#444;background:#fafafa}h2{font-size:11pt;text-transform:uppercase;letter-spacing:.1em;margin:22px 0 4px}
      .res{border-left:5px solid #d42a2a;background:#fafafa;padding:12px 16px;margin:6px 0 10px}
      .sig{display:grid;grid-template-columns:repeat(3,1fr);gap:26px;margin-top:46px}.sig div{border-top:1px solid #121726;padding-top:6px;text-align:center;font-size:9.5pt}
      .foot{margin-top:34px;font-size:8.5pt;color:#666;border-top:1px solid #c9ccd4;padding-top:8px}.pbtn{position:fixed;top:14px;right:14px;padding:10px 16px;background:#d42a2a;color:#fff;border:0;font-weight:700;cursor:pointer}
      @media print{.pbtn{display:none}body{padding:0}}</style></head><body>
      <button class="pbtn" onclick="print()">Yazdır / PDF kaydet</button>
      <div class="top"><div><b>TÜRK BİLİM SEVDALILARI</b><small>türkbis.online · Seçim Kurulu</small></div><div class="no">Tutanak no: ${no}<br>Düzenlenme: ${dt(now)}</div></div>
      <h1>SEÇİM SONUÇ TUTANAĞI<span>.</span></h1><p class="sub">${esc(s.baslik)}</p>
      <table class="info"><tr><td>Seçimin adı</td><td>${esc(s.baslik)}</td></tr>${s.aciklama ? `<tr><td>Açıklama</td><td>${esc(s.aciklama)}</td></tr>` : ''}
      <tr><td>Seçmen kitlesi</td><td>${TIP[s.secmen] || esc(s.secmen)}</td></tr><tr><td>Oylama yöntemi</td><td>Çevrim içi, gizli oy (kimin kime oy verdiği kaydedilmez), her hesaba bir oy</td></tr>
      <tr><td>Seçimin oluşturulması</td><td>${dt(s.olusturuldu?.toDate?.())}</td></tr><tr><td>Son oy zamanı (planlanan)</td><td>${dt(s.bitis?.toDate?.())}</td></tr>
      <tr><td>Durum</td><td>${s.durum === 'acik' ? 'Oylama sürüyor (ara sonuç)' : 'Oylama tamamlandı'}</td></tr>
      <tr><td>Kayıtlı seçmen sayısı</td><td>${secmen ?? '—'}</td></tr><tr><td>Oy kullanan</td><td>${kat}</td></tr>
      <tr><td>Katılım oranı</td><td>${secmen ? '%' + (kat / secmen * 100).toFixed(1) : '—'}</td></tr><tr><td>Geçerli oy toplamı</td><td>${tot}</td></tr></table>
      <h2>Adayların aldığı oylar</h2><table><thead><tr><th>Sıra</th><th>Aday</th><th>Oy</th><th>Oran</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr class="${winners.includes(r) && s.durum !== 'acik' ? 'win' : ''}"><td>${i + 1}</td><td>${esc(r.a.ad)}${r.a.kullaniciAdi ? ` <small>(@${esc(r.a.kullaniciAdi)})</small>` : ''}</td><td class="n">${r.n}</td><td class="n">%${tot ? (r.n / tot * 100).toFixed(1) : '0.0'}</td></tr>`).join('')}
      <tr><td></td><td><b>Toplam</b></td><td class="n"><b>${tot}</b></td><td class="n">%${tot ? '100.0' : '0.0'}</td></tr></tbody></table>
      <h2>Sonuç</h2><div class="res">${sonuc}</div>
      <p>İşbu tutanak, TBS çevrim içi seçim sisteminin kayıtlarından ${dt(now)} itibarıyla düzenlenmiştir.</p>
      <div class="sig"><div>Seçim Kurulu Başkanı<br><br>Ad Soyad / İmza</div><div>Seçim Kurulu Üyesi<br><br>Ad Soyad / İmza</div><div>Seçim Kurulu Üyesi<br><br>Ad Soyad / İmza</div></div>
      <div class="foot">Belgeyi düzenleyen: ${esc(me())} · Seçim kimliği: ${esc(s.id)}${ozet ? ` · Belge özeti (SHA-256): ${ozet}` : ''}<br>Oylar gizlidir; sistem yalnızca kimin oy kullandığını ve adayların toplam oylarını tutar.</div>
      </body></html>`);
    w.document.close();
  });
  $('#sAdaylik').addEventListener('click', () => cur && cur.durum === 'taslak' && setF({ adaylik: !cur.adaylik }, cur.adaylik ? 'Aday başvurusu kapandı' : 'Aday başvurusu açıldı: üyeler seçim sayfasından aday olabilir'));
  $('#sSonuc').addEventListener('click', () => cur && setF({ sonucAcik: !cur.sonucAcik }, cur.sonucAcik ? 'Sonuçlar gizlendi' : 'Sonuçlar yayınlandı'));

  $('#sListeKaydet').addEventListener('click', async () => {
    if (!edit) return toast('Önce seçimi kaydet.');
    const mails = [...new Set($('#sListe').value.split(/[\s,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean))];
    const bad = mails.filter(m => !/^[^\s@/]+@[^\s@/]+\.[^\s@/]{2,}$/.test(m));
    if (bad.length) return toast('Geçersiz e-posta: ' + bad.slice(0, 3).join(', '));
    const btn = $('#sListeKaydet'), m = $('#sListeMsg'); btn.disabled = true; m.textContent = 'Kaydediliyor…';
    try {
      const old = (await S.getDocs(S.collection(F.db, 'secimler', edit, 'secmenler'))).docs.map(d => d.id);
      const ops = [...old.filter(x => !mails.includes(x)).map(x => ['d', x]), ...mails.filter(x => !old.includes(x)).map(x => ['s', x])];
      for (let i = 0; i < ops.length; i += 400) {
        const b = S.writeBatch(F.db);
        ops.slice(i, i + 400).forEach(([t, x]) => { const r = S.doc(F.db, 'secimler', edit, 'secmenler', x); t === 'd' ? b.delete(r) : b.set(r, { eklendi: true }); });
        await b.commit();
      }
      m.textContent = 'Kaydedildi.'; $('#sListeCount').textContent = `(${mails.length} kişi)`; $('#sListe').value = mails.sort().join('\n');
    } catch (err) { m.textContent = authError(err); }
    btn.disabled = false;
  });

  /* Seçimi tamamen sil: açıksa önce kapatılır, sonra katılım / sayım / seçmen listesi ve seçimin kendisi silinir */
  async function deleteSecim(id) {
    const s = list.find(x => x.id === id);
    try {
      if (s && s.durum === 'acik') await S.updateDoc(S.doc(F.db, 'secimler', id), { durum: 'kapali', guncellendi: S.serverTimestamp() });
      for (const sub of ['katilim', 'secmenler', 'sayim', 'vaatler']) {
        const q = await S.getDocs(S.collection(F.db, 'secimler', id, sub));
        for (let i = 0; i < q.docs.length; i += 400) { const b = S.writeBatch(F.db); q.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); }
      }
      await S.deleteDoc(S.doc(F.db, 'secimler', id)); toast('Seçim silindi');
      if (edit === id) fresh();
    } catch (err) { toast(authError(err)); }
  }
  armDelete($('#sDel'), () => edit && deleteSecim(edit));

  S.onSnapshot(S.collection(F.db, 'secimler'), snap => {
    list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.olusturuldu?.toMillis?.() || Date.now()) - (a.olusturuldu?.toMillis?.() || Date.now()));
    renderList();
    if (edit) { const s = list.find(x => x.id === edit); if (s && $('#sCtrl').hidden) fill(s); else if (s) { cur = s; ctrl(); if (!$('#sAdaylar').contains(document.activeElement)) { adaylar = (s.adaylar || []).map(a => ({ ...a })); drawAdaylar(); } } }
  }, err => { $('#secList').innerHTML = `<tr><td colspan="4" class="empty">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</td></tr>`; });
  fresh();
}

/* =============== PROFİLLER =============== */
export function initPrf(F, toast, authError) {
  const S = F.F; let list = [], q = '';
  function render() {
    const t = trLower(q);
    const rows = t ? list.filter(p => trLower(`${p.ad} ${p.soyad} ${p.kullaniciAdi} ${p.kod}`).includes(t)) : list;
    $('#prfCount').textContent = `${rows.length} profil`;
    $('#prfList').innerHTML = rows.length ? rows.map(p => `<tr data-id="${esc(p.id)}">
      <td>${safeImg(p.foto) ? `<img class="mini" src="${safeImg(p.foto)}" alt="" style="border-radius:50%">` : '<span class="mini"></span>'}</td>
      <td><b>${esc(p.ad)} ${esc(p.soyad)}</b></td><td><a href="profil?k=${encodeURIComponent(p.kod)}" target="_blank" style="text-decoration:underline">@${esc(p.kullaniciAdi)}</a></td>
      <td class="code">${esc(p.kod)}</td><td>${p.herkeseAcik === false ? 'Gizli' : 'Herkese açık'}</td><td><button type="button" class="del">Sil</button></td></tr>`).join('')
      : '<tr><td colspan="6" class="empty">Profil yok.</td></tr>';
    $('#prfList').querySelectorAll('.del').forEach(b => armDelete(b, async () => {
      const id = b.closest('tr').dataset.id, p = list.find(x => x.id === id);
      try { const bt = S.writeBatch(F.db); bt.delete(S.doc(F.db, 'profiller', id)); if (p.kullaniciAdi) bt.delete(S.doc(F.db, 'kullaniciAdlari', p.kullaniciAdi)); await bt.commit(); toast('Profil silindi'); }
      catch (err) { toast(authError(err)); }
    }));
  }
  $('#prfQ').addEventListener('input', e => { q = e.target.value; render(); });
  S.onSnapshot(S.collection(F.db, 'profiller'), snap => { list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => `${a.ad} ${a.soyad}`.localeCompare(`${b.ad} ${b.soyad}`, 'tr')); render(); },
    err => { $('#prfList').innerHTML = `<tr><td colspan="6" class="empty">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</td></tr>`; });
}

/* =============== YORUMLAR =============== */
export function initYrm(F, toast, authError) {
  const S = F.F; let list = [], titles = {};
  const loadTitles = async () => {
    for (const [col, k] of [['haberler', 'haber'], ['makaleler', 'blog']]) {
      try { (await S.getDocs(S.collection(F.db, col))).docs.forEach(d => { titles[k + ':' + d.id] = d.data().baslik; }); } catch (e) {}
    }
    render();
  };
  function render() {
    const f = $('#yrmF').value, q = trLower($('#yrmQ').value);
    const rows = list.filter(c => (!f || c.durum === f) && (!q || trLower(`${c.metin} ${c.adSoyad} ${c.kullaniciAdi}`).includes(q)));
    $('#yrmCount').textContent = `${rows.length} yorum`;
    $('#yrmList').innerHTML = rows.length ? rows.slice(0, 300).map(c => `<tr data-id="${esc(c.id)}"${c.durum === 'gizli' ? ' style="opacity:.55"' : ''}>
      <td style="max-width:420px"><b style="font-weight:500;white-space:pre-wrap">${esc(c.metin)}</b></td>
      <td>${esc(c.adSoyad)}<small>@${esc(c.kullaniciAdi)}</small></td>
      <td><a href="${c.hedef === 'blog' ? 'blog#' : 'haberler#'}${encodeURIComponent(c.hedefId)}" target="_blank" style="text-decoration:underline">${esc(titles[c.hedef + ':' + c.hedefId] || (c.hedef === 'blog' ? 'Blog yazısı' : 'Haber'))}</a></td>
      <td>${fmtDT(c.olusturuldu)}</td>
      <td style="white-space:nowrap"><button type="button" class="link y-hide">${c.durum === 'gizli' ? 'Göster' : 'Gizle'}</button> <button type="button" class="del y-del">Sil</button></td></tr>`).join('')
      : '<tr><td colspan="5" class="empty">Yorum yok.</td></tr>';
    $('#yrmList').querySelectorAll('.y-del').forEach(b => armDelete(b, async () => {
      try { await S.deleteDoc(S.doc(F.db, 'yorumlar', b.closest('tr').dataset.id)); toast('Yorum silindi'); } catch (err) { toast(authError(err)); }
    }));
  }
  $('#yrmList').addEventListener('click', async e => {
    const b = e.target.closest('.y-hide'); if (!b) return;
    const c = list.find(x => x.id === b.closest('tr').dataset.id);
    try { await S.updateDoc(S.doc(F.db, 'yorumlar', c.id), { durum: c.durum === 'gizli' ? 'yayinda' : 'gizli' }); } catch (err) { toast(authError(err)); }
  });
  $('#yrmF').addEventListener('change', render); $('#yrmQ').addEventListener('input', render);
  S.onSnapshot(S.collection(F.db, 'yorumlar'), snap => { list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.olusturuldu?.toMillis?.() || Date.now()) - (a.olusturuldu?.toMillis?.() || Date.now())); render(); },
    err => { $('#yrmList').innerHTML = `<tr><td colspan="5" class="empty">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</td></tr>`; });
  loadTitles();
}
