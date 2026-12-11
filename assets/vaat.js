/* TBS — Aday tanıtımı ve vaatleri
   secimler/{id}/vaatler/{uid} → { uid, tanitim, vaatler:[{baslik, aciklama}], calismaLink, calismaPdf, guncellendi }
   Okuma: seçim yayındayken herkes · Yazma: yalnızca adayın kendisi (seçim bitene kadar) ve yöneticiler */
import { authError } from './fb.js?v=202612111411';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const okPdf = s => typeof s === 'string' && /^data:application\/pdf;base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : '';
const okLink = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };
const MAX_V = 10, MAX_PDF = 650 * 1024;

function modal(html) {
  const d = document.createElement('div');
  d.className = 'vt-dlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
  d.innerHTML = `<div class="vt-box"><button type="button" class="vt-x" aria-label="Kapat">×</button>${html}</div>`;
  const close = () => { d.remove(); document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  const onKey = e => { if (e.key === 'Escape') close(); };
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('.vt-x')) close(); });
  document.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden';
  document.body.appendChild(d); d.querySelector('.vt-x').focus();
  return d;
}

/* ---------- seçmen: adayın tanıtım ve vaatlerini oku ---------- */
export async function showVaat(F, secimId, aday) {
  const img = safeImg(aday.foto);
  const d = modal(`<div class="vt-head">${img ? `<img src="${img}" alt="">` : `<span>${esc((aday.ad || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toLocaleUpperCase('tr'))}</span>`}
    <div><span class="eyebrow">Aday</span><h3>${esc(aday.ad)}<span class="dot">.</span></h3>${aday.kullaniciAdi ? `<a href="profil?u=${encodeURIComponent(aday.kullaniciAdi)}" target="_blank">@${esc(aday.kullaniciAdi)} profili ↗</a>` : ''}</div></div>
    <div class="vt-body"><p class="vt-empty">Yükleniyor…</p></div>`);
  const body = d.querySelector('.vt-body');
  try {
    const snap = await F.F.getDoc(F.F.doc(F.db, 'secimler', secimId, 'vaatler', aday.uid));
    const v = snap.exists() ? snap.data() : null;
    const list = v && Array.isArray(v.vaatler) ? v.vaatler.filter(x => x && (x.baslik || x.aciklama)) : [];
    const link = v ? okLink(v.calismaLink) : '', pdf = v ? okPdf(v.calismaPdf) : '';
    if (!v || (!v.tanitim && !list.length && !link && !pdf)) { body.innerHTML = `<p class="vt-empty">${aday.aciklama ? esc(aday.aciklama) + '<br><br>' : ''}Aday henüz tanıtım ve vaatlerini eklemedi.</p>`; return; }
    body.innerHTML = `${v.tanitim ? `<h4>Kendini tanıtıyor</h4><p class="vt-tan">${esc(v.tanitim)}</p>` : ''}
      ${list.length ? `<h4>Vaatleri</h4><ol class="vt-list">${list.map(x => `<li><b>${esc(x.baslik)}</b>${x.aciklama ? `<p>${esc(x.aciklama)}</p>` : ''}</li>`).join('')}</ol>` : ''}
      ${link || pdf ? `<h4>Çalışmaları</h4><div class="vt-files">${link ? `<a class="btn-line" href="${esc(link)}" target="_blank" rel="noopener nofollow">Bağlantıyı aç ↗</a>` : ''}${pdf ? `<a class="btn-line" href="${pdf}" download="${esc((aday.ad || 'aday').replace(/[^\wçğıöşüÇĞİÖŞÜ -]/g, ''))}-calisma.pdf">PDF'i indir ↓</a>` : ''}</div>` : ''}`;
  } catch (e) { body.innerHTML = '<p class="vt-empty">Vaatler yüklenemedi.</p>'; }
}

/* ---------- aday: kendi tanıtım ve vaatlerini düzenle ---------- */
export async function mountEditor(F, user, secim, box) {
  const S = F.F, ref = S.doc(F.db, 'secimler', secim.id, 'vaatler', user.uid);
  const me = (secim.adaylar || []).find(a => a.uid === user.uid) || {};
  let v = { tanitim: '', vaatler: [{ baslik: '', aciklama: '' }], calismaLink: '', calismaPdf: '' };
  try { const d = await S.getDoc(ref); if (d.exists()) v = { ...v, ...d.data() }; } catch (e) {}
  if (!Array.isArray(v.vaatler) || !v.vaatler.length) v.vaatler = [{ baslik: '', aciklama: '' }];
  const kapali = secim.durum === 'kapali';
  box.innerHTML = `<div class="ap-head"><div><span class="eyebrow">Adaylık panelin</span><h3>${esc(secim.baslik)}</h3><p class="hint">${esc(me.ad || '')} olarak adaysın. ${kapali ? 'Oylama bittiği için vaatlerin artık düzenlenemez.' : 'Yazdıkların seçim sayfasında adının altındaki “Tanıtım ve vaatler” bölümünde görünür.' + (secim.durum === 'taslak' ? ' Seçim henüz yayında değil; oylama başlayınca seçmenler görecek.' : '')}</p></div></div>
    <form class="ap-form" novalidate>
     <div class="field"><label>Kendini tanıt</label><textarea class="ap-tan" maxlength="2000" rows="5" placeholder="Kimsin, neler yaptın, neden aday oldun?" ${kapali ? 'readonly' : ''}>${esc(v.tanitim)}</textarea></div>
     <div class="field"><label>Vaatlerin <span class="opt">(en fazla ${MAX_V})</span></label><div class="ap-vl"></div>${kapali ? '' : '<button type="button" class="link ap-add">+ Vaat ekle</button>'}</div>
     <div class="field"><label>Çalışma bağlantısı <span class="opt">(Google Drive, sunum vb. — isteğe bağlı)</span></label><input class="ap-link" type="url" maxlength="300" placeholder="https://drive.google.com/…" value="${esc(v.calismaLink)}" ${kapali ? 'readonly' : ''}></div>
     <div class="field"><label>Çalışma PDF'i <span class="opt">(en fazla 650 KB — isteğe bağlı)</span></label><div class="ap-pdf"></div></div>
     <p class="auth-msg ap-msg" role="alert"></p>
     ${kapali ? '' : '<button type="submit" class="btn-slant" style="margin-left:12px">Kaydet</button>'}
    </form>`;
  const vl = box.querySelector('.ap-vl'), pdfBox = box.querySelector('.ap-pdf'), m = box.querySelector('.ap-msg');
  const say = (t, ok) => { m.textContent = t || ''; m.className = 'auth-msg ap-msg' + (t ? (ok ? ' ok' : ' bad') : ''); };
  const drawV = () => {
    vl.innerHTML = v.vaatler.map((x, i) => `<div class="ap-v" data-i="${i}"><span class="ap-n">${i + 1}</span><div><input class="ap-vb" maxlength="120" placeholder="Vaat başlığı" value="${esc(x.baslik)}" ${kapali ? 'readonly' : ''}><textarea class="ap-va" maxlength="600" rows="2" placeholder="Açıklama (nasıl yapacaksın?)" ${kapali ? 'readonly' : ''}>${esc(x.aciklama)}</textarea></div>${kapali ? '' : '<button type="button" class="x" aria-label="Vaadi sil">×</button>'}</div>`).join('');
    const add = box.querySelector('.ap-add'); if (add) add.hidden = v.vaatler.length >= MAX_V;
  };
  const drawPdf = () => {
    const p = okPdf(v.calismaPdf);
    pdfBox.innerHTML = `${p ? `<span class="ap-has">PDF yüklü ✓</span> <a class="link" href="${p}" download="calisma.pdf">İndir</a>` : '<span class="hint" style="margin:0">PDF yok.</span>'}
      ${kapali ? '' : `<label class="up-btn" style="margin-left:10px">PDF seç<input type="file" accept="application/pdf" hidden></label>${p ? ' <button type="button" class="link ap-pdel">Kaldır</button>' : ''}`}`;
  };
  drawV(); drawPdf();
  if (kapali) return;
  vl.addEventListener('input', e => { const r = e.target.closest('.ap-v'); if (!r) return; const x = v.vaatler[+r.dataset.i]; if (e.target.classList.contains('ap-vb')) x.baslik = e.target.value; else x.aciklama = e.target.value; });
  vl.addEventListener('click', e => { const b = e.target.closest('.x'); if (!b) return; v.vaatler.splice(+b.closest('.ap-v').dataset.i, 1); if (!v.vaatler.length) v.vaatler.push({ baslik: '', aciklama: '' }); drawV(); });
  box.querySelector('.ap-add').addEventListener('click', () => { if (v.vaatler.length < MAX_V) { v.vaatler.push({ baslik: '', aciklama: '' }); drawV(); vl.querySelector('.ap-v:last-child .ap-vb').focus(); } });
  pdfBox.addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    if (f.type !== 'application/pdf') return say('Yalnızca PDF dosyası yüklenebilir.');
    if (f.size > MAX_PDF) return say('PDF en fazla 650 KB olabilir. Daha büyükse Google Drive bağlantısı ekle.');
    const r = new FileReader(); r.onload = () => { v.calismaPdf = String(r.result); drawPdf(); say('PDF eklendi, kaydetmeyi unutma.', true); }; r.readAsDataURL(f);
  });
  pdfBox.addEventListener('click', e => { if (e.target.closest('.ap-pdel')) { v.calismaPdf = ''; drawPdf(); } });
  box.querySelector('.ap-form').addEventListener('submit', async e => {
    e.preventDefault(); say('');
    const tanitim = box.querySelector('.ap-tan').value.trim();
    const vaatler = v.vaatler.map(x => ({ baslik: (x.baslik || '').trim().slice(0, 120), aciklama: (x.aciklama || '').trim().slice(0, 600) })).filter(x => x.baslik || x.aciklama);
    if (vaatler.some(x => !x.baslik)) return say('Her vaadin bir başlığı olmalı.');
    const rawLink = box.querySelector('.ap-link').value.trim();
    const calismaLink = rawLink ? okLink(/^https?:\/\//i.test(rawLink) ? rawLink.replace(/^http:/i, 'https:') : 'https://' + rawLink) : '';
    if (rawLink && !calismaLink) return say('Bağlantı geçersiz.');
    const btn = box.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      await S.setDoc(ref, { uid: user.uid, tanitim, vaatler, calismaLink: calismaLink.slice(0, 300), calismaPdf: okPdf(v.calismaPdf), guncellendi: S.serverTimestamp() });
      say('Kaydedildi. Seçmenler artık güncel hâlini görüyor.', true);
    } catch (err) { say(err.code === 'permission-denied' ? 'Kaydedilemedi: bu seçimde aday olarak görünmüyorsun ya da oylama bitti.' : authError(err)); }
    btn.disabled = false;
  });
}
