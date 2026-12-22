/* TBS Yönetim — Üye kartları: kart ver / düzenle / iptal et, toplu kart, CSV, ön-arka PNG indir
   kartlar/{kod} → { kod, uid, no, tur: uye|kidemli|yonetim, ad, gecerli, verildi, olusturan, guncellendi } */
import { armDelete } from './yonetim-icerik.js';
import { onYuz, arkaYuz, indir, dosyaAdi, TURLER, noYaz, yeniKod } from './kart.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const trL = s => String(s || '').toLocaleLowerCase('tr');
const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
const tarih = ts => ts && ts.toDate ? ts.toDate().toLocaleDateString('tr-TR') : '';

export function initKart(F, toast, authError) {
  const S = F.F, me = () => (F.auth.currentUser && F.auth.currentUser.email || '').toLowerCase();
  let kartlar = [], uyeler = [], edit = null, uid = '', q = '', fl = '', started = false, cizT = null;

  const sonrakiNo = () => kartlar.reduce((m, k) => Math.max(m, k.no || 0), 0) + 1;
  const kartiVar = u => kartlar.some(k => k.uid === u && k.gecerli);
  const formKart = () => ({ kod: edit ? edit.kod : 'XXXXXXXXXX', ad: $('#kfAd').value.trim() || 'Ad Soyad', tur: $('#kfTur').value, no: parseInt($('#kfNo').value, 10) || 0, verildi: edit ? edit.verildi : null, gecerli: $('#kfGecerli').checked });

  async function ciz() {
    const k = formKart();
    const [on, arka] = await Promise.all([onYuz(k), arkaYuz(k)]);
    $('#kfOn').getContext('2d').drawImage(on, 0, 0); $('#kfArka').getContext('2d').drawImage(arka, 0, 0);
  }
  const cizSonra = () => { clearTimeout(cizT); cizT = setTimeout(ciz, 150); };

  function uyeSec() {
    const bos = uyeler.filter(u => !kartiVar(u.uid));
    $('#kfKisi').innerHTML = '<option value="">— Seç —</option>' + uyeler.map(u => `<option value="${esc(u.uid)}">${esc(u.ad)}${kartiVar(u.uid) ? ' · kartı var' : ''}</option>`).join('');
    $('#kfKisiHint').textContent = uyeler.length ? `${uyeler.length} kabul edilmiş üye · ${bos.length} kişinin henüz kartı yok` : 'Kabul edilmiş üye bulunamadı.';
    $('#kfToplu').textContent = `Kartı olmayan ${bos.length} üyeye kart ver`; $('#kfToplu').disabled = !bos.length;
  }
  function yeni() {
    edit = null; uid = ''; $('#kfForm').reset(); $('#kfNo').value = sonrakiNo(); $('#kfGecerli').checked = true;
    $('#kfTitle').textContent = 'Yeni kart'; $('#kfDel').hidden = true; $('#kfUid').textContent = 'Önce bir kişi seç.'; ciz(); liste();
  }
  function duzenle(k) {
    edit = k; uid = k.uid; $('#kfKisi').value = uyeler.some(u => u.uid === k.uid) ? k.uid : ''; $('#kfUn').value = '';
    $('#kfAd').value = k.ad; $('#kfTur').value = k.tur; $('#kfNo').value = k.no; $('#kfGecerli').checked = !!k.gecerli;
    $('#kfTitle').textContent = `Kart ${noYaz(k.no)} düzenleniyor`; $('#kfDel').hidden = false; $('#kfUid').textContent = `Kart kodu: ${k.kod} · hesap: ${k.uid}`;
    ciz(); liste(); $('#kfForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function liste() {
    const t = trL(q);
    const rows = kartlar.filter(k => (!t || trL(`${k.ad} ${noYaz(k.no)} ${k.kod}`).includes(t)) && (!fl || (fl === 'iptal' ? !k.gecerli : k.tur === fl && k.gecerli)));
    $('#kfList').innerHTML = rows.length ? rows.map(k => `<tr data-kod="${esc(k.kod)}" class="${edit && edit.kod === k.kod ? 'on' : ''}">
      <td><b>${noYaz(k.no)}</b></td><td><b>${esc(k.ad)}</b><small>${esc(k.kod)} · ${esc(tarih(k.verildi))}</small></td>
      <td><span class="kf-pill ${k.tur}">${esc((TURLER[k.tur] || TURLER.uye).ad)}</span></td>
      <td>${k.gecerli ? 'Geçerli' : '<b style="color:var(--red-d)">İptal</b>'}</td>
      <td class="acts"><button type="button" class="link js-on">Ön ↓</button><button type="button" class="link js-arka">Arka ↓</button><button type="button" class="link js-iptal">${k.gecerli ? 'İptal et' : 'Geçerli yap'}</button></td></tr>`).join('')
      : `<tr><td colspan="5" class="empty">${kartlar.length ? 'Eşleşen kart yok.' : 'Henüz kart verilmedi.'}</td></tr>`;
  }

  $('#kfKisi').addEventListener('change', e => {
    const u = uyeler.find(x => x.uid === e.target.value); if (!u) return;
    uid = u.uid; $('#kfUn').value = ''; if (!edit) $('#kfAd').value = u.ad;
    $('#kfUid').textContent = `Hesap: ${u.eposta || u.uid}${kartiVar(u.uid) && !edit ? ' · bu kişinin zaten geçerli bir kartı var' : ''}`; cizSonra();
  });
  $('#kfUnBul').addEventListener('click', async () => {
    const un = $('#kfUn').value.trim().replace(/^@/, '').toLowerCase(); if (!un) return toast('Kullanıcı adını yaz.');
    try {
      const d = await S.getDoc(S.doc(F.db, 'kullaniciAdlari', un)); if (!d.exists()) return toast(`@${un} adında bir profil yok.`);
      uid = d.data().uid; $('#kfKisi').value = '';
      const p = await S.getDoc(S.doc(F.db, 'profiller', uid)).catch(() => null);
      if (p && p.exists() && !edit) $('#kfAd').value = `${p.data().ad} ${p.data().soyad}`;
      $('#kfUid').textContent = `@${un} bulundu${kartiVar(uid) && !edit ? ' · bu kişinin zaten geçerli bir kartı var' : ''}`; cizSonra();
    } catch (err) { toast(authError(err)); }
  });
  $('#kfForm').addEventListener('input', cizSonra);
  $('#kfForm').addEventListener('change', e => { if (e.target.id !== 'kfKisi') cizSonra(); });
  $('#kfNew').addEventListener('click', yeni);

  $('#kfForm').addEventListener('submit', async e => {
    e.preventDefault();
    const ad = $('#kfAd').value.trim(), no = parseInt($('#kfNo').value, 10), tur = $('#kfTur').value;
    if (!uid) return toast('Kartın verileceği kişiyi seç ya da kullanıcı adıyla bul.');
    if (ad.length < 2) return toast('Kartta yazacak adı yaz.');
    if (!(no >= 1 && no <= 99999)) return toast('Geçerli bir kart numarası gir.');
    if (kartlar.some(k => k.no === no && (!edit || k.kod !== edit.kod))) return toast(`${noYaz(no)} numaralı kart zaten var.`);
    if (!edit && kartiVar(uid) && !confirm('Bu kişinin zaten geçerli bir kartı var. Yine de yeni kart verilsin mi?')) return;
    const kod = edit ? edit.kod : yeniKod();
    try {
      await S.setDoc(S.doc(F.db, 'kartlar', kod), { kod, uid, ad, no, tur, gecerli: $('#kfGecerli').checked, verildi: edit ? edit.verildi : S.serverTimestamp(), olusturan: edit ? edit.olusturan : me(), guncellendi: S.serverTimestamp() });
      toast(edit ? 'Kart güncellendi' : `Kart ${noYaz(no)} verildi — kişi /kart sayfasında görebilir`); yeni();
    } catch (err) { toast(authError(err)); }
  });
  armDelete($('#kfDel'), async () => { if (!edit) return; try { await S.deleteDoc(S.doc(F.db, 'kartlar', edit.kod)); toast('Kart silindi'); yeni(); } catch (err) { toast(authError(err)); } });

  $('#kfList').addEventListener('click', async e => {
    const tr = e.target.closest('tr[data-kod]'); if (!tr) return; const k = kartlar.find(x => x.kod === tr.dataset.kod); if (!k) return;
    if (e.target.closest('.js-on')) return indir(await onYuz(k), dosyaAdi(k, 'on'));
    if (e.target.closest('.js-arka')) return indir(await arkaYuz(k), dosyaAdi(k, 'arka'));
    if (e.target.closest('.js-iptal')) { try { await S.updateDoc(S.doc(F.db, 'kartlar', k.kod), { gecerli: !k.gecerli, guncellendi: S.serverTimestamp() }); toast(k.gecerli ? 'Kart iptal edildi' : 'Kart yeniden geçerli'); } catch (err) { toast(authError(err)); } return; }
    duzenle(k);
  });
  $('#kfQ').addEventListener('input', e => { q = e.target.value; liste(); });
  $('#kfF').addEventListener('change', e => { fl = e.target.value; liste(); });

  $('#kfToplu').addEventListener('click', async () => {
    const bos = uyeler.filter(u => !kartiVar(u.uid)); if (!bos.length) return;
    if (!confirm(`${bos.length} kabul edilmiş üyeye beyaz (Üye) kart verilecek. Devam edilsin mi?`)) return;
    let no = sonrakiNo(), ok = 0; const btn = $('#kfToplu'); btn.disabled = true;
    for (let i = 0; i < bos.length; i += 400) {
      const b = S.writeBatch(F.db);
      for (const u of bos.slice(i, i + 400)) { const kod = yeniKod(); b.set(S.doc(F.db, 'kartlar', kod), { kod, uid: u.uid, ad: u.ad, no: no++, tur: 'uye', gecerli: true, verildi: S.serverTimestamp(), olusturan: me(), guncellendi: S.serverTimestamp() }); ok++; }
      try { await b.commit(); } catch (err) { toast(authError(err)); break; }
    }
    btn.disabled = false; toast(`${ok} üyeye kart verildi`);
  });
  $('#kfCsv').addEventListener('click', () => {
    const head = ['Kart no', 'Ad soyad', 'Tür', 'Durum', 'Kart kodu', 'Doğrulama bağlantısı', 'Veriliş'];
    const rows = kartlar.map(k => [noYaz(k.no), k.ad, (TURLER[k.tur] || TURLER.uye).uzun, k.gecerli ? 'Geçerli' : 'İptal', k.kod, new URL('kart?k=' + k.kod, document.baseURI).href, tarih(k.verildi)]);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...rows].map(r => r.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'tbs-uye-kartlari.csv'; document.body.appendChild(a); a.click(); a.remove();
  });

  async function basla() {
    if (started) return; started = true;
    S.onSnapshot(S.collection(F.db, 'kartlar'), snap => {
      kartlar = snap.docs.map(d => d.data()).sort((a, b) => a.no - b.no);
      if (!edit && !$('#kfNo').matches(':focus')) $('#kfNo').value = sonrakiNo();
      liste(); uyeSec();
    }, err => { $('#kfList').innerHTML = `<tr><td colspan="5" class="empty">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</td></tr>`; });
    try {
      const b = await S.getDocs(S.query(S.collection(F.db, 'basvurular'), S.where('durum', '==', 'kabul')));
      uyeler = b.docs.map(d => ({ uid: d.id, ad: d.data().ad, eposta: d.data().eposta })).sort((x, y) => String(x.ad).localeCompare(String(y.ad), 'tr'));
    } catch (err) { uyeler = []; }
    uyeSec(); yeni();
  }
  addEventListener('tbs-tab', e => { if (e.detail === 'kartlar') basla(); });
  if (window.__tbsTab === 'kartlar') basla();
}
