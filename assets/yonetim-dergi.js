/* TBS Yönetim — Dergi sekmesi ve İstatistik sekmesi */
import { shrinkImage, armDelete } from './yonetim-icerik.js?v=202612111740';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const trLower = s => String(s || '').toLocaleLowerCase('tr').trim();
const fmtD = ts => ts && ts.toDate ? ts.toDate().toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const mb = n => (n / 1048576).toFixed(1) + ' MB';

/* =============== DERGİ =============== */
const CHUNK = 600 * 1024, MAX_PDF = 25 * 1024 * 1024;
const pad = i => String(i).padStart(3, '0');
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('PDF okunamadı')); r.readAsDataURL(blob); });

export function initDergi(F, toast, authError) {
  const S = F.F, me = () => (F.auth.currentUser && F.auth.currentUser.email || '').toLowerCase();
  const form = $('#dgForm');
  let list = [], edit = null, kapak = '', pdfFile = null, pdfOld = { n: 0, size: 0 }, pdfRemove = false, busy = false;

  const setKapak = v => { kapak = safeImg(v); $('#dgKapakPrev').innerHTML = kapak ? `<img src="${kapak}" alt="Kapak önizleme" style="width:100%;height:100%;object-fit:cover">` : '<span>Kapak yok</span>'; $('#dgKapakDel').hidden = !kapak; };
  const pdfInfo = () => {
    const t = pdfFile ? `Yüklenecek: ${pdfFile.name} (${mb(pdfFile.size)})` : (!pdfRemove && pdfOld.n) ? `Yüklü PDF: ${mb(pdfOld.size)}` : 'PDF yok.';
    $('#dgPdfInfo').textContent = t; $('#dgPdfDel').hidden = !(pdfFile || (!pdfRemove && pdfOld.n));
  };
  const toInputD = ts => { const d = ts && ts.toDate ? ts.toDate() : new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const tocText = arr => (arr || []).map(x => [x.baslik, x.yazar, x.sayfa].filter(Boolean).join(' — ')).join('\n');
  function parseToc(t) {
    return t.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 40).map(l => {
      const p = l.split(/\s+[—–|]\s+|\s+-\s+/).map(x => x.trim());
      let sayfa = '';
      if (p.length > 1 && /^(s\.?\s*)?\d{1,4}$/i.test(p[p.length - 1])) sayfa = p.pop().replace(/^s\.?\s*/i, '');
      return { baslik: (p[0] || '').slice(0, 160), yazar: p.slice(1).join(' — ').slice(0, 80), sayfa: sayfa.slice(0, 10) };
    }).filter(x => x.baslik);
  }

  function fresh() {
    edit = null; form.reset(); setKapak(''); pdfFile = null; pdfOld = { n: 0, size: 0 }; pdfRemove = false; pdfInfo();
    $('#dgTarih').value = toInputD(null); $('#dgYayinda').checked = true;
    const max = list.reduce((m, d) => Math.max(m, d.sayi || 0), 0); $('#dgSayi').value = list.length ? max + 1 : 1;
    $('#dgFormTitle').textContent = 'Yeni sayı'; $('#dgDel').hidden = true; $('#dgView').hidden = true; $('#dgProg').textContent = '';
    renderList();
  }
  function fill(d) {
    edit = d.id; pdfFile = null; pdfRemove = false; pdfOld = { n: d.pdfParca || 0, size: d.pdfBoyut || 0 };
    $('#dgSayi').value = d.sayi; $('#dgDonem').value = d.donem || ''; $('#dgBaslik').value = d.baslik || ''; $('#dgAciklama').value = d.aciklama || '';
    $('#dgToc').value = tocText(d.icindekiler); $('#dgLink').value = d.link || ''; $('#dgTarih').value = toInputD(d.tarih); $('#dgYayinda').checked = !!d.yayinda;
    setKapak(d.kapak); pdfInfo();
    $('#dgFormTitle').textContent = `Sayı ${d.sayi} düzenleniyor`; $('#dgDel').hidden = false;
    $('#dgView').hidden = !d.yayinda; $('#dgView').href = 'dergi#' + encodeURIComponent(d.id); $('#dgProg').textContent = '';
    renderList();
  }
  function renderList() {
    $('#dgList').innerHTML = list.length ? list.map(d => `<tr data-id="${esc(d.id)}" tabindex="0" class="${edit === d.id ? 'on' : ''}">
      <td>${safeImg(d.kapak) ? `<img class="mini" src="${safeImg(d.kapak)}" alt="" style="aspect-ratio:3/4;object-fit:cover">` : '<span class="mini"></span>'}</td>
      <td><b>Sayı ${esc(d.sayi)} · ${esc(d.baslik)}</b><small>${d.pdfParca ? 'PDF ' + mb(d.pdfBoyut || 0) : d.link ? 'Bağlantı' : 'Dosya yok'}${d.donem ? ' · ' + esc(d.donem) : ''}</small></td>
      <td>${esc(fmtD(d.tarih))}</td><td>${d.yayinda ? 'Yayında' : 'Taslak'}</td></tr>`).join('')
      : '<tr><td colspan="4" class="empty">Henüz sayı yok.</td></tr>';
  }
  $('#dgList').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr && !busy) { fill(list.find(d => d.id === tr.dataset.id)); form.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  $('#dgNew').addEventListener('click', () => !busy && fresh());
  $('#dgKapak').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { setKapak(await shrinkImage(f, { max: 900, limit: 330000 })); } catch (err) { toast(err.message); } });
  $('#dgKapakDel').addEventListener('click', () => setKapak(''));
  $('#dgPdf').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > MAX_PDF) return toast(`PDF çok büyük (${mb(f.size)}). En fazla 25 MB olabilir; PDF'i sıkıştır ya da Drive bağlantısı kullan.`);
    const head = new Uint8Array(await f.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...head) !== '%PDF-') return toast('Bu dosya bir PDF değil.');
    pdfFile = f; pdfRemove = false; pdfInfo();
  });
  $('#dgPdfDel').addEventListener('click', () => { if (pdfFile) pdfFile = null; else pdfRemove = true; pdfInfo(); });

  async function delParts(id, from, to) { for (let i = from; i < to; i++) await S.deleteDoc(S.doc(F.db, 'dergiler', id, 'parcalar', pad(i))); }

  form.addEventListener('submit', async e => {
    e.preventDefault(); if (busy) return;
    const sayi = parseInt($('#dgSayi').value, 10), baslik = $('#dgBaslik').value.trim(), link = $('#dgLink').value.trim();
    if (!(sayi >= 0 && sayi <= 9999)) return toast('Sayı numarasını yaz.');
    if (baslik.length < 2) return toast('Başlık yaz.');
    if (link && !/^https:\/\/[^\s"<>]+$/.test(link)) return toast('Bağlantı https:// ile başlamalı.');
    if (list.some(d => d.sayi === sayi && d.id !== edit)) return toast(`Sayı ${sayi} zaten var.`);
    const prog = $('#dgProg'), btn = $('#dgSave'); busy = true; btn.disabled = true;
    const ref = edit ? S.doc(F.db, 'dergiler', edit) : S.doc(S.collection(F.db, 'dergiler'));
    const id = ref.id, old = edit ? list.find(d => d.id === edit) : null;
    try {
      let pdfParca = pdfRemove ? 0 : pdfOld.n, pdfBoyut = pdfRemove ? 0 : pdfOld.size;
      if (pdfFile) {
        const n = Math.ceil(pdfFile.size / CHUNK);
        for (let i = 0; i < n; i++) {
          prog.textContent = `PDF yükleniyor… %${Math.round(i / n * 100)} (${i}/${n} parça)`;
          await S.setDoc(S.doc(F.db, 'dergiler', id, 'parcalar', pad(i)), { v: await b64(pdfFile.slice(i * CHUNK, (i + 1) * CHUNK)) });
        }
        if (pdfOld.n > n) await delParts(id, n, pdfOld.n);
        pdfParca = n; pdfBoyut = pdfFile.size;
      } else if (pdfRemove && pdfOld.n) { prog.textContent = 'Eski PDF siliniyor…'; await delParts(id, 0, pdfOld.n); }
      prog.textContent = 'Kaydediliyor…';
      const tv = $('#dgTarih').value;
      await S.setDoc(ref, {
        sayi, baslik, donem: $('#dgDonem').value.trim(), aciklama: $('#dgAciklama').value.trim(), icindekiler: parseToc($('#dgToc').value),
        kapak: safeImg(kapak), link, pdfParca, pdfBoyut, yayinda: $('#dgYayinda').checked,
        tarih: S.Timestamp.fromDate(tv ? new Date(tv + 'T12:00:00') : new Date()),
        ekleyen: (old && old.ekleyen) || me(), olusturuldu: (old && old.olusturuldu) || S.serverTimestamp(), guncellendi: S.serverTimestamp()
      });
      toast(`Sayı ${sayi} kaydedildi`); prog.textContent = '';
      pdfFile = null; pdfRemove = false; pdfOld = { n: pdfParca, size: pdfBoyut }; edit = id; pdfInfo();
      $('#dgFormTitle').textContent = `Sayı ${sayi} düzenleniyor`; $('#dgDel').hidden = false;
      $('#dgView').hidden = !$('#dgYayinda').checked; $('#dgView').href = 'dergi#' + encodeURIComponent(id);
    } catch (err) { prog.textContent = ''; toast(authError(err)); }
    busy = false; btn.disabled = false;
  });

  armDelete($('#dgDel'), async () => {
    if (!edit || busy) return; const d = list.find(x => x.id === edit); busy = true;
    try { await delParts(edit, 0, (d && d.pdfParca) || 0); await S.deleteDoc(S.doc(F.db, 'dergiler', edit)); toast('Sayı silindi'); busy = false; fresh(); }
    catch (err) { busy = false; toast(authError(err)); }
  });

  S.onSnapshot(S.collection(F.db, 'dergiler'), snap => {
    list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.sayi - a.sayi);
    renderList();
    if (!edit && !busy && !$('#dgBaslik').value) { const max = list.reduce((m, d) => Math.max(m, d.sayi || 0), 0); $('#dgSayi').value = list.length ? max + 1 : 1; }
  }, err => { $('#dgList').innerHTML = `<tr><td colspan="4" class="empty">${esc(authError(err))} — Firestore kurallarını güncellediğinden emin ol.</td></tr>`; });
  fresh();
}

/* =============== İSTATİSTİK =============== */
const DUR = { yeni: 'Yeni', inceleniyor: 'İnceleniyor', kabul: 'Kabul', red: 'Red' };
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
function bars(rows, total) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  return rows.length ? rows.map(([k, n]) => `<div class="ist-row"><span title="${esc(k)}">${esc(k)}</span><div class="bar"><i style="width:${n / max * 100}%"></i></div><em>${n}${total ? ` · %${pct(n, total)}` : ''}</em></div>`).join('') : '<p class="hint">Veri yok.</p>';
}
const kpi = (n, label, cls = '') => `<div class="ist-kpi ${cls}"><b>${n}</b><span>${label}</span></div>`;

export function initIst(F, toast, authError) {
  const S = F.F; let started = false, data = null, loading = false;
  const size = async (...path) => { try { return (await S.getDocs(S.collection(F.db, ...path))).size; } catch (e) { return null; } };

  async function load() {
    if (loading) return; loading = true; $('#istYenile').disabled = true;
    $('#istBody').innerHTML = '<p class="hint">Veriler okunuyor…</p>';
    try {
      const [bq, pq, tq, sq] = await Promise.all([
        S.getDocs(S.collection(F.db, 'basvurular')), S.getDocs(S.collection(F.db, 'profiller')),
        S.getDocs(S.collection(F.db, 'temsilcilikler')), S.getDocs(S.collection(F.db, 'secimler'))]);
      const [haber, blog, dergi, yorum, gorus] = await Promise.all(['haberler', 'makaleler', 'dergiler', 'yorumlar', 'gorusler'].map(c => size(c)));
      const bas = bq.docs.map(d => d.data()), kabul = bas.filter(b => b.durum === 'kabul').length;
      const secimler = [];
      for (const d of sq.docs) {
        const s = d.data(); if (s.durum === 'taslak') continue;
        const [kat, liste] = await Promise.all([size('secimler', d.id, 'katilim'), s.secmen === 'liste' ? size('secimler', d.id, 'secmenler') : Promise.resolve(null)]);
        const secmen = s.secmen === 'liste' ? liste : s.secmen === 'uye' ? kabul : pq.size;
        secimler.push({ baslik: s.baslik, durum: s.durum, secmen, kat: kat || 0, tip: s.secmen, t: s.olusturuldu?.toMillis?.() || 0 });
      }
      secimler.sort((a, b) => b.t - a.t);
      const etk = [];
      try {
        const eq = await S.getDocs(S.collection(F.db, 'etkinlikler'));
        for (const d of eq.docs) {
          const e = d.data(); let regs = [];
          try { regs = (await S.getDocs(S.collection(F.db, 'etkinlikler', d.id, 'kayitlar'))).docs.map(x => x.data()); } catch (x) {}
          const k = regs.filter(r => r.durum === 'kayitli').length;
          etk.push({ baslik: e.baslik, tur: e.tur, t: e.baslangic?.toMillis?.() || 0, kont: e.kontenjan || 0, k, y: regs.filter(r => r.durum === 'yedek').length, g: regs.filter(r => r.katildi).length, c: regs.filter(r => r.sertifikaKod).length });
        }
        etk.sort((a, b) => b.t - a.t);
      } catch (x) {}
      data = { etk, bas, profil: pq.size, tem: tq.docs.map(d => d.data()), secimler, haber, blog, dergi, yorum, gorus, at: new Date() };
      draw();
    } catch (err) { $('#istBody').innerHTML = `<p class="hint">${esc(authError(err))}</p>`; }
    loading = false; $('#istYenile').disabled = false;
  }

  function draw() {
    if (!data) return;
    const only = $('#istKapsam').value === 'kabul';
    const all = data.bas, rows = only ? all.filter(b => b.durum === 'kabul') : all;
    const c = k => all.filter(b => b.durum === k).length;
    const now = new Date(), ay = all.filter(b => { const d = b.olusturuldu?.toDate?.(); return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); }).length;
    // il
    const ilMap = new Map();
    rows.forEach(b => { const raw = String(b.il || '').split('/')[0].trim(); if (!raw) return; const k = trLower(raw); const e = ilMap.get(k) || [raw.charAt(0).toLocaleUpperCase('tr') + raw.slice(1), 0]; e[1]++; ilMap.set(k, e); });
    const iller = [...ilMap.values()].sort((a, b) => b[1] - a[1]);
    // yaş
    const YAS = [['14 ve altı', 0, 14], ['15–17', 15, 17], ['18–22', 18, 22], ['23–29', 23, 29], ['30 ve üstü', 30, 200]];
    const yas = YAS.map(([l, a, z]) => [l, rows.filter(b => b.yas >= a && b.yas <= z).length]);
    const yasOrt = rows.length ? (rows.reduce((t, b) => t + (b.yas || 0), 0) / rows.length).toFixed(1) : '—';
    // öğrenim
    const og = new Map(); rows.forEach(b => { const k = String(b.ogrenim || 'Belirtilmemiş').trim(); og.set(k, (og.get(k) || 0) + 1); });
    const ogr = [...og.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    // aylık (son 12 ay, tüm başvurular)
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1); return { y: d.getFullYear(), m: d.getMonth(), n: 0, l: d.toLocaleDateString('tr-TR', { month: 'short' }) }; });
    all.forEach(b => { const d = b.olusturuldu?.toDate?.(); if (!d) return; const x = months.find(o => o.y === d.getFullYear() && o.m === d.getMonth()); if (x) x.n++; });
    const mMax = Math.max(1, ...months.map(o => o.n));
    const ulke = new Set(data.tem.map(t => t.ulke).filter(Boolean)).size;
    const TIP = { herkes: 'Tüm profiller', uye: 'Kabul edilen üyeler', liste: 'Seçmen listesi' };

    $('#istBody').innerHTML = `
      <div class="ist-kpis">
        ${kpi(all.length, 'Toplam başvuru')}${kpi(c('kabul'), 'Kabul edilen üye', 'ok')}${kpi(c('yeni') + c('inceleniyor'), 'Bekleyen başvuru', 'warn')}${kpi(c('red'), 'Reddedilen', 'red')}
        ${kpi('%' + pct(c('kabul'), c('kabul') + c('red')), 'Kabul oranı (karar verilenler)')}${kpi(ay, 'Bu ay gelen başvuru')}
        ${kpi(data.profil, 'Sitede profil')}${kpi(data.tem.length, `Temsilcilik${ulke > 1 ? ` · ${ulke} ülke` : ''}`)}
      </div>
      <div class="ist-grid">
        <div class="ist-card wide"><h3>İllere göre ${only ? 'üyeler' : 'başvurular'} · ${iller.length} il</h3>${bars(iller.slice(0, 20), rows.length)}${iller.length > 20 ? `<p class="hint ist-more">+ ${iller.length - 20} il daha (${iller.slice(20).reduce((t, x) => t + x[1], 0)} kişi)</p>` : ''}</div>
        <div class="ist-card"><h3>Başvuru durumu</h3>${bars(Object.entries(DUR).map(([k, l]) => [l, c(k)]), all.length)}</div>
        <div class="ist-card"><h3>Yaş dağılımı · ortalama ${yasOrt}</h3>${bars(yas, rows.length)}</div>
        <div class="ist-card"><h3>Öğrenim durumu</h3>${bars(ogr, rows.length)}</div>
        <div class="ist-card"><h3>Son 12 ayda başvurular</h3><div class="ist-cols">${months.map(o => `<div><b>${o.n || ''}</b><i style="height:${o.n / mMax * 100}%"></i><small>${esc(o.l)}</small></div>`).join('')}</div></div>
        <div class="ist-card wide"><h3>Seçimlere katılım</h3>${data.secimler.length ? `<div class="tbl-wrap"><table class="ist-tbl"><thead><tr><th>Seçim</th><th>Durum</th><th>Seçmen</th><th>Oy kullanan</th><th>Katılım</th></tr></thead><tbody>
          ${data.secimler.map(s => `<tr><td><b>${esc(s.baslik)}</b><br><small class="hint">${TIP[s.tip] || ''}</small></td><td>${s.durum === 'acik' ? 'Oylama açık' : 'Bitti'}</td><td class="n">${s.secmen ?? '—'}</td><td class="n">${s.kat}</td><td class="n">${s.secmen ? '%' + pct(s.kat, s.secmen) : '—'}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="hint">Henüz oylaması başlamış bir seçim yok.</p>'}</div>
        <div class="ist-card wide"><h3>Etkinlikler · ${data.etk.length} etkinlik · ${data.etk.reduce((t, e) => t + e.g, 0)} katılım</h3>${data.etk.length ? `<div class="tbl-wrap"><table class="ist-tbl"><thead><tr><th>Etkinlik</th><th>Tarih</th><th>Kayıt</th><th>Yedek</th><th>Katılan</th><th>Katılım</th><th>Sertifika</th></tr></thead><tbody>
          ${data.etk.map(e => `<tr><td><b>${esc(e.baslik)}</b><br><small class="hint">${{ webinar: 'Webinar', yuzyuze: 'Yüz yüze', hibrit: 'Hibrit' }[e.tur] || ''}</small></td><td>${e.t ? new Date(e.t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td><td class="n">${e.k}${e.kont ? '/' + e.kont : ''}</td><td class="n">${e.y}</td><td class="n">${e.g}</td><td class="n">${e.k ? '%' + pct(e.g, e.k) : '—'}</td><td class="n">${e.c}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="hint">Henüz etkinlik yok.</p>'}</div>
        <div class="ist-card wide"><h3>İçerik ve etkileşim</h3><div class="ist-kpis" style="margin:0">${kpi(data.haber ?? '—', 'Haber')}${kpi(data.blog ?? '—', 'Blog yazısı')}${kpi(data.dergi ?? '—', 'Dergi sayısı')}${kpi(data.yorum ?? '—', 'Yorum')}${kpi(data.gorus ?? '—', 'Görüş / öneri')}</div></div>
      </div>`;
    $('#istTime').textContent = 'Son güncelleme: ' + data.at.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }

  $('#istYenile').addEventListener('click', load);
  $('#istKapsam').addEventListener('change', draw);
  const go = k => { if (k === 'istatistik' && !started) { started = true; load(); } };
  addEventListener('tbs-tab', e => go(e.detail));
  go(window.__tbsTab);
}
