#!/usr/bin/env node
/*
 * build-homes.js | Builds a shareable page + QR code for every one of OUR listings.
 *
 * USAGE (from the site folder):
 *     node build-homes.js
 *
 * WHAT IT DOES:
 *   Loads data-listings.js and listings-data-patch.js exactly the way the browser
 *   does, takes every listing flagged isOurListing (active, coming soon, UCB,
 *   pending and recently sold), and writes:
 *
 *     homes/<slug>.html     one page per home  ->  hometownaz.com/homes/<slug>
 *     homes/qr-sheet.html   printable sheet of every active/pending QR code
 *     homes/index.html      sends visitors to our-listings.html
 *     homes/flyers.js       which homes have a flyer PDF (used by Our Listings)
 *
 *   FLYER PDFs: save the flyer (front + back in one PDF) as flyers/<slug>.pdf,
 *   e.g. flyers/15421-sentinel.pdf, then run this script. The "Download Flyer"
 *   button appears on that home's page and in the Our Listings popup.
 *
 *   Slugs are house number + street name, e.g. 17125 N FIRESTONE LN -> 17125-firestone.
 *   They never change, so a QR code printed today keeps working for good.
 *   Sold homes keep their page (marked SOLD, pointing to current listings), so
 *   old flyers and sign riders never hit a dead link.
 *
 * WHEN TO RUN:
 *   After every data refresh (new data-listings.js) or any edit to
 *   listings-data-patch.js. Same habit as build-nav.py. No npm installs needed.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = __dirname;
// Lead form: saves to Supabase table web_leads (website can insert only) and emails LEAD_EMAIL.
const SUPA_URL = 'https://vyqewievemmjjueqgpsr.supabase.co';
const SUPA_KEY = 'sb_publishable_1sOtZKoOzGziAgAOhV-9_Q_s-Ju-zsO';   // public key, insert-only on web_leads
const LEAD_EMAIL = 'billyheinzman@gmail.com';
const OUT = path.join(ROOT, 'homes');
const SITE = 'https://hometownaz.com';

// ---- load data the same way the browser does --------------------------------
const ctx = { window: {}, console: { log() {}, warn: console.warn } };
vm.createContext(ctx);
for (const f of ['data-listings.js', 'listings-data-patch.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}
const A = vm.runInContext('ACTIVE_LISTINGS', ctx);

const BUCKETS = [
  ['active', 'Active'], ['comingSoon', 'Coming Soon'], ['ucb', 'Under Contract'],
  ['pending', 'Under Contract'], ['recentClosings', 'Sold'],
];
const homes = [];
const seen = new Set();
for (const [bucket, label] of BUCKETS) {
  for (const l of A[bucket] || []) {
    if (!l || !l.isOurListing || seen.has(l.mls)) continue;
    seen.add(l.mls);
    homes.push(Object.assign({}, l, { _bucket: bucket, _label: label }));
  }
}

// ---- helpers ------------------------------------------------------------------
const DIRS = new Set(['N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW']);
const SUFFIX = { LN: 'Lane', DR: 'Drive', AVE: 'Avenue', ST: 'Street', RD: 'Road', CT: 'Court', CIR: 'Circle',
  WAY: 'Way', BLVD: 'Boulevard', PL: 'Place', TER: 'Terrace', TRL: 'Trail', PKWY: 'Parkway', LOOP: 'Loop' };

function slugOf(addr) {
  const t = String(addr).toUpperCase().replace(/--/g, ' ').trim().split(/\s+/);
  const out = [t[0]];
  for (let i = 1; i < t.length; i++) {
    const w = t[i];
    if (i === 1 && DIRS.has(w)) continue;
    if (SUFFIX[w]) continue;
    out.push(w.replace(/[^A-Z0-9]/g, ''));
  }
  return out.filter(Boolean).join('-').toLowerCase();
}
function cap(w) { return w ? w.charAt(0) + w.slice(1).toLowerCase() : w; }
function prettyAddr(addr) {
  return String(addr).replace(/--/g, '').trim().split(/\s+/).map((w, i) => {
    if (i === 0 || /^\d/.test(w) || /^#/.test(w)) return w.replace(/(\d)(ST|ND|RD|TH)$/, (m, d, s) => d + s.toLowerCase());
    if (DIRS.has(w) && i === 1) return w;
    if (SUFFIX[w]) return SUFFIX[w];
    return cap(w);
  }).join(' ');
}
function community(l) {
  const s = (l.subdiv || '').toUpperCase();
  if (s.includes('SUN CITY GRAND')) return 'The Grand';
  if (s.includes('SUN CITY WEST')) return 'Sun City West';
  if (s.includes('CORTE BELLA')) return 'Corte Bella';
  if (s.includes('SUN CITY') || l.zip === '85351' || l.zip === '85373') return 'Sun City';
  return l.marketing ? cap(l.marketing) : '';
}
function cityOf(l) {
  return { '85375': 'Sun City West', '85374': 'Surprise', '85387': 'Surprise', '85024': 'Phoenix',
    '85351': 'Sun City', '85373': 'Sun City' }[l.zip] || '';
}
function modelName(l) {
  const m = l.marketing && !/^[A-Z]?\d/.test(l.marketing) && !/SUN CITY|HILLSDALE/i.test(l.marketing) ? l.marketing : '';
  const pick = m || (l.model && !/^[A-Z]{0,2}\d/.test(l.model) && !/^PLAN/i.test(l.model) ? l.model : '');
  return pick.split(',')[0].trim().replace(/\s+UPDATED$/i, '').split(/\s+/).map(cap).join(' ').replace(/^Lasalle$/, 'LaSalle');
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => n ? '$' + Number(n).toLocaleString('en-US') : '';
const num = n => n ? Number(n).toLocaleString('en-US') : '';
// Extra photos: drop homes/photos/<slug>-1.jpg, -2.jpg ... and rerun. They show
// after the MLS photo on the home's page and are used by build-flyers.py.
const localPhotos = slug => {
  const dir = path.join(ROOT, 'homes', 'photos');
  if (!fs.existsSync(dir)) return [];
  const nat = (a, b) => a.localeCompare(b, undefined, { numeric: true });
  const img = f => /\.(jpe?g|png|webp)$/i.test(f);
  // Either homes/photos/<slug>/ (a whole folder) or homes/photos/<slug>-1.jpg, -2.jpg ...
  const sub = path.join(dir, slug);
  if (fs.existsSync(sub) && fs.statSync(sub).isDirectory())
    return fs.readdirSync(sub).filter(img).sort(nat).map(f => '/homes/photos/' + slug + '/' + f);
  return fs.readdirSync(dir).filter(f => f.startsWith(slug + '-') && img(f)).sort(nat)
    .map(f => '/homes/photos/' + f);
};
const photos = l => {
  // A full photo set dropped in homes/photos takes over (it already includes the front photo).
  const local = l._slug ? localPhotos(l._slug) : [];
  if (local.length >= 5) return local;
  const base = l.gallery && l.gallery.length ? l.gallery.map(p => '/' + p) : (l.photo ? [l.photo.replace(/^http:\/\//, 'https://')] : []);
  if (l.extraPhotos) base.push(...l.extraPhotos);
  return base.concat(l._slug ? localPhotos(l._slug) : []);
};

// ---- extra copy per home (homes/content.json) ---------------------------------
const CONTENT = (() => { try { return JSON.parse(fs.readFileSync(path.join(OUT, 'content.json'), 'utf8')); } catch (e) { return {}; } })();

// ---- Sun City West sales history (data-market.js) for the model snapshot ------
const SALES = (() => {
  try {
    const lines = fs.readFileSync(path.join(ROOT, 'data-market.js'), 'utf8').split('\n');
    const end = lines.findIndex((x, i) => i > 100 && x.startsWith('var YEAR_DATASETS'));
    if (end < 0) return [];
    const c = {}; vm.createContext(c);
    vm.runInContext(lines.slice(0, end + 1).join('\n') + ';this.__Y=YEAR_DATASETS;', c);
    const out = [];
    for (const y in c.__Y) for (const m in c.__Y[y]) { const d = c.__Y[y][m] && c.__Y[y][m].data; if (d) d.forEach(r => out.push(Object.assign({ year: +y }, r))); }
    return out;
  } catch (e) { console.warn('build-homes: no sales history (' + e.message + ')'); return []; }
})();
function modelSales(l) {
  const code = String(l.model || '').toUpperCase().match(/[A-Z]{1,2}\d{3,4}/);
  const name = modelName(l).toUpperCase();
  if (!code && !name) return null;
  const hits = SALES.filter(r => {
    const t = (String(r.model || '') + ' ' + String(r.name || '')).toUpperCase();
    return (code && t.includes(code[0])) || (name && name.length > 3 && t.includes(name));
  });
  if (hits.length < 3) return null;
  const yrs = hits.map(r => r.year), last = Math.max(...yrs);
  return { total: hits.length, since: Math.min(...yrs), lastYear: last, lastYearCount: hits.filter(r => r.year === last).length };
}

// ---- copy helpers ---------------------------------------------------------------
// Turn SHOUTED MLS phrases into normal case, keep the rest as written.
const PROPER = ['Sun City West', 'Sun City Grand', 'Sun City', 'Corte Bella', 'Arizona', 'Del Webb', 'HOA'];
function calm(t, extraNames) {
  const names = PROPER.concat(extraNames || []).filter(Boolean);
  let out = String(t || '').replace(/\b([A-Z][A-Z'&,!.-]*(?:\s+[A-Z0-9][A-Z0-9'&,!.-]*){2,})/g, (m, _g, off, all) => {
    const before = all.slice(0, off).trimEnd();
    const startSentence = !before || /[.!?]$/.test(before);
    let x = m.toLowerCase().replace(/([.!?]\s+)([a-z])/g, (q, a, b) => a + b.toUpperCase());
    return startSentence ? x.charAt(0).toUpperCase() + x.slice(1) : x;
  });
  for (const n of names) out = out.replace(new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'), n);
  return out;
}
function autoHighlights(l) {
  const rem = calm(l.remarks, [modelName(l)]);
  let parts = rem.split('*').length > 3 ? rem.split('*') : rem.split(/(?<=[a-z0-9]{3}[.!])\s+(?=[A-Z0-9])/);
  parts = parts.reduce((a, t) => a.concat(t.length > 120 ? t.split(/,\s+(?=[A-Za-z])/) : [t]), [])
    .map(t => t.replace(/\s+/g, ' ').replace(/^[\s,.;:]+|[\s,.;:!]+$/g, '').replace(/^(and|plus|with)\s+/i, ''))
    .filter(t => t.length > 8 && t.length < 120).map(t => t.charAt(0).toUpperCase() + t.slice(1));
  return parts.slice(0, 8);
}
const COMMUNITY_LINKS = {
  'Sun City West': { base: '/sun-city-west/', fees: 'scw-community-fees.html', rec: 'scw-rec-centers.html', golf: 'scw-golf.html', plans: 'scw-floor-plans.html',
    blurb: 'Sun City West is a Del Webb 55+ community with 7 recreation centers, 7 golf courses, pools, pickleball, fitness centers and more than 100 chartered clubs.' },
  'The Grand': { base: '/sun-city-grand/', fees: 'community-fees.html', rec: 'rec-centers.html', golf: 'golf.html', plans: 'floor-plans.html',
    blurb: 'Sun City Grand is a Del Webb 55+ community in Surprise with resort-style recreation centers, 4 golf courses, pools, pickleball and dozens of clubs.' },
  'Sun City': { base: '/sun-city/', fees: 'community-fees.html', rec: 'rec-centers.html', golf: 'golf.html', plans: 'floor-plans.html',
    blurb: 'Sun City is the original Del Webb 55+ community, with 7 recreation centers, 8 golf courses and well over 100 clubs.' },
};
const LICENSES = 'Lona King, Arizona License #SA543779000 | Billy Heinzman, Arizona License #SA670458000';

// ---- page styles (site colors: green / orange / cream) ------------------------
const CSS = `*{box-sizing:border-box;margin:0;padding:0}
:root{--green:#2d3d2e;--green2:#3b4f3c;--orange:#c8622a;--orange-deep:#a14d1f;--gold:#e8a040;--cream:#f5f1ea;--border:#ddd6c8;--text:#2a2a2a;--muted:#7a6e60}
html{scroll-behavior:smooth;scroll-padding-top:70px}
body{font-family:'Inter',system-ui,sans-serif;background:var(--cream);color:var(--text);font-size:16px;line-height:1.65}
a{color:var(--orange-deep)}img{max-width:100%}
.serif{font-family:'Merriweather',Georgia,serif}
.top{position:sticky;top:0;z-index:50;background:var(--green);color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.15)}
.top .in{max-width:1200px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;gap:18px}
.brand{color:#fff;text-decoration:none;line-height:1.2}.brand b{font-family:'Merriweather',Georgia,serif;font-size:16px;display:block}
.brand small{color:var(--gold);font-size:10px;letter-spacing:.14em;text-transform:uppercase;font-weight:700}
.secnav{display:flex;gap:16px;margin-left:auto;overflow-x:auto;scrollbar-width:none}.secnav::-webkit-scrollbar{display:none}
.secnav a{color:#e9e4d9;text-decoration:none;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap}
.secnav a:hover{color:#fff}
.topcall{background:var(--orange);color:#fff!important;padding:8px 14px;border-radius:6px;font-weight:700;font-size:13px;text-decoration:none;white-space:nowrap}
.herowrap{max-width:1200px;margin:22px auto 0;padding:0 20px}
.hero{position:relative;min-height:540px;display:flex;align-items:flex-end;color:#fff;background:#3b3b3b center/cover no-repeat;border-radius:12px;overflow:hidden;border:8px solid #fff;box-shadow:0 6px 24px rgba(0,0,0,.14)}
.hero:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,28,21,.15) 0%,rgba(20,28,21,.35) 45%,rgba(20,28,21,.88) 100%)}
.hero .in{position:relative;width:100%;padding:40px 34px 30px}
.chip{display:inline-block;background:rgba(45,61,46,.85);border:1px solid rgba(232,160,64,.6);color:var(--gold);font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;padding:5px 12px;border-radius:20px}
.chip.uc{background:var(--orange);color:#fff;border-color:var(--orange)}.chip.sold{background:#fff;color:var(--green);border-color:#fff}
.hero h1{font-family:'Merriweather',Georgia,serif;font-size:46px;line-height:1.1;margin:14px 0 6px;text-shadow:0 2px 12px rgba(0,0,0,.35)}
.hero .sub{font-size:15px;opacity:.92}
.hero .tag{font-family:'Merriweather',Georgia,serif;font-style:italic;font-size:21px;max-width:720px;margin-top:14px;line-height:1.4}
.hero .row{display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin-top:22px;padding-top:20px;border-top:1px solid rgba(255,255,255,.25)}
.hero .price{font-family:'Merriweather',Georgia,serif;font-size:40px;font-weight:700;color:var(--gold);margin-right:10px}
.hero .price small{display:block;font-family:Inter,sans-serif;font-size:12px;font-weight:600;color:#e9e4d9;letter-spacing:.04em}
.btn{display:inline-flex;align-items:center;gap:8px;padding:12px 18px;border-radius:6px;font-weight:700;font-size:14px;text-decoration:none;cursor:pointer;border:1.5px solid var(--green);color:var(--green);background:#fff;font-family:inherit}
.btn.o{background:var(--orange);border-color:var(--orange);color:#fff}.btn.o:hover{background:var(--orange-deep)}
.btn.ghost{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.6);color:#fff}.btn.ghost:hover{background:rgba(255,255,255,.18)}
.stats{max-width:1200px;margin:16px auto 0;padding:0 20px}.stats .in{background:var(--green);color:#fff;border-radius:12px;display:grid;grid-template-columns:repeat(6,1fr)}
.stat{text-align:center;padding:18px 6px;border-right:1px solid rgba(255,255,255,.12)}.stat:last-child{border-right:0}
.stat b{display:block;font-family:'Merriweather',Georgia,serif;font-size:24px;color:var(--gold)}
.stat span{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:#d9d3c6}
.wrap{max-width:1200px;margin:0 auto;padding:0 20px}
section{padding:56px 0;border-bottom:1px solid var(--border)}
.eyebrow{color:var(--orange);font-size:11.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase}
h2{font-family:'Merriweather',Georgia,serif;font-size:30px;color:var(--green);line-height:1.2;margin:6px 0 18px}
.two{display:grid;grid-template-columns:1.55fr 1fr;gap:40px;align-items:start}
.story p{margin-bottom:14px;font-size:16.5px;color:#3a3a3a}
.card{background:#fff;border:1px solid var(--border);border-radius:10px;padding:22px 24px}
.card h3{font-family:'Merriweather',Georgia,serif;color:var(--green);font-size:18px;margin-bottom:10px}
.kv{width:100%;border-collapse:collapse;font-size:14.5px}.kv td{padding:8px 0;border-bottom:1px solid #eee7da;vertical-align:top}
.kv td:first-child{color:var(--muted);width:44%}.kv td:last-child{font-weight:600;color:var(--green)}.kv tr:last-child td{border-bottom:0}
.hl{display:grid;grid-template-columns:repeat(2,1fr);gap:12px 28px;list-style:none}
.hl li{position:relative;padding:12px 14px 12px 42px;background:#fff;border:1px solid var(--border);border-radius:8px;font-size:15px}
.hl li:before{content:"";position:absolute;left:15px;top:17px;width:14px;height:14px;border-radius:50%;border:2px solid var(--orange);background:radial-gradient(var(--orange) 0 3px,transparent 4px)}
.upd{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}.upd span{background:#fff;border:1px solid var(--border);border-left:3px solid var(--orange);border-radius:6px;padding:7px 12px;font-size:14px}
.upd span b{color:var(--green)}
.gal{display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:180px;gap:14px}
.gal button{border:6px solid #fff;padding:0;cursor:zoom-in;overflow:hidden;border-radius:8px;background:#e6e0d4;position:relative;box-shadow:0 3px 12px rgba(0,0,0,.12)}
.gal button:first-child{grid-column:span 2;grid-row:span 2}
.gal img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s}.gal button:hover img{transform:scale(1.04)}
.gal .more{position:absolute;inset:0;background:rgba(45,61,46,.72);color:#fff;font-weight:700;font-size:18px;display:flex;align-items:center;justify-content:center}
.note{background:#fff;border:1px dashed var(--border);border-radius:8px;padding:14px 16px;color:var(--muted);font-size:14px;margin-top:14px}
.fp{display:grid;grid-template-columns:1.4fr 1fr;gap:32px;align-items:start}
.fp-img{background:#fff;border:1px solid var(--border);border-radius:10px;padding:12px;cursor:zoom-in;box-shadow:0 3px 12px rgba(0,0,0,.10)}.fp-img img{display:block;width:100%}
.snap{display:flex;gap:12px;margin:16px 0}.snap div{flex:1;background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center}
.snap b{display:block;font-family:'Merriweather',Georgia,serif;font-size:24px;color:var(--orange)}.snap span{font-size:12px;color:var(--muted)}
.links{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}
#map{height:380px;border-radius:10px;border:1px solid var(--border)}
.agents{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:18px}
.agent{display:flex;gap:14px;align-items:center;background:#fff;border:1px solid var(--border);border-radius:10px;padding:16px}
.agent img{width:74px;height:74px;border-radius:50%;object-fit:cover;object-position:top;background:#eee}
.agent b{font-family:'Merriweather',Georgia,serif;color:var(--green);font-size:17px;display:block}.agent .r{font-size:12.5px;color:var(--muted)}
.agent .acts{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.agent .acts a{font-size:12.5px;padding:6px 11px}
.lead input:not([type=radio]),.lead textarea{width:100%;padding:11px 12px;border:1px solid var(--border);border-radius:6px;font:inherit;font-size:15px;margin-bottom:9px;background:#fff}
.lead-wants{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:12px;font-size:14.5px}.lead-wants input{margin-right:6px;accent-color:var(--orange)}
.lead .hp{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}
.lead-msg{font-size:14px;margin-top:8px;min-height:1em}.lead-msg.ok{color:#2d6a3e;font-weight:600}.lead-msg.err{color:#a3341b}
.share{display:grid;grid-template-columns:200px 1fr;gap:28px;align-items:center}
.qr{width:200px;height:200px;background:#fff;border:1px solid var(--border);border-radius:10px;padding:12px}.qr svg{width:100%;height:100%;display:block}
.sold-note{background:#fff;border-left:4px solid var(--orange);padding:14px 18px;margin:22px 0 0;border-radius:6px}
footer{background:var(--green);color:#cfc9bc;font-size:12.5px;line-height:1.7}footer .in{max-width:1200px;margin:0 auto;padding:30px 20px 40px}
footer b{color:#fff}footer a{color:var(--gold)}
.lb{position:fixed;inset:0;background:rgba(12,16,12,.96);z-index:100;display:none;align-items:center;justify-content:center;flex-direction:column}
.lb.on{display:flex}.lb img{max-width:92vw;max-height:82vh;object-fit:contain;user-select:none;border:6px solid #fff;border-radius:6px}
.lb button{position:absolute;background:rgba(255,255,255,.12);border:0;color:#fff;width:52px;height:52px;border-radius:50%;font-size:26px;cursor:pointer}
.lb .x{top:16px;right:16px}.lb .p{left:16px;top:50%;transform:translateY(-50%)}.lb .n{right:16px;top:50%;transform:translateY(-50%)}
.lb .c{color:#ddd;font-size:14px;margin-top:12px}
.mbar{display:none}
@media(max-width:900px){.secnav{display:none}.herowrap{margin-top:12px;padding:0 12px}.hero{min-height:470px;border-width:5px}.hero .in{padding:30px 18px 22px}.stats{padding:0 12px}.gal{gap:10px}.gal button{border-width:4px}.hero h1{font-size:32px}.hero .tag{font-size:17px}.hero .price{font-size:32px}
.stats .in{grid-template-columns:repeat(3,1fr)}.stat:nth-child(3){border-right:0}.stat{border-bottom:1px solid rgba(255,255,255,.12)}
.two,.fp,.agents,.share{grid-template-columns:1fr}.hl{grid-template-columns:1fr}.gal{grid-template-columns:repeat(2,1fr);grid-auto-rows:130px}
section{padding:40px 0}h2{font-size:25px}.share .qr{margin:0 auto}
.mbar{display:flex;position:fixed;bottom:0;left:0;right:0;z-index:60;background:#fff;border-top:1px solid var(--border);padding:8px;gap:8px;box-shadow:0 -4px 14px rgba(0,0,0,.08)}
.mbar a{flex:1;justify-content:center;text-align:center;padding:8px 6px;font-size:13px;line-height:1.3}body{padding-bottom:70px}}
@media print{.top,.mbar,.lb,#map,.lead,.secnav{display:none!important}.hero{min-height:360px}section{padding:24px 0}}`;

const HEAD = (title, desc, img, url) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${url}">${img ? `<meta property="og:image" content="${esc(img.startsWith('http') ? img : SITE + img)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=Merriweather:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet">
<script defer src="/_vercel/insights/script.js"></script>`;
const QRLIB = `<script src="https://unpkg.com/qrcode-generator@1.4.4/qrcode.js"></script>`;
const FOOT = (updated) => `<footer><div class="in">
<b>Lona King &amp; Billy Heinzman</b> | REALTORS&reg; | HomeSmart | 13576 W Camino Del Sol, Suite 22, Sun City West, AZ 85375<br>
Lona King (623) 203-6271 | Billy Heinzman (480) 297-3830 | <a href="/our-listings.html">All our listings</a> | <a href="/sell.html">What's my home worth?</a> | <a href="/">hometownaz.com</a><br>
${LICENSES}<br>
Listing information is sourced from the Arizona Regional Multiple Listing Service (ARMLS)${updated ? ', last updated ' + esc(updated) : ''}. Information deemed reliable but not guaranteed. Buyers should verify all details, including HOA and recreation fees, taxes and age-restriction rules. Prices and availability subject to change.<br>
Equal Housing Opportunity. &copy; ${new Date().getFullYear()} Lona King &amp; Billy Heinzman, HomeSmart.
</div></footer>`;

// ---- per-home pages -----------------------------------------------------------
fs.mkdirSync(OUT, { recursive: true });
// Flyer PDFs: drop flyers/<slug>.pdf (front + back in one file) and rerun.
const FLYER_DIR = path.join(ROOT, 'flyers');
const hasFlyer = slug => fs.existsSync(path.join(FLYER_DIR, slug + '.pdf'));
const slugs = new Map();
for (const l of homes) {
  let slug = slugOf(l.addr);
  if (slugs.has(slug)) slug += '-' + l.mls;
  slugs.set(slug, l);
  l._slug = slug;
  l._url = `${SITE}/homes/${slug}`;
}

for (const l of homes) {
  const addr = prettyAddr(l.addr), comm = community(l), city = cityOf(l), model = modelName(l);
  const sold = l._bucket === 'recentClosings';
  const forSaleNow = l._bucket === 'active' || l._bucket === 'comingSoon';
  const pics = photos(l);
  const price = sold && l.soldPrice ? l.soldPrice : l.price;
  const extra = CONTENT[l._slug] || {};
  const cl = COMMUNITY_LINKS[comm];
  const is55 = !!cl;
  const story = calm(extra.story || l.remarks || '', [model]);
  const highlights = (extra.highlights && extra.highlights.length) ? extra.highlights : autoHighlights(l);
  const feats = [];
  if (l.pool) feats.push('Private pool');
  if (l.golfLot) feats.push('Golf course lot');
  if (l.common) feats.push('Backs to common area');
  if (l.azRoom) feats.push('Arizona room');
  const hlAll = highlights.concat(feats.filter(f => !highlights.some(h => h.toLowerCase().includes(f.toLowerCase().split(' ').pop()))));
  const solar = /leased solar/i.test(l.remarks || '') ? 'Leased (ask for terms)' : /owned solar|solar \(paid|paid.off solar/i.test(l.remarks || '') ? 'Owned' : /solar/i.test(l.remarks || '') ? 'Yes' : '';
  const hoa = /no hoa/i.test(l.remarks || '') ? 'None' : '';
  const glance = [
    [sold ? 'Sold price' : 'Price', money(price)], ['Status', l._label],
    ['Community', comm ? comm + (is55 ? ' (55+)' : '') : city],
    ['Model', model ? model + (l.model && /^[A-Z]{1,2}\d/.test(l.model) ? ' (' + String(l.model).split(/\s/)[0] + ')' : '') : ''],
    ['Home type', l.dwelling], ['Bedrooms | Baths', `${l.beds || ''} | ${l.baths || ''}`],
    ['Living area', l.sqft ? num(l.sqft) + ' sq ft' : ''], ['Lot', l.lotsqft > 1000 ? num(l.lotsqft) + ' sq ft' : ''],
    ['Year built', l.yr], ['Garage', l.garage ? l.garage + '-car' : (l.carport ? l.carport + ' carport' : '')],
    ['Pool', l.pool ? 'Private pool' : ''], ['Solar', solar], ['HOA', hoa],
    ['Subdivision', l.subdiv ? String(l.subdiv).replace(/\s+LOT.*$/i, '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : ''],
    ['MLS #', l.mls], ['Closed', sold ? l.closeDate : ''],
  ].filter(f => f[1] !== '' && f[1] != null && !/^\s*\|\s*$/.test(f[1]));
  const stats = [[l.beds, 'Beds'], [l.baths, 'Baths'], [num(l.sqft), 'Sq Ft'], [l.yr, 'Built'],
    [l.lotsqft > 1000 ? num(l.lotsqft) : (l.garage ? l.garage : ''), l.lotsqft > 1000 ? 'Lot Sq Ft' : 'Car Garage'],
    [l.psf ? '$' + Math.round(sold && l.soldPrice && l.sqft ? l.soldPrice / l.sqft : l.psf) : '', 'Per Sq Ft']].filter(s => s[0]);
  const chipCls = sold ? ' sold' : (forSaleNow ? '' : ' uc');
  const chipTxt = [l._label, model, comm || city].filter(Boolean).join(' | ');
  const desc = `${addr}, ${city} AZ | ${l.beds} bed, ${l.baths} bath, ${num(l.sqft)} sq ft | ${money(price)} | Lona King & Billy Heinzman, HomeSmart`;
  const flyer = hasFlyer(l._slug) ? `/flyers/${l._slug}.pdf` : '';
  const smsTo = (n, who) => `sms:${n}?&body=` + encodeURIComponent(`Hi ${who}, I would like to see ${addr}. ${l._url}`);
  const fp = l.mls && fs.existsSync(path.join(ROOT, 'images', 'listings-floorplans', l.mls + '.jpg')) ? `/images/listings-floorplans/${l.mls}.jpg` : '';
  const ms = comm === 'Sun City West' ? modelSales(l) : null;
  const libUrl = cl ? cl.base + cl.plans + (l.model ? '?model=' + encodeURIComponent(String(l.model).split(/\s/)[0]) : '') : '';
  const navs = [['home', 'The Home'], ['photos', 'Photos'], ['plan', 'Floor Plan'], ['details', 'Details'], ['location', 'Map'], [sold ? 'contact' : 'showings', sold ? 'Contact' : 'Showings']]
    .filter(n => n[0] !== 'location' || (l.lat && l.lon));
  const ld = {
    '@context': 'https://schema.org', '@type': 'RealEstateListing',
    name: `${addr}, ${city} AZ ${l.zip || ''}`.trim(), url: l._url, description: l.remarks || '',
    image: pics.slice(0, 20).map(p => p.startsWith('http') ? p : SITE + p),
    offers: { '@type': 'Offer', price: price, priceCurrency: 'USD', availability: sold ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock' },
    about: { '@type': l.dwelling && /condo|apartment/i.test(l.dwelling) ? 'Apartment' : 'SingleFamilyResidence',
      numberOfRooms: l.beds || undefined, numberOfBedrooms: l.beds || undefined, numberOfBathroomsTotal: l.baths || undefined,
      floorSize: l.sqft ? { '@type': 'QuantitativeValue', value: l.sqft, unitCode: 'FTK' } : undefined, yearBuilt: l.yr || undefined,
      address: { '@type': 'PostalAddress', streetAddress: addr, addressLocality: city, addressRegion: 'AZ', postalCode: l.zip || '', addressCountry: 'US' },
      geo: l.lat && l.lon ? { '@type': 'GeoCoordinates', latitude: l.lat, longitude: l.lon } : undefined },
    broker: { '@type': 'RealEstateAgent', name: 'Lona King & Billy Heinzman | HomeSmart', telephone: '+1-623-203-6271', url: SITE }
  };
  const ldTag = `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
  const galShown = pics.slice(0, 9);
  const html = `${HEAD(`${addr}, ${city} AZ | ${money(price)} | Lona King & Billy Heinzman`, desc, pics[0], l._url)}
${ldTag}
<style>${CSS}</style></head><body>
<header class="top"><div class="in"><a class="brand" href="/our-listings.html"><b>Lona King &amp; Billy Heinzman</b><small>HomeSmart | Retirement community specialists</small></a>
<nav class="secnav">${navs.map(n => `<a href="#${n[0]}">${n[1]}</a>`).join('')}<a href="/our-listings.html">All Listings</a></nav>
<a class="topcall" href="tel:+14802973830">(480) 297-3830</a></div></header>

<div class="herowrap"><div class="hero" id="home" ${pics[0] ? `style="background-image:url('${esc(pics[0])}')"` : ''}><div class="in">
 <span class="chip${chipCls}">${esc(chipTxt)}</span>
 <h1>${esc(addr)}</h1>
 <div class="sub">${esc(city)}, AZ ${esc(l.zip || '')}${l.mls ? ' | MLS ' + esc(l.mls) : ''}</div>
 ${extra.tagline ? `<div class="tag">${esc(extra.tagline)}</div>` : ''}
 <div class="row">
  <div class="price">${sold ? 'Sold ' : ''}${money(price)}${!sold && l.psf ? `<small>$${Math.round(l.psf)} per sq ft</small>` : ''}</div>
  ${sold ? `<a class="btn o" href="/our-listings.html">See homes for sale now</a>` : `<a class="btn o" href="#showings">Schedule a showing</a>`}
  ${pics.length > 1 ? `<button class="btn ghost" onclick="lbOpen(0)">View all ${pics.length} photos</button>` : ''}
  ${l.homesUrl ? `<a class="btn ghost" href="${esc(l.homesUrl)}" target="_blank" rel="noopener">On Homes.com</a>` : ''}
 </div>
</div></div></div>
<div class="stats"><div class="in">${stats.map(s => `<div class="stat"><b>${esc(s[0])}</b><span>${s[1]}</span></div>`).join('')}</div></div>

<main class="wrap">
${sold ? `<div class="sold-note"><b>This home has sold.</b> Thank you for your interest. <a href="/our-listings.html">See the homes we have for sale now</a>, call us and we will tell you when a similar one comes up, or <a href="/sell.html?c=${({'Sun City West':'scw','The Grand':'sg','Sun City':'sc','Corte Bella':'cb'})[comm]||'scw'}">see what a home like yours is worth</a>.</div>` : ''}
<section><div class="two">
 <div class="story"><div class="eyebrow">About this home</div><h2>${esc(model ? 'The ' + model + ' on ' + addr.replace(/^\d+\s+[NSEW]?\s*/, '') : addr)}</h2>
  ${story.split(/(?<=[.!])\s+(?=[A-Z])/).reduce((a, s) => { const last = a[a.length - 1]; if (last && last.length < 260) a[a.length - 1] = last + ' ' + s; else a.push(s); return a; }, []).map(p => `<p>${esc(p)}</p>`).join('')}
 </div>
 <div class="card"><h3>At a glance</h3><table class="kv">${glance.slice(0, 11).map(f => `<tr><td>${f[0]}</td><td>${esc(f[1])}</td></tr>`).join('')}</table></div>
</div></section>

${hlAll.length ? `<section><div class="eyebrow">Why buyers notice this one</div><h2>What stands out</h2>
<ul class="hl">${hlAll.map(h => `<li>${esc(h)}</li>`).join('')}</ul>
${extra.updates && extra.updates.length ? `<div class="upd">${extra.updates.map(u => { const p = String(u).split('|'); return `<span><b>${esc(p[0].trim())}</b>${p[1] ? ' | ' + esc(p[1].trim()) : ''}</span>`; }).join('')}</div>` : ''}
</section>` : ''}

<section id="photos"><div class="eyebrow">Photo gallery</div><h2>${pics.length > 1 ? `All ${pics.length} photos` : 'Photos'}</h2>
${pics.length ? `<div class="gal">${galShown.map((p, i) => `<button onclick="lbOpen(${i})" aria-label="Open photo ${i + 1}"><img src="${esc(p)}" alt="${esc(addr)} photo ${i + 1}" loading="${i < 3 ? 'eager' : 'lazy'}">${i === galShown.length - 1 && pics.length > galShown.length ? `<span class="more">+${pics.length - galShown.length} more</span>` : ''}</button>`).join('')}</div>` : ''}
${pics.length < 6 ? `<div class="note">More photos are on the way. Call or text and we will send you the full set, or set up a private showing.</div>` : ''}
</section>

<section id="plan"><div class="fp">
 <div>${fp ? `<div class="fp-img" onclick="lbShow(['${fp}'],0)"><img src="${fp}" alt="Floor plan of ${esc(addr)}" loading="lazy"></div>` : (pics[1] ? `<div class="fp-img" onclick="lbOpen(1)"><img src="${esc(pics[1])}" alt="" loading="lazy"></div>` : '')}</div>
 <div><div class="eyebrow">Floor plan</div><h2>${model ? 'The ' + esc(model) + ' layout' : 'The layout'}</h2>
  <p>${fp ? 'This is the floor plan for this home. Tap it to enlarge.' : 'Ask us for the floor plan of this home, or open the original Del Webb plan in our floor plan library.'}${cl ? ' Our floor plan library lets you see room sizes and even place furniture before you visit.' : ''}</p>
  ${ms ? `<div class="snap"><div><b>${ms.total}</b><span>${esc(model || 'this model')} homes sold in Sun City West since ${ms.since}</span></div><div><b>${ms.lastYearCount}</b><span>sold in ${ms.lastYear}</span></div></div>` : ''}
  <div class="links">${libUrl ? `<a class="btn o" href="${libUrl}">Open in the floor plan library</a>` : ''}${cl ? `<a class="btn" href="${cl.base}${cl.plans}">More ${esc(comm)} floor plans</a>` : ''}</div>
  ${fp ? '' : `<p class="note">Del Webb plans were built in standard and reverse layouts and many homes have been updated since, so room sizes can differ. Ask Lona or Billy to walk you through it.</p>`}
 </div>
</div></section>

<section id="details"><div class="eyebrow">The details</div><h2>Property details</h2>
<div class="two">
 <div class="card"><table class="kv">${glance.map(f => `<tr><td>${f[0]}</td><td>${esc(f[1])}</td></tr>`).join('')}</table></div>
 <div>${cl ? `<div class="card"><h3>Living in ${esc(comm)}</h3><p style="font-size:15px">${esc(cl.blurb)}</p>
   <p style="font-size:13.5px;color:var(--muted);margin-top:10px">${esc(comm)} is a 55+ community. Confirm current age and occupancy rules, recreation fees and any HOA fees before you buy.</p>
   <div class="links"><a class="btn" href="${cl.base}${cl.fees}">Community fees</a><a class="btn" href="${cl.base}${cl.rec}">Rec centers</a><a class="btn" href="${cl.base}${cl.golf}">Golf</a></div></div>`
   : `<div class="card"><h3>Before you buy</h3><p style="font-size:15px">Fees, taxes and any HOA rules can change. Confirm current details with Lona or Billy before you buy.</p></div>`}
  ${solar && /Leased/.test(solar) ? `<p class="note">This home has leased solar. Ask Lona or Billy for the current lease payment and transfer terms.</p>` : ''}
 </div>
</div></section>

${l.lat && l.lon ? `<section id="location"><div class="eyebrow">Location</div><h2>Where it is</h2><div id="mapbox" style="height:380px;border-radius:10px;border:1px solid var(--border)"></div>
<div class="links"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}" target="_blank" rel="noopener">Get directions</a><a class="btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr + ', ' + city + ' AZ ' + (l.zip || ''))}" target="_blank" rel="noopener">Open in Google Maps</a></div></section>` : ''}

<section id="${sold ? 'contact' : 'showings'}"><div class="eyebrow">${sold ? 'Get in touch' : 'Private showings'}</div><h2>${sold ? 'Looking for a home like this one?' : 'Want to see it in person?'}</h2>
<div class="agents">
 <div class="agent"><img src="/lona-headshot.png" alt="Lona King" loading="lazy"><div><b>Lona King</b><div class="r">REALTOR&reg; | Senior specialist</div><div class="acts"><a class="btn o" href="tel:+16232036271">(623) 203-6271</a></div></div></div>
 <div class="agent"><img src="/billy-headshot.png" alt="Billy Heinzman" loading="lazy"><div><b>Billy Heinzman</b><div class="r">REALTOR&reg; | Tech and marketing</div><div class="acts"><a class="btn o" href="tel:+14802973830">(480) 297-3830</a></div></div></div>
</div>
${sold ? '' : `<div class="card lead" id="lead"><h3>Send us a note and we will set it up</h3>
 <form id="leadform" novalidate>
  <div class="lead-wants"><label><input type="radio" name="wants" value="showing" checked> Schedule a showing</label><label><input type="radio" name="wants" value="details"> Send me details</label><label><input type="radio" name="wants" value="question"> Ask a question</label></div>
  <input name="name" placeholder="Your name" autocomplete="name" required maxlength="120">
  <input name="phone" type="tel" placeholder="Phone" autocomplete="tel" maxlength="40">
  <input name="email" type="email" placeholder="Email" autocomplete="email" maxlength="160">
  <textarea name="message" rows="2" placeholder="Best times, questions (optional)" maxlength="2000"></textarea>
  <input name="company" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
  <button type="submit" class="btn o" style="width:100%;justify-content:center">Send to Lona &amp; Billy</button>
  <p class="lead-msg" id="leadmsg" role="status"></p>
 </form></div>`}
</section>

<section><div class="share">
 <div class="qr" id="qr" data-url="${l._url}"></div>
 <div><div class="eyebrow">Share this home</div><h2>Take ${esc(addr)} with you</h2>
  <p>Scan the code with a phone camera to open this page, or send it to someone helping you decide.</p>
  <div class="links"><button class="btn o" onclick="shareIt()">Share or copy link</button><a class="btn" id="qrdl" href="#" download="${l._slug}-qr.gif">Download QR code</a>${flyer ? `<a class="btn" href="${flyer}" target="_blank" rel="noopener" download="${l._slug}-flyer.pdf">Download flyer (PDF)</a>` : ''}<a class="btn" href="/our-listings.html#${l._slug}">Print a flyer</a>${l.homesUrl ? `<a class="btn" href="${esc(l.homesUrl)}" target="_blank" rel="noopener">See it on Homes.com</a>` : ''}</div>
  <p class="lead-msg" id="sharemsg"></p></div>
</div></section>
</main>
${FOOT(A.lastUpdated || '')}
${sold ? '' : `<div class="mbar"><a class="btn o" href="tel:+16232036271">Lona<br>(623) 203-6271</a><a class="btn o" href="tel:+14802973830">Billy<br>(480) 297-3830</a></div>`}
<div class="lb" id="lb" role="dialog" aria-modal="true" aria-label="Photo viewer"><button class="x" onclick="lbClose()" aria-label="Close">&times;</button><button class="p" onclick="lbStep(-1)" aria-label="Previous">&#8249;</button><img id="lbimg" alt=""><button class="n" onclick="lbStep(1)" aria-label="Next">&#8250;</button><div class="c" id="lbc"></div></div>
${QRLIB}${l.lat && l.lon ? `<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>` : ''}
<script>
var P=${JSON.stringify(pics)},LB=P,li=0;
function lbShow(list,i){LB=list;li=i;var b=document.getElementById('lb');b.classList.add('on');lbDraw();document.body.style.overflow='hidden';}
function lbOpen(i){lbShow(P,i);}
function lbDraw(){document.getElementById('lbimg').src=LB[li];document.getElementById('lbc').textContent=LB.length>1?(li+1)+' / '+LB.length:'';var s=LB.length>1?'':'none';document.querySelector('#lb .p').style.display=s;document.querySelector('#lb .n').style.display=s;}
function lbStep(d){li=(li+d+LB.length)%LB.length;lbDraw();}
function lbClose(){document.getElementById('lb').classList.remove('on');document.body.style.overflow='';}
document.addEventListener('keydown',function(e){if(!document.getElementById('lb').classList.contains('on'))return;if(e.key==='Escape')lbClose();if(e.key==='ArrowRight')lbStep(1);if(e.key==='ArrowLeft')lbStep(-1);});
(function(){var x0=null,el=document.getElementById('lb');el.addEventListener('touchstart',function(e){x0=e.touches[0].clientX;},{passive:true});el.addEventListener('touchend',function(e){if(x0===null)return;var dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>40)lbStep(dx<0?1:-1);x0=null;});el.addEventListener('click',function(e){if(e.target===el)lbClose();});})();
function shareIt(){var u=${JSON.stringify(l._url)},t=${JSON.stringify(addr + ' | ' + money(price))},m=document.getElementById('sharemsg');
 if(navigator.share){navigator.share({title:t,url:u}).catch(function(){});return;}
 if(navigator.clipboard){navigator.clipboard.writeText(u).then(function(){m.className='lead-msg ok';m.textContent='Link copied.';});}else{prompt('Copy this link:',u);}}
(function(){var el=document.getElementById('qr');if(window.qrcode){var q=qrcode(0,'M');q.addData(el.dataset.url);q.make();el.innerHTML=q.createSvgTag({cellSize:4,margin:0,scalable:true});document.getElementById('qrdl').href=q.createDataURL(12,4);}})();
${sold ? '' : `(function(){
 var f=document.getElementById('leadform'); if(!f) return; var m=document.getElementById('leadmsg');
 var src=(location.pathname.match(/^\\/q\\/([a-z0-9-]+)\\//)||[])[1]||'web';
 f.addEventListener('submit',function(e){
  e.preventDefault(); if(f.company.value) return;
  var d={name:f.name.value.trim(),phone:f.phone.value.trim()||null,email:f.email.value.trim()||null,
   message:f.message.value.trim()||null,wants:(f.querySelector('input[name=wants]:checked')||{}).value||'showing',
   listing_slug:${JSON.stringify(l._slug)},listing_mls:${JSON.stringify(l.mls)},listing_addr:${JSON.stringify(addr)},source:src,page_url:location.href.slice(0,300)};
  if(!d.name||(!d.phone&&!d.email)){m.className='lead-msg err';m.textContent='Please add your name and a phone or email.';return;}
  var b=f.querySelector('button');b.disabled=true;b.textContent='Sending...';
  fetch(${JSON.stringify(SUPA_URL + '/rest/v1/web_leads')},{method:'POST',headers:{'apikey':${JSON.stringify(SUPA_KEY)},'Authorization':'Bearer '+${JSON.stringify(SUPA_KEY)},'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify(d)})
  .then(function(r){ if(!r.ok) throw 0;
    fetch(${JSON.stringify('https://formsubmit.co/ajax/' + LEAD_EMAIL)},{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},
     body:JSON.stringify({_subject:'Website lead: '+d.listing_addr+' ('+d.wants+')',_template:'table',Name:d.name,Phone:d.phone||'',Email:d.email||'',Wants:d.wants,Home:d.listing_addr+' | MLS '+d.listing_mls,Message:d.message||'',Came_from:d.source,Page:d.page_url})}).catch(function(){});
    if(window.va) window.va('event',{name:'lead'});
    f.reset(); m.className='lead-msg ok'; m.textContent='Thank you! Lona or Billy will be in touch shortly.'; b.textContent='Sent';
  }).catch(function(){ b.disabled=false; b.textContent='Send to Lona & Billy'; m.className='lead-msg err'; m.textContent='Sorry, that did not go through. Please call or text Billy at 480-297-3830.'; });
 });
})();`}
${l.lat && l.lon ? `if(window.L){var mp=L.map('mapbox',{scrollWheelZoom:false}).setView([${l.lat},${l.lon}],15);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; OpenStreetMap'}).addTo(mp);L.marker([${l.lat},${l.lon}]).addTo(mp).bindPopup(${JSON.stringify(esc(addr))});}` : ''}
</script></body></html>`;
  fs.writeFileSync(path.join(OUT, l._slug + '.html'), html);
}
function slug2(l) { return l._slug; }


// ---- printable QR sheet (white page, thin lines, light on ink) -----------------
const forSale = homes.filter(l => l._bucket !== 'recentClosings');
const tiles = [{ t: 'All our listings', s: 'Full portfolio', u: `${SITE}/our-listings.html` }]
  .concat(forSale.map(l => ({ t: prettyAddr(l.addr), s: `${community(l) || cityOf(l)} | ${money(l.price)} | ${l._label}`, u: `${SITE}/q/sign/${l._slug}` })));
fs.writeFileSync(path.join(OUT, 'qr-sheet.html'), `<!DOCTYPE html><html><head><meta charset="utf-8"><title>QR codes | Our Listings</title><meta name="robots" content="noindex"><style>
body{font-family:Helvetica,Arial,sans-serif;margin:24px;color:#2a2a2a}h1{font-weight:400;font-size:22px;margin:0 0 4px}p{color:#7a6e60;margin:0 0 18px;font-size:13px}
.g{display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid #ccc;border-left:1px solid #ccc}
.t{border-right:1px solid #ccc;border-bottom:1px solid #ccc;padding:16px;text-align:center;font-size:12px;break-inside:avoid}
.q{width:150px;height:150px;margin:0 auto 8px}.q svg{width:100%;height:100%;display:block}.t b{font-size:14px;display:block;margin-bottom:2px}.u{color:#c8622a;font-size:10px;margin-top:4px;word-break:break-all}
@media print{body{margin:.4in}}</style></head><body>
<h1>Our Listings | QR codes</h1><p>Lona King 623-203-6271 | Billy Heinzman 480-297-3830 | HomeSmart | printed from hometownaz.com/homes/qr-sheet</p>
<div class="g">${tiles.map(t => `<div class="t"><div class="q" data-url="${t.u}"></div><b>${esc(t.t)}</b><div>${esc(t.s)}</div><div class="u">${esc(t.u.replace('https://', ''))}</div></div>`).join('')}</div>
${QRLIB}<script>document.querySelectorAll('[data-url]').forEach(function(el){var q=qrcode(0,'M');q.addData(el.dataset.url);q.make();el.innerHTML=q.createSvgTag({cellSize:4,margin:2,scalable:true});});</script></body></html>`);

fs.writeFileSync(path.join(OUT, 'index.html'), `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=/our-listings.html"><link rel="canonical" href="${SITE}/our-listings.html"><title>Our Listings</title></head><body><a href="/our-listings.html">Our Listings</a></body></html>`);

// Small data file for the homepage ticker: only OUR listings, already patched.
// Saves the homepage from downloading the full 1.2 MB data-listings.js.
const slim = l => ({ mls: l.mls, addr: l.addr, price: l.price, beds: l.beds, baths: l.baths, sqft: l.sqft,
  model: l.model, soldPrice: l.soldPrice, closeDate: l.closeDate, isOurListing: true, url: '/homes/' + l._slug });
const OURS = { lastUpdated: A.lastUpdated || '', active: [], ucb: [], pending: [], comingSoon: [], recentClosings: [] };
for (const l of homes) (OURS[l._bucket] = OURS[l._bucket] || []).push(slim(l));
fs.writeFileSync(path.join(OUT, 'ours-data.js'), '// generated by build-homes.js | our listings only (homepage ticker)\nvar ACTIVE_LISTINGS = ' + JSON.stringify(OURS) + ';\n');

// flyer map for the Our Listings popup (keyed by slug)
const FLY = {};
for (const l of homes) if (hasFlyer(l._slug)) FLY[l._slug] = `/flyers/${l._slug}.pdf`;
fs.writeFileSync(path.join(OUT, 'flyers.js'), '// generated by build-homes.js\nwindow.HOME_FLYERS = ' + JSON.stringify(FLY) + ';\n');

// manifest used by the QR image export and for a quick sanity check
fs.writeFileSync(path.join(OUT, 'homes.json'), JSON.stringify(homes.map(l => ({
  slug: l._slug, url: l._url, mls: l.mls, addr: prettyAddr(l.addr), status: l._label, price: l.price,
  sold: l._bucket === 'recentClosings', community: community(l), city: cityOf(l), zip: l.zip || '',
  beds: l.beds, baths: l.baths, sqft: l.sqft, yr: l.yr, lotsqft: l.lotsqft, garage: l.garage, model: modelName(l),
  remarks: l.remarks || '', photos: localPhotos(l._slug)
})), null, 1));
console.log(`build-homes: ${homes.length} pages (${forSale.length} for sale, ${homes.length - forSale.length} sold) -> homes/`);
for (const l of forSale) console.log(`  ${l._label.padEnd(14)} ${l._url}${hasFlyer(l._slug) ? '   [flyer PDF]' : '   (no flyer yet)'}`);
