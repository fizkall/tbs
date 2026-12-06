/* TBS — Türkiye il / dünya ülke haritası (Leaflet + GeoJSON, döşemesiz) */
const RED = '#e3242b', RED_D = '#c01a20', NAVY = '#121726', PINK = '#f3a6a9';
let geoCache = null;

/* Türkiye'nin 7 coğrafi bölgesi */
export const BOLGELER = {"Marmara": ["Balıkesir", "Bilecik", "Bursa", "Çanakkale", "Edirne", "İstanbul", "Kırklareli", "Kocaeli", "Sakarya", "Tekirdağ", "Yalova"], "Ege": ["Afyonkarahisar", "Aydın", "Denizli", "İzmir", "Kütahya", "Manisa", "Muğla", "Uşak"], "Akdeniz": ["Adana", "Antalya", "Burdur", "Hatay", "Isparta", "Kahramanmaraş", "Mersin", "Osmaniye"], "İç Anadolu": ["Aksaray", "Ankara", "Çankırı", "Eskişehir", "Karaman", "Kayseri", "Kırıkkale", "Kırşehir", "Konya", "Nevşehir", "Niğde", "Sivas", "Yozgat"], "Karadeniz": ["Amasya", "Artvin", "Bartın", "Bayburt", "Bolu", "Çorum", "Düzce", "Giresun", "Gümüşhane", "Karabük", "Kastamonu", "Ordu", "Rize", "Samsun", "Sinop", "Tokat", "Trabzon", "Zonguldak"], "Doğu Anadolu": ["Ağrı", "Ardahan", "Bingöl", "Bitlis", "Elazığ", "Erzincan", "Erzurum", "Hakkari", "Iğdır", "Kars", "Malatya", "Muş", "Tunceli", "Van"], "Güneydoğu Anadolu": ["Adıyaman", "Batman", "Diyarbakır", "Gaziantep", "Kilis", "Mardin", "Siirt", "Şanlıurfa", "Şırnak"]};
const IL2B = {};
Object.entries(BOLGELER).forEach(([b, list]) => list.forEach(il => { IL2B[il] = b; }));
export const bolgeOf = il => IL2B[il] || null;
export const bolgeListesi = () => Object.keys(BOLGELER);

export async function loadGeo() {
  if (geoCache) return geoCache;
  const [tr, dunya] = await Promise.all([
    fetch(new URL('assets/geo/tr-iller.json?v=202612062136', document.baseURI)).then(r => r.json()),
    fetch(new URL('assets/geo/dunya.json?v=202612062136', document.baseURI)).then(r => r.json())
  ]);
  geoCache = { tr, dunya };
  return geoCache;
}

let dn = null;
try { dn = new Intl.DisplayNames(['tr'], { type: 'region' }); } catch (e) {}
const SPECIAL = { 'CY-N': 'KKTC', 'XK': 'Kosova', 'SO-SL': 'Somaliland', 'TR': 'Türkiye' };
export const ulkeAd = a2 => SPECIAL[a2] || (dn ? (dn.of(a2) || a2) : a2);

export function ulkeListesi(dunya) {
  return dunya.features.map(f => ({ a2: f.properties.a2, ad: ulkeAd(f.properties.a2) }))
    .filter((x, i, arr) => arr.findIndex(y => y.a2 === x.a2) === i)
    .sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
}
export const ilListesi = tr => tr.features.filter(f => !f.properties.bg).map(f => f.properties.il).sort((a, b) => a.localeCompare(b, 'tr'));

/*
 * createMap(el, opts)
 *  opts.onIl(ilAdi), opts.onUlke(a2)   → tıklama
 *  ctl.setData(list)  list: [{ulke:'TR', il:'İstanbul'}, {ulke:'DE', il:'Berlin'} …]
 *  ctl.setMode('tr'|'dunya'), ctl.select({ulke, il})
 */
export async function createMap(el, opts = {}) {
  const { tr, dunya } = await loadGeo();
  const map = L.map(el, { zoomControl: true, attributionControl: false, scrollWheelZoom: false, zoomSnap: 0.25, minZoom: 1.5, maxZoom: 9, worldCopyJump: false });
  map.on('focus click', () => map.scrollWheelZoom.enable());
  map.on('mouseout', () => map.scrollWheelZoom.disable());
  let active = { il: new Set(), ulke: new Set(), bolge: new Set() }, sel = null, mode = 'tr';

  const ilStyle = f => {
    if (f.properties.bg) return { color: '#ffffff', weight: 1, fillColor: '#e7e9ee', fillOpacity: 1, interactive: false };
    const il = f.properties.il, on = active.il.has(il), reg = active.bolge.has(bolgeOf(il));
    const s = sel && sel.ulke === 'TR' && (sel.il === il || (sel.bolge && sel.bolge === bolgeOf(il)));
    return { color: s ? NAVY : '#ffffff', weight: s ? 2.2 : 1, fillColor: on ? (s ? RED_D : RED) : reg ? PINK : '#d5d8df', fillOpacity: 1 };
  };
  const ulkeStyle = f => {
    const a2 = f.properties.a2, on = active.ulke.has(a2), s = sel && sel.ulke === a2 && mode === 'dunya';
    return { color: s ? NAVY : '#ffffff', weight: s ? 2 : 0.6, fillColor: on ? (s ? RED_D : RED) : '#d5d8df', fillOpacity: 1 };
  };
  const trLayer = L.geoJSON(tr, {
    style: ilStyle,
    onEachFeature: (f, l) => {
      if (f.properties.bg) { l.options.interactive = false; return; }
      l.bindTooltip(() => {
        const il = f.properties.il, b = bolgeOf(il);
        return il + (active.il.has(il) ? ' · il temsilciliği var' : '') + (b && active.bolge.has(b) ? ` · ${b} bölge temsilciliği` : '');
      }, { sticky: true, direction: 'top', className: 'tbs-tip' });
      l.on({
        mouseover: e => e.target.setStyle({ weight: 2, color: NAVY }),
        mouseout: e => trLayer.resetStyle(e.target),
        click: () => { sel = { ulke: 'TR', il: f.properties.il }; trLayer.setStyle(ilStyle); opts.onIl && opts.onIl(f.properties.il); }
      });
    }
  });
  const wLayer = L.geoJSON(dunya, {
    style: ulkeStyle,
    onEachFeature: (f, l) => {
      l.bindTooltip(() => ulkeAd(f.properties.a2) + (active.ulke.has(f.properties.a2) ? ' · temsilcilik var' : ''), { sticky: true, direction: 'top', className: 'tbs-tip' });
      l.on({
        mouseover: e => e.target.setStyle({ weight: 1.6, color: NAVY }),
        mouseout: e => wLayer.resetStyle(e.target),
        click: () => {
          const a2 = f.properties.a2;
          if ((a2 === 'TR' || a2 === 'CY-N') && opts.drillTR !== false) { setMode('tr'); opts.onMode && opts.onMode('tr'); if (a2 === 'CY-N') { sel = { ulke: 'TR', il: 'KKTC' }; trLayer.setStyle(ilStyle); opts.onIl && opts.onIl('KKTC'); } return; }
          sel = { ulke: a2 }; wLayer.setStyle(ulkeStyle); opts.onUlke && opts.onUlke(a2);
        }
      });
    }
  });

  function fit() {
    if (mode === 'tr') map.fitBounds(trLayer.getBounds(), { padding: [10, 10] });
    else map.fitBounds([[-50, -165], [75, 190]]);
  }
  function setMode(m) {
    mode = m;
    if (m === 'tr') { map.removeLayer(wLayer); trLayer.addTo(map); }
    else { map.removeLayer(trLayer); wLayer.addTo(map); }
    map.invalidateSize(); fit();
  }
  setMode(opts.mode || 'tr');
  new ResizeObserver(() => { map.invalidateSize(); }).observe(el);

  return {
    map,
    setMode,
    get mode() { return mode; },
    setData(list) {
      active = { il: new Set(), ulke: new Set(), bolge: new Set() };
      list.forEach(t => {
        active.ulke.add(t.ulke);
        if (t.ulke === 'TR' && t.tur === 'bolge' && t.bolge) { active.bolge.add(t.bolge); return; }
        if (t.ulke === 'TR' && t.il) active.il.add(t.il); if (t.ulke === 'TR' && t.il === 'KKTC') active.ulke.add('CY-N'); });
      trLayer.setStyle(ilStyle); wLayer.setStyle(ulkeStyle);
    },
    select(s) {
      sel = s;
      trLayer.setStyle(ilStyle); wLayer.setStyle(ulkeStyle);
      if (s && s.ulke === 'TR' && s.il && mode === 'tr') {
        trLayer.eachLayer(l => { if (!l.feature.properties.bg && l.feature.properties.il === s.il) map.fitBounds(l.getBounds(), { maxZoom: 7, padding: [40, 40] }); });
      }
    },
    fit
  };
}


/* ---------- Fotoğrafı olmayan temsilciler için TÜRK BİS rozeti ---------- */
const MARK = '<defs><mask id="bdgM"><rect x="-20" y="-20" width="160" height="140" fill="#fff"/><circle cx="58" cy="46" r="42" fill="#000"/></mask></defs><circle cx="49" cy="50" r="46" fill="#e3242b" mask="url(#bdgM)"/><g fill="none" stroke="#3a3a3d" stroke-width="3.4"><ellipse cx="76" cy="50" rx="35" ry="10" transform="rotate(22 76 50)"/><ellipse cx="76" cy="50" rx="35" ry="10" transform="rotate(-24 76 50)"/><ellipse cx="76" cy="50" rx="36" ry="10.5" transform="rotate(78 76 50)"/></g><g fill="#3a3a3d"><circle cx="44" cy="37" r="4.4"/><circle cx="108" cy="37" r="4.4"/><circle cx="82" cy="85" r="4.4"/></g><path fill="#e3242b" d="M76 39.5l2.7 7.8h8.2l-6.6 4.8 2.5 7.9-6.8-4.9-6.8 4.9 2.5-7.9-6.6-4.8h8.2z"/>';
const xesc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function yerEtiketi(t) {
  if (t.tur === 'bolge') return t.bolge + ' Bölgesi';
  if (t.ulke === 'TR') return t.il || 'Türkiye';
  return t.il || ulkeAd(t.ulke);
}
export function repBadge(t) {
  const label = (t.tur === 'bolge' ? t.bolge : yerEtiketi(t)).toLocaleUpperCase('tr');
  const sub = t.tur === 'bolge' ? 'BÖLGE TEMSİLCİLİĞİ' : (t.ulke === 'TR' ? 'İL TEMSİLCİLİĞİ' : 'TEMSİLCİLİK');
  const w = Math.min(124, label.length * 10.5);
  const fit = label.length * 10.5 > 124 ? ` textLength="${w}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<svg class="rep-badge" viewBox="0 0 200 200" role="img" aria-label="TÜRK BİS ${xesc(yerEtiketi(t))}">
    <circle cx="100" cy="100" r="100" fill="#fff"/>
    <g transform="translate(56 26) scale(.74)">${MARK}</g>
    <text x="100" y="122" text-anchor="middle" font-family="Archivo,Arial,sans-serif" font-weight="900" font-size="27"><tspan fill="#e3242b">TÜRK</tspan> <tspan fill="#3a3a3d">BİS</tspan></text>
    <line x1="34" y1="133" x2="60" y2="133" stroke="#e3242b" stroke-width="2"/><line x1="140" y1="133" x2="166" y2="133" stroke="#e3242b" stroke-width="2"/>
    <text x="100" y="152" text-anchor="middle" font-family="Archivo,Arial,sans-serif" font-weight="900" font-size="16" fill="#3a3a3d"${fit}>${xesc(label)}</text>
    <text x="100" y="168" text-anchor="middle" font-family="Archivo,Arial,sans-serif" font-weight="700" font-size="8.5" letter-spacing="1.2" fill="#e3242b">${sub}</text>
  </svg>`;
}
/* Yabancı ülke bayrağı (flagcdn) — KKTC/özel kodlar için yok */
export function flagUrl(a2) {
  if (!a2 || a2 === 'TR' || a2.length !== 2) return '';
  return `https://flagcdn.com/w80/${a2.toLowerCase()}.png`;
}
