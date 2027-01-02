'use strict';
// Grubi, part 1: what the app knows. Saved state, ingredient names and amounts, how long the food lasts,
// Weee packs, the shopping list, and finding more recipes. Keeping devices in sync is in sync.js, the screens are in app.js.
// Recipe data comes from Woks of Life's own recipe cards. "Find 20" asks their site from this browser, only when
// tapped (and another device asks for the same recipes once, by number); nothing is copied in bulk.
const API = 'https://thewoksoflife.com/wp-json/wp/v2/';
const KEY = 'woks-picker-v1';   // from before the app was called Grubi; changing it would lose everyone's saved picks
const PANTRY_DEFAULT = ['water', 'salt', 'sugar', 'oil', 'light soy sauce', 'soy sauce', 'dark soy sauce', 'oyster sauce',
  'sesame oil', 'chili oil', 'rice vinegar', 'shaoxing wine', 'white pepper', 'cornstarch', 'baking soda', 'chicken stock',
  'sha cha sauce', 'chinese black vinegar', 'sesame paste', 'salt and pepper', 'jasmine rice'];
const SET_DEFAULT = {people: 1, meals: 2, weeks: 1, portion: 'main'};
const PREP = {26344: ['Use boneless thighs in big chunks (about 2 lb for the recipe’s 2¼ lb of wings). Makes about 4 meals with rice.',
  'Stop reducing the sauce a few minutes early. It thickens in the fridge and when reheated.',
  'Keep the scallions out. Add them fresh when you reheat.', 'Store rice in its own container.',
  'Fridge 4 days, freezer about 2 months. Thaw in the fridge overnight.',
  'Reheat covered with a splash of water (microwave or pan), then add scallions.']};
const SKIP_COURSE = /dessert|sweet|bak|bread|pizza|drink|beverage|dog|how to|holiday|appetizer|snack|dim sum|dumpling/i;
const BASICS = /condiment|sauces|^stocks$/i;   // things to make a dish with, not dishes. "Soups and Stocks" is mostly soups, so it stays

// ---------- small helpers ----------
const $ = (s, r = document) => r.querySelector(s);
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
const short = n => { const s = dec(n).replace(/\s*[(（].*?[)）]\s*/g, ' ').replace(/\s+Recipe\b/i, '').replace(/\s+/g, ' ').trim();
  return s.length > 6 && s === s.toUpperCase() && /[A-Z]/.test(s) ? s.toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase()) : s; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const proper = s => s.replace(/\b(thai|chinese|shaoxing|sichuan|szechuan|japanese|korean|vietnamese|taiwanese|shanghai|hunan|persian|english|italian|chinkiang)\b/g, m => cap(m));
const many = (n, one, more) => n + ' ' + (n === 1 ? one : more || one + 's');
const listOf = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const thumb = u => u ? u.replace(/\.(jpe?g|png|webp)$/i, '-500x500.$1') : '';

// ---------- ingredient names: one key per thing to buy ----------
const DESC = /^(chopped|minced|raw|fresh|large|medium|small|thin|thinly|sliced|slices?|of|seedless|toasted|boneless|skinless|hot(?= (?:water|stock|chicken|broth|oil))|warm|cold|a|handful|bunch|small to medium|to|1|2|serving|finely)\s+/;
const SYN = {'green onion': 'scallion', 'spring onion': 'scallion', 'sacha sauce': 'sha cha sauce', 'chinese vinegar': 'chinese black vinegar',
  'black vinegar': 'chinese black vinegar', 'chinkiang vinegar': 'chinese black vinegar', 'white pepper powder': 'white pepper',
  'ground white pepper': 'white pepper', 'vegetable oil': 'oil', 'canola oil': 'oil', 'neutral oil': 'oil', 'peanut oil': 'oil',
  'vegetable or canola oil': 'oil', 'avocado oil': 'oil', 'cooking oil': 'oil', 'shaoxing wine': 'shaoxing wine', 'chicken broth': 'chicken stock',
  'low sodium chicken stock': 'chicken stock', 'granulated sugar': 'sugar', 'kosher salt': 'salt', 'scallion': 'scallion', 'egg': 'egg'};
const CATS = [
  ['Sauces & seasonings', /\b(sauce|oil|vinegar|wine|paste|powder|seasoning|salt|sugar|stock|broth|extract|flakes|peppercorns?|spice|msg|honey|syrup|white pepper|black pepper|sesame seeds?|butter|ketchup|mirin|sake|miso|cumin|cinnamon|star anise|bay lea(f|ves)|cardamom|gochujang|doubanjiang|fermented (tofu|bean curd)|(fermented|salted) black beans?|chili crisp)\b/],
  ['Noodles, rice & dry goods', /\b(dried|noodles?|rice|flour|starch|cornstarch|wrappers?|spaghetti|pasta|vermicelli|bread|panko|baking soda|goji|seaweed|kelp|nori|jujubes?|peanuts?|cashews?|walnuts?)\b/],
  ['Meat & seafood', /\b(chicken|beef|pork|shrimp|prawns?|fish|salmon|cod|tilapia|lamb|duck|steak|belly|sausage|bacon|ham|scallops?|squid|crab|clams?|mussels?|lobster|turkey|ribs?|wings?|thighs?|breast|meatballs?)\b/],
  ['Eggs & tofu', /\b(eggs?|tofu|bean curd|yuba)\b/],
  ['Produce', /\b(scallions?|onions?|shallots?|garlic|ginger|cabbage|bok choy|choy|mushrooms?|enoki|shiitake|peppers?|tomato(es)?|cucumbers?|spinach|cilantro|carrots?|potato(es)?|taro|chives?|lettuce|broccoli|cauliflower|sprouts?|eggplants?|celery|corn|basil|limes?|lemons?|oranges?|apples?|chil(i|ies|e|es)|jalapeños?|zucchini|beans?|peas?|edamame|lotus|radish|daikon|greens|kale|leeks?|squash|herbs?|mint|loofah|luffa|gourd|melon|turnips?|bamboo|water chestnuts?|okra|asparagus|pumpkin|watercress|yams?|lemongrass)\b/],
  ['Other', /./]];
const AISLES = ['Produce', 'Meat & seafood', 'Eggs & tofu', 'Noodles, rice & dry goods', 'Sauces & seasonings', 'Other'];
const FRESH = new Set(['Produce', 'Meat & seafood', 'Eggs & tofu']);
const catName = s => CATS.find(c => c[1].test(s))[0];

// "pork ribs or pork neck bones": the first choice is the one to buy, the rest is only mentioned.
// "light or dark soy sauce" and "chicken or vegetable stock" share their last words, so those stay whole or are completed.
const MOD = /^(light|dark|white|black|brown|red|green|yellow|soft|firm|medium|silken|sweet|hot|fresh|frozen|dried|chinese|japanese|korean|thai|persian|english|italian|napa|savoy|sea|kosher|table|fine|coarse|rock|vegetable|canola|peanut|neutral|regular|low sodium|low-sodium|rice|potato|corn|tapioca|jasmine|glutinous|short grain|long grain|thin|thick|whole|ground|raw|cooked|small|large|baby|unsalted|salted)$/;
const MEATY = /^(chicken|beef|pork|fish|turkey|mushroom)$/;
function choice(n) {
  const s = dec(n).toLowerCase().replace(/\(.*?\)/g, ' ').replace(/,.*$/, '').replace(/\s+/g, ' ').trim();
  const m = s.split(/\s+(?:and\/or|or)\s+/);
  if (m.length < 2) return [s, ''];
  const a = m[0], b = m.slice(1).join(' or '), last = m[m.length - 1].split(' ');
  if (MOD.test(a)) return [s, ''];
  if (MEATY.test(a) && last.length > 1 && /^(stock|broth|bouillon|bones?|balls?)$/.test(last[last.length - 1])) return [a + ' ' + last[last.length - 1], b];
  return catName(a) !== 'Other' ? [a, b] : [s, ''];
}
function clean(n) {
  let s = choice(n)[0], prev;
  do { prev = s; s = s.replace(DESC, ''); } while (s !== prev);
  return s.replace(/^fillets? of (?:delicate |firm |any )*(.+)$/, '$1 fillet');
}
function key(n) {
  const s = clean(n).split(' ').map(w => w.length > 3 && !/ss$/.test(w) ? w.replace(/oes$/, 'o').replace(/s$/, '') : w).join(' ');
  return SYN[s] || s;
}
const NICE = {oil: 'Cooking oil', scallion: 'Scallions', egg: 'Eggs'};
const nice = (k, n) => NICE[k] || cap(proper(clean(n)));
const catOf = n => catName(clean(n));
const isWater = k => /^((boiling|hot|cold|warm|ice|filtered) )?water$/.test(k);

// ---------- amounts ----------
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
  clove: 'clove', cloves: 'clove', slice: 'slice', slices: 'slice', 'thin slices': 'slice', heads: 'head', bunches: 'bunch', pieces: 'piece',
  stalks: 'stalk', sprigs: 'sprig', cans: 'can', packages: 'package', squares: 'square', knobs: 'knob', blocks: 'block', inches: 'inch'};
const unitKey = u => { u = (u || '').toLowerCase().replace(/\.$/, '').trim(); return UNIT[u] ?? u; };
const PLURAL = {cup: 'cups', clove: 'cloves', slice: 'slices', head: 'heads', bunch: 'bunches', piece: 'pieces', stalk: 'stalks', sprig: 'sprigs',
  can: 'cans', package: 'packages', square: 'squares', knob: 'knobs', block: 'blocks', inch: 'inches', handful: 'handfuls'};
const FR = [[0, ''], [.125, '⅛'], [.25, '¼'], [1 / 3, '⅓'], [.375, '⅜'], [.5, '½'], [.625, '⅝'], [2 / 3, '⅔'], [.75, '¾'], [.875, '⅞'], [1, '']];
function fmt(x) {
  if (x >= 10) return String(Math.round(x));
  let w = Math.floor(x + 1e-6), best = FR[0]; const f = x - w;
  for (const q of FR) if (Math.abs(q[0] - f) < Math.abs(best[0] - f)) best = q;
  if (best[0] === 1) w++;
  return (w || '') + best[1] || 'a little';
}
function range(lo, hi, u) {
  const a = fmt(lo), b = fmt(hi);
  return (a !== b ? a + '–' + b : b) + (u ? ' ' + (hi > 1 && b !== '1' && PLURAL[u] || u) : '');
}
// a total such as {lb: 1.75, tbsp: 2}, with its low end when a recipe gives a range
function amountText(tot, lo) {
  const out = [], add = (f, big, small, cut) => { const b = f(tot), a = f(lo); if (b) out.push(b >= cut ? range(a / cut, b / cut, big) : range(a, b, small)); };
  add(t => (t.oz || 0) + (t.lb || 0) * 16, 'lb', 'oz', 16);
  add(t => (t.g || 0) + (t.kg || 0) * 1000, 'kg', 'g', 1000);
  const V = t => (t.tsp || 0) + (t.tbsp || 0) * 3 + (t.cup || 0) * 48, v = V(tot), w = V(lo);
  if (v) out.push(v >= 12 ? range(w / 48, v / 48, 'cup') : v >= 3 ? range(w / 3, v / 3, 'tbsp') : range(w, v, 'tsp'));
  for (const u in tot) if (!/^(lb|oz|g|kg|tsp|tbsp|cup)$/.test(u)) out.push(range(lo[u], tot[u], u));
  return out.join(' + ');
}
// one recipe line, in the recipe's own unit, for the number of times you're making it
function lineAmt(i, b) {
  const hi = num(i.a); if (hi == null) return dec([i.a, i.u].filter(Boolean).join(' '));
  return range(num(i.a, true) * b, hi * b, unitKey(i.u));
}
const mins = t => { t = +t; return !(t > 0) ? '' : t < 90 ? t + ' min' : fmt(Math.round(t / 30) / 2) + ' hr'; };

// ---------- saved state ----------
let S = load();
function load() {
  let s; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  s = s || {};
  s.recipes = s.recipes || {}; s.picks = s.picks || {}; s.seen = s.seen || [];
  s.at = s.at || {};           // when each pick was added, so the week keeps your order
  s.cooked = s.cooked || {};   // {id: when} for this week's recipes you've made
  s.got = s.got || {};         // {item: {recipe: times}} ticked on the shopping list, and what it was ticked for
  s.extra = (s.extra || []).filter((x, i, a) => x && x.n && a.findIndex(y => y.n.toLowerCase() === x.n.toLowerCase()) === i);   // your own items on the list
  s.tick = s.tick || {};       // {id: [ingredient numbers]} ticked while cooking
  s.pantry = [...new Set((s.pantry || PANTRY_DEFAULT).map(key))];
  s.set = Object.assign({}, SET_DEFAULT, s.set || {});
  // seed recipes get Woks of Life's latest data, but keep your own rating and note
  for (const r of (window.SEED || [])) {
    const old = s.recipes[r.id] || {}, keep = {};
    for (const k of ['rating', 'mine', 'full']) if (k in old) keep[k] = old[k];
    s.recipes[r.id] = Object.assign({}, r, keep);
  }
  return s;
}
let onSave = null;   // sync.js watches for changes here
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} if (onSave) onSave(); }
const all = () => Object.values(S.recipes);
const picked = () => Object.entries(S.picks).map(([id, b]) => [S.recipes[id], b]).filter(x => x[0])
  .sort((a, b) => (S.at[a[0].id] || 0) - (S.at[b[0].id] || 0));
const todo = () => picked().filter(([r]) => !S.cooked[r.id]);
const done = () => picked().filter(([r]) => S.cooked[r.id]).sort((a, b) => S.cooked[b[0].id] - S.cooked[a[0].id]);

// ---------- Weee packs ----------
// weee.js (built by tools/weee.py) has, for each fresh ingredient, the cheapest Weee pack per pound (or per egg)
const WEEE = window.WEEE || {items: []};
const WI = WEEE.items.map(x => Object.assign({}, x, {re: new RegExp(x.m, 'i'), h: x.h || {}}));
const SWAP = {26344: {'chicken-wings': 'chicken-thigh', 'thai-basil': 'scallion'}};   // Three Cup Chicken: thighs, scallions
// the Weee item for a recipe line, and whether it was swapped (Three Cup Chicken's wings become thighs)
function wMatch(n, rid) {
  const s = choice(n)[0];
  for (const [from, to] of Object.entries(SWAP[rid] || {})) { const f = WI.find(x => x.k === from), t = WI.find(x => x.k === to); if (f && t && f.re.test(s)) return [t, true]; }
  return [WI.find(x => x.re.test(s)) || null, false];
}
const PROTEIN = /^(shrimp|chicken|ground|pork|flank|fish|eggs|firm-tofu|soft-tofu)/;
const GR = {lb: 453.6, oz: 28.35, g: 1, kg: 1000};
const COUNT = /^(|large|medium|small|whole|piece|stalk|head|count|bulbs?|knob|fillets?)$/;
// how much of the pack one batch uses, in the pack's unit (grams, or eggs)
function useOf(i, it) {
  const a = num(i.a, true), u = unitKey(i.u), H = it.h, eg = H.base === 'ct';
  if (a == null) return i.a ? null : H.garnish ? (eg ? 1 : H.garnish) : null;
  const g = GR[u] ? a * GR[u] : u === 'tbsp' ? H.tbsp && a * H.tbsp : u === 'tsp' ? H.tbsp && a * H.tbsp / 3 : u === 'cup' ? H.cup && a * H.cup
    : u === 'clove' ? H.clove && a * H.clove : u === 'slice' ? H.slice && a * H.slice : u === 'inch' ? H.inch && a * H.inch
    : u === 'bunch' ? H.bunch && a * H.bunch : COUNT.test(u) ? (eg ? a : H.each && a * H.each) : null;
  if (!g) return null;
  return eg && !COUNT.test(u) ? g / H.each : g;
}
const grams = (q, it) => it.h.base === 'ct' ? q * it.h.each : q;
// which packs to buy for these recipes (what's left to cook, unless told otherwise)
function packs(P = todo()) {
  const items = new Map(), uses = {};
  for (const [r, b] of P) {
    uses[r.id] = [];
    for (const i of r.ing) {
      if (i.o) continue;
      const it = wMatch(i.n, r.id)[0]; if (!it) continue;
      let e = items.get(it.k); if (!e) items.set(it.k, e = {it, need: 0, unknown: false});
      const q = useOf(i, it);
      if (q == null) { e.unknown = true; continue; }
      e.need += q * b; uses[r.id].push({k: it.k, q});
      if (it.h.base !== 'ct' && !GR[unitKey(i.u)]) e.guess = true;   // "3 peppers": the weight is our estimate
      e.count = it.h.each && COUNT.test(unitKey(i.u)) ? (e.count === undefined ? 0 : e.count) + num(i.a, true) * b : NaN;   // how many, when every recipe counts them
    }
  }
  for (const e of items.values()) {
    const p = e.it.p; if (!p) continue;
    // the fewest packs that cover it: a pack that's a little short is enough, and more so when the weight is only an estimate
    e.n = Math.max(1, Math.ceil(e.need / p.size - (e.guess ? .2 : .12))); e.bought = e.n * p.size; e.cost = e.n * p.price; e.left = Math.max(0, e.bought - e.need);
  }
  // how far the packs stretch: each recipe is counted by its main ingredient (its meat, seafood, eggs or tofu, else its biggest
  // vegetable or noodles), assuming you top up the cheap extras; a pack shared by two recipes is split between them
  const stretch = {};
  for (const [r, b] of P) {
    let main = null, mv = 0;
    for (const u of uses[r.id]) {
      const e = items.get(u.k), g = grams(u.q, e.it); if (g < 100 && !PROTEIN.test(u.k)) continue;
      // the main ingredient is the one you spend the most on (shrimp, not the eggs, in Shrimp and Eggs)
      const v = (e.it.p ? u.q / e.it.p.size * e.it.p.price : 0) + (PROTEIN.test(u.k) ? 1e6 : 0); if (v > mv) { mv = v; main = e; }
    }
    const x = main && main.it.p && main.need > 0 ? Math.max(1, main.bought / main.need) : 1;
    stretch[r.id] = {times: b * x, by: x > 1 ? main : null};
  }
  return {items, stretch};
}
// one recipe's ingredients for b batches: the amounts, and what's already at home
function lines(r, b = 1) {
  return r.ing.map((i, n) => {
    const [it, sw] = wMatch(i.n, r.id), k = sw ? key(it.label) : key(i.n);
    return {n, k, name: sw ? it.label : cap(dec(i.n).replace(/^of\s+/i, '')), amt: lineAmt(i, b), opt: !!i.o, have: isWater(k) || S.pantry.includes(k), swap: sw ? proper(clean(i.n)) : ''};
  });
}
const lbs = g => g >= 453 ? fmt(Math.round(g / 453.6 * 4) / 4) + ' lb' : Math.round(g / 28.35) + ' oz';
const amtOf = (q, it) => it.h.base === 'ct' ? many(Math.round(q), 'egg') : lbs(q);
const perUnit = p => p.unit === 'ct' ? '$' + (p.price / p.size).toFixed(2) + ' an egg' : p.est ? '' : '$' + (p.price / p.size * 453.6).toFixed(2) + '/lb';
const money = x => '$' + x.toFixed(2);
const packLine = w => w.n + ' × ' + w.it.p.name + ' (' + money(w.it.p.price) + (perUnit(w.it.p) ? ', ' + perUnit(w.it.p) : '') + ')';
// a pack that doesn't quite cover the recipes: say so, never decide it quietly
function shortBy(w) {
  if (!(w.need > 0) || w.bought >= w.need * .97) return '';
  const what = /bunch/i.test(w.it.p.name) ? many(w.n, 'bunch', 'bunches') : many(w.n, 'pack'), hold = w.bought / w.it.h.each, lo = Math.floor(hold);
  if (w.count > 0) return 'You need ' + fmt(w.count) + ', and ' + what + (w.n > 1 ? ' hold' : ' holds') + ' about ' + lo + ' or ' + (lo + 1) + '. Might be a little short.';
  return w.guess ? cap(what) + ' might be a little short.' : 'About ' + lbs(w.need - w.bought) + ' short of what you need.';
}
const hasLeft = w => w.need > 0 && w.left > 0.1 * w.need && w.left >= (w.it.h.base === 'ct' ? 1 : 57);

// ---------- how long it lasts ----------
function mealsOf(r, b) { const s = num(String(r.serv)) || 2; return (s <= 2 || S.set.portion === 'shared') ? s * b : s * b * 2 / 3; }
function dur(d) {
  if (d < 1) return 'less than a day';
  if (d < 6.5) return 'about ' + many(Math.round(d), 'day');
  const w = Math.round(d / 7 * 2) / 2;
  return 'about ' + fmt(w) + (w > 1 ? ' weeks' : ' week');
}
const ppl = p => p === 1 ? '1 person' : p + ' people';
const wks = w => many(w, 'week');
function lasts() {
  // packs are worked out for the whole week, so cooking one recipe doesn't hand its share of a pack to the others
  const st = S.set, W = packs(picked()), P = todo(), per = st.people * st.meals, target = st.weeks * 7;
  const m0 = P.reduce((a, [r, b]) => a + mealsOf(r, b), 0), m = Math.max(m0, P.reduce((a, [r]) => a + mealsOf(r, W.stretch[r.id].times), 0));
  const days = m / per, ratio = days / target;
  return {W, m0, m, per, target, days0: m0 / per, days, more: m > m0 * 1.1, state: ratio < .9 ? 'low' : ratio > 1.25 ? 'high' : 'ok',
    short: Math.ceil(target * per - m), extra: Math.floor(m - target * per)};
}

// ---------- shopping list ----------
function shop() {
  const m = new Map(), W = packs();
  for (const [r, b] of todo()) for (const i of r.ing) {
    const [it, sw] = wMatch(i.n, r.id), k = sw ? key(it.label) : key(i.n); if (!k || isWater(k)) continue;
    let e = m.get(k);
    if (!e) m.set(k, e = {k, name: sw ? it.label : nice(k, i.n), cat: catOf(sw ? it.label : i.n), tot: {}, lo: {}, raw: [], uses: [], rids: new Map(), alts: new Set(), opt: true});
    if (it && !e.pk && !i.o) { const w = W.items.get(it.k); if (w && w.it.p) e.pk = w; }
    if (sw) (e.swaps = e.swaps || new Set()).add(proper(clean(i.n)) + ' in ' + short(r.name));
    const alt = choice(i.n)[1]; if (alt && !sw) e.alts.add(proper(alt));
    if (!i.o) e.opt = false;
    e.rids.set(r.id, b); e.uses.push([short(r.name), lineAmt(i, b)]);
    const n = num(i.a);
    if (n != null) { const u = unitKey(i.u); e.tot[u] = (e.tot[u] || 0) + n * b; e.lo[u] = (e.lo[u] || 0) + num(i.a, true) * b; }
    else if (i.a) e.raw.push(dec(i.a + (i.u ? ' ' + i.u : '')));
  }
  for (const e of m.values()) {
    e.amt = [amountText(e.tot, e.lo), ...e.raw].filter(Boolean).join(' + ');
    e.have = S.pantry.includes(e.k);
    // ticked, unless a recipe that needs it was added (or made more times) since
    const g = S.got[e.k];
    e.since = g ? [...e.rids].filter(([id, b]) => b > (g[id] || 0)).map(([id]) => short(S.recipes[id].name)) : [];
    e.got = !!g && !e.since.length;
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
}
const weeeUrl = e => e.pk ? e.pk.it.p.url : 'https://www.weee.com/en/search?keyword=' + encodeURIComponent(e.name);
const recipesOf = e => [...new Set(e.uses.map(u => u[0]))];
function claudeText(items) {
  const st = S.set, L = lasts(), buy = items.filter(e => !e.have && !e.got), got = items.filter(e => !e.have && e.got), ex = S.extra.filter(x => !x.got);
  return ['Fill my Weee cart for these Woks of Life recipes:',
    ...todo().map(([r, b]) => '- ' + short(r.name) + (b > 1 ? ' ×' + b : '') + ' (' + r.url + ')'), '', 'To buy:',
    ...buy.map(e => '- ' + e.name + (e.amt ? ': ' + e.amt : '') + (e.opt ? ' (optional)' : '') + ' (' + recipesOf(e).join(', ') + ')' +
      (e.pk ? '\n  Buy ' + packLine(e.pk) + ', ' + e.pk.it.p.url + (hasLeft(e.pk) ? '\n  That leaves about ' + amtOf(e.pk.left, e.pk.it) + ' extra' : shortBy(e.pk) ? '\n  ' + shortBy(e.pk) + ' Ask me before buying more.' : '') : '')),
    ...ex.map(x => '- ' + x.n + ' (my own item)'), '',
    'Rules:',
    '- Buy the exact cut and item named above. If a recipe says "X or Y", X is the one on this list.',
    '- Only within that, take the cheapest per pound. The packs above were the cheapest on ' + WEEE.checked + '.',
    '- Buy the fewest packs or pieces that cover the amount. The low end of a range ("1½–1¾ lb") is enough.',
    '- Before adding anything, list at the top every change from this list: a different cut or product, the second choice of an "or", more packs or pieces, a pack much bigger than needed, anything left out. Say how much will be left over, in pounds. Wait for my OK.', '',
    ...(got.length ? ['Already bought: ' + got.map(e => proper(e.name.toLowerCase())).join(', '), ''] : []),
    'Already have: ' + (items.filter(e => e.have).map(e => proper(e.name.toLowerCase())).join(', ') || 'nothing listed'), '',
    'With those packs, this should last ' + ppl(st.people) + ', ' + many(st.meals, 'meal') + ' a day, ' + dur(L.days) + '.'].join('\n');
}

// ---------- searching your own recipes ----------
// words in the search box that mean "fast", and filler words to ignore
const QUICK = /\b(quick|fast|easy|weeknight|simple)\b/gi;
const STOP = new Set(['and', 'or', 'with', 'the', 'a', 'an', 'some', 'something', 'want', 'craving', 'crave', 'like', 'food', 'dish', 'dishes', 'recipe', 'recipes', 'for', 'me', 'of', 'in']);
const KINDS = ['Quick', 'Spicy', 'Noodles', 'Soup', 'Chicken', 'Beef', 'Seafood', 'Tofu', 'Cold dishes'];
function parseCraving(raw) {
  raw = raw.trim(); const quick = QUICK.test(raw); QUICK.lastIndex = 0;
  const words = [...new Set(raw.replace(QUICK, ' ').toLowerCase().replace(/[^\p{L}\p{N}\s,'-]/gu, ' ').split(/[,\s]+/).filter(w => w.length > 1 && !STOP.has(w)))].slice(0, 5);
  return {raw, quick, words};
}
// kinds of food aren't always in the words, so a few of them look at what's in the dish
const KIND = {spicy: /\bchil(i|ies|e|es|y)\b|spicy|sichuan|szechuan|mala|gochu|doubanjiang|jalape|cayenne|kimchi|curry/, seafood: /shrimp|prawn|fish(?! sauce)|salmon|\bcod\b|crab|clam|squid|scallop(?!i)|mussel|lobster|seafood|tilapia/};
const KIND_NAME = {soup: /soup|broth|congee|hot ?pot|stew/, cold: /\bcold\b|salad|chilled/, noodles: /noodle|mein|udon|ramen|vermicelli|pasta|spaghetti|ho fun/};
KIND_NAME.noodle = KIND_NAME.noodles; KIND_NAME.soups = KIND_NAME.soup;
function matches(r, c) {
  if (c.quick && !(+r.time > 0 && +r.time <= 30)) return false;
  const name = r.name.toLowerCase();
  return c.words.every(w => {
    if (KIND_NAME[w]) return KIND_NAME[w].test(name);
    // "chicken" means the meat, not the stock
    const ing = r.ing.filter(i => !(MEATY.test(w) && catOf(i.n) === 'Sauces & seasonings')).map(i => dec(i.n).toLowerCase());
    if (KIND[w]) return KIND[w].test(name) || ing.some(n => KIND[w].test(n));
    const s = w.length > 4 ? w.replace(/s$/, '') : w;
    return name.includes(s) || ing.some(n => n.includes(s));
  });
}

// ---------- more recipes from Woks of Life ----------
async function j(u) {
  const r = await fetch(u, {credentials: 'omit'});
  if (!r.ok) throw new Error('The Woks of Life answered ' + r.status + '. Try again in a minute.');
  return r.json();
}
const FIELDS = 'id,link,wprm_course,wprm_cuisine,wprm_keyword,wprm_ingredient,recipe.name,recipe.image_url,recipe.servings,recipe.total_time,recipe.ingredients_flat';
function toRecipe(d) {
  const c = d.recipe || {};
  return {id: d.id, name: dec(c.name), url: d.link, img: c.image_url, serv: c.servings, time: c.total_time,
    ing: (c.ingredients_flat || []).filter(i => i.type === 'ingredient' && i.name).map(i => Object.assign({t: i.id, n: dec(i.name), a: dec(i.amount), u: dec(i.unit)}, /optional/i.test(dec(i.notes) + ' ' + dec(i.name)) ? {o: 1} : {})),
    course: d.wprm_course || [], cuisine: d.wprm_cuisine || [], kw: d.wprm_keyword || []};
}
// adds up to 20 recipes: like the ones you'd make again, or matching what you typed. say(text) reports progress. Returns {n, all}.
async function find20(c, say) {
  const {raw, quick, words} = c, crave = words.length > 0, phrase = words.join(' ');
  const W = r => r.rating === 'love' ? 3 : r.rating === 'fine' ? 1 : r.rating === 'nope' ? -2 : (S.picks[r.id] ? .5 : 0);
  const liked = all().filter(r => W(r) > 0);
  if (!crave && !liked.some(r => r.rating === 'love' || r.rating === 'fine')) throw new Error('Open a recipe you like and tap Make again first, or type what you’re craving.');
  say(crave ? 'Looking for “' + raw + '”…' : 'Looking at what you’d make again…');
  const tw = {}, cw = {}, uw = {}; let tot = 0;
  for (const r of all()) {
    const w = W(r); if (!w) continue; if (w > 0) tot += w;
    for (const t of new Set(r.ing.map(i => i.t).filter(Boolean))) tw[t] = (tw[t] || 0) + w;
    for (const x of r.course || []) cw[x] = (cw[x] || 0) + w;
    for (const x of r.cuisine || []) uw[x] = (uw[x] || 0) + w;
  }
  const pos = Object.keys(tw).filter(t => tw[t] > 0).sort((a, b) => tw[b] - tw[a]).slice(0, 100);
  const [terms, courses] = await Promise.all([
    pos.length ? j(API + 'wprm_ingredient?per_page=100&include=' + pos.join(',') + '&_fields=id,name,count') : [],
    j(API + 'wprm_course?per_page=100&_fields=id,name')]);
  const idf = {}, tname = {};
  for (const t of terms) { idf[t.id] = Math.log(1430 / (1 + t.count)); tname[t.id] = dec(t.name); }
  // with a craving, skip pet treats and how-tos, and sauces and stocks too unless that's what was typed ("dessert" does get dessert)
  const basics = crave && /\b(sauces?|oils?|stock|broth|condiments?|paste|dips?|pickles?|pickled|how)\b/i.test(raw);
  const skip = !crave ? SKIP_COURSE : basics ? /dog/i : /dog|how to/i;
  const bad = new Set(courses.filter(x => { const t = dec(x.name); return skip.test(t) || (!basics && BASICS.test(t)); }).map(x => x.id));
  const F = 'id,link,title,wprm_course,wprm_cuisine,wprm_ingredient,recipe.total_time';
  const search = (s, p = 1) => j(API + 'wprm_recipe?per_page=100&page=' + p + '&search=' + encodeURIComponent(s) + '&_fields=' + F).catch(() => []);
  let lists; const full = new Set(), hits = {};
  if (crave) {
    // the whole craving at once (every word must appear), then each word on its own
    const [a, ...each] = await Promise.all([search(phrase), ...(words.length > 1 ? words.map(w => search(w)) : [])]);
    const b = a.length === 100 ? await search(phrase, 2) : [];
    for (const x of [...a, ...b]) full.add(x.id);
    each.forEach(l => l.forEach(x => { hits[x.id] = (hits[x.id] || 0) + 1; }));
    lists = [a, b, ...each];
  } else {
    // the 6 most telling ingredients every time, plus 6 more that change with each tap so the button keeps finding new recipes
    const ranked = pos.filter(t => idf[t] != null && idf[t] > 1).sort((a, b) => tw[b] * idf[b] - tw[a] * idf[a]);
    const off = 6 + (6 * (S.batches || 0)) % Math.max(1, ranked.length - 6);
    const q = [...ranked.slice(0, 6), ...ranked.slice(off, off + 6)];
    say('Looking for recipes with ' + listOf([...new Set(q.map(t => proper(clean(tname[t]))))].slice(0, 3)) + '…');
    lists = await Promise.all(q.map(t => j(API + 'wprm_recipe?per_page=100&wprm_ingredient=' + t + '&_fields=' + F)));
  }
  const have = new Set([...Object.keys(S.recipes), ...S.seen].map(String)), cand = new Map();
  for (const x of lists.flat()) if (!have.has(String(x.id))) cand.set(x.id, x);
  const wantsFriedRice = words.includes('fried') && words.includes('rice');
  const scored = [];
  for (const x of cand.values()) {
    const title = dec(x.title && x.title.rendered), lt = title.toLowerCase();
    if ((x.wprm_course || []).some(y => bad.has(y)) || (/fried rice/i.test(title) && !wantsFriedRice) || (!basics && /^how to /i.test(title))) continue;
    const ing = x.wprm_ingredient || [];
    let s = 0; for (const t of ing) if (tw[t]) s += tw[t] * (idf[t] ?? 1);
    s /= Math.sqrt(Math.max(6, ing.length));
    if (tot) {
      s += (x.wprm_course || []).reduce((a, y) => a + (cw[y] || 0), 0) / tot * 1.5;
      s += (x.wprm_cuisine || []).reduce((a, y) => a + (uw[y] || 0), 0) / tot;
    }
    const tt = +((x.recipe || {}).total_time || 0);
    if (quick && tt > 30) continue;
    if (!crave && tt > 90) continue;
    if (tt && tt <= 20) s += 1; else if (tt && tt <= 35) s += .5; else if (tt > 60) s -= 3; else if (tt > 45) s -= 1;
    if (crave) {
      // how well it matches the craving counts most; your taste breaks ties
      const inTitle = words.filter(w => lt.includes(w)).length, hit = hits[x.id] || 0;
      // every word must match; with 3 or more words, all but one is enough
      if (!full.has(x.id) && !(words.length >= 3 && hit >= words.length - 1)) continue;
      s = (full.has(x.id) ? 4 : 0) + hit * 1.5 + inTitle * 3 + s * .6;
    }
    let main = null, mv = 0; for (const t of ing) { const v = (tw[t] || 0) * (idf[t] || 0); if (v > mv) { mv = v; main = t; } }
    scored.push({x, s, main});
  }
  scored.sort((a, b) => b.s - a.s);
  const chosen = [], per = {};
  for (const y of scored) { if (!crave && y.main && (per[y.main] || 0) >= 4) continue; per[y.main] = (per[y.main] || 0) + 1; chosen.push(y); if (chosen.length === 26) break; }
  for (const y of scored) { if (chosen.length >= 26) break; if (!chosen.includes(y)) chosen.push(y); }
  if (!chosen.length) throw Object.assign(new Error(crave ? 'No new recipes on The Woks of Life match “' + raw + '”' + (quick ? ' under 30 minutes' : '') + '. Try fewer or different words.' : 'No new recipes found this time. Try rating a different kind of dish.'), {none: true});
  say('Getting ingredients and photos for ' + Math.min(20, chosen.length) + ' recipes…');
  const det = await j(API + 'wprm_recipe?per_page=30&include=' + chosen.map(y => y.x.id).join(',') + '&_fields=' + FIELDS);
  const by = new Map(det.map(d => [d.id, d])), now = Date.now(), loved = all().filter(r => r.rating === 'love' || r.rating === 'fine');
  let n = 0;
  chosen.forEach((y, i) => {
    const d = by.get(y.x.id); if (!d || n >= 20) return;
    const r = toRecipe(d); r.src = 'added'; r.added = now; r.rank = i;
    const ids = new Set(d.wprm_ingredient || []);
    let best = null, bv = 0;
    for (const l of loved) { let v = 0; for (const t of new Set(l.ing.map(i => i.t))) if (ids.has(t)) v += (idf[t] || 0) * (l.rating === 'love' ? 2 : 1); if (v > bv) { bv = v; best = l; } }
    r.why = crave || quick ? 'For “' + raw + '”' : best ? 'Like ' + short(best.name) : '';
    S.recipes[r.id] = r; S.seen.push(r.id); n++;
  });
  if (!crave) S.batches = (S.batches || 0) + 1;
  save();
  return {n, all: n < 20};
}

// ---------- a one-time copy ----------
// Packs your week, ratings, notes and settings into a link (after the #, so it never reaches a server); opening it in another
// browser loads them there, once. Devices that should stay the same use sync.js instead. Old links keep working: see take().
const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u8, T) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(T)).arrayBuffer());
async function packState() {
  const r = {}, mine = {}, base = new Set(PANTRY_DEFAULT.map(key)), has = new Set(S.pantry);
  for (const x of all()) { if (x.rating) r[x.id] = x.rating; if (x.mine) mine[x.id] = x.mine; }
  const extra = all().filter(x => x.src === 'added').map(x => x.id);
  const some = o => Object.keys(o).length ? o : undefined;
  const d = {v: 1, p: S.picks, r, a: extra, pd: {a: S.pantry.filter(k => !base.has(k)), r: [...base].filter(k => !has.has(k))}, st: S.set, b: S.batches || 0,
    o: picked().map(([x]) => x.id), c: some(S.cooked), g: some(S.got), e: S.extra.length ? S.extra : undefined, n: some(mine)};
  const raw = new TextEncoder().encode(JSON.stringify(d));
  return window.CompressionStream ? 'z' + b64u(await pipe(raw, new CompressionStream('deflate-raw'))) : 'j' + b64u(raw);
}
async function unpackState(s) {
  const raw = unb64u(s.slice(1));
  return JSON.parse(new TextDecoder().decode(s[0] === 'z' ? await pipe(raw, new DecompressionStream('deflate-raw')) : raw));
}
// recipes by number, for a device that doesn't have them yet
async function lookup(ids) {
  for (let i = 0; i < ids.length; i += 100) for (const x of await j(API + 'wprm_recipe?per_page=100&include=' + ids.slice(i, i + 100).join(',') + '&_fields=' + FIELDS)) {
    const r = toRecipe(x); r.src = 'added'; r.added = Date.now(); S.recipes[r.id] = S.recipes[r.id] || r;
  }
}
// loads what a link carries into this browser; fetches recipes this browser doesn't have yet
async function take(d, say) {
  const p = d.p || {};
  const want = [...new Set([...Object.keys(p), ...Object.keys(d.r || {}), ...(d.a || [])].map(Number))].filter(id => id && !S.recipes[id]);
  if (want.length) say('Loading ' + many(want.length, 'recipe') + ' from The Woks of Life…');
  await lookup(want);
  for (const [id, rt] of Object.entries(d.r || {})) if (S.recipes[id]) S.recipes[id].rating = rt;
  for (const [id, t] of Object.entries(d.n || {})) if (S.recipes[id]) S.recipes[id].mine = t;
  S.picks = {}; for (const [id, b] of Object.entries(p)) if (S.recipes[id]) S.picks[id] = b;
  S.at = {}; (d.o || []).forEach((id, i) => { S.at[id] = i + 1; });
  S.cooked = d.c || {}; S.got = d.g || {}; S.extra = d.e || []; S.tick = {};
  if (Array.isArray(d.pa)) S.pantry = [...new Set(d.pa.map(key))];   // links made before Dec 30 2026
  else if (d.pd) { const out = new Set(d.pd.r || []); S.pantry = [...new Set([...PANTRY_DEFAULT.map(key).filter(k => !out.has(k)), ...(d.pd.a || [])])]; }
  if (d.st) Object.assign(S.set, d.st);
  S.seen = [...new Set([...S.seen, ...want])]; S.batches = Math.max(S.batches || 0, d.b || 0);
  save();
  return {got: Object.keys(S.picks).length, missing: Object.keys(p).length - Object.keys(S.picks).length};
}
