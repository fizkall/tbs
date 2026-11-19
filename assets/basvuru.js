/* TBS üyelik başvurusu — çok adımlı form, Google Form'a gönderir */
(() => {
  const form = document.getElementById('apForm');
  if (!form) return;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const steps = $$('.step', form);
  const lis = $$('#stepper li');
  const next = document.getElementById('nextBtn');
  const prev = document.getElementById('prevBtn');
  const prog = document.getElementById('prog');
  const status = document.getElementById('formStatus');
  const draftInfo = document.getElementById('draftInfo');
  const KEY = 'tbs-basvuru-taslak';
  let cur = 0, maxReached = 0;

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} },
    clear() { try { localStorage.removeItem(KEY); } catch (e) {} }
  };

  /* ---------- Doğrulama ---------- */
  const setErr = (f, msg) => {
    f.classList.toggle('invalid', !!msg);
    const e = f.querySelector(':scope > .err');
    if (e) e.lastChild.textContent = msg || '';
    $$('input,textarea', f).forEach(i => i.setAttribute('aria-invalid', msg ? 'true' : 'false'));
    return !msg;
  };
  const phoneNorm = v => {
    let d = v.replace(/\D/g, '');
    if (d.startsWith('90')) d = d.slice(2);
    if (d.startsWith('0')) d = d.slice(1);
    return d;
  };
  const check = f => {
    const req = f.dataset.req === '1', kind = f.dataset.kind;
    if (kind === 'radio' || kind === 'checkbox') {
      const boxes = $$('input[type=radio],input[type=checkbox]', f);
      const on = boxes.filter(b => b.checked);
      const must = boxes.filter(b => b.dataset.must);
      if (must.length) {
        const miss = must.filter(b => !b.checked).length;
        return setErr(f, miss ? `Devam etmek için zorunlu ${miss} onayı da işaretlemelisin.` : '');
      }
      if (req && !on.length) return setErr(f, kind === 'radio' ? 'Bir seçenek seç.' : 'En az bir seçenek işaretle.');
      const other = on.find(b => b.value === '__other_option__');
      if (other && !f.querySelector('.other-text').value.trim()) return setErr(f, '“Diğer” seçtin; kısa bir açıklama yaz.');
      return setErr(f, '');
    }
    const el = f.querySelector('input,textarea'); const v = el.value.trim();
    if (!v) return setErr(f, req ? 'Bu soru zorunlu.' : '');
    if (kind === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return setErr(f, 'Geçerli bir e-posta adresi gir (ör. ad@ornek.com).');
    if (kind === 'age') { const n = +v; if (!/^\d{1,2}$/.test(v) || n < 10 || n > 99) return setErr(f, 'Yaşını rakamla yaz (ör. 17).'); }
    if (kind === 'phone' && !/^5\d{9}$/.test(phoneNorm(v))) return setErr(f, 'Telefonu +90 5xx xxx xx xx biçiminde yaz.');
    if (el.id === 'q-6109643' && !/\S+\s+\S+/.test(v)) return setErr(f, 'Adını ve soyadını birlikte yaz.');
    return setErr(f, '');
  };
  const fieldsOf = s => $$('.field[data-kind]', s);

  /* ---------- Adım gösterimi ---------- */
  const show = i => {
    cur = i; maxReached = Math.max(maxReached, i);
    steps.forEach((s, k) => s.hidden = k !== i);
    lis.forEach((l, k) => { l.classList.toggle('on', k === i); l.classList.toggle('done', k < maxReached && k !== i); l.classList.toggle('locked', k > maxReached); });
    prev.hidden = i === 0;
    next.querySelector('.lbl').textContent = i === steps.length - 1 ? 'Başvuruyu Gönder' : 'Devam Et';
    prog.style.width = ((i) / (steps.length - 1) * 100) + '%';
    status.className = 'form-status';
    const top = form.getBoundingClientRect().top + window.scrollY - 20;
    if (window.scrollY > top) window.scrollTo({ top, behavior: 'smooth' });
    save();
  };
  const validateStep = i => {
    const bad = fieldsOf(steps[i]).filter(f => !check(f));
    if (bad.length) {
      status.textContent = `Bu adımda ${bad.length} soru eksik ya da hatalı. Kırmızı işaretli alanlara bak.`;
      status.className = 'form-status show error';
      const first = bad[0].querySelector('input,textarea');
      bad[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => first && first.focus({ preventScroll: true }), 350);
    }
    return !bad.length;
  };

  next.addEventListener('click', () => {
    if (!validateStep(cur)) return;
    if (cur < steps.length - 1) show(cur + 1); else submit();
  });
  prev.addEventListener('click', () => cur > 0 && show(cur - 1));
  lis.forEach((l, k) => l.addEventListener('click', () => {
    if (k === cur || k > maxReached) return;
    if (k > cur && !validateStep(cur)) return;
    show(k);
  }));

  /* canlı doğrulama */
  form.addEventListener('input', e => {
    const f = e.target.closest('.field[data-kind]');
    if (e.target.classList.contains('other-text') && e.target.value) {
      const r = e.target.parentElement.querySelector('input[value="__other_option__"]'); if (r) r.checked = true;
    }
    if (f && f.classList.contains('invalid')) check(f);
    save();
  });
  form.addEventListener('change', e => { const f = e.target.closest('.field[data-kind]'); if (f && f.classList.contains('invalid')) check(f); save(); });
  form.addEventListener('focusout', e => {
    const f = e.target.closest('.field[data-kind]');
    if (f && (e.target.tagName === 'TEXTAREA' || e.target.type === 'text' || e.target.type === 'email' || e.target.type === 'tel') && e.target.value) check(f);
  });

  /* ---------- Taslak ---------- */
  let saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const d = { step: cur, max: maxReached, v: {} };
      $$('input,textarea', form).forEach(el => {
        if (!el.name || el.name === '_honey') return;
        if (el.type === 'radio' || el.type === 'checkbox') { if (el.checked) (d.v[el.name] = d.v[el.name] || []).push(el.value); }
        else if (el.value) d.v[el.name] = el.value;
      });
      store.set(d);
      draftInfo.hidden = !Object.keys(d.v).length;
    }, 250);
  }
  const restore = () => {
    const d = store.get(); if (!d || !d.v) return;
    $$('input,textarea', form).forEach(el => {
      const v = d.v[el.name]; if (v == null) return;
      if (el.type === 'radio' || el.type === 'checkbox') el.checked = Array.isArray(v) && v.includes(el.value);
      else el.value = v;
    });
    maxReached = Math.min(d.max || 0, steps.length - 1);
    show(Math.min(d.step || 0, steps.length - 1));
  };
  document.getElementById('clearDraft').addEventListener('click', () => {
    store.clear(); form.reset(); $$('.invalid', form).forEach(f => f.classList.remove('invalid'));
    maxReached = 0; show(0); draftInfo.hidden = true;
  });

  /* ---------- Gönderim (Google Forms) ---------- */
  async function submit() {
    for (let i = 0; i < steps.length; i++) if (!fieldsOf(steps[i]).every(check)) { show(i); validateStep(i); return; }
    next.disabled = true; next.classList.add('loading');
    const body = new URLSearchParams();
    $$('input,textarea', form).forEach(el => {
      if (!el.name) return;
      if (el.type === 'radio' || el.type === 'checkbox') { if (el.checked) body.append(el.name, el.value); return; }
      if (el.classList.contains('other-text')) {
        const sel = el.parentElement.querySelector('input[value="__other_option__"]');
        if (sel && sel.checked) body.append(el.name, el.value.trim());
        return;
      }
      let v = el.value.trim();
      if (el.dataset && el.closest('[data-kind="phone"]')) { const d = phoneNorm(v); v = `+90 ${d.slice(0,3)} ${d.slice(3,6)} ${d.slice(6,8)} ${d.slice(8)}`; }
      if (v) body.append(el.name, v);
    });
    try {
      const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 20000);
      await fetch(form.action, { method: 'POST', mode: 'no-cors', body, signal: ctrl.signal });
      clearTimeout(to);
      try { localStorage.setItem('tbs-last-name', (form.querySelector('#q-6109643').value.trim().split(/\s+/)[0] || '')); } catch (e) {}
      store.clear();
      location.href = '/tesekkurler';
    } catch (err) {
      status.innerHTML = err.name === 'AbortError'
        ? 'Bağlantı zaman aşımına uğradı. İnternetini kontrol edip tekrar dene — yanıtların kayıtlı.'
        : 'Başvuru gönderilemedi. Yanıtların bu tarayıcıda kayıtlı; tekrar dene ya da <a href="https://forms.gle/gG6pLiDmpm16TEzF8" target="_blank" rel="noopener">Google Form üzerinden</a> başvur.';
      status.className = 'form-status show error';
      next.disabled = false; next.classList.remove('loading');
    }
  }

  restore();
  if (!store.get()) show(0);
})();
