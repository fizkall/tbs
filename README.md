# Türk Bilim Sevdalıları (TBS) — Web Sitesi

Gönüllü bilim, düşünce ve gençlik topluluğu TBS'nin statik web sitesi. Build adımı yok; Vercel'e doğrudan bağlanır.

## Dosyalar
| Dosya | Açıklama |
|---|---|
| `index.html` | Ana sayfa (hero, hakkımızda, amaçlar, çalışma alanları, faaliyetler, partnerler, katıl, iletişim) |
| `basvuru.html` | 7 adımlı üyelik başvuru formu — yanıtları doğrudan TBS'nin Google Form'una gönderir |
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
1. **Domain:** Site adresi şu an `https://tbs.vercel.app` olarak yazılı (canonical, og:url, sitemap, robots). Gerçek domain belli olunca:
   `grep -rl "https://tbs.vercel.app" . | xargs sed -i "s#https://tbs.vercel.app#https://YENI-DOMAIN#g"`
2. **Başvuru formu:** `/basvuru` sayfası yanıtları Google Form'un `formResponse` adresine gönderir; yanıtlar mevcut Google Form / Sheets'e düşer. Google Form'da soru eklenir, silinir ya da seçenek metni değişirse sitedeki `entry.*` kimlikleri ve seçenekler de güncellenmelidir (seçenek metinleri birebir aynı olmalı).
3. **Analytics:** Vercel panelinde proje → *Analytics* → *Enable*. Script, ziyaretçi çerez bildirimini kabul ettiğinde yüklenir.

Dijital çözüm ortağı: [BumperMedia](https://bumperapi.online)
