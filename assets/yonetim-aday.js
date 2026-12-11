/* TBS Yönetim — seçimden bağımsız aday başvuru dönemleri: aç/kapat, başvuruları onayla/reddet, onaylılarla seçim oluştur
   adayCagrilari/{cid}               → { baslik, aciklama, kimler: herkes|uye, acik, olusturan, olusturuldu, guncellendi }
   adayCagrilari/{cid}/basvurular/{uid} → { uid, ad, kullaniciAdi, eposta, foto, tanitim, neden, durum: beklemede|onaylandi|reddedildi, not, olusturuldu } */
import { armDelete } from './yonetim-icerik.js?v=202612111740';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const initials = s => String(s || '?').split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toLocaleUpperCase('tr');
const fD = ts => ts && ts.toDate ? ts.toDate().toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const DUR = { beklemede: 'Beklemede', onaylandi: 'Onaylandı', reddedildi: 'Reddedildi' };
const SURE = { '5': '5 saatten az', '5-10': '5–10 saat', '10-20': '10–20 saat', '20+': '20+ saat' };
const ALAN = [['tanitim', 'Tanıtım'], ['deneyim', 'Deneyim'], ['liderlik', 'Yönetim / liderlik'], ['neden', 'Neden aday'], ['hedefler', 'Hedefler ve projeler'], ['ekip', 'Ekip planı']];

export function initAday(F, toast, authError) {
  const S = F.F, me = () => (F.auth.currentUser && F.auth.currentUser.email || '').toLowerCase();
  let list = [], sel = null, apps = [], appsUnsub = null, editId = null, fl = '';
  const form = $('#acForm');

  function showForm(c) {
    editId = c ? c.id : null; form.hidden = false;
    $('#acBaslik').value = c ? c.baslik : ''; $('#acAciklama').value = c ? c.aciklama || '' : '';
    $('#acKimler').value = c ? c.kimler || 'herkes' : 'herkes'; $('#acAcik').checked = c ? !!c.acik : true;
    $('#acDel').hidden = !c; $('#acBaslik').focus();
  }
  $('#acNew').addEventListener('click', () => showForm(null));
  $('#acCancel').addEventListener('click', () => { form.hidden = true; });
  $('#acEdit').addEventListener('click', () => sel && showForm(sel));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const baslik = $('#acBaslik').value.trim(); if (baslik.length < 3) return toast('Başvuru döneminin adını yaz.');
    const data = { baslik, aciklama: $('#acAciklama').value.trim(), kimler: $('#acKimler').value, acik: $('#acAcik').checked, guncellendi: S.serverTimestamp() };
    try {
      if (editId) await S.updateDoc(S.doc(F.db, 'adayCagrilari', editId), data);
      else { const r = await S.addDoc(S.collection(F.db, 'adayCagrilari'), { ...data, olusturan: me(), olusturuldu: S.serverTimestamp() }); select(r.id); }
      form.hidden = true; toast(data.acik ? 'Kaydedildi — üyeler seçim sayfasından başvurabilir' : 'Kaydedildi');
    } catch (err) { toast(authError(err)); }
  });
  armDelete($('#acDel'), async () => {
    if (!editId) return; const id = editId;
    try {
      const qs = await S.getDocs(S.collection(F.db, 'adayCagrilari', id, 'basvurular'));
      for (let i = 0; i < qs.docs.length; i += 400) { const b = S.writeBatch(F.db); qs.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); }
      await S.deleteDoc(S.doc(F.db, 'adayCagrilari', id)); form.hidden = true; if (sel && sel.id === id) select(null); toast('Başvuru dönemi silindi');
    } catch (err) { toast(authError(err)); }
  });

  function renderList() {
    $('#acList').innerHTML = list.length ? list.map(c => `<button type="button" class="ac-chip${sel && sel.id === c.id ? ' on' : ''}" data-id="${esc(c.id)}"><b>${esc(c.baslik)}</b><small>${c.acik ? '● Başvurular açık' : 'Kapalı'} · ${esc(fD(c.olusturuldu))}</small></button>`).join('')
      : '<p class="hint" style="margin:0">Henüz başvuru dönemi yok. <b>+ Yeni başvuru dönemi</b> ile başla.</p>';
  }
  $('#acList').addEventListener('click', e => { const b = e.target.closest('.ac-chip'); if (b) select(b.dataset.id); });

  function select(id) {
    appsUnsub && appsUnsub(); appsUnsub = null; apps = [];
    sel = id ? (list.find(c => c.id === id) || { id }) : null; renderList();
    $('#acDetail').hidden = !sel; if (!sel) return;
    head(); $('#acApps').innerHTML = '<p class="hint">Yükleniyor…</p>';
    appsUnsub = S.onSnapshot(S.collection(F.db, 'adayCagrilari', id, 'basvurular'), snap => {
      apps = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.olusturuldu?.toMillis?.() || 0) - (b.olusturuldu?.toMillis?.() || 0));
      head(); drawApps();
    }, err => { $('#acApps').innerHTML = `<p class="hint">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</p>`; });
  }
  function head() {
    if (!sel) return;
    const n = k => apps.filter(a => a.durum === k).length;
    $('#acDTitle').textContent = sel.baslik || '';
    $('#acDSay').textContent = `${apps.length} başvuru · ${n('beklemede')} beklemede · ${n('onaylandi')} onaylı · ${n('reddedildi')} reddedildi${sel.kimler === 'uye' ? ' · yalnızca üyeler' : ''}`;
    $('#acToggle').textContent = sel.acik ? 'Başvuruları kapat' : 'Başvuruları aç';
    $('#acToSecim').textContent = `Onaylananlarla seçim oluştur (${n('onaylandi')})`;
  }
  function drawApps() {
    const rows = apps.filter(a => !fl || a.durum === fl);
    $('#acApps').innerHTML = rows.length ? rows.map(a => `<div class="ac-app" data-id="${esc(a.id)}">
      ${safeImg(a.foto) ? `<img src="${safeImg(a.foto)}" alt="">` : `<span class="av">${esc(initials(a.ad))}</span>`}
      <div><b>${esc(a.ad)}<span class="ac-pill ${a.durum}">${DUR[a.durum] || ''}</span></b><small>@${esc(a.kullaniciAdi)} · ${esc(a.eposta)} · ${esc(fD(a.olusturuldu))}</small>
       <div class="ac-meta">${[a.sehir, a.egitim, a.telefon, a.sure ? 'Haftada ' + (SURE[a.sure] || a.sure) : ''].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}${/^https:\/\//.test(a.link || '') ? `<a href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">Özgeçmiş/portfolyo ↗</a>` : ''}</div>
       ${ALAN.filter(([k]) => a[k]).map(([k, l]) => `<p><em>${l}</em>${esc(a[k])}</p>`).join('')}${a.not ? `<p><em>Yönetim notu</em>${esc(a.not)}</p>` : ''}</div>
      <div class="acts">${a.durum !== 'onaylandi' ? '<button type="button" class="ok js-ok">Onayla</button>' : ''}${a.durum !== 'reddedildi' ? '<button type="button" class="no js-no">Reddet</button>' : ''}${a.durum !== 'beklemede' ? '<button type="button" class="js-bek">Beklemeye al</button>' : ''}<button type="button" class="del js-sil">Sil</button></div></div>`).join('')
      : `<p class="hint" style="padding:14px 0">${apps.length ? 'Bu filtrede başvuru yok.' : 'Henüz başvuru yok. Başvurular açıksa üyeler seçim sayfasından başvurabilir.'}</p>`;
    $('#acApps').querySelectorAll('.js-sil').forEach(b => armDelete(b, async () => { try { await S.deleteDoc(S.doc(F.db, 'adayCagrilari', sel.id, 'basvurular', b.closest('.ac-app').dataset.id)); } catch (err) { toast(authError(err)); } }));
  }
  $('#acF').addEventListener('change', e => { fl = e.target.value; drawApps(); });
  $('#acApps').addEventListener('click', async e => {
    const row = e.target.closest('.ac-app'); if (!row) return; const a = apps.find(x => x.id === row.dataset.id);
    let durum = null, not;
    if (e.target.closest('.js-ok')) durum = 'onaylandi';
    if (e.target.closest('.js-bek')) durum = 'beklemede';
    if (e.target.closest('.js-no')) { durum = 'reddedildi'; not = prompt(`${a.ad} adlı kişinin başvurusu reddedilecek. İstersen adaya görünecek kısa bir not yaz (boş bırakabilirsin):`, a.not || ''); if (not === null) return; }
    if (!durum) return;
    try { await S.updateDoc(S.doc(F.db, 'adayCagrilari', sel.id, 'basvurular', a.id), { durum, not: (not ?? (durum === 'onaylandi' ? '' : a.not || '')).trim().slice(0, 500), karar: S.serverTimestamp(), kararVeren: me() }); toast(`${a.ad}: ${DUR[durum]}`); }
    catch (err) { toast(authError(err)); }
  });
  $('#acToggle').addEventListener('click', async () => { if (!sel) return; try { await S.updateDoc(S.doc(F.db, 'adayCagrilari', sel.id), { acik: !sel.acik, guncellendi: S.serverTimestamp() }); toast(sel.acik ? 'Başvurular kapatıldı' : 'Başvurular açıldı'); } catch (err) { toast(authError(err)); } });
  $('#acToSecim').addEventListener('click', () => {
    const ok = apps.filter(a => a.durum === 'onaylandi');
    if (!ok.length) return toast('Önce en az bir başvuruyu onayla.');
    if (ok.length > 10) return toast('Bir seçimde en fazla 10 aday olabilir; onaylı başvuru sayısını azalt.');
    const adaylar = ok.map((a, i) => ({ id: 'a' + i, ad: a.ad, aciklama: (a.tanitim || '').slice(0, 300), foto: safeImg(a.foto), kullaniciAdi: a.kullaniciAdi, uid: a.uid }));
    window.dispatchEvent(new CustomEvent('tbs-secim-prefill', { detail: { baslik: sel.baslik.replace(/\s*aday(lık|lığı)?\s*(başvurusu|başvuruları)?\s*$/i, '').trim() || sel.baslik, adaylar } }));
  });

  S.onSnapshot(S.collection(F.db, 'adayCagrilari'), snap => {
    list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.olusturuldu?.toMillis?.() || 0) - (a.olusturuldu?.toMillis?.() || 0));
    if (sel) { const s = list.find(c => c.id === sel.id); if (s) sel = s; else { select(null); } }
    renderList(); head();
  }, err => { $('#acList').innerHTML = `<p class="hint">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</p>`; });
}
