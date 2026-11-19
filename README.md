# Türk Bilim Sevdalıları (TBS) — Web Sitesi

Gönüllü bilim, düşünce ve gençlik topluluğu TBS'nin statik web sitesi. Build adımı yok. türkbis.online (`https://xn--trkbis-3ya.online`) adresinde yayınlanır; tüm bağlantılar göreli olduğundan Firebase Hosting / özel domain kökünde de çalışır.

## Yayınlama (Firebase)
```bash
npm install -g firebase-tools
firebase login
firebase deploy            # site + Firestore kuralları
firebase deploy --only firestore:rules   # yalnızca kurallar
```
`firebase init` çalıştırmana gerek yok; `firebase.json`, `.firebaserc`, `firestore.rules` hazır.

## Dosyalar
| Dosya | Açıklama |
|---|---|
| `index.html` | Ana sayfa (hero, hakkımızda, amaçlar, çalışma alanları, faaliyetler, partnerler, katıl, iletişim) |
| `basvuru.html` | 7 adımlı üyelik başvuru formu — yanıtları doğrudan TBS'nin Google Form'una gönderir |
| `yonetim.html` | Yönetici paneli: başvurular (liste, harita, durum/not, CSV, silme), temsilcilikler (il/ülke boyama + yetkili bilgileri), Bizden Haberler editörü (`/yonetim`, arama motorlarına kapalı) |
| `haberler.html` | Bizden Haberler — tüm haberler, `/haberler#<id>` ile tek haber açılır |
| `assets/geo/` | Türkiye il sınırları + dünya ülkeleri (harita) |
| `firestore.rules` | Firestore güvenlik kuralları |
| `kvkk.html` | TBS KVKK Aydınlatma ve Faaliyet Bilgilendirme Metni (resmi metin, sürüm 1.0) |
| `404.html` | Özel 404 sayfası (Vercel otomatik kullanır) |
| `tesekkurler.html` | Form gönderimi sonrası teşekkür sayfası |
| `gizlilik.html` | Gizlilik ve Çerez Politikası |
| `kullanim-kosullari.html` | Kullanım Koşulları |
| `assets/style.css`, `assets/main.js` | Ortak stil ve script |
| `robots.txt`, `sitemap.xml` | SEO |
| `og-image.png` | Open Graph paylaşım görseli (1200×630) |
| `favicon.ico/.svg`, `apple-touch-icon.png`, `icon-*.png`, `site.webmanifest` | Favicon seti / PWA |
| `vercel.json` | Temiz URL'ler + HTTPS (HSTS) ve güvenlik başlıkları |

## Kurulumdan sonra yapılacaklar
1. **Domain:** Site adresi şu an `https://xn--trkbis-3ya.online` olarak yazılı (canonical, og:url, sitemap, robots). Özel domain bağlanınca:
   `grep -rl "https://xn--trkbis-3ya.online" . | xargs sed -i "s#https://xn--trkbis-3ya.online#https://YENI-DOMAIN#g"`
2. **Firebase kurulumu:**
   - `assets/firebase-config.js` → proje ayarları girildi (`turkbis-6e962`).
   - Firestore → **Kurallar**: `firebase deploy --only firestore:rules` ya da `firestore.rules` içeriğini konsola yapıştır.
   - Firestore → **TTL**: koleksiyon grubu `basvurular`, alan `silinecek` olan bir TTL politikası oluştur (KVKK: 1 yıl sonra otomatik silme).
   - Authentication → **Settings → Authorized domains**: sitenin alan adını ekle (ör. `tbs.vercel.app` ve gerçek domain).
   - Ana yetkililer `firestore.rules` ve `assets/fb.js` içindeki listede: `bo360636@gmail.com`, `fizkall34en@gmail.com`, `emirkalkan2089@gmail.com`. Yeni yönetici: listeye ekle ya da Firestore'da `yoneticiler/{e-posta}` belgesi oluştur.
   - Başvurular varsayılan olarak Google Form'a da yedeklenir (`TBS_GFORM_MIRROR`). Google Form'da soru/seçenek değişirse `entry.*` kimlikleri güncellenmelidir.
3. **Analytics:** Google Analytics (Firebase `measurementId`) yalnızca ziyaretçi çerez bildirimini kabul ederse yüklenir.

Dijital çözüm ortağı: [BumperMedia](https://bumperapi.online)
