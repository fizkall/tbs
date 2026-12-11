/* TBS Yönetim — Temsilcilikler (harita) ve Bizden Haberler editörleri */
import { createMap, loadGeo, ulkeAd, ulkeListesi, ilListesi, bolgeOf, bolgeListesi, repBadge, flagUrl } from './harita.js?v=202612111405';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isUrl = u => { try { return /^https?:$/.test(new URL(u).protocol); } catch (e) { return false; } };

/* ---------- görsel küçültme (Firestore belgesine sığsın diye) ---------- */
export function shrinkImage(file, { max = 1200, square = false, limit = 600000 } = {}) {
  return new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) return rej(new Error('Lütfen bir görsel dosyası seç.'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
      if (square) { const s = Math.min(sw, sh); sx = (sw - s) / 2; sy = (sh - s) / 2; sw = sh = s; }
      const k = Math.min(1, max / Math.max(sw, sh));
      const c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let q = 0.86, out = c.toDataURL('image/jpeg', q);
      while (out.length > limit && q > 0.4) { q -= 0.08; out = c.toDataURL('image/jpeg', q); }
      if (out.length > limit) return rej(new Error('Görsel çok büyük, daha küçük bir dosya dene.'));
      res(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Görsel okunamadı.')); };
    img.src = url;
  });
}

export async function initContent(F, toast, authError) {
  const S = F.F;
  const geo = await loadGeo();
  const ULKELER = ulkeListesi(geo.dunya), ILLER = ilListesi(geo.tr);

  /* =============== TEMSİLCİLİKLER =============== */
  const tf = $('#temForm');
  $('#tUlke').innerHTML = ULKELER.map(u => `<option value="${u.a2}"${u.a2 === 'TR' ? ' selected' : ''}>${esc(u.ad)}</option>`).join('');
  $('#tIl').innerHTML = '<option value="">İl seç…</option>' + ILLER.map(i => `<option>${esc(i)}</option>`).join('');
  $('#tBolge').innerHTML = '<option value="">Bölge seç…</option>' + bolgeListesi().map(b => `<option>${esc(b)}</option>`).join('');
  const isBolge = () => $('#tUlke').value === 'TR' && $('#tTur').value === 'bolge';
  const syncIl = () => {
    const tr = $('#tUlke').value === 'TR';
    $('#tTurWrap').hidden = !tr; if (!tr) $('#tTur').value = 'il';
    $('#tIlWrap').hidden = !tr || isBolge(); $('#tBolgeWrap').hidden = !isBolge(); $('#tSehirWrap').hidden = tr;
    $('#tUnvan').placeholder = isBolge() ? 'ör. Marmara Bölge Temsilcisi' : 'ör. İl Temsilcisi';
  };
  $('#tUlke').addEventListener('change', syncIl); $('#tTur').addEventListener('change', syncIl); syncIl();

  let tems = [], editT = null, fotoT = '';
  const ctl = await createMap($('#temMap'), {
    mode: 'tr',
    onIl: il => {
      if (isBolge()) {
        const b = bolgeOf(il); if (!b) { toast('Bu yer bir bölgeye bağlı değil.'); return; }
        const ex = tems.find(t => t.tur === 'bolge' && t.bolge === b);
        if (ex) fillT(ex); else { newT(); $('#tUlke').value = 'TR'; $('#tTur').value = 'bolge'; syncIl(); $('#tBolge').value = b; ctl.select({ ulke: 'TR', bolge: b }); }
      } else {
        const ex = tems.find(t => t.ulke === 'TR' && t.tur !== 'bolge' && t.il === il);
        if (ex) fillT(ex); else { newT(); $('#tUlke').value = 'TR'; syncIl(); $('#tIl').value = il; }
      }
      $('#tAd').focus();
    },
    onUlke: a2 => {
      const ex = tems.find(t => t.ulke === a2);
      if (ex) fillT(ex); else { newT(); $('#tUlke').value = a2; syncIl(); }
      $('#tAd').focus();
    },
    onMode: m => $$('[data-tmode]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tmode === m)))
  });
  $$('[data-tmode]').forEach(b => b.addEventListener('click', () => { ctl.setMode(b.dataset.tmode); $$('[data-tmode]').forEach(x => x.setAttribute('aria-selected', String(x === b))); }));

  const yerAd = t => t.tur === 'bolge' ? t.bolge + ' Bölgesi' : t.ulke === 'TR' ? t.il : (ulkeAd(t.ulke) + (t.il ? ' · ' + t.il : ''));
  function renderT() {
    ctl.setData(tems);
    $('#temCount').textContent = `${tems.length} temsilci · ${new Set(tems.filter(t => t.ulke === 'TR' && t.tur !== 'bolge').map(t => t.il)).size} il · ${new Set(tems.filter(t => t.tur === 'bolge').map(t => t.bolge)).size} bölge · ${new Set(tems.map(t => t.ulke)).size} ülke`;
    $('#temList').innerHTML = tems.length ? tems.map(t => `<tr data-id="${esc(t.id)}" tabindex="0" class="${editT === t.id ? 'on' : ''}">
      <td><span class="mini-wrap">${t.yetkili && safeImg(t.yetkili.foto) ? `<img class="mini" src="${safeImg(t.yetkili.foto)}" alt="">` : `<span class="mini badge">${repBadge(t)}</span>`}${flagUrl(t.ulke) ? `<img class="mini-flag" src="${flagUrl(t.ulke)}" alt="">` : ''}</span></td>
      <td><b>${esc(yerAd(t))}</b><small>${esc(t.tur === 'bolge' ? 'Bölge temsilcisi · Türkiye' : 'İl temsilcisi · ' + ulkeAd(t.ulke))}</small></td>
      <td>${esc(t.yetkili && t.yetkili.ad)}<small>${esc(t.yetkili && t.yetkili.unvan)}</small></td>
      <td><small>${esc([t.yetkili?.eposta, t.yetkili?.telefon, t.yetkili?.instagram].filter(Boolean).join(' · '))}</small></td></tr>`).join('')
      : '<tr><td colspan="4" class="empty">Henüz temsilcilik yok. Haritada bir ile tıklayarak başla.</td></tr>';
  }
  $('#temList').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) fillT(tems.find(t => t.id === tr.dataset.id)); });

  function setFotoT(v) { fotoT = safeImg(v); $('#tFotoPrev').innerHTML = fotoT ? `<img src="${fotoT}" alt="Önizleme">` : previewBadge(); $('#tFotoDel').hidden = !fotoT; }
  function previewBadge() {
    const ulke = $('#tUlke').value, bolgeMi = isBolge();
    const t = { ulke, tur: bolgeMi ? 'bolge' : 'il', bolge: $('#tBolge').value, il: ulke === 'TR' ? $('#tIl').value : $('#tSehir').value.trim() };
    return repBadge(t);
  }
  ['#tUlke', '#tTur', '#tIl', '#tBolge', '#tSehir'].forEach(id => $(id).addEventListener('input', () => { if (!fotoT) $('#tFotoPrev').innerHTML = previewBadge(); }));
  function newT() { editT = null; tf.reset(); $('#tUlke').value = 'TR'; $('#tTur').value = 'il'; syncIl(); setFotoT(''); $('#tDel').hidden = true; $('#temFormTitle').textContent = 'Yeni temsilci'; ctl.select(null); renderT(); }
  function fillT(t) {
    if (!t) return;
    editT = t.id; const y = t.yetkili || {};
    $('#tUlke').value = t.ulke; $('#tTur').value = t.tur === 'bolge' ? 'bolge' : 'il'; syncIl();
    if (t.tur === 'bolge') $('#tBolge').value = t.bolge || '';
    else if (t.ulke === 'TR') $('#tIl').value = t.il || ''; else $('#tSehir').value = t.il || '';
    ['ad', 'unvan', 'eposta', 'telefon', 'instagram', 'linkedin', 'web'].forEach(k => $('#t' + k[0].toUpperCase() + k.slice(1)).value = y[k] || '');
    $('#tSira').value = t.sira || 0;
    setFotoT(y.foto); $('#tDel').hidden = false; $('#temFormTitle').textContent = 'Temsilciyi düzenle';
    ctl.select(t.tur === 'bolge' ? { ulke: 'TR', bolge: t.bolge } : { ulke: t.ulke, il: t.il }); renderT();
    tf.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  $('#tNew').addEventListener('click', newT);
  $('#tFoto').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { setFotoT(await shrinkImage(f, { max: 480, square: true, limit: 180000 })); } catch (err) { toast(err.message); }
    e.target.value = '';
  });
  $('#tFotoDel').addEventListener('click', () => setFotoT(''));

  tf.addEventListener('submit', async e => {
    e.preventDefault();
    const ulke = $('#tUlke').value, bolgeMi = isBolge(), bolge = bolgeMi ? $('#tBolge').value : '';
    const il = bolgeMi ? '' : (ulke === 'TR' ? $('#tIl').value : $('#tSehir').value.trim());
    const v = id => $('#' + id).value.trim();
    if (bolgeMi && !bolge) return toast('Bölge seç.');
    if (!bolgeMi && ulke === 'TR' && !il) return toast('İl seç.');
    if (v('tAd').length < 3) return toast('Yetkilinin adını yaz.');
    if (v('tEposta') && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('tEposta'))) return toast('E-posta geçersiz.');
    for (const k of ['tLinkedin', 'tWeb']) if (v(k) && !isUrl(v(k))) return toast('Bağlantılar https:// ile başlamalı.');
    const data = {
      ulke, il, tur: bolgeMi ? 'bolge' : 'il', bolge,
      yetkili: { ad: v('tAd'), unvan: v('tUnvan'), eposta: v('tEposta'), telefon: v('tTelefon'), instagram: v('tInstagram'), linkedin: v('tLinkedin'), web: v('tWeb'), foto: fotoT },
      sira: parseInt($('#tSira').value, 10) || 0,
      guncellendi: S.serverTimestamp()
    };
    const btn = $('#tSave'); btn.disabled = true;
    try {
      // Düzenlenen kaydın yeri (ülke/il/bölge) değiştiyse eskisinin üzerine yazma → yeni kayıt aç
      const orig = editT ? tems.find(t => t.id === editT) : null;
      const sameYer = orig && orig.ulke === data.ulke && (orig.il || '') === data.il && (orig.tur || 'il') === data.tur && (orig.bolge || '') === data.bolge;
      if (editT && sameYer) await S.updateDoc(S.doc(F.db, 'temsilcilikler', editT), data);
      else { const r = await S.addDoc(S.collection(F.db, 'temsilcilikler'), { ...data, olusturuldu: S.serverTimestamp() }); editT = r.id; }
      toast('Temsilci kaydedildi'); $('#tDel').hidden = false; $('#temFormTitle').textContent = 'Temsilciyi düzenle';
    } catch (err) { toast(authError(err)); }
    btn.disabled = false;
  });
  armDelete($('#tDel'), async () => {
    try { await S.deleteDoc(S.doc(F.db, 'temsilcilikler', editT)); toast('Temsilci silindi'); newT(); } catch (err) { toast(authError(err)); }
  });
  S.onSnapshot(S.collection(F.db, 'temsilcilikler'), snap => {
    tems = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.sira || 0) - (b.sira || 0) || yerAd(a).localeCompare(yerAd(b), 'tr'));
    renderT();
  }, err => toast(authError(err)));

  /* =============== HABERLER =============== */
  const nf = $('#newsForm');
  let news = [], editN = null, fotoN = '';
  const today = () => new Date().toISOString().slice(0, 10);
  function setFotoN(v) { fotoN = safeImg(v); $('#nFotoPrev').innerHTML = fotoN ? `<img src="${fotoN}" alt="Önizleme">` : '<span>Kapak görseli yok</span>'; $('#nFotoDel').hidden = !fotoN; }
  function linkRow(l = {}) {
    const d = document.createElement('div'); d.className = 'lrow';
    d.innerHTML = `<input class="lAd" placeholder="Bağlantı adı (ör. Kayıt formu)" value="${esc(l.ad || '')}"><input class="lUrl" type="url" placeholder="https://…" value="${esc(l.url || '')}"><button type="button" aria-label="Bağlantıyı kaldır">×</button>`;
    d.querySelector('button').onclick = () => d.remove();
    $('#nLinks').appendChild(d);
  }
  $('#nAddLink').addEventListener('click', () => linkRow());
  function newN() { editN = null; nf.reset(); $('#nTarih').value = today(); $('#nYayinda').checked = true; $('#nLinks').innerHTML = ''; setFotoN(''); $('#nDel').hidden = true; $('#newsFormTitle').textContent = 'Yeni haber'; renderN(); }
  function fillN(n) {
    editN = n.id;
    $('#nBaslik').value = n.baslik || ''; $('#nOzet').value = n.ozet || ''; $('#nIcerik').value = n.icerik || '';
    $('#nTarih').value = n.tarih && n.tarih.toDate ? n.tarih.toDate().toISOString().slice(0, 10) : today();
    $('#nYayinda').checked = !!n.yayinda; $('#nLinks').innerHTML = ''; (n.linkler || []).forEach(linkRow);
    setFotoN(n.foto); $('#nDel').hidden = false; $('#newsFormTitle').textContent = 'Haberi düzenle'; renderN();
    nf.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function renderN() {
    $('#newsList').innerHTML = news.length ? news.map(n => `<tr data-id="${esc(n.id)}" tabindex="0" class="${editN === n.id ? 'on' : ''}">
      <td>${safeImg(n.foto) ? `<img class="mini wide" src="${safeImg(n.foto)}" alt="">` : '<span class="mini wide"></span>'}</td>
      <td><b>${esc(n.baslik)}</b><small>${esc((n.ozet || '').slice(0, 90))}</small></td>
      <td>${n.tarih && n.tarih.toDate ? n.tarih.toDate().toLocaleDateString('tr-TR') : '—'}</td>
      <td><span class="pill" data-d="${n.yayinda ? 'kabul' : 'red'}">${n.yayinda ? 'Yayında' : 'Taslak'}</span></td></tr>`).join('')
      : '<tr><td colspan="4" class="empty">Henüz haber yok.</td></tr>';
  }
  $('#newsList').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) fillN(news.find(n => n.id === tr.dataset.id)); });
  $('#nNew').addEventListener('click', newN);
  $('#nFoto').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { setFotoN(await shrinkImage(f, { max: 1400, limit: 650000 })); } catch (err) { toast(err.message); }
    e.target.value = '';
  });
  $('#nFotoDel').addEventListener('click', () => setFotoN(''));
  nf.addEventListener('submit', async e => {
    e.preventDefault();
    const baslik = $('#nBaslik').value.trim(), ozet = $('#nOzet').value.trim();
    if (baslik.length < 3) return toast('Başlık yaz.');
    if (ozet.length < 10) return toast('Kısa açıklama en az 10 karakter olmalı.');
    const linkler = $$('#nLinks .lrow').map(r => ({ ad: r.querySelector('.lAd').value.trim(), url: r.querySelector('.lUrl').value.trim() })).filter(l => l.url);
    if (linkler.some(l => !isUrl(l.url))) return toast('Bağlantılar https:// ile başlamalı.');
    const d = $('#nTarih').value ? new Date($('#nTarih').value + 'T12:00:00') : new Date();
    const data = {
      baslik, ozet, icerik: $('#nIcerik').value.trim(), foto: fotoN, linkler: linkler.slice(0, 10),
      tarih: S.Timestamp.fromDate(d), yayinda: $('#nYayinda').checked,
      yazar: F.auth.currentUser ? F.auth.currentUser.email : '', guncellendi: S.serverTimestamp()
    };
    const btn = $('#nSave'); btn.disabled = true;
    try {
      if (editN) await S.updateDoc(S.doc(F.db, 'haberler', editN), data);
      else { const r = await S.addDoc(S.collection(F.db, 'haberler'), { ...data, olusturuldu: S.serverTimestamp() }); editN = r.id; }
      toast(data.yayinda ? 'Haber yayınlandı' : 'Taslak kaydedildi'); $('#nDel').hidden = false; $('#newsFormTitle').textContent = 'Haberi düzenle';
    } catch (err) { toast(authError(err)); }
    btn.disabled = false;
  });
  armDelete($('#nDel'), async () => {
    try { await S.deleteDoc(S.doc(F.db, 'haberler', editN)); toast('Haber silindi'); newN(); } catch (err) { toast(authError(err)); }
  });
  S.onSnapshot(S.collection(F.db, 'haberler'), snap => {
    news = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.tarih?.toMillis?.() || 0) - (a.tarih?.toMillis?.() || 0));
    renderN();
  }, err => toast(authError(err)));
  newN();
  newT();
}

/* iki aşamalı silme düğmesi */
export function armDelete(btn, fn) {
  let armed = false, t;
  const label = btn.textContent;
  btn.addEventListener('click', () => {
    if (!armed) { armed = true; btn.textContent = 'Emin misin? Tekrar bas'; btn.classList.add('armed'); t = setTimeout(() => { armed = false; btn.textContent = label; btn.classList.remove('armed'); }, 3500); return; }
    clearTimeout(t); armed = false; btn.textContent = label; btn.classList.remove('armed'); fn();
  });
}
