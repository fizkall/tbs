/* Türk Bilim Sevdalıları — ortak script */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  /* ---------- Yükleniyor ekranı ---------- */
  const loader = $('#loader');
  const hideLoader = () => loader && loader.classList.add('done');
  window.addEventListener('load', () => setTimeout(hideLoader, 250));
  setTimeout(hideLoader, 3500); // güvenlik: hiçbir koşulda takılı kalmasın

  /* ---------- Tam ekran menü ---------- */
  const ov = $('#overlay');
  const openBtn = $('#menuBtn');
  const setMenu = open => {
    if (!ov) return;
    ov.classList.toggle('open', open);
    ov.setAttribute('aria-hidden', String(!open));
    openBtn && openBtn.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) setTimeout(() => $('nav a', ov)?.focus(), 300);
  };
  openBtn && openBtn.addEventListener('click', () => setMenu(true));
  $('#menuClose')?.addEventListener('click', () => setMenu(false));
  ov && $$('a', ov).forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  /* ---------- Bölüm yukarı / aşağı ---------- */
  const secs = $$('[data-sec]');
  const curIndex = () => {
    const y = window.scrollY + 120;
    let i = 0;
    secs.forEach((s, k) => { if (s.offsetTop <= y) i = k; });
    return i;
  };
  $('#secUp')?.addEventListener('click', () => secs[Math.max(0, curIndex() - 1)]?.scrollIntoView({ behavior: 'smooth' }));
  $('#secDown')?.addEventListener('click', () => secs[Math.min(secs.length - 1, curIndex() + 1)]?.scrollIntoView({ behavior: 'smooth' }));

  /* ---------- Aktif menü ---------- */
  const menuLinks = $$('.menu a[href^="#"]');
  if (menuLinks.length) {
    const spy = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) menuLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-45% 0px -50% 0px' });
    menuLinks.forEach(a => { const t = $(a.getAttribute('href')); t && spy.observe(t); });
  }

  /* ---------- Görünür olunca belir ---------- */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: .12 });
    $$('.reveal').forEach(el => io.observe(el));
  } else $$('.reveal').forEach(el => el.classList.add('in'));

  /* ---------- Bildirim ---------- */
  const toast = msg => {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200);
  };

  /* ---------- Kopyala ---------- */
  $$('[data-copy]').forEach(b => b.addEventListener('click', async e => {
    e.preventDefault();
    try { await navigator.clipboard.writeText(b.dataset.copy); toast('Kopyalandı: ' + b.dataset.copy); }
    catch (err) { toast(b.dataset.copy); }
  }));

  /* ---------- Mobilde sabit CTA ---------- */
  const mcta = $('.m-cta');
  if (mcta) {
    document.body.classList.add('has-mcta');
    const hero = $('.hero');
    const join = $('#katil');
    let heroOut = false, joinIn = false;
    const upd = () => {
      const on = heroOut && !joinIn;
      mcta.classList.toggle('show', on);
      document.body.classList.toggle('mcta-on', on);
    };
    hero && new IntersectionObserver(([e]) => { heroOut = !e.isIntersecting; upd(); }, { threshold: .15 }).observe(hero);
    join && new IntersectionObserver(([e]) => { joinIn = e.isIntersecting; upd(); }, { threshold: .1 }).observe(join);
  }

  /* ---------- Çerez bildirimi + Analytics ---------- */
  const CK = 'tbs-cookie-consent';
  const loadAnalytics = () => {
    if (window.__tbsAnalytics) return;
    const id = window.TBS_FIREBASE && window.TBS_FIREBASE.measurementId;
    if (!id) return;
    window.__tbsAnalytics = true;
    // Google Analytics 4 (Firebase) — yalnızca çerez onayı sonrası, IP anonim
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', id, { anonymize_ip: true });
    const s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
  };
  const cookie = $('#cookie');
  const consent = store.get(CK);
  if (consent === 'yes') loadAnalytics();
  if (cookie && !consent) setTimeout(() => cookie.classList.add('show'), 1400);
  $('.ck-yes')?.addEventListener('click', () => { store.set(CK, 'yes'); cookie.classList.remove('show'); loadAnalytics(); });
  $('.ck-no')?.addEventListener('click', () => { store.set(CK, 'no'); cookie.classList.remove('show'); });
  $$('.cookie-reset').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); try { localStorage.removeItem(CK); } catch (err) {}
    cookie && cookie.classList.add('show');
  }));

  /* ---------- Form doğrulama + gönderim ---------- */
  const form = $('#joinForm');
  if (form) {
    const rules = {
      ad: v => v.trim().length >= 3 && /\s/.test(v.trim()) ? '' : 'Lütfen adını ve soyadını yaz.',
      eposta: v => !v.trim() ? 'E-posta adresi gerekli.' : (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Geçerli bir e-posta adresi gir (ör. ad@ornek.com).'),
      telefon: v => !v.trim() || /^(\+?90|0)?\s?5\d{2}\s?\d{3}\s?\d{2}\s?\d{2}$/.test(v.replace(/[()-]/g, ' ').replace(/\s+/g, ' ').trim()) ? '' : 'Telefon 05xx xxx xx xx biçiminde olmalı.',
      sehir: v => v.trim().length >= 2 ? '' : 'Hangi şehirde yaşadığını yaz.',
      alan: v => v ? '' : 'Bir ilgi alanı seç.',
      mesaj: v => v.trim().length >= 20 ? '' : `Kendinden biraz daha bahset (en az 20 karakter, şu an ${v.trim().length}).`,
      kvkk: (v, el) => el.checked ? '' : 'Devam etmek için KVKK metnini onaylamalısın.'
    };
    const check = el => {
      const fn = rules[el.name]; if (!fn) return true;
      const msg = fn(el.value, el);
      const f = el.closest('.field') || el.closest('.check');
      const err = f && $('.err', f);
      f && f.classList.toggle('invalid', !!msg);
      if (err) err.lastChild.textContent = msg;
      el.setAttribute('aria-invalid', msg ? 'true' : 'false');
      return !msg;
    };
    $$('input,select,textarea', form).forEach(el => {
      el.addEventListener('blur', () => { if (el.value || el.type === 'checkbox') check(el); });
      el.addEventListener('input', () => { if (el.closest('.invalid')) check(el); });
      el.addEventListener('change', () => { if (el.closest('.invalid')) check(el); });
    });

    const status = $('#formStatus');
    const btn = $('button[type=submit]', form);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      status.className = 'form-status';
      const fields = $$('[name]', form).filter(el => rules[el.name]);
      const bad = fields.filter(el => !check(el));
      if (bad.length) {
        status.textContent = `Formda ${bad.length} hata var. Kırmızı işaretli alanları kontrol et.`;
        status.className = 'form-status show error';
        bad[0].focus();
        return;
      }
      if ($('[name=_honey]', form).value) return; // bot
      btn.disabled = true; btn.classList.add('loading');
      const data = Object.fromEntries(new FormData(form).entries());
      delete data._honey;
      data._subject = 'TBS Web — Yeni ön başvuru: ' + data.ad;
      data._template = 'table';
      try {
        const ctrl = new AbortController();
        const to = setTimeout(() => ctrl.abort(), 15000);
        const r = await fetch(form.action, {
          method: 'POST', signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data)
        });
        clearTimeout(to);
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.success === 'false' || j.success === false) throw new Error(j.message || 'Sunucu hatası');
        store.set('tbs-last-name', data.ad.split(' ')[0]);
        window.location.href = 'tesekkurler';
      } catch (err) {
        status.textContent = err.name === 'AbortError'
          ? 'Bağlantı zaman aşımına uğradı. İnternetini kontrol edip tekrar dene.'
          : 'Gönderilemedi. Tekrar dene ya da turkbisder@gmail.com adresine yaz.';
        status.className = 'form-status show error';
        btn.disabled = false; btn.classList.remove('loading');
      }
    });
  }

  /* ---------- Teşekkürler sayfası kişiselleştirme ---------- */
  const tn = $('#thanksName');
  if (tn) { const n = store.get('tbs-last-name'); if (n) tn.textContent = ', ' + n; }

  /* ---------- Yıl ---------- */
  $$('.year').forEach(el => el.textContent = new Date().getFullYear());
})();

/* ---------- Uygulama olarak yükle (PWA) ---------- */
(() => {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  const btns = [...document.querySelectorAll('.js-install')];
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
  let deferred = null;
  const show = on => btns.forEach(b => b.hidden = !on);
  if (standalone) return;
  if (ios) show(true);
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; show(true); });
  window.addEventListener('appinstalled', () => { deferred = null; show(false); });
  const iosHelp = () => {
    let m = document.getElementById('iosInstall');
    if (!m) {
      m = document.createElement('div'); m.id = 'iosInstall'; m.setAttribute('role', 'dialog');
      m.innerHTML = '<div class="ii-box"><b>Ana ekrana ekle</b><ol><li>Safari’de alttaki <span class="ii-ic">⬆︎</span> <b>Paylaş</b> düğmesine dokun.</li><li><b>Ana Ekrana Ekle</b>’yi seç.</li><li>Sağ üstte <b>Ekle</b>’ye dokun.</li></ol><button type="button">Tamam</button></div>';
      m.addEventListener('click', e => { if (e.target === m || e.target.tagName === 'BUTTON') m.classList.remove('open'); });
      document.body.appendChild(m);
    }
    m.classList.add('open');
  };
  btns.forEach(b => b.addEventListener('click', async () => {
    if (deferred) { deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null; if (r && r.outcome === 'accepted') show(false); }
    else if (ios) iosHelp();
  }));
})();
