/* TBS — Görüş ve öneri formu (giriş gerektirmez): gorusler koleksiyonuna yazar */
import { fb, ready } from './fb.js?v=202612062220';

const $ = s => document.querySelector(s);
const status = (t, err = true) => { const s = $('#gStatus'); s.textContent = t; s.className = 'form-status' + (t ? ' show' + (err ? ' error' : '') : ''); };
const KEY = 'tbs-gorus-son';

$('#gMesaj').addEventListener('input', e => { $('#gCount').textContent = e.target.value.length; });
$('#gAgain').addEventListener('click', () => { $('#gOk').hidden = true; $('#gForm').hidden = false; $('#gForm').reset(); $('#gCount').textContent = '0'; });

$('#gForm').addEventListener('submit', async e => {
  e.preventDefault(); status('');
  const mesaj = $('#gMesaj').value.trim(), ad = $('#gAd').value.trim(), eposta = $('#gEposta').value.trim();
  const tur = (document.querySelector('input[name=tur]:checked') || {}).value || 'diger';
  if (mesaj.length < 10) { status('Mesajın en az 10 karakter olmalı.'); return $('#gMesaj').focus(); }
  if (eposta && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(eposta)) { status('E-posta adresi geçersiz görünüyor (boş da bırakabilirsin).'); return $('#gEposta').focus(); }
  const done = () => { $('#gForm').hidden = true; $('#gOk').hidden = false; $('#gOk').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  if ($('#gWeb').value) return done(); // bot tuzağı
  try { const last = +localStorage.getItem(KEY) || 0; if (Date.now() - last < 60000) return status('Az önce bir görüş gönderdin. Bir dakika sonra tekrar deneyebilirsin.'); } catch (err) {}
  if (!ready()) return status('Form şu an çalışmıyor. Görüşünü turkbisder@gmail.com adresine yazabilirsin.');
  const Fx = await fb(), u = Fx.auth.currentUser;
  if (!u || (!u.emailVerified && u.providerData.some(p => p.providerId === 'password'))) {
    $('#gStatus').innerHTML = 'Görüş göndermek için <a href="hesap?geri=gorus" style="text-decoration:underline;font-weight:700">giriş yapman</a> gerekiyor (spam koruması). Görüşüne adın yazılmaz; ad alanını boş bırakırsan anonim kalır.';
    $('#gStatus').className = 'form-status show error'; return;
  }
  const btn = $('#gBtn'); btn.classList.add('loading'); btn.disabled = true;
  try {
    const F = await fb(), S = F.F;
    const b = S.writeBatch(F.db);
    b.set(S.doc(S.collection(F.db, 'gorusler')), {
      tur, mesaj: mesaj.slice(0, 3000), ad: ad.slice(0, 80), eposta: eposta.slice(0, 120),
      sayfa: (document.referrer || '').slice(0, 200), durum: 'yeni',
      olusturuldu: S.serverTimestamp(),
      silinecek: S.Timestamp.fromMillis(Date.now() + 365 * 864e5)
    });
    b.set(S.doc(F.db, 'gorusSayac', F.auth.currentUser.uid), { son: S.serverTimestamp() }); // kimin gönderdiği görüşe yazılmaz
    await b.commit();
    try { localStorage.setItem(KEY, String(Date.now())); } catch (err) {}
    done();
  } catch (err) {
    status(err && err.code === 'permission-denied' ? 'Gönderilemedi. Bir dakikada en fazla bir görüş gönderilebilir; biraz bekleyip tekrar dene.' : 'Gönderilemedi. İnternet bağlantını kontrol edip tekrar dene ya da turkbisder@gmail.com adresine yaz.');
  }
  btn.classList.remove('loading'); btn.disabled = false;
});
