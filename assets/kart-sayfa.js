/* TBS — /kart: (1) ?k=KOD → kart doğrulama (giriş gerekmez, QR bu sayfayı açar)  (2) aksi halde giriş yapan üyenin kendi kartı */
import { fb, authError } from './fb.js';
import { startAuth, isVerified } from './auth-ui.js';
import { onYuz, arkaYuz, indir, dosyaAdi, TURLER, noYaz } from './kart.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tarih = ts => ts && ts.toDate ? ts.toDate().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const box = $('#kartBox');
const kod = (new URLSearchParams(location.search).get('k') || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 10);

async function goster(k, kendi) {
  box.innerHTML = '<p class="hint" style="text-align:center">Kart hazırlanıyor…</p>';
  const [on, arka] = await Promise.all([onYuz(k), arkaYuz(k)]);
  const t = TURLER[k.tur] || TURLER.uye;
  box.innerHTML = `
    ${kendi ? '' : `<div class="kd-durum ${k.gecerli ? 'ok' : 'no'}"><b>${k.gecerli ? '✓ Geçerli TBS üye kartı' : '✗ Bu kart iptal edilmiş'}</b><span>${k.gecerli ? 'Kart sahibi anlaşmalı kurumlarda TBS indirimlerinden yararlanabilir. Kimlikteki adla karttaki adı karşılaştırın.' : 'Bu kartla indirim uygulanmamalıdır.'}</span></div>`}
    <div class="kc-stage"><button type="button" class="kc-card" id="kcCard" aria-label="Kartı çevir"><img class="kc-f" src="${on.toDataURL('image/jpeg', .9)}" alt="Kartın ön yüzü: ${esc(k.ad)}, kart no ${noYaz(k.no)}"><img class="kc-b" src="${arka.toDataURL('image/jpeg', .9)}" alt="Kartın arka yüzü"></button></div>
    <p class="kc-hint">Çevirmek için karta dokun</p>
    <dl class="kc-info"><div><dt>Kart sahibi</dt><dd>${esc(String(k.ad).toLocaleUpperCase('tr'))}</dd></div><div><dt>Kart no</dt><dd>${noYaz(k.no)}</dd></div>
      <div><dt>Kart türü</dt><dd>${esc(t.uzun)}</dd></div><div><dt>Veriliş</dt><dd>${esc(tarih(k.verildi)) || '—'}</dd></div>
      ${kendi ? `<div><dt>Durum</dt><dd>${k.gecerli ? '<span class="ok">Geçerli</span>' : '<span class="no">İptal edildi</span>'}</dd></div>` : ''}</dl>
    ${kendi ? `<div class="kc-btns"><button type="button" class="btn-slant" id="kcOn">Ön yüzü indir</button><button type="button" class="btn-line" id="kcArka">Arka yüzü indir</button><a class="link" href="kart?k=${esc(k.kod)}" target="_blank">Doğrulama sayfası ↗</a></div>
      <p class="hint">Kartını telefonunda sakla ya da yazdır. Anlaşmalı kurumlar arka yüzdeki karekodu okutarak kartının geçerli olduğunu görür.</p>` : ''}`;
  $('#kcCard').addEventListener('click', () => $('#kcCard').classList.toggle('flip'));
  if (kendi) { $('#kcOn').onclick = () => indir(on, dosyaAdi(k, 'on')); $('#kcArka').onclick = () => indir(arka, dosyaAdi(k, 'arka')); }
}

if (kod) {
  // doğrulama modu
  document.querySelectorAll('.kart-auth').forEach(el => { el.hidden = true; el.style.display = 'none'; });
  $('#kartHero h1').innerHTML = 'Kart doğrulama<span class="dot">.</span>';
  $('#kartHero p').textContent = 'Bu sayfa, TBS üye kartının arka yüzündeki karekod okutulunca açılır ve kartın geçerli olup olmadığını gösterir.';
  (async () => {
    try {
      const F = await fb(); const d = await F.F.getDoc(F.F.doc(F.db, 'kartlar', kod));
      if (!d.exists()) { box.innerHTML = `<div class="kd-durum no"><b>✗ Kart bulunamadı</b><span>${esc(kod)} koduyla kayıtlı bir TBS üye kartı yok. Karekodu yeniden okutun ya da kart sahibinden kartını sitede göstermesini isteyin.</span></div>`; return; }
      await goster(d.data(), false);
    } catch (e) { box.innerHTML = `<div class="kd-durum no"><b>Doğrulanamadı</b><span>${esc(authError(e))}</span></div>`; }
  })();
} else {
  // üyenin kendi kartı
  startAuth(async (u, F) => {
    if (!u || !isVerified(u)) { box.innerHTML = ''; return; }
    box.innerHTML = '<p class="hint" style="text-align:center">Kartın aranıyor…</p>';
    try {
      const S = F.F, snap = await S.getDocs(S.query(S.collection(F.db, 'kartlar'), S.where('uid', '==', u.uid)));
      const list = snap.docs.map(d => d.data()).sort((a, b) => (b.gecerli - a.gecerli) || ((b.verildi?.toMillis?.() || 0) - (a.verildi?.toMillis?.() || 0)));
      if (!list.length) { box.innerHTML = `<div class="kd-durum"><b>Henüz kartın yok</b><span>Üye kartları, üyeliği kabul edilen kişilere yönetim tarafından verilir. Başvurun kabul edildiyse kartın kısa süre içinde burada görünecek. <a href="basvuru">Üyelik başvurusu →</a></span></div>`; return; }
      await goster(list[0], true);
    } catch (e) { box.innerHTML = `<div class="kd-durum no"><b>Kart yüklenemedi</b><span>${esc(authError(e))}</span></div>`; }
  });
}
