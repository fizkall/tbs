/* TBS — bakım modu: Firestore ayarlar/site.bakim açıksa ziyaretçilere bakım ekranı gösterir (yöneticiler siteyi görmeye devam eder) */
import { fb, ready, checkAdmin } from './fb.js?v=202612062207';

const KEY = 'tbs-bakim';
const root = document.documentElement;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const setCache = v => { try { v ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch (e) {} };
let state = { bakim: false }, admin = false;

function render() {
  let ov = document.getElementById('bakimOv'), bar = document.getElementById('bakimBar');
  const on = !!state.bakim;
  root.classList.toggle('bakim', on && !admin);
  if (on && !admin) {
    if (!ov) { ov = document.createElement('div'); ov.id = 'bakimOv'; ov.setAttribute('role', 'alertdialog'); ov.setAttribute('aria-labelledby', 'bkT'); document.body.appendChild(ov); }
    const donus = state.donus ? `<p class="bk-donus">Tahmini dönüş: <b>${esc(state.donus)}</b></p>` : '';
    ov.innerHTML = `<div class="bk-in">
      <img src="assets/img/turkbis-logo.png" alt="TÜRK BİS logosu" width="120" height="120">
      <span class="eyebrow">Türk Bilim Sevdalıları</span>
      <h1 id="bkT">Bakımdayız<span class="dot">.</span></h1>
      <p>${esc(state.mesaj || 'Sitemizi sizin için güncelliyoruz. Kısa süre içinde yeniden yayındayız.')}</p>${donus}
      <div class="bk-links"><a href="https://instagram.com/turkbis1919" target="_blank" rel="noopener">Instagram @turkbis1919</a><a href="mailto:turkbisder@gmail.com">turkbisder@gmail.com</a></div>
      <a class="bk-admin" href="yonetim">Yönetici girişi</a>
    </div>`;
    document.body.style.overflow = 'hidden';
  } else {
    if (ov) ov.remove();
    document.body.style.overflow = '';
  }
  if (on && admin) {
    if (!bar) { bar = document.createElement('div'); bar.id = 'bakimBar'; document.body.appendChild(bar); }
    bar.innerHTML = 'Site <b>bakım modunda</b> — ziyaretçiler bakım ekranını görüyor. <a href="yonetim">Panelden yayına al →</a>';
  } else if (bar) bar.remove();
}

(async () => {
  if (!ready()) { root.classList.remove('bakim'); return; }
  let F;
  try { F = await fb(); } catch (e) { root.classList.remove('bakim'); return; }
  F.A.onAuthStateChanged(F.auth, async u => { admin = u ? await checkAdmin(F, u) : false; render(); });
  F.F.onSnapshot(F.F.doc(F.db, 'ayarlar', 'site'), snap => {
    state = snap.exists() ? snap.data() : { bakim: false };
    setCache(!!state.bakim); render();
  }, () => { root.classList.remove('bakim'); });
})();
