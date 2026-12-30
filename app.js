'use strict';
// Grubi: pick Woks of Life recipes, rate them, add 20 similar ones, and build one Weee shopping list.
// Recipe data comes from Woks of Life's own recipe cards. "Add 20" asks their site from this browser,
// only when tapped; nothing is copied in bulk.
const API = 'https://thewoksoflife.com/wp-json/wp/v2/';
const KEY = 'woks-picker-v1';   // from before the app was called Grubi; changing it would lose everyone's saved picks
const PANTRY_DEFAULT = ['water', 'salt', 'sugar', 'oil', 'light soy sauce', 'soy sauce', 'dark soy sauce', 'oyster sauce',
  'sesame oil', 'chili oil', 'rice vinegar', 'shaoxing wine', 'white pepper', 'cornstarch', 'baking soda', 'chicken stock',
  'sha cha sauce', 'chinese black vinegar', 'sesame paste', 'salt and pepper', 'jasmine rice'];
const PREP = {26344: ['Use boneless thighs in big chunks (about 2 lb for the recipe’s 2¼ lb of wings). Makes about 4 meals with rice.',
  'Stop reducing the sauce a few minutes early. It thickens in the fridge and when reheated.',
  'Keep the scallions out. Add them fresh when you reheat.', 'Store rice in its own container.',
  'Fridge 4 days, freezer about 2 months. Thaw in the fridge overnight.',
  'Reheat covered with a splash of water (microwave or pan), then add scallions.']};
const SKIP_COURSE = /dessert|sweet|bak|bread|pizza|drink|beverage|condiment|sauce|stock|dog|how to|holiday|appetizer|snack|dim sum|dumpling/i;

// ---------- small helpers ----------
const $ = s => document.querySelector(s);
function h(tag, a, ...kids) {
  const e = document.createElement(tag);
  if (a) for (const k in a) {
    const v = a[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
const dec = s => { const t = document.createElement('textarea'); t.innerHTML = String(s || '').replace(/<[^>]+>/g, ''); return t.value.trim(); };
const short = n => n.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+Recipe\b/i, '').replace(/\s+/g, ' ').trim();
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const thumb = u => u ? u.replace(/\.(jpe?g|png|webp)$/i, '-500x500.$1') : '';
function img(r, cls) {
  return h('img', {src: thumb(r.img), alt: '', loading: 'lazy', class: cls, onerror: e => { if (e.target.src !== r.img) e.target.src = r.img; }});
}

// ingredient names: one key per thing to buy
const DESC = /^(chopped|minced|raw|fresh|large|medium|small|thin|thinly|sliced|slices?|of|seedless|toasted|boneless|skinless|hot|warm|cold|a|handful|bunch|small to medium|to|1|2|serving|finely)\s+/;
const SYN = {'green onion': 'scallion', 'spring onion': 'scallion', 'sacha sauce': 'sha cha sauce', 'chinese vinegar': 'chinese black vinegar',
  'black vinegar': 'chinese black vinegar', 'chinkiang vinegar': 'chinese black vinegar', 'white pepper powder': 'white pepper',
  'ground white pepper': 'white pepper', 'vegetable oil': 'oil', 'canola oil': 'oil', 'neutral oil': 'oil', 'peanut oil': 'oil',
  'vegetable or canola oil': 'oil', 'avocado oil': 'oil', 'cooking oil': 'oil', 'shaoxing wine': 'shaoxing wine', 'chicken broth': 'chicken stock',
  'low sodium chicken stock': 'chicken stock', 'granulated sugar': 'sugar', 'kosher salt': 'salt', 'scallion': 'scallion', 'egg': 'egg'};
function clean(n) {
  let s = dec(n).toLowerCase().replace(/\(.*?\)/g, '').replace(/,.*$/, '').replace(/\s+/g, ' ').trim();
  let prev; do { prev = s; s = s.replace(DESC, ''); } while (s !== prev);
  return s;
}
function key(n) {
  let s = clean(n);
  s = s.split(' ').map(w => w.length > 3 && !/ss$/.test(w) ? w.replace(/oes$/, 'o').replace(/s$/, '') : w).join(' ');
  return SYN[s] || s;
}
const NICE = {oil: 'Cooking oil', scallion: 'Scallions', egg: 'Eggs'};
const nice = (k, n) => NICE[k] || cap(clean(n));

// amounts
const UF = {'½': .5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': .25, '¾': .75, '⅛': .125, '⅜': .375, '⅝': .625, '⅞': .875};
function num(a, lo) {
  if (a == null || a === '') return null;
  a = String(a).replace(/[½⅓⅔¼¾⅛⅜⅝⅞]/g, m => ' ' + UF[m]).trim();
  const parts = a.split(/\s*(?:-|–|to)\s*/); const p = lo && parts.length > 1 ? parts[0] : parts[parts.length - 1];
  let t = 0, ok = false;
  for (const w of p.split(/\s+/)) {
    if (/^\d+\/\d+$/.test(w)) { const [x, y] = w.split('/'); t += x / y; ok = true; }
    else if (/^\d*\.?\d+$/.test(w)) { t += +w; ok = true; }
  }
  return ok ? t : null;
}
const UNIT = {tablespoon: 'tbsp', tablespoons: 'tbsp', tbsp: 'tbsp', tbs: 'tbsp', teaspoon: 'tsp', teaspoons: 'tsp', tsp: 'tsp', cup: 'cup', cups: 'cup',
  pound: 'lb', pounds: 'lb', lb: 'lb', lbs: 'lb', ounce: 'oz', ounces: 'oz', oz: 'oz', g: 'g', gram: 'g', grams: 'g', kg: 'kg', ml: 'ml',
  clove: 'clove', cloves: 'clove', slice: 'slice', slices: 'slice', 'thin slices': 'slice'};
const unitKey = u => { u = (u || '').toLowerCase().replace(/\.$/, '').trim(); return UNIT[u] ?? u; };
function fmt(x) {
  if (x >= 10) return String(Math.round(x));
  const q = Math.round(x * 4) / 4, w = Math.floor(q), f = q - w;
  const fr = {0: '', .25: '¼', .5: '½', .75: '¾'}[f];
  return q === 0 ? '<¼' : (w ? w : '') + fr || '0';
}
function amountText(tot) {
  const t = Object.assign({}, tot), out = [];
  if (t.lb || t.oz) { const oz = (t.oz || 0) + (t.lb || 0) * 16; delete t.lb; delete t.oz; out.push(oz >= 16 ? fmt(oz / 16) + ' lb' : fmt(oz) + ' oz'); }
  if (t.g || t.kg) { const g = (t.g || 0) + (t.kg || 0) * 1000; delete t.g; delete t.kg; out.push(g >= 1000 ? fmt(g / 1000) + ' kg' : Math.round(g) + ' g'); }
  if (t.tsp || t.tbsp || t.cup) {
    const tsp = (t.tsp || 0) + (t.tbsp || 0) * 3 + (t.cup || 0) * 48; delete t.tsp; delete t.tbsp; delete t.cup;
    out.push(tsp >= 36 ? fmt(tsp / 48) + ' cup' : tsp >= 3 ? fmt(tsp / 3) + ' tbsp' : fmt(tsp) + ' tsp');
  }
  for (const [u, v] of Object.entries(t)) {
    if (!u) { out.push(fmt(v)); continue; }
    const plural = v !== 1 && /^(clove|slice)$/.test(u) ? u + 's' : u;
    out.push(fmt(v) + ' ' + plural);
  }
  return out.join(' + ');
}
const CATS = [
  ['Sauces & seasonings', /\b(sauce|oil|vinegar|wine|paste|powder|seasoning|salt|sugar|stock|broth|extract|flakes|peppercorns?|spice|msg|honey|syrup|white pepper|black pepper|sesame seeds?|butter)\b/],
  ['Meat & seafood', /\b(chicken|beef|pork|shrimp|prawns?|fish|salmon|cod|tilapia|lamb|duck|steak|belly|sausage|bacon|ham|scallops?|squid|crab|clams?|mussels?|lobster|turkey|ribs?|wings?|thighs?|breast)\b/],
  ['Noodles, rice & dry goods', /\b(noodles?|rice|flour|starch|cornstarch|wrappers?|spaghetti|pasta|vermicelli|bread|panko|baking soda)\b/],
  ['Eggs & tofu', /\b(eggs?|tofu|bean curd|yuba)\b/],
  ['Produce', /\b(scallions?|onions?|shallots?|garlic|ginger|cabbage|bok choy|choy|mushrooms?|enoki|shiitake|peppers?|tomato(es)?|cucumbers?|spinach|cilantro|carrots?|potato(es)?|chives?|lettuce|broccoli|sprouts?|eggplants?|celery|corn|basil|limes?|lemons?|chil(i|ies|e|es)|jalapeños?|zucchini|beans?|peas?|lotus|radish|daikon|greens|kale|leeks?|squash|herbs?|mint)\b/],
  ['Other', /./]];
const catOf = n => CATS.find(c => c[1].test(clean(n)))[0];

// ---------- state ----------
let S = load(), filter = 'all', view = 'r';
function load() {
  let s; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  s = s || {}; s.recipes = s.recipes || {}; s.picks = s.picks || {}; s.seen = s.seen || [];
  s.pantry = s.pantry || PANTRY_DEFAULT.map(key);
  s.set = Object.assign({people: 1, meals: 2, weeks: 1, portion: 'main'}, s.set || {});
  // seed recipes get Woks of Life's latest data, but keep your own rating
  for (const r of (window.SEED || [])) { const old = s.recipes[r.id]; s.recipes[r.id] = Object.assign({}, r, old && 'rating' in old ? {rating: old.rating} : {}); }
  return s;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
const all = () => Object.values(S.recipes);
const picked = () => Object.entries(S.picks).map(([id, b]) => [S.recipes[id], b]).filter(x => x[0]);

// ---------- how long it lasts ----------
function mealsOf(r, b) { const s = num(String(r.serv)) || 2; return (s <= 2 || S.set.portion === 'shared') ? s * b : s * b * 2 / 3; }
function meals() { let m = 0; for (const [r, b] of picked()) m += mealsOf(r, b); return m; }

// ---------- Weee packs ----------
// weee.js (built by tools/weee.py) has, for each fresh ingredient, the cheapest Weee pack per pound (or per egg)
const WEEE = window.WEEE || {items: []};
const WI = WEEE.items.map(x => Object.assign({}, x, {re: new RegExp(x.m, 'i'), h: x.h || {}}));
const SWAP = {26344: {'chicken-wings': 'chicken-thigh', 'thai-basil': 'scallion'}};   // Three Cup Chicken: thighs, scallions
const rawName = n => dec(n).toLowerCase().replace(/\(.*?\)/g, '').replace(/,.*$/, '').replace(/\s+/g, ' ').trim();
// the Weee item for a recipe line, and whether it was swapped (Three Cup Chicken's wings become thighs)
function wMatch(n, rid) {
  const s = rawName(n);
  for (const [from, to] of Object.entries(SWAP[rid] || {})) { const f = WI.find(x => x.k === from), t = WI.find(x => x.k === to); if (f && t && f.re.test(s)) return [t, true]; }
  return [WI.find(x => x.re.test(s)) || null, false];
}
const wItem = (n, rid) => wMatch(n, rid)[0];
const PROTEIN = /^(shrimp|chicken|ground|pork|flank|fish|eggs|firm-tofu|soft-tofu)/;
const GR = {lb: 453.6, oz: 28.35, g: 1, kg: 1000};
const COUNT = /^(|large|medium|small|whole|pieces?|stalks?|heads?|count|bulbs?|knobs?|fillets?)$/;
// how much of the pack one batch uses, in the pack's unit (grams, or eggs)
function useOf(i, it) {
  const a = num(i.a, true), u = unitKey(i.u), h = it.h, eg = h.base === 'ct';
  if (a == null) return i.a ? null : h.garnish ? (eg ? 1 : h.garnish) : null;
  let g = GR[u] ? a * GR[u] : u === 'tbsp' ? h.tbsp && a * h.tbsp : u === 'tsp' ? h.tbsp && a * h.tbsp / 3 : u === 'cup' ? h.cup && a * h.cup
    : u === 'clove' ? h.clove && a * h.clove : u === 'slice' ? h.slice && a * h.slice : u === 'inch' ? h.inch && a * h.inch
    : u === 'bunch' ? h.bunch && a * h.bunch : COUNT.test(u) ? (eg ? a : h.each && a * h.each) : null;
  if (!g) return null;
  return eg && !COUNT.test(u) ? g / h.each : g;
}
const grams = (q, it) => it.h.base === 'ct' ? q * it.h.each : q;
function packs() {
  const P = picked(), items = new Map(), uses = {};
  for (const [r, b] of P) {
    uses[r.id] = [];
    for (const i of r.ing) {
      if (i.o) continue;
      const it = wItem(i.n, r.id); if (!it) continue;
      let e = items.get(it.k); if (!e) items.set(it.k, e = {it, need: 0, rec: new Set(), unknown: false});
      e.rec.add(short(r.name));
      const q = useOf(i, it);
      if (q == null) { e.unknown = true; continue; }
      e.need += q * b; uses[r.id].push({k: it.k, q});
    }
  }
  for (const e of items.values()) {
    const p = e.it.p; if (!p) continue;
    e.n = Math.max(1, Math.ceil(e.need / p.size - .12)); e.bought = e.n * p.size; e.cost = e.n * p.price; e.left = Math.max(0, e.bought - e.need);
  }
  // how far the packs stretch: each recipe is counted by its main ingredient (its meat, seafood, eggs or tofu, else its biggest
  // vegetable or noodles), assuming you top up the cheap extras; a pack shared by two recipes is split between them
  let packMeals = 0; const stretch = {};
  for (const [r, b] of P) {
    let main = null, mv = 0;
    for (const u of uses[r.id]) {
      const e = items.get(u.k), g = grams(u.q, e.it); if (g < 100 && !PROTEIN.test(u.k)) continue;
      // the main ingredient is the one you spend the most on (shrimp, not the eggs, in Shrimp and Eggs)
      const v = (e.it.p ? u.q / e.it.p.size * e.it.p.price : 0) + (PROTEIN.test(u.k) ? 1e6 : 0); if (v > mv) { mv = v; main = e; }
    }
    const x = main && main.it.p && main.need > 0 ? Math.max(1, main.bought / main.need) : 1;
    stretch[r.id] = {times: b * x, by: x > 1 ? main : null};
    packMeals += mealsOf(r, b * x);
  }
  return {items, stretch, packMeals};
}
const lbs = g => g >= 453 ? fmt(g / 453.6) + ' lb' : fmt(g / 28.35) + ' oz';
const amtOf = (q, it) => it.h.base === 'ct' ? fmt(q) + (Math.round(q) === 1 ? ' egg' : ' eggs') : lbs(q);
const perUnit = p => p.unit === 'ct' ? '$' + (p.price / p.size).toFixed(2) + ' an egg' : p.est ? '' : '$' + (p.price / p.size * 453.6).toFixed(2) + '/lb';
const money = x => '$' + x.toFixed(2);
const timesText = x => { const q = Math.floor(x * 2 + 1e-9) / 2; return '×' + (Math.floor(q) || '') + (q % 1 ? '½' : ''); };
function dur(d) {
  if (d < 1) return 'less than a day';
  if (d < 6.5) { const n = Math.round(d); return 'about ' + n + ' day' + (n === 1 ? '' : 's'); }
  const w = Math.round(d / 7 * 2) / 2;
  return 'about ' + (w === Math.floor(w) ? w : (Math.floor(w) || '') + '½') + ' week' + (w > 1 ? 's' : '');
}
const ppl = p => p === 1 ? '1 person' : p + ' people';

// ---------- recipes view ----------
function visible() {
  const q = $('#q').value.trim().toLowerCase();
  let list = all().filter(r => {
    if (filter === 'hidden') return r.rating === 'nope';
    if (r.rating === 'nope') return false;
    if (filter === 'loved') return r.rating === 'love';
    if (filter === 'new') return r.src === 'added' && !r.rating;
    if (filter === 'picked') return !!S.picks[r.id];
    return true;
  });
  if (q) list = list.filter(r => r.name.toLowerCase().includes(q) || r.ing.some(i => clean(i.n).includes(q)));
  const rank = r => r.rating === 'love' ? 0 : r.rating === 'fine' ? 1 : 2;
  return list.sort((a, b) => rank(a) - rank(b) || (b.added || 0) - (a.added || 0) || (a.rank || 0) - (b.rank || 0));
}
function card(r) {
  const p = !!S.picks[r.id];
  const rate = (k, label, txt) => h('button', {class: 'rate ' + k, 'aria-pressed': String(r.rating === k), 'aria-label': label + ': ' + short(r.name), title: label,
    onclick: () => { r.rating = r.rating === k ? null : k; if (k === 'nope' && r.rating) delete S.picks[r.id]; save(); refresh(r.id); }}, txt);
  return h('article', {class: 'card' + (p ? ' picked' : ''), 'data-id': r.id},
    img(r),
    h('div', {class: 'b'},
      r.src === 'added' && !r.rating ? h('span', {class: 'new', text: 'NEW'}) : null,
      h('h3', null, h('a', {href: r.url, target: '_blank', rel: 'noopener', title: r.name}, short(r.name))),
      h('p', {class: 'meta', text: [+r.time > 0 ? r.time + ' min' : '', +num(String(r.serv)) > 0 ? 'serves ' + r.serv : ''].filter(Boolean).join(' · ')}),
      r.why ? h('p', {class: 'why', text: r.why}) : null,
      r.note ? h('p', {class: 'note', text: r.note}) : null,
      PREP[r.id] ? h('details', {class: 'prep'}, h('summary', null, 'Meal prep tips'), h('ul', null, PREP[r.id].map(t => h('li', null, t)))) : null,
      h('div', {class: 'acts'},
        h('button', {class: 'pick', 'aria-pressed': String(p), onclick: () => { if (S.picks[r.id]) delete S.picks[r.id]; else S.picks[r.id] = 1; save(); refresh(r.id); }}, p ? '✓ This week' : '+ This week'),
        rate('love', 'Make again', '♥'), rate('fine', 'It was fine', 'OK'), rate('nope', 'Not for me', '✕'))));
}
function chips() {
  const n = {all: all().filter(r => r.rating !== 'nope').length, loved: all().filter(r => r.rating === 'love').length,
    new: all().filter(r => r.src === 'added' && !r.rating).length, picked: picked().length, hidden: all().filter(r => r.rating === 'nope').length};
  const L = [['all', 'All'], ['loved', '♥ Loved'], ['new', 'New'], ['picked', 'This week'], ['hidden', 'Hidden']];
  $('#flt').replaceChildren(...L.filter(([k]) => k === 'all' || n[k] || filter === k).map(([k, t]) =>
    h('button', {class: 'ghost', 'aria-pressed': String(filter === k), onclick: () => { filter = k; renderGrid(); }}, t + ' ' + n[k])));
}
function renderGrid() {
  chips();
  const list = visible();
  $('#grid').replaceChildren(...(list.length ? list.map(card) : [h('p', {class: 'empty', text: filter === 'new' ? 'No new recipes yet. Tap “Add 20 like what I love”.' : 'Nothing here.'})]));
}
function refresh(id) {
  const old = document.querySelector('.card[data-id="' + id + '"]');
  if (old) { const keep = visible().some(r => String(r.id) === String(id)); keep ? old.replaceWith(card(S.recipes[id])) : old.remove(); }
  chips(); renderBar(); if (view === 'w') renderWeek();
}

// ---------- shopping list ----------
function shop() {
  const m = new Map();
  const W = packs();
  for (const [r, b] of picked()) for (const i of r.ing) {
    const [it, sw] = wMatch(i.n, r.id), k = sw ? key(it.label) : key(i.n); if (!k) continue;
    let e = m.get(k);
    if (!e) { e = {k, name: sw ? it.label : nice(k, i.n), cat: catOf(sw ? it.label : i.n), tot: {}, lo: {}, raw: [], some: false, rec: new Set(), rids: new Set(), opt: true}; m.set(k, e); }
    if (it && !e.pk && !i.o) { const w = W.items.get(it.k); if (w && w.it.p) e.pk = w; }
    if (sw) (e.swaps = e.swaps || new Set()).add(clean(i.n).replace(/ or .*$/, '') + ' in ' + short(r.name));
    if (!i.o) e.opt = false;
    e.rec.add(short(r.name)); e.rids.add(r.id);
    const n = num(i.a);
    if (n != null) { const u = unitKey(i.u); e.tot[u] = (e.tot[u] || 0) + n * b; e.lo[u] = (e.lo[u] || 0) + num(i.a, true) * b; }
    else if (i.a) e.raw.push(dec(i.a + (i.u ? ' ' + i.u : '')));
    else e.some = true;
  }
  for (const e of m.values()) {
    const hi = amountText(e.tot), lo = amountText(e.lo);
    e.amt = [lo && lo !== hi ? rangeText(lo, hi) : hi, ...e.raw].filter(Boolean).join(' + ');
    e.have = S.pantry.includes(e.k);
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
}
function rangeText(lo, hi) {
  const a = lo.match(/^([^ +]+)( [^+]+)?$/), b = hi.match(/^([^ +]+)( [^+]+)?$/);
  return a && b && (a[2] || '') === (b[2] || '') ? a[1] + '–' + b[1] + (a[2] || '') : lo + ' to ' + hi;
}
const weee = n => 'https://www.weee.com/en/search?keyword=' + encodeURIComponent(n);
const leftText = w => w.left > 0.1 * w.need && w.left >= (w.it.h.base === 'ct' ? 1 : 57) ? '\n  That leaves about ' + amtOf(w.left, w.it) + ' extra' : '';
const packLine = w => w.n + ' × ' + w.it.p.name + ' (' + money(w.it.p.price) + (perUnit(w.it.p) ? ', ' + perUnit(w.it.p) : '') + ')';
function toggleHave(k) { const i = S.pantry.indexOf(k); i >= 0 ? S.pantry.splice(i, 1) : S.pantry.push(k); save(); renderWeek(); }
function claudeText(items) {
  const st = S.set, days = packs().packMeals / (st.people * st.meals);
  return ['Fill my Weee cart for these Woks of Life recipes:',
    ...picked().map(([r, b]) => '- ' + short(r.name) + (b > 1 ? ' ×' + b : '') + ' (' + r.url + ')'), '', 'To buy:',
    ...items.filter(e => !e.have).map(e => '- ' + e.name + (e.amt ? ': ' + e.amt : '') + (e.opt ? ' (optional)' : '') + ' (' + [...e.rec].join(', ') + ')' +
      (e.pk ? '\n  Buy ' + packLine(e.pk) + ', ' + e.pk.it.p.url + leftText(e.pk) : '')), '',
    'Rules:',
    '- Buy the exact cut and item each recipe names. If it says "X or Y", buy X.',
    '- Only within that, take the cheapest per pound. The packs above were the cheapest on ' + WEEE.checked + '.',
    '- Buy the fewest packs or pieces that cover the amount. The low end of a range ("1½–1¾ lb") is enough.',
    '- Before adding anything, list at the top every change from this list: a different cut or product, the second choice of an "or", more packs or pieces, a pack much bigger than needed, anything left out. Say how much will be left over, in pounds. Wait for my OK.', '',
    'Already have: ' + (items.filter(e => e.have).map(e => e.name.toLowerCase()).join(', ') || 'nothing listed'), '',
    'With those packs, this should last ' + ppl(st.people) + ', ' + st.meals + ' meal' + (st.meals > 1 ? 's' : '') + ' a day, ' + dur(days) + '.'].join('\n');
}
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); const t = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => btn.textContent = t, 1600); }
  catch (e) { const ta = h('textarea', {class: 'cp', readonly: true, 'aria-label': 'Shopping list text'}); ta.value = text; btn.parentNode.after(ta); ta.select(); }
}
function seg(label, k, opts) {
  return h('div', {class: 'seg'}, h('span', {class: 'lbl', text: label}),
    h('div', {class: 'sg', role: 'group', 'aria-label': label}, opts.map(([v, t]) =>
      h('button', {'aria-pressed': String(S.set[k] === v), onclick: () => { S.set[k] = v; save(); renderWeek(); renderBar(); }}, t))));
}
function renderWeek() {
  const v = $('#v-w'), P = picked();
  if (!P.length) { v.replaceChildren(h('p', {class: 'empty', text: 'Nothing picked yet. Tap “+ This week” on the recipes you want to cook. Picked on another device? On that device, tap “Send to another device” at the bottom of the page, then open the link here.'})); return; }
  const st = S.set, W = packs(), per = st.people * st.meals, target = st.weeks * 7;
  const m0 = meals(), m = Math.max(m0, W.packMeals), days0 = m0 / per, days = m / per, ratio = days / target, more = m > m0 * 1.1;
  const max = Math.max(target * 1.6, days * 1.05), col = ratio < .9 ? 'var(--warn)' : ratio > 1.25 ? 'var(--accent)' : 'var(--good)';
  const short_ = Math.ceil(target * per - m), extra = Math.floor(m - target * per);
  const fresh = P.some(([r]) => r.ing.some(i => catOf(i.n) === 'Meat & seafood'));
  // the pack that adds the most extra food
  let big = null, bv = 0;
  for (const [r, b] of P) { const s = W.stretch[r.id], v = mealsOf(r, s.times - b); if (s.by && v > bv) { bv = v; big = s.by; } }
  const bigTxt = big ? ', mostly the ' + amtOf(big.left, big.it) + ' of ' + big.it.label.toLowerCase() + ' left from the ' + (big.it.h.base === 'ct' ? 'carton' + (big.n > 1 ? 's' : '') : lbs(big.it.p.size) + ' pack' + (big.n > 1 ? 's' : '')) : '';
  const verdict = ratio < .9 ? 'Too little: about ' + short_ + ' meal' + (short_ === 1 ? '' : 's') + ' short. Add a recipe or tap + to make one twice.'
    : ratio > 1.25 ? 'More than you need: about ' + extra + ' extra meals' + (more ? bigTxt : '') + '. Freeze the extra, or drop a recipe.'
    : 'About right for ' + (st.weeks === 1 ? '1 week' : st.weeks + ' weeks') + '.';
  const cookMore = more ? P.filter(([r, b]) => Math.floor(W.stretch[r.id].times + 1e-9) > b) : [];
  const alt = st.people === 1 ? 2 : 1;
  const items = shop(), buy = items.filter(e => !e.have), had = items.filter(e => e.have);
  const cats = CATS.map(c => c[0]).filter(c => buy.some(e => e.cat === c));
  const pk = w => {
    const p = w.it.p, used = w.need > 0 ? (w.left > 0.04 * w.bought ? 'about ' + amtOf(w.left, w.it) + ' left over' + (w.it.h.base !== 'ct' && p.est ? ' (sizes are a guess)' : '') : 'you use all of it') : '';
    return h('div', {class: 'pk'}, 'Buy ', h('b', null, w.n + ' × ' + p.name), ' · ' + money(w.n * p.price) + (perUnit(p) ? ' (' + perUnit(p) + ')' : '') + (used ? ' · ' + used : ''));
  };
  const row = (e, isHave) => h('div', {class: 'item'},
    h('button', {class: 'have', onclick: () => toggleHave(e.k), 'aria-label': (isHave ? 'Need ' : 'Already have ') + e.name}, isHave ? 'Need it' : 'Have it'),
    h('div', null, h('span', {class: 'n'}, e.name + ' '), h('span', {class: 'amt u', text: e.amt}), e.opt ? h('span', {class: 'u', text: ' (optional)'}) : null,
      !isHave && e.pk ? pk(e.pk) : null, e.swaps ? h('div', {class: 'u', text: 'Instead of the ' + [...e.swaps].join(', ') + ', as you make it'}) : null,
      h('div', {class: 'u', text: [...e.rec].join(', ')})),
    isHave ? h('span') : h('a', {class: 'weee', href: e.pk ? e.pk.it.p.url : weee(e.name), target: '_blank', rel: 'noopener', 'aria-label': (e.pk ? 'Open on Weee: ' : 'Search Weee for ') + e.name}, 'Weee ↗'));
  const priced = buy.filter(e => e.pk), cost = priced.reduce((a, e) => a + e.pk.cost, 0);
  const bCopy = h('button', {class: 'primary', onclick: e => copy(claudeText(items), e.currentTarget)}, 'Copy list for Claude');
  v.replaceChildren(
    h('div', {class: 'panel'}, h('h2', null, 'This week (' + P.length + ')'),
      h('div', {class: 'rows'}, P.map(([r, b]) => h('div', {class: 'row'}, img(r),
        h('div', null, h('b', null, h('a', {href: r.url, target: '_blank', rel: 'noopener'}, short(r.name))),
          h('span', {class: 'meta', text: 'serves ' + r.serv + (b > 1 ? ' · making it ' + b + ' times' : '')}),
          (s => s.by && Math.floor(s.times * 2 + 1e-9) / 2 > b ? h('span', {class: 'meta cov'}, 'What you buy covers ' + timesText(s.times) + ' (the ' + s.by.it.label.toLowerCase() + ' pack)',
            Math.floor(s.times + 1e-9) > b ? h('button', {class: 'ghost sm', onclick: () => { S.picks[r.id] = Math.min(6, Math.floor(s.times + 1e-9)); save(); renderWeek(); renderBar(); }}, 'Make ×' + Math.min(6, Math.floor(s.times + 1e-9))) : null) : null)(W.stretch[r.id])),
        h('div', {class: 'step'},
          h('button', {'aria-label': 'Make ' + short(r.name) + ' fewer times', onclick: () => { if (b <= 1) delete S.picks[r.id]; else S.picks[r.id] = b - 1; save(); renderWeek(); renderBar(); renderGrid(); }}, b <= 1 ? '✕' : '−'),
          h('span', {text: '×' + b}),
          h('button', {'aria-label': 'Make ' + short(r.name) + ' more times', onclick: () => { S.picks[r.id] = Math.min(6, b + 1); save(); renderWeek(); renderBar(); }}, '+')))))),
    h('div', {class: 'panel'}, h('h2', null, 'Will it last?'),
      h('div', {class: 'sets'},
        seg('Who’s eating', 'people', [[1, '1'], [2, '2'], [3, '3'], [4, '4']]),
        seg('Meals a day from these', 'meals', [[1, '1'], [2, '2'], [3, '3']]),
        seg('Shopping for', 'weeks', [[1, '1 week'], [2, '2 weeks'], [3, '3 weeks'], [4, '4 weeks']]),
        seg('Portions', 'portion', [['main', 'One dish is the meal'], ['shared', 'Shared with other dishes']])),
      h('p', {class: 'big', text: (more ? 'What you buy lasts ' : 'Lasts ') + ppl(st.people) + ' ' + dur(days)}),
      h('p', {class: 'meta', text: more
        ? 'Cooked as picked, the recipes make about ' + Math.round(m0) + ' meals (' + dur(days0) + '). Weee’s packs are bigger than the recipes need, so the food you bring home makes about ' + Math.round(m) + ' meals if you cook the rest the same way.'
        : 'About ' + Math.round(m) + ' meals in total. Weee’s packs match what the recipes need.'}),
      h('p', {class: 'meta', text: 'For ' + ppl(alt) + ': ' + dur(m / (alt * st.meals)) + '.'}),
      h('div', {class: 'track', role: 'img', 'aria-label': (more ? dur(days0) + ' as picked, ' : '') + dur(days) + ' of food from the packs, against ' + target + ' days you’re shopping for'},
        more ? h('div', {class: 'fill pale', style: 'width:' + Math.min(100, days / max * 100) + '%;background:' + col}) : null,
        h('div', {class: 'fill', style: 'width:' + Math.min(100, (more ? days0 : days) / max * 100) + '%;background:' + col}),
        h('div', {class: 'tick', style: 'left:' + (target / max * 100) + '%'})),
      h('div', {class: 'scale'}, h('span', null, '0'), h('span', {class: 'mark', style: 'left:' + (target / max * 100) + '%'}, '▲ ' + (st.weeks === 1 ? '1 week' : st.weeks + ' weeks')), h('span', null, Math.round(max) + ' days')),
      more ? h('p', {class: 'meta key'}, h('i', {class: 'sw', style: 'background:' + col}), 'cooked as picked  ', h('i', {class: 'sw pale', style: 'background:' + col}), 'what the packs can make') : null,
      h('p', {class: 'verdict', style: 'color:' + col, text: verdict}),
      cookMore.length && ratio <= 1.25 ? h('p', {class: 'meta', text: 'To use up the packs: ' + cookMore.map(([r]) => short(r.name) + ' ' + timesText(W.stretch[r.id].times)).join(', ') + '. Tap Make × on a recipe above.'}) : null,
      h('p', {class: 'meta', text: (st.portion === 'main' ? 'Woks of Life sizes recipes for a meal shared with other dishes, so when one dish is the whole meal, a recipe that serves 4 counts as about 3 meals.' : 'Counting servings as the recipes say.') +
        (fresh && st.weeks > 1 ? ' Fresh meat and seafood keep 1 to 2 days in the fridge, so freeze what you’ll cook later.' : '')})),
    h('div', {class: 'panel'}, h('h2', null, 'Buy on Weee'),
      h('p', {class: 'meta', text: buy.length + ' things to buy. For fresh food the list picks the cheapest pack per pound on Weee (checked ' + new Date(WEEE.checked + 'T12:00').toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) + '; prices change), and Weee ↗ opens it. For the rest, Weee ↗ searches Weee. Tap Have it for anything already at home.'}),
      priced.length ? h('p', {class: 'meta', text: 'Those ' + priced.length + ' packs come to about ' + money(cost) + '. Sauces and the rest aren’t counted.'}) : null,
      cats.map(c => [h('div', {class: 'cat', text: c}), buy.filter(e => e.cat === c).map(e => row(e, false))]),
      had.length ? h('details', {class: 'had'}, h('summary', null, 'Already have (' + had.length + ')'), had.map(e => row(e, true))) : null,
      h('div', {class: 'btns'}, bCopy, h('a', {class: 'ghost', href: 'https://www.weee.com/en/cart', target: '_blank', rel: 'noopener', style: 'text-decoration:none;align-self:center'}, 'Open Weee cart'),
        h('button', {class: 'ghost', onclick: () => { if (confirmClear()) { S.picks = {}; save(); renderWeek(); renderBar(); renderGrid(); } }}, 'Clear this week'))),
    h('p', {class: 'meta', text: 'Copy list for Claude, then paste it to Claude. Claude buys the item each recipe names, cheapest per pound, and asks before any change (another cut, more packs, leftovers).'}));
}
let clearArm = 0;
function confirmClear() { const now = Date.now(); if (now - clearArm < 3000) return true; clearArm = now; const b = [...document.querySelectorAll('#v-w .ghost')].pop(); if (b) { b.textContent = 'Tap again to clear'; setTimeout(() => { b.textContent = 'Clear this week'; }, 3000); } return false; }

// ---------- bar and tabs ----------
function renderBar() {
  const n = picked().length; $('#wk-n').textContent = n ? '(' + n + ')' : '';
  const bar = $('#bar'); bar.hidden = !n || view === 'w';
  if (n) { const st = S.set; $('#bar-t').textContent = n + ' recipe' + (n > 1 ? 's' : '') + ' · lasts ' + ppl(st.people) + ' ' + dur(Math.max(meals(), packs().packMeals) / (st.people * st.meals)); }
}
function show(v) {
  view = v;
  for (const t of ['r', 'w', 'm']) { $('#tab-' + t).setAttribute('aria-selected', String(v === t)); $('#v-' + t).hidden = v !== t; }
  if (v === 'w') renderWeek(); else if (v === 'm') renderMap(); else renderGrid();
  renderBar(); window.scrollTo(0, 0);
}

// ---------- Add 20 like what I love ----------
async function j(u) {
  const r = await fetch(u, {credentials: 'omit'});
  if (!r.ok) throw new Error('Woks of Life answered ' + r.status + '. Try again in a minute.');
  return r.json();
}
function toRecipe(d) {
  const c = d.recipe || {};
  return {id: d.id, name: dec(c.name), url: d.link, img: c.image_url, serv: c.servings, time: c.total_time,
    ing: (c.ingredients_flat || []).filter(i => i.type === 'ingredient' && i.name).map(i => Object.assign({t: i.id, n: dec(i.name), a: dec(i.amount), u: dec(i.unit)}, /optional/i.test(dec(i.notes) + ' ' + dec(i.name)) ? {o: 1} : {})),
    course: d.wprm_course || [], cuisine: d.wprm_cuisine || [], kw: d.wprm_keyword || []};
}
// words in the craving box that mean "fast", and filler words to ignore
const QUICK = /\b(quick|fast|easy|weeknight|simple)\b/gi;
const STOP = new Set(['and', 'or', 'with', 'the', 'a', 'an', 'some', 'something', 'want', 'craving', 'crave', 'like', 'food', 'dish', 'dishes', 'recipe', 'recipes', 'for', 'me', 'of', 'in']);
const SUGG = ['Spicy', 'Noodles', 'Soup', 'Beef', 'Chicken', 'Tofu', 'Seafood', 'Cold dishes', 'Quick'];
function craving() {
  const raw = $('#crave').value.trim();
  const quick = QUICK.test(raw); QUICK.lastIndex = 0;
  const words = [...new Set(raw.replace(QUICK, ' ').toLowerCase().replace(/[^\p{L}\p{N}\s,'-]/gu, ' ').split(/[,\s]+/).filter(w => w.length > 1 && !STOP.has(w)))].slice(0, 5);
  return {raw, quick, words};
}
function moreLabel() {
  const {raw} = craving();
  $('#more').textContent = raw ? 'Add 20: ' + (raw.length > 22 ? raw.slice(0, 21) + '…' : raw) : 'Add 20 like what I love';
  const have = raw.toLowerCase();
  for (const b of document.querySelectorAll('#sugg button')) b.setAttribute('aria-pressed', String(have.includes(b.textContent.toLowerCase())));
}
function suggestions() {
  $('#sugg').replaceChildren(...SUGG.map(w => h('button', {class: 'ghost', 'aria-pressed': 'false', onclick: () => {
    const el = $('#crave'), v = el.value, re = new RegExp('(^|[,\\s]+)' + w + '(?=$|[,\\s])', 'i');
    el.value = re.test(v) ? v.replace(re, '').replace(/^[,\s]+/, '') : (v.trim() ? v.trim() + ' ' : '') + w.toLowerCase();
    moreLabel();
  }}, w)));
}
async function addMore() {
  const btn = $('#more'), say = t => { $('#more-st').textContent = t; };
  const {raw, quick, words} = craving(), crave = words.length > 0, phrase = words.join(' ');
  btn.disabled = true;
  try {
    const W = r => r.rating === 'love' ? 3 : r.rating === 'fine' ? 1 : r.rating === 'nope' ? -2 : (S.picks[r.id] ? .5 : 0);
    const liked = all().filter(r => W(r) > 0);
    if (!crave && !liked.some(r => r.rating === 'love' || r.rating === 'fine')) throw new Error('Tap ♥ on a few recipes you’d make again first, or type what you’re craving.');
    say(crave ? 'Looking for “' + raw + '”…' : 'Looking at what you love…');
    const tw = {}, cw = {}, uw = {}; let tot = 0;
    for (const r of all()) {
      const w = W(r); if (!w) continue; if (w > 0) tot += w;
      for (const t of new Set(r.ing.map(i => i.t).filter(Boolean))) tw[t] = (tw[t] || 0) + w;
      for (const c of r.course || []) cw[c] = (cw[c] || 0) + w;
      for (const c of r.cuisine || []) uw[c] = (uw[c] || 0) + w;
    }
    const pos = Object.keys(tw).filter(t => tw[t] > 0).sort((a, b) => tw[b] - tw[a]).slice(0, 100);
    const [terms, courses] = await Promise.all([
      pos.length ? j(API + 'wprm_ingredient?per_page=100&include=' + pos.join(',') + '&_fields=id,name,count') : [],
      j(API + 'wprm_course?per_page=100&_fields=id,name')]);
    const idf = {}, tname = {};
    for (const t of terms) { idf[t.id] = Math.log(1430 / (1 + t.count)); tname[t.id] = dec(t.name); }
    // with a craving, only skip pet treats and how-tos (if you type "dessert", you get dessert)
    const bad = new Set(courses.filter(c => (crave ? /dog|how to/i : SKIP_COURSE).test(dec(c.name))).map(c => c.id));
    const F = 'id,link,title,wprm_course,wprm_cuisine,wprm_ingredient,recipe.total_time';
    const search = (s, p = 1) => j(API + 'wprm_recipe?per_page=100&page=' + p + '&search=' + encodeURIComponent(s) + '&_fields=' + F).catch(() => []);
    let lists, full = new Set(), hits = {};
    if (crave) {
      // the whole craving at once (every word must appear), then each word on its own
      const [a, b, ...each] = await Promise.all([search(phrase), search(phrase, 2), ...(words.length > 1 ? words.map(w => search(w)) : [])]);
      for (const c of [...a, ...b]) full.add(c.id);
      each.forEach(l => l.forEach(c => { hits[c.id] = (hits[c.id] || 0) + 1; }));
      lists = [a, b, ...each];
    } else {
      // the 6 most telling ingredients every time, plus 6 more that change with each tap so the button keeps finding new recipes
      const ranked = pos.filter(t => idf[t] != null && idf[t] > 1).sort((a, b) => tw[b] * idf[b] - tw[a] * idf[a]);
      const off = 6 + (6 * (S.batches || 0)) % Math.max(1, ranked.length - 6);
      const q = [...ranked.slice(0, 6), ...ranked.slice(off, off + 6)];
      say('Searching Woks of Life for recipes with ' + q.slice(0, 3).map(t => tname[t]).join(', ') + '…');
      lists = await Promise.all(q.map(t => j(API + 'wprm_recipe?per_page=100&wprm_ingredient=' + t + '&_fields=' + F)));
    }
    const have = new Set([...Object.keys(S.recipes), ...S.seen].map(String)), cand = new Map();
    for (const c of lists.flat()) if (!have.has(String(c.id))) cand.set(c.id, c);
    const wantsFriedRice = words.includes('fried') && words.includes('rice');
    const scored = [];
    for (const c of cand.values()) {
      const title = dec(c.title && c.title.rendered), lt = title.toLowerCase();
      if ((c.wprm_course || []).some(x => bad.has(x)) || (/fried rice/i.test(title) && !wantsFriedRice)) continue;
      const ing = c.wprm_ingredient || [];
      let s = 0; for (const t of ing) if (tw[t]) s += tw[t] * (idf[t] ?? 1);
      s /= Math.sqrt(Math.max(6, ing.length));
      if (tot) {
        s += (c.wprm_course || []).reduce((a, x) => a + (cw[x] || 0), 0) / tot * 1.5;
        s += (c.wprm_cuisine || []).reduce((a, x) => a + (uw[x] || 0), 0) / tot;
      }
      const tt = +((c.recipe || {}).total_time || 0);
      if (quick && tt > 30) continue;
      if (!crave && tt > 90) continue;
      if (tt && tt <= 20) s += 1; else if (tt && tt <= 35) s += .5; else if (tt > 60) s -= 3; else if (tt > 45) s -= 1;
      if (crave) {
        // how well it matches the craving counts most; your taste breaks ties
        const inTitle = words.filter(w => lt.includes(w)).length, h_ = hits[c.id] || 0;
        // every word must match; with 3 or more words, all but one is enough
        if (!full.has(c.id) && !(words.length >= 3 && h_ >= words.length - 1)) continue;
        s = (full.has(c.id) ? 4 : 0) + h_ * 1.5 + inTitle * 3 + s * .6;
      }
      let main = null, mv = 0; for (const t of ing) { const v = (tw[t] || 0) * (idf[t] || 0); if (v > mv) { mv = v; main = t; } }
      scored.push({c, s, main});
    }
    scored.sort((a, b) => b.s - a.s);
    const chosen = [], per = {};
    for (const x of scored) { if (!crave && x.main && (per[x.main] || 0) >= 4) continue; per[x.main] = (per[x.main] || 0) + 1; chosen.push(x); if (chosen.length === 26) break; }
    for (const x of scored) { if (chosen.length >= 26) break; if (!chosen.includes(x)) chosen.push(x); }
    if (!chosen.length) throw new Error(crave ? 'No new Woks of Life recipes match “' + raw + '”' + (quick ? ' under 30 minutes' : '') + '. Try fewer or different words.' : 'No new recipes found this time. Try ♥ on a different kind of dish.');
    say('Getting ingredients and servings for ' + Math.min(20, chosen.length) + ' recipes…');
    const FF = 'id,link,wprm_course,wprm_cuisine,wprm_keyword,wprm_ingredient,recipe.name,recipe.image_url,recipe.servings,recipe.total_time,recipe.ingredients_flat';
    const det = await j(API + 'wprm_recipe?per_page=30&include=' + chosen.map(x => x.c.id).join(',') + '&_fields=' + FF);
    window.__addDebug = {words, quick, candidates: cand.size, scored: scored.length, chosen: chosen.length, details: det.length};
    const by = new Map(det.map(d => [d.id, d])), now = Date.now(), loved = all().filter(r => r.rating === 'love' || r.rating === 'fine');
    let n = 0;
    chosen.forEach((x, i) => {
      const d = by.get(x.c.id); if (!d || n >= 20) return;
      const r = toRecipe(d); r.src = 'added'; r.added = now; r.rank = i;
      const ids = new Set(d.wprm_ingredient || []);
      let best = null, bv = 0;
      for (const l of loved) { let v = 0; for (const t of new Set(l.ing.map(i => i.t))) if (ids.has(t)) v += (idf[t] || 0) * (l.rating === 'love' ? 2 : 1); if (v > bv) { bv = v; best = l; } }
      r.why = crave || quick ? 'For “' + raw + '”' : best ? 'Like ' + short(best.name) : '';
      S.recipes[r.id] = r; S.seen.push(r.id); n++;
    });
    if (!crave) S.batches = (S.batches || 0) + 1;
    save(); filter = 'new'; renderGrid(); renderBar();
    say(crave || quick ? 'Added ' + n + ' recipe' + (n === 1 ? '' : 's') + ' for “' + raw + '”' + (n < 20 ? ', all the new ones Woks of Life has' + (words.length > 1 ? '. Fewer words find more' : '') : '') + '. They’re at the top of New.'
      : 'Added ' + n + ' recipes. They’re under New. Tap ♥, OK or ✕ on them so the next 20 fit you better.');
  } catch (e) {
    say(e.message && !/Failed to fetch|NetworkError|Load failed/i.test(e.message) ? e.message : 'Couldn’t reach Woks of Life. Check your connection and try again.');
  } finally { btn.disabled = false; }
}

// ---------- map: this week's recipes and what they share ----------
const MG = {buy: {n: 'To buy', c: '#378ADD'}, home: {n: 'Already have', c: '#1D9E75'}, opt: {n: 'Optional', c: '#9a988f'}};
let mpin = null, mmode = null, mhl = () => {}, mclr = () => {}, mdata = null;
const mst = e => e.have ? 'home' : e.opt ? 'opt' : 'buy';
const cut = (t, n) => t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
function mapData() {
  const E = shop(), R = picked().map(([r, b]) => ({id: r.id, name: short(r.name), r, b, ing: E.filter(e => e.rids.has(r.id))}));
  const groups = ['buy', 'home', 'opt'].map(k => [k, E.filter(e => mst(e) === k).sort((a, b) => b.rids.size - a.rids.size || a.name.localeCompare(b.name))]).filter(g => g[1].length);
  return {R, E, groups};
}
const muses = (t, k) => t === 'r' ? mdata.R.find(x => x.id === k).ing.map(e => e.k) : mdata.R.filter(x => x.ing.some(e => e.k === k)).map(x => x.id);
function mread(t, k) {
  const ro = $('#m-ro'); ro.replaceChildren();
  if (!t) { ro.textContent = mmode === 'm' ? 'Tap a recipe or an ingredient to see what connects to it.' : 'Hover or tap a recipe or an ingredient to see what connects to it. ↗ opens the recipe.'; return; }
  if (t === 'r') {
    const x = mdata.R.find(x => x.id === k);
    ro.append(h('a', {href: x.r.url, target: '_blank', rel: 'noopener'}, 'Open ' + x.name + ' ↗'), (x.b > 1 ? ' (×' + x.b + ')' : '') + ': ' + x.ing.map(e => e.name).join(', ') + '.');
  } else {
    const e = mdata.E.find(e => e.k === k);
    ro.append(e.name + (e.amt ? ' (' + e.amt + ' in all)' : '') + ', ' + MG[mst(e)].n.toLowerCase() + '. Used in ');
    muses(t, k).forEach((id, i, a) => { const x = mdata.R.find(x => x.id === id); ro.append(h('a', {href: x.r.url, target: '_blank', rel: 'noopener'}, x.name), i < a.length - 1 ? ', ' : '.'); });
  }
}
function mshow(t, k) { mhl(t, k); mread(t, k); }
function mclear() { mclr(); mread(); }
function mtap(t, k) { if (mpin && mpin[0] === t && mpin[1] === k) { mpin = null; mclear(); } else { mpin = [t, k]; mshow(t, k); } }
function mapMobile(v) {
  const nodes = {}, d = mdata;
  const grid = h('div', {class: 'm-g'}, d.R.map(x => { const c = h('div', {class: 'm-c'}, img(x.r),
    h('button', {onclick: () => mtap('r', x.id)}, h('b', {text: x.name}), h('small', {text: [x.r.time ? x.r.time + ' min' : '', x.ing.length + ' ingredients'].filter(Boolean).join(', ')})),
    h('a', {href: x.r.url, target: '_blank', rel: 'noopener', 'aria-label': 'Open ' + x.name}, '↗')); nodes['r:' + x.id] = c; return c; }));
  v.replaceChildren(grid, ...d.groups.flatMap(([k, list]) => [h('div', {class: 'm-h', text: MG[k].n}), ...list.map(e => {
    const b = h('button', {class: 'm-i', onclick: () => mtap('i', e.k)}, h('i', {class: 'm-dot', style: 'background:' + MG[k].c}), h('span', {text: e.name}),
      h('span', {class: 'c', text: e.rids.size + (e.rids.size === 1 ? ' recipe' : ' recipes')}));
    nodes['i:' + e.k] = b; return b; })]));
  mhl = (t, k) => { v.classList.add('on'); Object.values(nodes).forEach(n => n.classList.remove('hit')); nodes[t + ':' + k].classList.add('hit'); muses(t, k).forEach(o => nodes[(t === 'r' ? 'i:' : 'r:') + o].classList.add('hit')); };
  mclr = () => { v.classList.remove('on'); Object.values(nodes).forEach(n => n.classList.remove('hit')); };
}
function mapDesktop(v) {
  const NS = 'http://www.w3.org/2000/svg', d = mdata, s = document.createElementNS(NS, 'svg');
  s.setAttribute('width', '100%'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'This week’s recipes on the left, joined to their ingredients on the right');
  v.replaceChildren(s);
  const el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const txt = (p, x, y, t, o = {}) => { const e = el('text', {x, y, 'dominant-baseline': 'central', 'text-anchor': o.a || 'start', style: 'font-size:' + (o.s || 12) + 'px;font-weight:' + (o.w || 400) + ';fill:var(' + (o.c || '--text-primary') + ')'}, p); e.textContent = t; return e; };
  const pos = {}, rows = []; let y = 6; const H = 19;
  d.groups.forEach(([k, list]) => { y += 12; rows.push({h: MG[k].n, y}); y += H; list.forEach(e => { pos[e.k] = y; rows.push({e, y, k}); y += H; }); });
  const W = Math.max(y + 6, d.R.length * 58 + 20); s.setAttribute('viewBox', '0 0 680 ' + W);
  const rh = (W - 20) / d.R.length, edges = [], nodes = {};
  d.R.forEach((x, i) => { const ry = 10 + rh * i + rh / 2; x.ing.forEach(e => edges.push({p: el('path', {class: 'm-e', d: 'M220 ' + ry + 'C320 ' + ry + ' 330 ' + pos[e.k] + ' 432 ' + pos[e.k]}, s), r: x.id, k: e.k, e})); });
  const bind = (g, t, k) => {
    g.addEventListener('mouseenter', () => { if (!mpin) mshow(t, k); }); g.addEventListener('mouseleave', () => { if (mpin) mshow(mpin[0], mpin[1]); else mclear(); });
    g.addEventListener('focus', () => { if (!mpin) mshow(t, k); }); g.addEventListener('blur', () => { if (!mpin) mclear(); });
    g.addEventListener('click', () => mtap(t, k)); g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); mtap(t, k); } });
  };
  d.R.forEach((x, i) => {
    const ry = 10 + rh * i + rh / 2, g = el('g', {class: 'm-r', tabindex: 0, role: 'button', 'aria-label': x.name + ': ' + x.ing.map(e => e.name).join(', ')}, s);
    el('rect', {x: 0, y: ry - 24, width: 220, height: 48, rx: 8}, g);
    const cp = el('clipPath', {id: 'mc' + i}, s); el('rect', {x: 4, y: ry - 20, width: 44, height: 40, rx: 5}, cp);
    const im = el('image', {href: thumb(x.r.img), x: 4, y: ry - 20, width: 44, height: 40, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#mc' + i + ')'}, g);
    im.addEventListener('error', () => { if (im.getAttribute('href') !== x.r.img) im.setAttribute('href', x.r.img); }, {once: true});
    const words = x.name.split(' '), lines = ['']; for (const w of words) { const L = lines[lines.length - 1]; if ((L + ' ' + w).trim().length > 21 && L && lines.length < 2) lines.push(w); else lines[lines.length - 1] = (L + ' ' + w).trim(); }
    lines[1] = lines[1] ? cut(lines[1], 22) : lines[1]; lines[0] = cut(lines[0], 22);
    const meta = [x.r.time ? x.r.time + ' min' : '', x.ing.length + ' ingredients', x.b > 1 ? '×' + x.b : ''].filter(Boolean).join(' · ');
    if (lines.length > 1) { txt(g, 56, ry - 11, lines[0], {s: 13, w: 500}); txt(g, 56, ry + 3, lines[1], {s: 13, w: 500}); txt(g, 56, ry + 16, meta, {s: 11, c: '--text-secondary'}); }
    else { txt(g, 56, ry - 6, lines[0], {s: 13, w: 500}); txt(g, 56, ry + 10, meta, {s: 11, c: '--text-secondary'}); }
    const l = el('g', {class: 'm-l', tabindex: 0, role: 'link', 'aria-label': 'Open ' + x.name}, g);
    el('rect', {x: 194, y: ry - 22, width: 24, height: 20, rx: 4, fill: 'transparent'}, l); txt(l, 206, ry - 12, '↗', {s: 14, a: 'middle', c: '--text-accent'});
    const go = ev => { ev.stopPropagation(); window.open(x.r.url, '_blank', 'noopener'); };
    l.addEventListener('click', go); l.addEventListener('keydown', ev => { if (ev.key === 'Enter') go(ev); });
    nodes['r:' + x.id] = g; bind(g, 'r', x.id);
  });
  rows.forEach(w => {
    if (w.h) { txt(s, 438, w.y, w.h, {w: 600, c: '--text-secondary'}); return; }
    const g = el('g', {class: 'm-i2', tabindex: 0, role: 'button', 'aria-label': w.e.name + ', used in ' + w.e.rids.size + (w.e.rids.size === 1 ? ' recipe' : ' recipes')}, s);
    el('rect', {x: 428, y: w.y - 9, width: 252, height: 18, fill: 'transparent'}, g); el('circle', {cx: 438, cy: w.y, r: 4.5, fill: MG[w.k].c}, g);
    txt(g, 450, w.y, cut(w.e.name, 30)); txt(g, 678, w.y, String(w.e.rids.size), {a: 'end', c: '--text-secondary', s: 11});
    nodes['i:' + w.e.k] = g; bind(g, 'i', w.e.k);
  });
  mhl = (t, k) => { s.classList.add('on'); Object.values(nodes).forEach(n => n.classList.remove('hit')); nodes[t + ':' + k].classList.add('hit');
    edges.forEach(e => { const hit = t === 'r' ? e.r === k : e.k === k; e.p.classList.toggle('hit', hit); e.p.style.stroke = hit ? MG[mst(e.e)].c : ''; if (hit) nodes[t === 'r' ? 'i:' + e.k : 'r:' + e.r].classList.add('hit'); }); };
  mclr = () => { s.classList.remove('on'); Object.values(nodes).forEach(n => n.classList.remove('hit')); edges.forEach(e => { e.p.classList.remove('hit'); e.p.style.stroke = ''; }); };
}
function renderMap(force = true) {
  const v = $('#m-v'), sec = $('#v-m');
  if (force) { mdata = mapData(); mmode = null; mpin = null; }
  if (!mdata.R.length) { sec.querySelector('.m-top').hidden = true; v.replaceChildren(h('p', {class: 'empty', text: 'Pick recipes for this week to see which ingredients they share.'})); return; }
  sec.querySelector('.m-top').hidden = false;
  const n = mdata.E.filter(e => mst(e) === 'buy').length;
  $('#m-sum').textContent = mdata.R.length + ' recipe' + (mdata.R.length > 1 ? 's' : '') + ' this week, ' + mdata.E.length + ' ingredients, ' + n + ' to buy.';
  $('#m-lg').replaceChildren(...mdata.groups.map(([k, list]) => h('span', {}, h('i', {class: 'm-dot', style: 'background:' + MG[k].c}), MG[k].n + ' (' + list.length + ')')));
  const m = v.clientWidth && v.clientWidth < 560 ? 'm' : 'd';
  if (m === mmode) return; mmode = m; v.classList.remove('on'); (m === 'm' ? mapMobile : mapDesktop)(v);
  if (mpin) mshow(mpin[0], mpin[1]); else mread();
}
new ResizeObserver(() => { if (view === 'm' && mdata) renderMap(false); }).observe(document.querySelector('#m-v') || document.body);

// ---------- another device ----------
// Picks and ratings live in this browser. “Send to another device” packs them into a link (after the #, so it
// never reaches a server); opening the link in another browser loads them there.
const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u8, T) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(T)).arrayBuffer());
async function packState() {
  const r = {}; for (const x of all()) if (x.rating) r[x.id] = x.rating;
  const d = {v: 1, p: S.picks, r, a: all().filter(x => x.src === 'added').map(x => x.id), pa: S.pantry, st: S.set, b: S.batches || 0};
  const raw = new TextEncoder().encode(JSON.stringify(d));
  return window.CompressionStream ? 'z' + b64u(await pipe(raw, new CompressionStream('deflate-raw'))) : 'j' + b64u(raw);
}
async function unpackState(s) {
  const raw = unb64u(s.slice(1));
  return JSON.parse(new TextDecoder().decode(s[0] === 'z' ? await pipe(raw, new DecompressionStream('deflate-raw')) : raw));
}
function note(t) { const n = $('#note'); n.hidden = !t; n.textContent = t || ''; }
// a question on the page itself (some browsers, like app panes, block confirm())
function ask(text, yes, no) {
  return new Promise(res => { const n = $('#note'); n.hidden = false;
    const done = v => { n.replaceChildren(); n.hidden = true; res(v); };
    n.replaceChildren(h('span', {text}), h('span', {class: 'btns'}, h('button', {class: 'primary sm', onclick: () => done(true)}, yes), h('button', {class: 'ghost sm', onclick: () => done(false)}, no)));
    window.scrollTo(0, 0); });
}
async function sendLink() {
  const st = $('#dev-st'), url = location.href.split('#')[0] + '#from=' + await packState(), n = picked().length;
  const what = n + ' recipe' + (n === 1 ? '' : 's') + ' this week, your ratings and what you already have';
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({title: 'Grubi: this week’s recipes', url}); st.textContent = 'Sent. Open the link on your other device to load ' + what + '.'; return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch (e) {}
  st.replaceChildren(ok ? 'Link copied. Open it on your other device (for example, paste it in a message to yourself) to load ' + what + '.' : 'Copy this link and open it on your other device to load ' + what + ':',
    ok ? '' : h('input', {class: 'dev-url', readonly: true, value: url, 'aria-label': 'Link for your other device', onfocus: e => e.target.select()}));
}
async function receive(code) {
  let d; try { d = await unpackState(code); } catch (e) { note('That link is broken or cut off. Send it again from your other device.'); history.replaceState(null, '', location.pathname + location.search); return; }
  const p = d.p || {}, n = Object.keys(p).length, mine = Object.keys(S.picks).length;
  const same = JSON.stringify(Object.entries(S.picks).sort()) === JSON.stringify(Object.entries(p).sort());
  if (mine && !same) {
    const list = x => x.slice(0, 4).join(', ') + (x.length > 4 ? ' and ' + (x.length - 4) + ' more' : '');
    const ok = await ask('This link has the week from your other device (' + n + ' recipe' + (n === 1 ? '' : 's') + '). This browser has a different week: ' + list(picked().map(([r]) => short(r.name))) + '. Replace it? Ratings and added recipes are kept either way.', 'Replace with the link’s week', 'Keep this browser’s week');
    if (!ok) { history.replaceState(null, '', location.pathname + location.search); note('Kept this browser’s week. Nothing changed.'); return; }
  }
  const want = [...new Set([...Object.keys(p), ...Object.keys(d.r || {}), ...(d.a || [])].map(Number))].filter(id => id && !S.recipes[id]);
  if (want.length) {
    note('Loading ' + want.length + ' recipe' + (want.length === 1 ? '' : 's') + ' from your other device…');
    try {
      const FF = 'id,link,wprm_course,wprm_cuisine,wprm_keyword,wprm_ingredient,recipe.name,recipe.image_url,recipe.servings,recipe.total_time,recipe.ingredients_flat';
      for (let i = 0; i < want.length; i += 100) for (const x of await j(API + 'wprm_recipe?per_page=100&include=' + want.slice(i, i + 100).join(',') + '&_fields=' + FF)) {
        const r = toRecipe(x); r.src = 'added'; r.added = Date.now(); S.recipes[r.id] = r;
      }
    } catch (e) { note('Couldn’t reach Woks of Life to load the recipes. Check your connection and open the link again.'); return; }
  }
  for (const [id, rt] of Object.entries(d.r || {})) if (S.recipes[id]) S.recipes[id].rating = rt;
  S.picks = {}; for (const [id, b] of Object.entries(p)) if (S.recipes[id]) S.picks[id] = b;
  if (Array.isArray(d.pa)) S.pantry = d.pa;
  if (d.st) Object.assign(S.set, d.st);
  S.seen = [...new Set([...S.seen, ...want])]; S.batches = Math.max(S.batches || 0, d.b || 0);
  save(); history.replaceState(null, '', location.pathname + location.search);
  const got = Object.keys(S.picks).length, miss = n - got;
  show('w'); renderGrid();
  note('Loaded from your other device: ' + got + ' recipe' + (got === 1 ? '' : 's') + ' this week' + (Object.keys(d.r || {}).length ? ', your ratings' : '') + (d.pa ? ' and what you already have' : '') + '.' + (miss > 0 ? ' ' + miss + ' couldn’t be found on Woks of Life.' : ''));
}

// ---------- start ----------
$('#tab-r').onclick = () => show('r');
$('#tab-w').onclick = () => show('w');
$('#tab-m').onclick = () => show('m');
$('#send').onclick = sendLink;
$('#buy').onclick = () => show('w');
$('#more').onclick = addMore;
$('#crave').oninput = moreLabel;
$('#crave').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addMore(); } };
suggestions();
$('#q').oninput = renderGrid;
save(); renderGrid(); renderBar();
function route() {
  const m = location.hash.match(/^#from=([zj][A-Za-z0-9_-]+)/);
  if (m) receive(m[1]); else if (location.hash === '#map') show('m'); else if (location.hash === '#week') show('w');
}
route(); window.addEventListener('hashchange', route);
