# Türk Bilim Sevdalıları (TBS) — Web Sitesi

Gönüllü bilim, düşünce ve gençlik topluluğu TBS'nin statik web sitesi. Build adımı yok; Vercel'e doğrudan bağlanır.

## Dosyalar
| Dosya | Açıklama |
|---|---|
| `index.html` | Ana sayfa (hero, hakkımızda, değerler, faaliyetler, çalışma alanları, partnerler, ön başvuru formu, iletişim) |
| `404.html` | Özel 404 sayfası (Vercel otomatik kullanır) |
| `tesekkurler.html` | Form gönderimi sonrası teşekkür sayfası |
| `gizlilik.html` | Gizlilik Politikası + KVKK Aydınlatma Metni + Çerez Politikası |
| `kullanim-kosullari.html` | Kullanım Koşulları |
| `assets/style.css`, `assets/main.js` | Ortak stil ve script |
| `robots.txt`, `sitemap.xml` | SEO |
| `og-image.png` | Open Graph paylaşım görseli (1200×630) |
| `favicon.ico/.svg`, `apple-touch-icon.png`, `icon-*.png`, `site.webmanifest` | Favicon seti / PWA |
| `vercel.json` | Temiz URL'ler + HTTPS (HSTS) ve güvenlik başlıkları |

## Kurulumdan sonra yapılacaklar
1. **Domain:** Site adresi şu an `https://tbs.vercel.app` olarak yazılı (canonical, og:url, sitemap, robots). Gerçek domain belli olunca:
   `grep -rl "https://tbs.vercel.app" . | xargs sed -i "s#https://tbs.vercel.app#https://YENI-DOMAIN#g"`
2. **Form (FormSubmit):** Ön başvuru formu `turkbisder@gmail.com` adresine gider. İlk gönderimde FormSubmit bu adrese bir **aktivasyon e-postası** yollar; onaylanana kadar başvurular iletilmez.
3. **Analytics:** Vercel panelinde proje → *Analytics* → *Enable*. Script, ziyaretçi çerez bildirimini kabul ettiğinde yüklenir.

Dijital çözüm ortağı: [BumperMedia](https://bumperapi.online)
