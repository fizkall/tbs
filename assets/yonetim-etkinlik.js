/* TBS Yönetim — Etkinlikler: oluştur/düzenle, kayıtlar, QR yoklama, yoklama kodu, CSV, sertifika üretimi */
import { shrinkImage, armDelete } from './yonetim-icerik.js?v=202612111411';
import { qrDataUrl } from './qr.js?v=202612111411';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const trLower = s => String(s || '').toLocaleLowerCase('tr');
const D = ts => ts && ts.toDate ? ts.toDate() : null;
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rnd = n => { const b = new Uint8Array(n); crypto.getRandomValues(b); return [...b].map(x => ALPHA[x % 32]).join(''); };
const TUR = { webinar: 'Webinar', yuzyuze: 'Yüz yüze', hibrit: 'Hibrit' };
const fDT = d => d ? d.toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const toInput = d => d ? new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };

export function initEtk(F, toast, authError) {
  const S = F.F, me = () => (F.auth.currentUser && F.auth.currentUser.email || '').toLowerCase();
  const form = $('#etkForm');
  let list = [], edit = null, cur = null, kapak = '', regs = [], regUnsub = null, sayacN = 0, sayacUnsub = null, yok = null, q = '', fl = '';

  const setKapak = v => { kapak = safeImg(v); $('#eKapakPrev').innerHTML = kapak ? `<img src="${kapak}" alt="Önizleme">` : '<span>Kapak görseli yok</span>'; $('#eKapakDel').hidden = !kapak; };
  const turUi = () => { const t = $('#eTur').value; $('#eYerW').hidden = t === 'webinar'; $('#eLinkW').hidden = t === 'yuzyuze'; };
  $('#eTur').addEventListener('change', turUi);
  $('#eKapak').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { setKapak(await shrinkImage(f, { max: 1400, limit: 400000 })); } catch (err) { toast(err.message); } });
  $('#eKapakDel').addEventListener('click', () => setKapak(''));
  $('#eBas').addEventListener('change', () => { const a = $('#eBas').value; if (a && (!$('#eBit').value || $('#eBit').value <= a)) { const d = new Date(a); d.setHours(d.getHours() + 2); $('#eBit').value = toInput(d); } });

  const spkText = a => (a || []).map(s => [s.ad, s.unvan].filter(Boolean).join(' — ')).join('\n');
  const parseSpk = t => t.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 12).map(l => { const [ad, ...r] = l.split(/\s+[—–|-]\s+/); return { ad: ad.slice(0, 80), unvan: r.join(' — ').slice(0, 120) }; }).filter(x => x.ad);

  function stopLive() { regUnsub && regUnsub(); sayacUnsub && sayacUnsub(); regUnsub = sayacUnsub = null; regs = []; sayacN = 0; yok = null; }
  function fresh() {
    stopLive(); edit = null; cur = null; form.reset(); setKapak(''); $('#eKont').value = 0; $('#eKayitAcik').checked = true; $('#eYayinda').checked = true; $('#eSert').checked = true;
    $('#etkFormTitle').textContent = 'Yeni etkinlik'; $('#eDel').hidden = true; $('#eView').hidden = true; $('#eCtrl').hidden = true; $('#eKodBox').hidden = true;
    turUi(); renderList();
  }
  async function fill(e) {
    const same = edit === e.id; edit = e.id; cur = e;
    $('#eBaslik').value = e.baslik || ''; $('#eTur').value = e.tur || 'webinar'; $('#eKatilimci').value = e.katilimci || 'herkes';
    $('#eBas').value = toInput(D(e.baslangic)); $('#eBit').value = toInput(D(e.bitis)); $('#eYer').value = e.yer || '';
    $('#eKont').value = e.kontenjan || 0; $('#eKayitAcik').checked = !!e.kayitAcik; $('#eAciklama').value = e.aciklama || '';
    $('#eKonusmaci').value = spkText(e.konusmacilar); setKapak(e.kapak); $('#eSert').checked = !!e.sertifika; $('#eSertBaslik').value = e.sertifikaBaslik || ''; $('#eYayinda').checked = !!e.yayinda;
    $('#etkFormTitle').textContent = 'Etkinliği düzenle'; $('#eDel').hidden = false; $('#eView').hidden = !e.yayinda; $('#eView').href = 'etkinlikler#' + encodeURIComponent(e.id);
    $('#eCtrl').hidden = false; turUi(); renderList();
    if (same) return;
    stopLive(); $('#eKodBox').hidden = true;
    $('#eLink').value = '';
    S.getDoc(S.doc(F.db, 'etkinlikler', e.id, 'gizli', 'baglanti')).then(d => { if (edit === e.id) $('#eLink').value = d.exists() ? d.data().link || '' : ''; }).catch(() => {});
    S.getDoc(S.doc(F.db, 'etkinlikler', e.id, 'gizli', 'yoklama')).then(d => { if (edit === e.id) yok = d.exists() ? d.data() : null; }).catch(() => {});
    sayacUnsub = S.onSnapshot(S.doc(F.db, 'etkinlikler', e.id, 'sayac', 'kayit'), d => { sayacN = d.exists() ? d.data().n || 0 : 0; counts(); }, () => {});
    regUnsub = S.onSnapshot(S.collection(F.db, 'etkinlikler', e.id, 'kayitlar'), snap => {
      regs = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.durum === b.durum ? 0 : a.durum === 'kayitli' ? -1 : 1) || ((D(a.olusturuldu) || 0) - (D(b.olusturuldu) || 0)));
      drawRegs(); counts();
    }, err => { $('#eKayit').innerHTML = `<tr><td colspan="5" class="empty">${esc(authError(err))}</td></tr>`; });
  }
  function counts() {
    if (!cur) return;
    const k = regs.filter(r => r.durum === 'kayitli').length, y = regs.filter(r => r.durum === 'yedek').length, g = regs.filter(r => r.katildi).length, c = regs.filter(r => r.sertifikaKod).length;
    $('#eSay').textContent = `${k}${cur.kontenjan ? '/' + cur.kontenjan : ''} kayıtlı · ${y} yedek · ${g} katıldı${k ? ` (%${Math.round(g / k * 100)})` : ''}${c ? ` · ${c} sertifika` : ''}`;
    $('#eSertUret').hidden = !cur.sertifika; $('#eSertUret').textContent = `Sertifikaları üret (${regs.filter(r => r.katildi && !r.sertifikaKod).length})`;
    const sc = $('#eScanCount'); if (sc) sc.textContent = `${g} / ${k} kişi giriş yaptı`;
  }
  function drawRegs() {
    const t = trLower(q);
    const rows = regs.filter(r => (!t || trLower(`${r.ad} ${r.kullaniciAdi} ${r.eposta} ${r.bilet}`).includes(t))
      && (!fl || (fl === 'katildi' ? r.katildi : fl === 'gelmedi' ? r.durum === 'kayitli' && !r.katildi : r.durum === fl)));
    $('#eKayit').innerHTML = rows.length ? rows.map(r => `<tr data-id="${esc(r.id)}">
      <td><b>${esc(r.ad)}</b><small>@${esc(r.kullaniciAdi)} · ${esc(r.eposta)}</small></td>
      <td><span class="pill ${r.durum}">${r.durum === 'yedek' ? 'Yedek' : 'Kayıtlı'}</span>${r.sertifikaKod ? '<small>🎓 ' + esc(r.sertifikaKod) + '</small>' : ''}</td>
      <td>${r.durum === 'kayitli' ? `<input type="checkbox" class="r-kat" ${r.katildi ? 'checked' : ''} aria-label="Katıldı">${r.katildi && r.yontem ? `<small>${r.yontem === 'qr' ? 'QR' : r.yontem === 'kod' ? 'Kod' : 'Elle'}</small>` : ''}` : '—'}</td>
      <td><code>${esc(r.bilet)}</code></td>
      <td style="white-space:nowrap">${r.durum === 'yedek' ? '<button type="button" class="link r-al">Kayda al</button> ' : ''}<button type="button" class="del r-del">Sil</button></td></tr>`).join('')
      : `<tr><td colspan="5" class="empty">${regs.length ? 'Eşleşen kayıt yok.' : 'Henüz kayıt yok.'}</td></tr>`;
    $('#eKayit').querySelectorAll('.r-del').forEach(b => armDelete(b, () => delReg(b.closest('tr').dataset.id)));
  }
  $('#eQ').addEventListener('input', e => { q = e.target.value; drawRegs(); });
  $('#eF').addEventListener('change', e => { fl = e.target.value; drawRegs(); });
  const regRef = id => S.doc(F.db, 'etkinlikler', cur.id, 'kayitlar', id), sayRef = () => S.doc(F.db, 'etkinlikler', cur.id, 'sayac', 'kayit');
  async function setKat(r, v, yontem) {
    await S.updateDoc(regRef(r.id), v ? { katildi: true, katilimZamani: S.serverTimestamp(), yontem } : { katildi: false });
  }
  async function delReg(id) {
    const r = regs.find(x => x.id === id); if (!r) return;
    try { const b = S.writeBatch(F.db); b.delete(regRef(id)); if (r.durum === 'kayitli') b.update(sayRef(), { n: S.increment(-1) }); await b.commit(); toast('Kayıt silindi'); } catch (err) { toast(authError(err)); }
  }
  $('#eKayit').addEventListener('change', async e => {
    const c = e.target.closest('.r-kat'); if (!c) return; const r = regs.find(x => x.id === c.closest('tr').dataset.id);
    try { await setKat(r, c.checked, 'elle'); } catch (err) { c.checked = !c.checked; toast(authError(err)); }
  });
  $('#eKayit').addEventListener('click', async e => {
    const al = e.target.closest('.r-al'); if (!al) return; const r = regs.find(x => x.id === al.closest('tr').dataset.id);
    if (cur.kontenjan && sayacN >= cur.kontenjan && !al.dataset.arm) { al.dataset.arm = 1; al.textContent = 'Kontenjan dolu, yine de al?'; return; }
    try { const b = S.writeBatch(F.db); b.update(regRef(r.id), { durum: 'kayitli' }); b.update(sayRef(), { n: S.increment(1) }); await b.commit(); toast(`${r.ad} kayıtlı listesine alındı`); } catch (err) { toast(authError(err)); }
  });

  /* ---------- kaydet / sil ---------- */
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const baslik = $('#eBaslik').value.trim(), bas = $('#eBas').value, bit = $('#eBit').value, link = $('#eLink').value.trim(), tur = $('#eTur').value;
    if (baslik.length < 3) return toast('Etkinlik adını yaz.');
    if (!bas || !bit) return toast('Başlangıç ve bitiş zamanını gir.');
    if (bit < bas) return toast('Bitiş, başlangıçtan önce olamaz.');
    if (link && !/^https:\/\/[^\s"<>]+$/.test(link)) return toast('Katılım linki https:// ile başlamalı.');
    const kont = Math.max(0, parseInt($('#eKont').value, 10) || 0);
    const data = {
      baslik, aciklama: $('#eAciklama').value.trim(), tur, yer: tur === 'webinar' ? '' : $('#eYer').value.trim(),
      baslangic: S.Timestamp.fromDate(new Date(bas)), bitis: S.Timestamp.fromDate(new Date(bit)), kontenjan: kont,
      katilimci: $('#eKatilimci').value, kayitAcik: $('#eKayitAcik').checked, yayinda: $('#eYayinda').checked, kapak: safeImg(kapak),
      konusmacilar: parseSpk($('#eKonusmaci').value), sertifika: $('#eSert').checked, sertifikaBaslik: $('#eSertBaslik').value.trim(),
      olusturan: (cur && cur.olusturan) || me(), olusturuldu: (cur && cur.olusturuldu) || S.serverTimestamp(), guncellendi: S.serverTimestamp()
    };
    const btn = $('#eSave'); btn.disabled = true;
    try {
      const ref = edit ? S.doc(F.db, 'etkinlikler', edit) : S.doc(S.collection(F.db, 'etkinlikler'));
      const b = S.writeBatch(F.db);
      b.set(ref, data);
      if (!edit) b.set(S.doc(F.db, 'etkinlikler', ref.id, 'sayac', 'kayit'), { n: 0 });
      b.set(S.doc(F.db, 'etkinlikler', ref.id, 'gizli', 'baglanti'), { link: tur === 'yuzyuze' ? '' : link });
      await b.commit();
      toast('Etkinlik kaydedildi');
      if (!edit) { const n = list.find(x => x.id === ref.id) || { id: ref.id, ...data }; fill(n); }
      else { $('#eView').hidden = !data.yayinda; }
    } catch (err) { toast(authError(err)); }
    btn.disabled = false;
  });
  armDelete($('#eDel'), async () => {
    if (!edit) return; const id = edit;
    try {
      for (const sub of ['kayitlar', 'sayac', 'gizli']) {
        const qs = await S.getDocs(S.collection(F.db, 'etkinlikler', id, sub));
        for (let i = 0; i < qs.docs.length; i += 400) { const b = S.writeBatch(F.db); qs.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); }
      }
      await S.deleteDoc(S.doc(F.db, 'etkinlikler', id)); toast('Etkinlik silindi'); fresh();
    } catch (err) { toast(authError(err)); }
  });
  $('#eNew').addEventListener('click', fresh);

  function renderList() {
    const now = Date.now();
    $('#etkList').innerHTML = list.length ? list.map(e => { const a = D(e.baslangic), past = D(e.bitis) && D(e.bitis).getTime() < now; return `<tr data-id="${esc(e.id)}" tabindex="0" class="${edit === e.id ? 'on' : ''}"${past ? ' style="opacity:.6"' : ''}>
      <td style="white-space:nowrap">${esc(fDT(a))}</td><td><b>${esc(e.baslik)}</b><small>${TUR[e.tur] || ''}${e.katilimci === 'uye' ? ' · üyelere' : ''}</small></td>
      <td>${e.kontenjan ? 'Kont. ' + e.kontenjan : 'Sınırsız'}</td><td>${!e.yayinda ? 'Taslak' : past ? 'Bitti' : e.kayitAcik ? 'Kayıt açık' : 'Kayıt kapalı'}</td></tr>`; }).join('')
      : '<tr><td colspan="4" class="empty">Henüz etkinlik yok.</td></tr>';
  }
  $('#etkList').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) { fill(list.find(x => x.id === tr.dataset.id)); form.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });

  /* ---------- yoklama kodu ---------- */
  function drawKod() {
    const box = $('#eKodBox'); box.hidden = false;
    box.innerHTML = yok ? `<span class="hint">Yoklama kodu — webinarda ekranda göster ya da salonda söyle. Katılımcılar etkinlik sayfasında bu kodu yazınca katılımları onaylanır.</span>
      <div class="big">${esc(yok.kod)}</div>
      <div class="row"><span class="el-badge ${yok.aktif ? 'acik' : 'kapali'}">${yok.aktif ? 'Kod geçerli' : 'Kod kapalı'}</span>
      <button type="button" class="adm-btn" id="eKodToggle">${yok.aktif ? 'Kodu kapat' : 'Kodu aç'}</button><button type="button" class="link" id="eKodNew">Yeni kod üret</button></div>`
      : `<span class="hint">Bu etkinlik için henüz yoklama kodu yok.</span><div class="row"><button type="button" class="adm-btn red" id="eKodNew">Kod oluştur ve aç</button></div>`;
  }
  const saveKod = async v => { try { await S.setDoc(S.doc(F.db, 'etkinlikler', cur.id, 'gizli', 'yoklama'), v); yok = v; drawKod(); } catch (err) { toast(authError(err)); } };
  $('#eKodBtn').addEventListener('click', () => { const b = $('#eKodBox'); if (!b.hidden) { b.hidden = true; return; } drawKod(); });
  $('#eKodBox').addEventListener('click', e => {
    if (e.target.closest('#eKodNew')) saveKod({ kod: rnd(6), aktif: true });
    if (e.target.closest('#eKodToggle')) saveKod({ kod: yok.kod, aktif: !yok.aktif });
  });

  /* ---------- CSV / e-posta ---------- */
  $('#eCsv').addEventListener('click', () => {
    if (!cur) return;
    const head = ['Ad Soyad', 'Kullanıcı adı', 'E-posta', 'Durum', 'Katıldı', 'Yöntem', 'Bilet', 'Kayıt zamanı', 'Sertifika'];
    const rows = regs.map(r => [r.ad, '@' + r.kullaniciAdi, r.eposta, r.durum === 'yedek' ? 'Yedek' : 'Kayıtlı', r.katildi ? 'Evet' : 'Hayır', r.yontem || '', r.bilet, fDT(D(r.olusturuldu)), r.sertifikaKod || '']);
    const csv = '﻿' + [head, ...rows].map(r => r.map(csvCell).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `etkinlik-${(cur.baslik || 'kayitlar').replace(/[^\wçğıöşüÇĞİÖŞÜ]+/g, '-').slice(0, 40)}.csv`; document.body.appendChild(a); a.click(); a.remove();
  });
  $('#eMail').addEventListener('click', async () => {
    const mails = regs.filter(r => r.durum === 'kayitli').map(r => r.eposta).filter(Boolean);
    if (!mails.length) return toast('Kayıtlı kimse yok.');
    try { await navigator.clipboard.writeText(mails.join(', ')); toast(`${mails.length} e-posta kopyalandı (Gizli/BCC alanına yapıştır)`); } catch (e) { prompt('E-postalar:', mails.join(', ')); }
  });

  /* ---------- QR yoklama ---------- */
  let stream = null, timer = null, detector = null, lastTxt = '', lastAt = 0;
  const res = (cls, html) => { const el = $('#eScanRes'); el.className = 'qr-res ' + cls; el.innerHTML = html; };
  async function check(bilet, uid) {
    const r = uid ? regs.find(x => x.id === uid) : regs.find(x => x.bilet === bilet);
    if (!r || (bilet && r.bilet !== bilet)) return res('bad', '✗ Bilet bu etkinlikte kayıtlı değil');
    if (r.durum === 'yedek') return res('warn', `⚠ ${esc(r.ad)} yedek listede<br><small>Kayda almak için listeden “Kayda al”</small>`);
    if (r.katildi) return res('warn', `✓ ${esc(r.ad)} zaten giriş yaptı`);
    try { await setKat(r, true, 'qr'); res('ok', `✓ ${esc(r.ad)}<br><small>Giriş kaydedildi</small>`); if (navigator.vibrate) navigator.vibrate(80); }
    catch (err) { res('bad', esc(authError(err))); }
  }
  function onText(t) {
    if (t === lastTxt && Date.now() - lastAt < 3000) return; lastTxt = t; lastAt = Date.now();
    const m = /^TBS-ETK\|([^|]+)\|([^|]+)\|([A-Z2-9]{8})$/.exec(t);
    if (!m) return res('bad', '✗ Bu bir TBS etkinlik bileti değil');
    if (m[1] !== cur.id) return res('bad', '✗ Bu bilet başka bir etkinliğe ait');
    check(m[3], m[2]);
  }
  async function loadJsQR() {
    if (window.jsQR) return window.jsQR;
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('assets/vendor/jsqr.js', document.baseURI).href; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    return window.jsQR;
  }
  async function startScan() {
    if (!cur) return;
    $('#eScan').hidden = false; res('', 'Kamera açılıyor…'); counts();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      const v = $('#eVid'); v.srcObject = stream; await v.play();
      if ('BarcodeDetector' in window) { try { detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; } }
      const jsQR = detector ? null : await loadJsQR();
      const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
      res('', 'Bileti kameraya göster.');
      timer = setInterval(async () => {
        if (!v.videoWidth) return;
        try {
          if (detector) { const c = await detector.detect(v); if (c[0]) onText(c[0].rawValue); return; }
          const w = 480, h = Math.round(v.videoHeight / v.videoWidth * w); cv.width = w; cv.height = h; g.drawImage(v, 0, 0, w, h);
          const r = jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' }); if (r && r.data) onText(r.data);
        } catch (e) {}
      }, 250);
    } catch (e) { res('bad', 'Kamera açılamadı. Tarayıcıya kamera izni ver ya da bilet kodunu aşağıya yaz.'); }
  }
  function stopScan() { clearInterval(timer); timer = null; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; $('#eScan').hidden = true; }
  $('#eQr').addEventListener('click', startScan);
  $('#eScanX').addEventListener('click', stopScan);
  $('#eScanMan').addEventListener('submit', e => { e.preventDefault(); const c = $('#eScanCode').value.trim().toUpperCase(); if (!/^[A-Z2-9]{8}$/.test(c)) return res('bad', 'Bilet kodu 8 karakter'); $('#eScanCode').value = ''; check(c, null); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#eScan').hidden) stopScan(); });

  /* ---------- sertifika üretimi ---------- */
  const logo = new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = new URL('assets/img/turkbis-logo.png', document.baseURI).href; });
  const loadImg = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  function wrap(g, text, x, y, maxW, lh) {
    const words = text.split(' '); let line = '', lines = [];
    for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    lines.push(line); lines.forEach((l, i) => g.fillText(l, x, y + i * lh)); return lines.length;
  }
  async function certImage(r, kod, e) {
    const W = 1754, H = 1240, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const NAVY = '#121726', RED = '#d42a2a', FONT = 'Inter, "Segoe UI", Arial, sans-serif';
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = NAVY; g.fillRect(0, 0, W, 26); g.fillRect(0, H - 26, W, 26); g.fillRect(0, 0, 26, H); g.fillRect(W - 26, 0, 26, H);
    g.strokeStyle = RED; g.lineWidth = 3; g.strokeRect(58, 58, W - 116, H - 116);
    g.fillStyle = RED; g.fillRect(W - 300, 58, 242, 12);
    const lg = await logo; if (lg) { const h = 120, w = lg.width / lg.height * h; g.drawImage(lg, (W - w) / 2, 110, w, h); }
    g.textAlign = 'center'; g.fillStyle = NAVY;
    g.font = `800 26px ${FONT}`; g.letterSpacing = '8px'; g.fillText('TÜRK BİLİM SEVDALILARI', W / 2, 290);
    g.font = `900 78px ${FONT}`; g.letterSpacing = '4px'; g.fillText((e.sertifikaBaslik || 'Katılım Sertifikası').toLocaleUpperCase('tr'), W / 2, 400);
    g.fillStyle = RED; g.fillRect(W / 2 - 60, 432, 120, 8);
    g.letterSpacing = '0px'; g.fillStyle = '#555'; g.font = `500 30px ${FONT}`; g.fillText('Bu belge,', W / 2, 520);
    g.fillStyle = NAVY; g.font = `800 92px ${FONT}`; g.fillText(r.ad, W / 2, 640);
    g.strokeStyle = '#c9ccd4'; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2 - 520, 675); g.lineTo(W / 2 + 520, 675); g.stroke();
    const d = D(e.baslangic), tarih = d ? d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    g.fillStyle = '#333'; g.font = `500 32px ${FONT}`;
    wrap(g, `${tarih} tarihinde ${e.tur === 'webinar' ? 'çevrim içi olarak ' : ''}düzenlenen “${e.baslik}” etkinliğine katıldığını belgeler.`, W / 2, 745, 1200, 46);
    g.textAlign = 'left'; g.fillStyle = NAVY; g.font = `700 26px ${FONT}`; g.fillText('Türk Bilim Sevdalıları', 150, 1040);
    g.fillStyle = '#666'; g.font = `500 22px ${FONT}`; g.fillText('Yönetim Kurulu', 150, 1074);
    g.strokeStyle = NAVY; g.beginPath(); g.moveTo(150, 1000); g.lineTo(560, 1000); g.stroke();
    const qr = await loadImg(await qrDataUrl(new URL('dogrula?kod=' + kod, location.href).href, 5));
    if (qr) g.drawImage(qr, W - 150 - 170, 880, 170, 170);
    g.textAlign = 'right'; g.fillStyle = NAVY; g.font = `800 24px ui-monospace, Menlo, monospace`; g.fillText(kod, W - 150 - 190, 970);
    g.fillStyle = '#666'; g.font = `500 20px ${FONT}`; g.fillText('Doğrulama: türkbis.online/dogrula', W - 150 - 190, 1004);
    let qv = .88, out = c.toDataURL('image/jpeg', qv); while (out.length > 900000 && qv > .4) { qv -= .1; out = c.toDataURL('image/jpeg', qv); }
    return out;
  }
  async function newKod() { for (let i = 0; i < 6; i++) { const k = `TBS-${rnd(4)}-${rnd(4)}`; try { if (!(await S.getDoc(S.doc(F.db, 'sertifikalar', k))).exists()) return k; } catch (e) { return k; } } throw new Error('Kod üretilemedi'); }
  $('#eSertUret').addEventListener('click', async () => {
    if (!cur) return; const todo = regs.filter(r => r.katildi && !r.sertifikaKod && r.durum === 'kayitli');
    if (!todo.length) return toast('Sertifikası üretilmemiş katılımcı yok. Önce yoklama al.');
    const btn = $('#eSertUret'); btn.disabled = true; await (document.fonts && document.fonts.ready);
    let ok = 0;
    for (const r of todo) {
      btn.textContent = `Üretiliyor ${ok + 1}/${todo.length}…`;
      try {
        const kod = await newKod(), dosya = await certImage(r, kod, cur);
        await S.setDoc(S.doc(F.db, 'sertifikalar', kod), { kod, ad: r.ad, baslik: `${cur.sertifikaBaslik || 'Katılım Sertifikası'} — ${cur.baslik}`.slice(0, 160), aciklama: `${TUR[cur.tur]} etkinliğine katılım`.slice(0, 600), tarih: cur.baslangic, veren: 'Türk Bilim Sevdalıları', dosya, gecerli: true, olusturan: me(), olusturuldu: S.serverTimestamp() });
        await S.updateDoc(regRef(r.id), { sertifikaKod: kod }); ok++;
      } catch (err) { toast(`${r.ad}: ${authError(err)}`); }
    }
    btn.disabled = false; counts(); toast(`${ok} sertifika üretildi; katılımcıların etkinlik sayfasında ve /dogrula'da görünüyor`);
  });

  S.onSnapshot(S.collection(F.db, 'etkinlikler'), snap => {
    list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (D(b.baslangic) || 0) - (D(a.baslangic) || 0));
    renderList();
    if (edit) { const e = list.find(x => x.id === edit); if (e) { cur = e; counts(); } }
  }, err => { $('#etkList').innerHTML = `<tr><td colspan="4" class="empty">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</td></tr>`; });
  fresh();
}
