/* TBS — Türkiye il / dünya ülke haritası (Leaflet + GeoJSON, döşemesiz) */
const RED = '#e3242b', RED_D = '#c01a20', NAVY = '#121726';
let geoCache = null;

export async function loadGeo() {
  if (geoCache) return geoCache;
  const [tr, dunya] = await Promise.all([
    fetch('/assets/geo/tr-iller.json').then(r => r.json()),
    fetch('/assets/geo/dunya.json').then(r => r.json())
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
export const ilListesi = tr => tr.features.map(f => f.properties.il).sort((a, b) => a.localeCompare(b, 'tr'));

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
  let active = { il: new Set(), ulke: new Set() }, sel = null, mode = 'tr';

  const ilStyle = f => {
    const on = active.il.has(f.properties.il), s = sel && sel.ulke === 'TR' && sel.il === f.properties.il;
    return { color: s ? NAVY : '#ffffff', weight: s ? 2.5 : 1, fillColor: on ? (s ? RED_D : RED) : '#d5d8df', fillOpacity: on ? 0.92 : (s ? 0.9 : 1) };
  };
  const ulkeStyle = f => {
    const a2 = f.properties.a2, on = active.ulke.has(a2), s = sel && sel.ulke === a2 && mode === 'dunya';
    return { color: s ? NAVY : '#ffffff', weight: s ? 2 : 0.6, fillColor: on ? (s ? RED_D : RED) : '#d5d8df', fillOpacity: 1 };
  };
  const trLayer = L.geoJSON(tr, {
    style: ilStyle,
    onEachFeature: (f, l) => {
      l.bindTooltip(() => f.properties.il + (active.il.has(f.properties.il) ? ' · temsilcilik var' : ''), { sticky: true, direction: 'top', className: 'tbs-tip' });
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
          if (a2 === 'TR' && opts.drillTR !== false) { setMode('tr'); opts.onMode && opts.onMode('tr'); return; }
          sel = { ulke: a2 }; wLayer.setStyle(ulkeStyle); opts.onUlke && opts.onUlke(a2);
        }
      });
    }
  });

  function fit() {
    if (mode === 'tr') map.fitBounds(trLayer.getBounds(), { padding: [10, 10] });
    else map.fitBounds([[-55, -170], [75, 180]]);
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
      active = { il: new Set(), ulke: new Set() };
      list.forEach(t => { active.ulke.add(t.ulke); if (t.ulke === 'TR' && t.il) active.il.add(t.il); });
      trLayer.setStyle(ilStyle); wLayer.setStyle(ulkeStyle);
    },
    select(s) {
      sel = s;
      trLayer.setStyle(ilStyle); wLayer.setStyle(ulkeStyle);
      if (s && s.ulke === 'TR' && s.il && mode === 'tr') {
        trLayer.eachLayer(l => { if (l.feature.properties.il === s.il) map.fitBounds(l.getBounds(), { maxZoom: 7, padding: [40, 40] }); });
      }
    },
    fit
  };
}
