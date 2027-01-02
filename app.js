'use strict';
// Grubi, part 2: the screens. What the app knows (recipes, amounts, packs, the shopping list) is in core.js, keeping
// devices the same is in sync.js. Four places, the same on phone and computer: Recipes, This week, Shopping, Map. A recipe,
// its cooking view and "Sync devices" open in a sheet on top. Each has its own address (#week, #r-26344, #cook-26344), so Back works.
const TABS = {recipes: 'Recipes', week: 'This week', shop: 'Shopping', map: 'Map'};
const STATE = {buy: 'To buy', got: 'Bought', home: 'At home', opt: 'Optional'};
const stateOf = e => e.have ? 'home' : e.got ? 'got' : e.opt ? 'opt' : 'buy';
const RATE = [['love', 'Make again', 'heart'], ['fine', 'OK', 'ok'], ['nope', 'Not for me', 'nope']];
let tab = 'recipes', over = null, filter = 'all', finding = false, sel = null, mapW = 0;
const pos = {}, open = new Set(), dry = new Set();   // dry: cravings with no new recipes left

// ---------- pieces ----------
const PATHS = {
  recipes: 'M3 11.500h18a9 9 0 0 1-5.500 8.300v1.200h-7v-1.200A9 9 0 0 1 3 11.500zM8.500 8c0-1.800 1.500-1.700 1.500-3.500M13.500 8c0-1.800 1.500-1.700 1.500-3.500',
  week: 'M5 5h14a1.500 1.500 0 0 1 1.500 1.500V19a1.500 1.500 0 0 1-1.500 1.500H5A1.500 1.500 0 0 1 3.500 19V6.500A1.500 1.500 0 0 1 5 5zM3.500 10h17M8 3v4M16 3v4',
  shop: 'M3.500 9.500h17l-1.700 10.500H5.200zM8 9.500L10.500 4M16 9.500L13.500 4M9.500 13v3.500M14.500 13v3.500',
  map: 'M6 3.500a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600M6 15.900a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600M18 9.700a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600M8.200 6.900l7.600 4M8.200 17.100l7.600-4',
  sync: 'M4.500 11.500A7.600 7.600 0 0 1 18.300 7.700L20 9.500M20 4.500v5h-5M19.500 12.500A7.600 7.600 0 0 1 5.700 16.300L4 14.500M4 19.500v-5h5',
  away: 'M4 4l16 16M7.500 18.500h9.300M19.700 16.800a4 4 0 0 0-2.200-6.600A6 6 0 0 0 9.800 6.700M6.700 10A4.300 4.300 0 0 0 7.500 18.500',
  lines: 'M4 6.500h16M4 12h16M4 17.500h10.500', dots: 'M5 12h.010M12 12h.010M19 12h.010', share: 'M12 15V3.500M8 7.300l4-3.800l4 3.800M8.500 10.500H6v10h12v-10h-2.500',
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.500 15.500l5 5',
  heart: 'M12 20s-7.800-4.700-7.800-10.200A4.300 4.300 0 0 1 12 7.300a4.300 4.300 0 0 1 7.800 2.500C19.800 15.300 12 20 12 20z',
  ok: 'M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 1 0 0-17M8.500 15h7M9 9.500v.600M15 9.500v.600',
  nope: 'M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 1 0 0-17M6.200 6.200l11.600 11.600',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.700l4.600 4.500L19.200 7.300', x: 'M6 6l12 12M18 6L6 18',
  trash: 'M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10.300 11v5M13.700 11v5', out: 'M7.500 16.500l9-9M9 7.500h7.500V15', next: 'M9 5.500l6.500 6.500L9 18.500',
  down: 'M5.500 9l6.500 6.500L18.500 9', up: 'M12 19V6M6.500 11.500L12 6l5.500 5.500', low: 'M12 5v13M6.500 12.500L12 18l5.500-5.500',
  pot: 'M5 10.500h14V17a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM2.500 12H5M19 12h2.500M8 7.500h8M12 7.500V5', home: 'M4 11.500L12 4.500l8 7V20h-5.500v-5.500h-5V20H4z',
  copy: 'M9 9h10.500v11.500H9zM5 15.500V4h10.500', swap: 'M4 8.500h14M14.500 5L18 8.500L14.500 12M20 15.500H6M9.500 12L6 15.500L9.500 19'};
function svg(tag, a, parent) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.append(e); return e; }
function icon(n) { const s = svg('svg', {viewBox: '0 0 24 24', class: 'i i-' + n, 'aria-hidden': 'true'}); svg('path', {d: PATHS[n]}, s); return s; }
// a recipe's photo. Some have no small version on Woks of Life, so the full one is used and remembered.
function photo(r, big) {
  if (!r.img) return null;
  const e = h('img', {src: big || r.full ? r.img : thumb(r.img), alt: '', loading: big ? 'eager' : 'lazy', decoding: 'async'});
  e.addEventListener('error', () => {
    if (e.getAttribute('src') === r.img) return e.remove();
    e.addEventListener('load', () => { r.full = 1; save(); }, {once: true}); e.src = r.img;
  });
  return e;
}
const plate = r => h('span', {class: 'plate'}, photo(r));
const face = () => h('img', {src: 'plate.svg', alt: '', class: 'face', width: 96, height: 96});
const nm = r => short(r.name);
const ext = (url, text, cls) => h('a', {class: cls || 'link', href: url, target: '_blank', rel: 'noopener'}, text, icon('out'));
const stepsUrl = r => r.url + '#recipe-' + r.id + '-instructions';
const empty = (title, text, btn, href, extra) => h('div', {class: 'empty'}, face(), h('h2', {text: title}), h('p', {text}), btn && h('a', {class: 'btn main', href}, btn), extra);
// swaps in new content but keeps the keyboard focus where it was (elements are matched by data-f), anything typed but not saved,
// and the photos already loaded
function paint(box, ...kids) {
  const a = document.activeElement, f = a && box.contains(a) && a.dataset.f, was = {}, now = kids.flat(Infinity).filter(Boolean);
  const typed = [...box.querySelectorAll('input[data-f],textarea[data-f]')].filter(e => e.value !== e.defaultValue);
  for (const i of box.querySelectorAll('img')) if (i.complete && i.naturalWidth) (was[i.src] = was[i.src] || []).push(i);
  for (const k of now) if (k.querySelectorAll) for (const i of k.querySelectorAll('img')) { const o = (was[i.src] || []).pop(); if (o) i.replaceWith(o); }
  box.replaceChildren(...now);
  const same = f => [...box.querySelectorAll('[data-f]')].find(x => x.dataset.f === f);
  for (const e of typed) { const n = same(e.dataset.f); if (n) n.value = e.value; }
  if (f) { const n = same(f); if (n) n.focus({preventScroll: true}); }
}
// a <details> that stays open while the page around it is redrawn
function fold(id, sum, ...kids) { return h('details', {class: 'fold', open: open.has(id), ontoggle: e => { e.target.open ? open.add(id) : open.delete(id); }}, h('summary', {'data-f': 'fold-' + id}, h('span', null, sum), icon('down')), ...kids); }

// ---------- changing things ----------
function change(fn) { hush(); fn(); save(); update(); }
function undoable(text, fn) { let back; change(() => { back = undoOf(fn); }); toast(text, 'Undo', () => { back(); save(); update(); }); }
let toastT;
function toast(text, label, fn) {
  hush();
  // a modal sheet blocks everything behind it, so the message goes inside when one is open
  ($('#sheet').open ? $('#sheet') : document.body).append(h('div', {class: 'toast', role: 'status'}, h('span', {text}), label && h('button', {onclick: () => { hush(); fn(); }}, label)));
  toastT = setTimeout(hush, label ? 9000 : 5000);
}
function hush() { clearTimeout(toastT); document.querySelectorAll('.toast').forEach(t => t.remove()); }
function add(r) { change(() => { S.picks[r.id] = 1; S.at[r.id] = Date.now(); delete S.cooked[r.id]; }); }
function forget(id) { for (const k of ['picks', 'at', 'cooked', 'tick']) delete S[k][id]; }
function drop(r) { undoable('Took ' + nm(r) + ' out of this week.', () => forget(r.id)); }
function rate(r, k) {
  if (k === 'nope' && r.rating !== 'nope') return undoable('Hid ' + nm(r) + '. It’s under Hidden.', () => { r.rating = k; if (!S.cooked[r.id]) forget(r.id); });
  change(() => { r.rating = r.rating === k ? null : k; });
}
const rating = r => h('div', {class: 'rating', role: 'group', 'aria-label': 'How was ' + nm(r) + '?'}, RATE.map(([k, t, i]) =>
  h('button', {class: k, 'data-f': 'rate-' + k + r.id, 'aria-pressed': String(r.rating === k), onclick: () => rate(r, k)}, icon(i), t)));
function stepper(r) {
  const b = S.picks[r.id], n = nm(r), set = x => change(() => { S.picks[r.id] = x; });
  return h('div', {class: 'stepper', role: 'group', 'aria-label': 'How many times to make ' + n},
    h('button', {'data-f': 'less' + r.id, 'aria-label': b > 1 ? 'Make ' + n + ' one time fewer' : 'Take ' + n + ' out of this week', onclick: () => b > 1 ? set(b - 1) : drop(r)}, icon(b > 1 ? 'minus' : 'trash')),
    h('span', {text: 'Make ' + b + '×'}),
    h('button', {'data-f': 'plus' + r.id, disabled: b >= 6, 'aria-label': 'Make ' + n + ' one more time', onclick: () => set(b + 1)}, icon('plus')));
}

// ---------- recipes ----------
const isNew = r => r.src === 'added' && !r.rating;
const FILTERS = [['all', 'All', r => r.rating !== 'nope'], ['love', 'Make again', r => r.rating === 'love'], ['new', 'New', isNew], ['hidden', 'Hidden', r => r.rating === 'nope']];
const query = () => { const c = parseCraving($('#q').value); c.on = c.words.length > 0 || c.quick; return c; };
function visible(c) {
  const keep = FILTERS.find(f => f[0] === filter)[2], rank = r => r.rating === 'love' ? 0 : r.rating === 'fine' ? 1 : 2, q = c.raw.toLowerCase();
  // a recipe that was found for these words counts as a match, even if they're only in its text on Woks of Life
  return all().filter(r => keep(r) && (!c.on || (r.q && r.q === q) || matches(r, c)))
    .sort((a, b) => (c.on ? 0 : rank(a) - rank(b)) || (b.added || 0) - (a.added || 0) || (a.rank || 0) - (b.rank || 0) || rank(a) - rank(b));
}
function dish(r) {
  const n = S.picks[r.id], buy = lines(r).filter(l => !l.have && !l.opt).length;
  return h('article', {class: 'dish' + (n ? ' picked' : ''), 'data-id': r.id},
    h('div', {class: 'spot'}, plate(r), isNew(r) && h('span', {class: 'new', text: 'New'}),
      h('button', {class: 'add', 'data-f': 'add' + r.id, 'aria-label': n ? 'Take ' + nm(r) + ' out of this week' : 'Add ' + nm(r) + ' to this week', onclick: () => n ? drop(r) : add(r)}, icon(n ? 'check' : 'plus'), n > 1 && n + '×')),
    h('h3', null, h('a', {href: '#r-' + r.id}, nm(r))),
    h('p', {class: 'meta', text: [mins(r.time), buy ? buy + ' to buy' : 'nothing to buy'].filter(Boolean).join(' · ')}),
    r.rating === 'love' && h('p', {class: 'tag love'}, icon('heart'), 'Make again'),
    isNew(r) && r.why && h('p', {class: 'meta why', text: r.why}),
    isNew(r) && !n && h('button', {class: 'hide', 'data-f': 'hide' + r.id, 'aria-label': 'Not for me: hide ' + nm(r), onclick: () => rate(r, 'nope')}, 'Not for me'),
    r.rating === 'nope' && h('button', {class: 'hide', 'data-f': 'back' + r.id, 'aria-label': 'Bring back ' + nm(r), onclick: () => rate(r, 'nope')}, 'Bring it back'));
}
function renderChips(c) {
  const words = c.raw.toLowerCase();
  paint($('#chips'), FILTERS.map(([k, t, f]) => { const n = all().filter(f).length; return (k === 'all' || n || filter === k) &&
      h('button', {class: 'chip', 'data-f': 'f-' + k, 'aria-pressed': String(filter === k), onclick: () => { filter = k; renderRecipes(); }}, t + ' ' + n); }),
    h('i', {class: 'sep', 'aria-hidden': 'true'}),
    KINDS.map(k => { const w = k.toLowerCase(), on = words.includes(w.split(' ')[0]);
      return h('button', {class: 'chip kind', 'data-f': 'k-' + k, 'aria-pressed': String(on), onclick: () => {
        const q = $('#q'), v = q.value.trim();
        q.value = on ? v.replace(new RegExp('\\b' + w + '\\b', 'i'), '').replace(/\s+/g, ' ').trim() : (v ? v + ' ' : '') + w; renderRecipes(); }}, k); }));
}
function renderMore(c = query()) {
  const out = c.on && dry.has(c.raw.toLowerCase()), text = finding ? 'Finding recipes…' : out ? 'No more for “' + c.raw + '”' : c.on ? 'Find 20 more for “' + c.raw + '”' : 'Find 20 more like my favorites';
  for (const b of document.querySelectorAll('.more')) { b.disabled = finding || out; b.classList.toggle('busy', finding); b.replaceChildren(icon('plus'), h('span', {text})); }
}
function say(text, bad) { const p = $('#say'); p.textContent = text; p.classList.toggle('bad', !!bad); }
function renderRecipes(quiet) {
  const c = query(), list = visible(c);
  $('#q-x').hidden = !$('#q').value; $('#hint').hidden = c.on || picked().length > 0;
  renderChips(c);
  if (!quiet && !finding) say(c.on ? (list.length ? list.length + ' of your recipes match “' + c.raw + '”.' : '') : '');
  const more = () => h('button', {class: 'btn main more', type: 'button', onclick: () => find(true)});
  paint($('#grid'), list.length ? list.map(dish) : h('div', {class: 'empty'}, face(),
    h('h2', {text: c.on ? 'None of your recipes match' : filter === 'love' ? 'No favorites yet' : filter === 'hidden' ? 'Nothing hidden' : 'No new recipes'}),
    h('p', {text: c.on ? 'The Woks of Life has more than a thousand. Grubi can look there for “' + c.raw + '”.' : filter === 'love' ? 'Open a recipe you’ve cooked and tap Make again.' : 'Find 20 more and they’ll show up here.'}), c.on && more()));
  paint($('#end'), list.length > 7 && more());
  renderMore(c); renderSide(); renderStrip();
}
async function find(fromEnd) {
  if (finding) return;
  const c = query(); finding = true; hush(); renderMore(c); $('#q').blur();
  let text, bad = false;
  try {
    const before = new Set(Object.keys(S.recipes)), got = await find20(c, say);
    if (c.on) { for (const id in S.recipes) if (!before.has(id)) S.recipes[id].q = c.raw.toLowerCase(); save(); filter = 'all'; if (got.all) dry.add(c.raw.toLowerCase()); } else filter = 'new';
    text = 'Added ' + many(got.n, 'recipe') + (c.on ? ' for “' + c.raw + '”' : ' like the ones you’d make again') + (got.all ? '. That’s all there is for now.' : '.');
  } catch (e) {
    if (e.none && c.on) dry.add(c.raw.toLowerCase());
    bad = true; text = e.message && !/Failed to fetch|NetworkError|Load failed/i.test(e.message) ? e.message : 'Couldn’t reach The Woks of Life. Check your connection and try again.';
  }
  finding = false; if (!bad) renderRecipes(true); renderMore(); say(text, bad);
  if (fromEnd || bad) $('#t-recipes').scrollIntoView({block: 'start'});
}
// this week next to the recipes on a wide screen, and as one line above the tabs on a phone
function renderSide() {
  const P = todo(), box = $('#side');
  if (!P.length) return paint(box, h('h2', {text: 'This week'}), h('p', {class: 'meta', text: 'Tap + on what you want to cook. The shopping list builds itself, and you’ll see how long the food lasts.'}));
  const L = lasts();
  paint(box, h('h2', {text: 'This week'}),
    h('ul', {class: 'mini'}, P.map(([r, b]) => h('li', null, plate(r), h('a', {href: '#r-' + r.id}, nm(r) + (b > 1 ? ' ' + b + '×' : '')),
      h('button', {class: 'x', 'data-f': 'x' + r.id, 'aria-label': 'Take ' + nm(r) + ' out of this week', onclick: () => drop(r)}, icon('x'))))),
    h('p', {class: 'sum'}, 'Lasts ' + ppl(S.set.people) + ' ', h('b', {text: dur(L.days)})), verdict(L, true),
    h('div', {class: 'acts'}, h('a', {class: 'btn', href: '#week'}, 'Plan'), h('a', {class: 'btn main', href: '#shop'}, icon('shop'), 'Shopping list')));
}
function renderStrip() {
  const P = todo(), s = $('#strip'), on = tab === 'recipes' && P.length > 0;
  s.hidden = !on; document.body.classList.toggle('stripped', on);
  if (on) s.replaceChildren(h('b', {text: P.length + ' to cook'}), h('span', {text: 'lasts ' + dur(lasts().days)}), icon('next'));
}

// ---------- one recipe ----------
const noteBox = (r, hint) => h('textarea', {rows: 2, placeholder: hint, 'data-f': 'note' + r.id, onchange: e => {
  const v = e.target.value.trim(), now = S.recipes[r.id]; e.target.defaultValue = e.target.value; if (v) now.mine = v; else delete now.mine; save(); }}, r.mine || '');
function lineRow(l) {
  return h('li', null, h('span', {class: 'q', text: l.amt}), h('span', null, l.name, l.opt && h('small', {text: ' optional'}), l.swap && h('small', {class: 'swap'}, icon('swap'), 'instead of ' + l.swap)));
}
function recipeSheet(r) {
  const b = S.picks[r.id], L = lines(r, b || 1), buy = L.filter(l => !l.have), home = L.filter(l => l.have), tips = PREP[r.id];
  return [h('div', {class: 'hero'}, photo(r, true)),
    h('div', {class: 'in'},
      h('h2', {tabindex: -1, autofocus: true, text: nm(r)}),
      h('p', {class: 'meta', text: [mins(r.time), num(String(r.serv)) && 'serves ' + r.serv, 'from The Woks of Life'].filter(Boolean).join(' · ')}),
      h('div', {class: 'acts' + (b ? '' : ' tight')}, b ? stepper(r) : h('button', {class: 'btn main', 'data-f': 'plus' + r.id, onclick: () => add(r)}, icon('plus'), 'Add to this week'),
        b ? h('a', {class: 'btn main', href: '#cook-' + r.id, 'data-over': '1'}, icon('pot'), 'Cook it') : ext(stepsUrl(r), 'Cooking steps', 'btn')),
      r.note && h('p', {class: 'tip'}, h('b', {text: 'Your way: '}), r.note),
      tips && fold('prep' + r.id, 'Meal prep tips', h('ul', {class: 'dots'}, tips.map(t => h('li', {text: t})))),
      h('h3', {text: 'Ingredients' + (b > 1 ? ', for ' + b + ' times' : '')}),
      buy.length > 0 && [h('p', {class: 'lab buy', text: buy.length + ' to buy'}), h('ul', {class: 'ings'}, buy.map(lineRow))],
      home.length > 0 && [h('p', {class: 'lab home', text: home.length + ' at home'}), h('ul', {class: 'ings'}, home.map(lineRow))],
      h('h3', {text: 'Your rating'}), rating(r), h('p', {class: 'meta', text: 'Make again tells Grubi what to look for next. Not for me hides it.'}),
      h('label', {class: 'mine'}, h('h3', {text: 'Your note'}), noteBox(r, 'What would you change next time?')),
      h('p', null, ext(r.url, 'Full recipe on The Woks of Life')))];
}

// ---------- cooking ----------
let lock = null;
async function awake(on) {
  try {
    if (on && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    else if (!on && lock) await lock.release();
  } catch (e) {}
  const t = $('#awake'); if (t) t.textContent = lock ? 'Your screen stays on while this is open.' : '';
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && over && over.t === 'cook') awake(true); });
function cookSheet(r) {
  const b = S.picks[r.id] || 1, T = new Set(S.tick[r.id] || []), L = lines(r, b), title = h('h2', {tabindex: -1, autofocus: true, text: nm(r)});
  if (S.cooked[r.id]) return h('div', {class: 'in cooked'}, face(), title, h('p', {text: 'Nice, that’s cooked. How was it?'}), rating(r),
    h('label', {class: 'mine'}, h('span', {class: 'lab', text: 'Your note for next time'}), noteBox(r)),
    h('a', {class: 'btn main', href: '#week'}, todo().length ? 'Back to this week' : 'Done'),
    h('button', {class: 'link', 'data-f': 'uncook', onclick: () => change(() => { delete S.cooked[r.id]; })}, 'I haven’t cooked it yet'));
  return [h('div', {class: 'in'}, title,
      h('p', {class: 'meta', text: [mins(r.time), b > 1 ? 'amounts for ' + b + ' times' : num(String(r.serv)) && 'serves ' + r.serv].filter(Boolean).join(' · ')}),
      ext(stepsUrl(r), 'Open the steps on The Woks of Life', 'btn main wide'),
      r.note && h('p', {class: 'tip'}, h('b', {text: 'Your way: '}), r.note), r.mine && h('p', {class: 'tip'}, h('b', {text: 'Your note: '}), r.mine),
      PREP[r.id] && fold('prep' + r.id, 'Meal prep tips', h('ul', {class: 'dots'}, PREP[r.id].map(t => h('li', {text: t})))),
      h('h3', {text: 'Get everything out'}),
      h('ul', {class: 'out'}, L.map(l => h('li', null, h('button', {role: 'checkbox', 'aria-checked': String(T.has(l.n)), 'data-f': 't' + l.n, onclick: () => change(() => { T.has(l.n) ? T.delete(l.n) : T.add(l.n); S.tick[r.id] = [...T]; })},
        h('span', {class: 'box'}, icon('check')), h('span', {class: 'q', text: l.amt}), h('span', null, l.name, l.opt && h('small', {text: ' optional'}), l.swap && h('small', {class: 'swap'}, icon('swap'), 'instead of ' + l.swap)))))),
      h('p', {id: 'awake', class: 'meta', role: 'status'})),
    h('div', {class: 'foot'}, h('button', {class: 'btn done', onclick: () => change(() => { if (!S.picks[r.id]) { S.picks[r.id] = 1; S.at[r.id] = Date.now(); } S.cooked[r.id] = Date.now(); delete S.tick[r.id]; })}, icon('check'), 'I cooked this'))];
}

// ---------- this week ----------
const VERDICT = {low: ['low', 'Too little'], ok: ['check', 'About right'], high: ['up', 'More than you need']};
const verdict = (L, brief) => h('p', {class: 'verdict ' + L.state}, icon(VERDICT[L.state][0]), VERDICT[L.state][1] + (brief ? '' : ' for ' + wks(S.set.weeks)));
function meter(L) {
  const st = S.set, max = Math.max(L.target * 1.3, L.days * 1.03), at = d => 'left:' + (d / max * 100).toFixed(1) + '%', wide = d => 'width:' + Math.max(1.5, d / max * 100).toFixed(1) + '%';
  const pick = (k, opts) => h('select', {'data-f': 'set-' + k, onchange: e => change(() => { const v = e.target.value; S.set[k] = isNaN(v) ? v : +v; })}, opts.map(([v, t]) => h('option', {value: v, selected: S.set[k] === v}, t)));
  // what the packs leave over, the ones that make the most extra meals first
  const over = new Map();
  for (const [r, b] of todo()) { const s = L.W.stretch[r.id]; if (s.by && hasLeft(s.by)) over.set(s.by, (over.get(s.by) || 0) + mealsOf(r, s.times - b)); }
  const left = [...over].sort((a, b) => b[1] - a[1]).map(([w]) => amtOf(w.left, w.it) + (w.it.h.base === 'ct' ? '' : ' of ' + proper(w.it.label.toLowerCase())));
  const what = L.state === 'low' ? 'About ' + many(L.short, 'meal') + ' short. Add a recipe, or make one twice.'
    : L.state === 'high' ? 'About ' + many(L.extra, 'extra meal') + '.' + (L.more && left.length ? ' The packs leave about ' + listOf(left.length > 4 ? [...left.slice(0, 4), 'more'] : left) + '.' : '') + ' Freeze what you can, or drop a recipe.' : 'Nothing to change.';
  return h('section', {class: 'card last'}, h('h3', {text: 'Will it last?'}),
    h('p', {class: 'big'}, h('small', {text: (L.more ? 'What you buy lasts ' : 'These recipes last ') + ppl(st.people)}), cap(dur(L.days))),
    verdict(L), h('p', {class: 'meta', text: what}),
    h('div', {class: 'bar', 'aria-hidden': 'true'}, L.more && h('i', {class: 'packs', style: wide(L.days)}), h('i', {class: 'plain', style: wide(L.more ? L.days0 : L.days)}), h('b', {style: at(L.target)})),
    h('p', {class: 'goal', 'aria-hidden': 'true'}, h('span', {style: at(L.target)}, wks(st.weeks))),
    L.more && h('ul', {class: 'legend'}, h('li', null, h('i', {class: 'plain'}), h('span', null, 'Recipes as picked: ', h('b', {text: many(Math.round(L.m0), 'meal')}), ', ' + dur(L.days0).replace('about ', ''))),
      h('li', null, h('i', {class: 'packs'}), h('span', null, 'Using up the packs: ', h('b', {text: many(Math.round(L.m), 'meal')}), ', ' + dur(L.days).replace('about ', '')))),
    h('div', {class: 'sets'}, h('label', null, 'People', pick('people', [1, 2, 3, 4, 5, 6].map(n => [n, n]))), h('label', null, 'Meals a day', pick('meals', [1, 2, 3].map(n => [n, n]))), h('label', null, 'Should last', pick('weeks', [1, 2, 3, 4].map(n => [n, wks(n)])))),
    fold('count', 'How this is counted',
      h('label', {class: 'opt'}, 'Portions ', pick('portion', [['main', 'One dish is the whole meal'], ['shared', 'Shared with other dishes']])),
      h('p', {class: 'meta', text: st.portion === 'main' ? 'The Woks of Life sizes recipes for a meal with several dishes. When one dish is the whole meal, a recipe that serves 4 counts as about 3 meals.' : 'Servings are counted the way the recipes give them.'}),
      h('p', {class: 'meta', text: '“Meals a day” is how many of your meals come from these recipes.'}),
      h('p', {class: 'meta', text: 'Weee’s packs are often bigger than a recipe needs. “Using up the packs” means cooking the same dishes again until the main ingredient runs out, topping up the cheap extras.'})));
}
function weekRow(r, b, L) {
  const s = L.W.stretch[r.id], fits = Math.min(6, Math.floor(s.times + 1e-9)), meals = Math.max(1, Math.round(mealsOf(r, b)));
  return h('li', {class: 'wk'}, plate(r),
    h('div', null, h('h4', null, h('a', {href: '#r-' + r.id}, nm(r))), h('p', {class: 'meta', text: [mins(r.time), 'about ' + many(meals, 'meal')].filter(Boolean).join(' · ')}),
      s.by && fits > b && L.state !== 'high' && h('p', {class: 'meta'}, 'The ' + s.by.it.label.toLowerCase() + ' you buy ' + 'covers making it ' + fits + '×. ', h('button', {class: 'link', 'data-f': 'fit' + r.id, onclick: () => change(() => { S.picks[r.id] = fits; })}, 'Make ' + fits + '×'))),
    h('div', {class: 'wk-a'}, stepper(r), h('a', {class: 'btn', href: '#cook-' + r.id}, icon('pot'), 'Cook')));
}
function cookedRow(r) {
  const day = new Date(S.cooked[r.id]).toLocaleDateString('en-US', {weekday: 'long'});
  return h('li', {class: 'wk was'}, plate(r), h('div', null, h('h4', null, h('a', {href: '#r-' + r.id}, nm(r))), h('p', {class: 'meta', text: 'Cooked ' + day})),
    h('div', {class: 'wk-a'}, rating(r), h('button', {class: 'btn small', 'data-f': 'again' + r.id, onclick: () => change(() => { delete S.cooked[r.id]; S.picks[r.id] = 1; S.at[r.id] = Date.now(); })}, 'Cook it again this week')));
}
function renderWeek() {
  const box = $('#t-week'), P = todo(), C = done(), L = lasts();
  if (!P.length && !C.length) return paint(box, empty('Nothing picked yet', 'Tap + on the recipes you want to cook. Grubi builds the shopping list and works out how long the food lasts.', 'Pick recipes', '#recipes', h('a', {class: 'link', href: deviceHash()}, 'Picked them on another device?')));
  paint(box, h('header', {class: 'head'}, h('h2', {text: 'This week'}), h('p', {class: 'meta', text: P.length + ' to cook' + (C.length ? ', ' + C.length + ' cooked' : '')})),
    h('div', {class: 'two'}, P.length > 0 && meter(L),
      h('div', {class: 'main'},
        P.length > 0 ? [h('h3', {text: 'To cook'}), h('ul', {class: 'rows'}, P.map(([r, b]) => weekRow(r, b, L)))] : h('div', {class: 'card'}, h('h3', {text: 'All cooked'}), h('p', {text: 'That’s everything you picked. Start a new week when you’re ready.'})),
        C.length > 0 && [h('h3', {text: 'Cooked'}), h('ul', {class: 'rows'}, C.map(([r]) => cookedRow(r)))],
        h('div', {class: 'acts'}, P.length > 0 && h('a', {class: 'btn main', href: '#shop'}, icon('shop'), 'Shopping list'), h('a', {class: 'btn', href: '#recipes'}, icon('plus'), 'Add recipes'),
          h('button', {class: 'btn', onclick: newWeek}, 'Start a new week')))));
}
function newWeek() { undoable('New week started. Your ratings, notes and recipes are kept.', () => { S.picks = {}; S.at = {}; S.cooked = {}; S.got = {}; S.tick = {}; S.extra = []; open.clear(); startWeek(); }); window.scrollTo(0, 0); }

// ---------- shopping ----------
const packSize = p => p.unit === 'ct' ? many(p.size, 'egg') : lbs(p.size);
function packText(w) {
  const p = w.it.p, bunch = p.est && /bunch/i.test(p.name), piece = p.est && /\b1 count/i.test(p.name);
  return [h('b', {text: 'Buy ' + (bunch ? many(w.n, 'bunch', 'bunches') : piece ? w.n : (w.n > 1 ? w.n + ' packs of ' : '1 pack, ') + packSize(p))}), ' for ' + money(w.cost),
    hasLeft(w) && ', leaves about ' + amtOf(w.left, w.it)];
}
function item(e) {
  const id = 'i-' + e.k, on = open.has(id), who = recipesOf(e);
  return h('li', {class: 'item' + (e.got ? ' got' : '')},
    h('button', {class: 'tick', role: 'checkbox', 'aria-checked': String(e.got), 'aria-label': 'Got ' + e.name, 'data-f': 'g-' + e.k, onclick: () => change(() => { if (e.got) delete S.got[e.k]; else S.got[e.k] = Object.fromEntries(e.rids); })}, h('span', {class: 'box'}, icon('check'))),
    h('button', {class: 'what', 'aria-expanded': String(on), 'data-f': id, onclick: () => { on ? open.delete(id) : open.add(id); renderShop(); }},
      h('span', {class: 'n'}, h('b', {text: e.name}), (e.amt || e.opt) && [' ', h('span', {class: 'amt', text: [e.amt, e.opt && 'optional'].filter(Boolean).join(', ')})]),
      e.since.length > 0 && h('span', {class: 'flag'}, icon('up'), 'You got this earlier. Now ' + listOf(e.since) + (e.since.length > 1 ? ' need' : ' needs') + ' it too.'),
      e.swaps && h('span', {class: 'flag'}, icon('swap'), 'Instead of ' + listOf([...e.swaps])),
      !e.got && e.pk && h('span', {class: 'pack'}, packText(e.pk)),
      !e.got && e.pk && shortBy(e.pk) && h('span', {class: 'flag'}, icon('low'), shortBy(e.pk)),
      !e.got && h('span', {class: 'for', text: 'For ' + (who.length > 2 ? who.slice(0, 2).join(', ') + ' and ' + (who.length - 2) + ' more' : listOf(who))})),
    h('a', {class: 'weee', href: weeeUrl(e), target: '_blank', rel: 'noopener', 'aria-label': (e.pk ? 'Open ' + e.name + ' on Weee' : 'Search Weee for ' + e.name)}, 'Weee', icon('out')),
    on && h('div', {class: 'more-in'}, h('ul', {class: 'dots'}, e.uses.map(([n, a]) => h('li', {text: n + (a ? ': ' + a : '')}))),
      e.alts.size > 0 && h('p', {class: 'meta', text: 'The recipe also allows ' + listOf([...e.alts]) + '. This list sticks to its first choice.'}),
      e.pk && h('p', {class: 'meta', text: 'Cheapest on Weee' + (e.pk.it.p.est ? '' : e.pk.it.p.unit === 'ct' ? ' per egg' : ' per pound') + ': ' + packLine(e.pk) + '.' + (e.pk.it.p.est ? ' It’s sold by the ' + (/bunch/i.test(e.pk.it.p.name) ? 'bunch' : 'piece') + ', so its weight is a guess.' : '')}),
      h('button', {class: 'btn small', 'data-f': 'h-' + e.k, onclick: () => undoable(e.name + ' now counts as at home, for later weeks too.', () => { S.pantry.push(e.k); delete S.got[e.k]; })}, icon('home'), 'I always have this at home')));
}
function renderShop() {
  const box = $('#t-shop'), items = shop(), ex = S.extra, need = items.filter(e => !e.have), home = items.filter(e => e.have).sort((a, b) => FRESH.has(b.cat) - FRESH.has(a.cat) || a.name.localeCompare(b.name));
  if (!items.length && !ex.length && !todo().length) return paint(box, empty(done().length ? 'Everything’s cooked' : 'Your list is empty', done().length ? 'Start a new week and pick what’s next.' : 'Pick recipes and everything you need lands here, sorted by aisle, with the cheapest pack on Weee.', 'Pick recipes', '#recipes'), ownForm());
  const buy = need.filter(e => stateOf(e) === 'buy').length + ex.filter(x => !x.got).length, got = need.filter(e => e.got).length + ex.filter(x => x.got).length, priced = need.filter(e => e.pk && !e.got), cost = priced.reduce((a, e) => a + e.pk.cost, 0);
  const day = WEEE.checked ? new Date(WEEE.checked + 'T12:00').toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : '';
  paint(box, h('header', {class: 'head'}, h('h2', {text: 'Shopping list'}), h('p', {class: 'meta', role: 'status', text: (buy ? buy + ' to buy' : 'All done') + (got ? ', ' + got + ' ticked off' : '')})),
    h('div', {class: 'two shop'},
      h('div', {class: 'card do'},
        priced.length > 0 && h('p', {class: 'meta'}, h('b', {class: 'sumup', text: 'About $' + Math.round(cost)}), 'for ' + priced.length + ' of these (Weee prices from ' + day + ').' + (buy > priced.length ? ' The rest isn’t priced.' : '')),
        h('div', {class: 'acts tight'}, h('button', {class: 'btn main', 'data-f': 'copy', onclick: () => copyList(items)}, icon('copy'), 'Copy for Claude'), ext('https://www.weee.com/en/cart', 'Weee cart', 'btn')),
        h('p', {class: 'meta', text: 'Paste it to Claude to fill your cart. It asks you before changing a cut or a pack.'})),
      home.length > 0 && h('div', {class: 'card kitchen'}, fold('home', 'At home: ' + many(home.length, 'thing') + '. Run out of any?',
        h('p', {class: 'meta', text: 'Tap anything you’ve run out of and it goes on the list.'}),
        h('div', {class: 'chips wrap'}, home.map(e => h('button', {class: 'chip', 'data-f': 'home-' + e.k, 'aria-label': 'Ran out of ' + e.name, onclick: () => undoable(e.name + ' is on the list.', () => { S.pantry = S.pantry.filter(k => k !== e.k); delete S.got[e.k]; })}, icon('plus'), e.name))))),
      h('div', {class: 'main'},
        AISLES.map(a => { const L = need.filter(e => e.cat === a); return L.length > 0 && [h('h3', {text: a}), h('ul', {class: 'items'}, L.map(item)),
          a === 'Meat & seafood' && h('p', {class: 'meta keep', text: 'Raw chicken, ground meat and seafood keep 1–2 days in the fridge, chops and roasts 3–5. Freeze what you’ll cook later.'})]; }),
        h('h3', {text: 'Your own items'}),
        ex.length > 0 && h('ul', {class: 'items'}, ex.map((x, i) => h('li', {class: 'item own' + (x.got ? ' got' : '')},
          h('button', {class: 'tick', role: 'checkbox', 'aria-checked': String(!!x.got), 'aria-label': 'Got ' + x.n, 'data-f': 'x-' + i, onclick: () => change(() => { x.got = !x.got; })}, h('span', {class: 'box'}, icon('check'))),
          h('span', {class: 'what'}, h('span', {class: 'n'}, h('b', {text: x.n}))),
          h('button', {class: 'x', 'aria-label': 'Remove ' + x.n, onclick: () => undoable('Removed ' + x.n + '.', () => { S.extra = S.extra.filter(y => y !== x); })}, icon('x'))))),
        ownForm())));
}
function addOwn(n) {
  const x = S.extra.find(x => x.n.toLowerCase() === n.toLowerCase());
  change(() => { if (x) x.got = false; else S.extra.push({n, at: Date.now()}); });
}
function ownForm() {
  return h('form', {class: 'own', onsubmit: ev => { ev.preventDefault(); const v = ev.target.elements.n.value.trim(); if (v) { ev.target.elements.n.value = ''; addOwn(v); } }},
    h('input', {name: 'n', 'data-f': 'own', autocomplete: 'off', enterkeyhint: 'done', maxlength: 80, placeholder: 'Add milk, fruit, anything', 'aria-label': 'Add your own item'}), h('button', {class: 'btn', type: 'submit'}, 'Add'));
}
async function copyList(items) {
  const text = claudeText(items);
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it to Claude.'); }
  catch (e) { askBox('Copy this list', h('textarea', {class: 'cp', readonly: true, rows: 9, 'aria-label': 'Shopping list', onfocus: e => e.target.select()}, text), 'Done'); $('#ask textarea').focus(); }
}

// ---------- map: which dishes share which ingredients ----------
function mapData() {
  const E = shop(), R = todo().map(([r, b]) => ({id: r.id, name: nm(r), r, b, ing: E.filter(e => e.rids.has(r.id))}));
  const groups = Object.keys(STATE).map(k => [k, E.filter(e => stateOf(e) === k).sort((a, b) => b.rids.size - a.rids.size || a.name.localeCompare(b.name))]).filter(g => g[1].length);
  return {E, R, groups};
}
const same = (a, b) => a && b && a[0] === b[0] && String(a[1]) === String(b[1]);
function renderMap() {
  const box = $('#t-map'), d = mapData();
  if (!d.R.length) return paint(box, empty('Nothing to map yet', 'Pick a few recipes and this shows which ingredients they share, so you can pick dishes that use up the same things.', 'Pick recipes', '#recipes'));
  if (sel && !(sel[0] === 'r' ? d.R.some(x => x.id === sel[1]) : d.E.some(e => e.k === sel[1]))) sel = null;
  const shared = d.E.filter(e => e.rids.size > 1 && stateOf(e) !== 'home').length;
  mapW = window.innerWidth;
  const body = h('div', {class: 'm-body'});
  mapW < 760 ? mapPhone(body, d) : mapWide(body, d);
  paint(box, h('header', {class: 'head'}, h('h2', {text: 'What shares what'}), h('p', {class: 'meta', text: many(d.R.length, 'dish', 'dishes') + ', ' + d.E.length + ' ingredients. ' + (shared ? shared + ' of the things you buy ' + (shared === 1 ? 'goes' : 'go') + ' in more than one dish.' : '')})), body);
}
function mapRead(d) {
  if (!sel) return [mapW < 760 ? 'Tap a dish to see what goes in it, or an ingredient to see where it goes.' : 'Point at or click a dish or an ingredient to see what it’s joined to.'];
  if (sel[0] === 'r') {
    const x = d.R.find(x => x.id === sel[1]), buy = x.ing.filter(e => stateOf(e) === 'buy').length, sh = x.ing.filter(e => e.rids.size > 1).length;
    return [h('b', {text: x.name}), ': ' + many(x.ing.length, 'ingredient') + ', ' + buy + ' to buy, ' + sh + ' shared. ', h('a', {class: 'link', href: '#r-' + x.id}, 'Open recipe')];
  }
  const e = d.E.find(e => e.k === sel[1]);
  return [h('b', {text: e.name}), (e.amt ? ' (' + e.amt + ')' : '') + ', ' + STATE[stateOf(e)].toLowerCase() + '. Goes in ' + listOf(recipesOf(e)) + '.'];
}
function mapPhone(box, d) {
  const hit = x => !sel || (sel[0] === 'r' ? x.id === sel[1] : x.ing.some(e => e.k === sel[1]));
  const tap = (t, k) => { const y = $('.m-dishes', box).scrollLeft; sel = same(sel, [t, k]) ? null : [t, k]; renderMap(); $('.m-dishes').scrollLeft = y; };
  paint(box, h('div', {class: 'm-top'}, h('div', {class: 'm-dishes', role: 'group', 'aria-label': 'Dishes this week'}, d.R.map(x =>
      h('button', {class: 'm-dish' + (hit(x) ? '' : ' dim'), 'data-f': 'mr' + x.id, 'aria-pressed': String(same(sel, ['r', x.id])), onclick: () => tap('r', x.id)}, plate(x.r), h('span', {text: x.name})))),
      h('p', {class: 'm-read', role: 'status'}, mapRead(d))),
    d.groups.map(([k, list]) => { const L = sel && sel[0] === 'r' ? list.filter(e => e.rids.has(sel[1])) : list; return L.length > 0 && [h('h3', null, h('i', {class: 'dot ' + k}), STATE[k] + ' ' + L.length), h('ul', {class: 'm-rows'}, L.map(e => {
      const R = d.R.filter(x => e.rids.has(x.id));
      return h('li', null, h('button', {class: sel && sel[0] === 'i' && sel[1] !== e.k ? 'dim' : '', 'data-f': 'mi' + e.k, 'aria-pressed': String(same(sel, ['i', e.k])), 'aria-label': e.name + ', in ' + listOf(recipesOf(e)), onclick: () => tap('i', e.k)},
        h('span', {text: e.name}), h('span', {class: 'stack'}, R.slice(0, 4).map(x => plate(x.r)), R.length > 4 && h('small', {text: '+' + (R.length - 4)})))); }))]; }));
}
const cut = (t, n) => t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
function mapWide(box, d) {
  const w = Math.max(680, Math.min(1120, $('#t-map').clientWidth)), DW = 290, X = w - 340, H = 27, read = h('p', {class: 'm-read', role: 'status'});
  const s = svg('svg', {width: w, class: 'm-svg', role: 'group', 'aria-label': 'Dishes on the left, joined to their ingredients on the right'});
  const text = (p, x, y, t, cls) => { const e = svg('text', {x, y, class: cls || '', 'dominant-baseline': 'central'}, p); e.textContent = t; return e; };
  const at = {}, heads = []; let y = 4;
  d.groups.forEach(([k, list]) => { y += 16; heads.push([k, y, list.length]); y += H; list.forEach(e => { at[e.k] = y; y += H; }); });
  const T = Math.max(y, d.R.length * 82), gap = T / d.R.length, lines = [], nodes = {}, clip = svg('defs', {}, s);
  s.setAttribute('height', T); s.setAttribute('viewBox', '0 0 ' + w + ' ' + T);
  d.R.forEach((x, i) => { x.y = gap * i + gap / 2; x.ing.forEach(e => lines.push({r: x.id, k: e.k, p: svg('path', {class: 'm-e ' + stateOf(e), d: 'M' + DW + ' ' + x.y + 'C' + (DW + 110) + ' ' + x.y + ' ' + (X - 110) + ' ' + at[e.k] + ' ' + (X - 12) + ' ' + at[e.k]}, s)})); });
  const light = o => {
    s.classList.toggle('on', !!o); for (const k in nodes) nodes[k].classList.remove('hit');
    if (o) nodes[o[0] + o[1]].classList.add('hit');
    for (const l of lines) { const hit = o && (o[0] === 'r' ? l.r === o[1] : l.k === o[1]); l.p.classList.toggle('hit', !!hit); if (hit) nodes[o[0] === 'r' ? 'i' + l.k : 'r' + l.r].classList.add('hit'); }
  };
  const show = o => { const was = sel; if (o) sel = o; light(sel); read.replaceChildren(...mapRead(d)); sel = was; };
  const bind = (g, t, k) => { const o = [t, k];
    g.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !sel) show(o); }); g.addEventListener('pointerleave', () => { if (!sel) show(); });
    g.addEventListener('focus', () => { if (!sel) show(o); }); g.addEventListener('blur', () => { if (!sel) show(); });
    const tap = () => { sel = same(sel, o) ? null : o; show(); };
    g.addEventListener('click', tap); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); } });
    nodes[t + k] = g; };
  d.R.forEach((x, i) => {
    const g = svg('g', {class: 'm-r', tabindex: 0, role: 'button', 'aria-label': x.name + ': ' + x.ing.map(e => e.name).join(', ')}, s), r = 27, cx = 38;
    svg('rect', {x: 1, y: x.y - 35, width: DW - 2, height: 70, rx: 18}, g); svg('circle', {cx, cy: x.y, r, class: 'rim'}, g);
    svg('circle', {cx, cy: x.y, r: r - 5}, svg('clipPath', {id: 'mc' + i}, clip));
    const src = x.r.full ? x.r.img : thumb(x.r.img), im = svg('image', {href: src, x: cx - r + 5, y: x.y - r + 5, width: 2 * r - 10, height: 2 * r - 10, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#mc' + i + ')'}, g);
    im.addEventListener('error', () => im.setAttribute('href', x.r.img), {once: true});
    const L = ['']; for (const v of x.name.split(' ')) { const l = L[L.length - 1]; if (l && (l + ' ' + v).length > 24 && L.length < 2) L.push(v); else L[L.length - 1] = (l + ' ' + v).trim(); }
    const meta = [many(x.ing.length, 'ingredient'), x.b > 1 && x.b + '×'].filter(Boolean).join(' · ');
    if (L[1]) { text(g, 78, x.y - 17, cut(L[0], 26), 'b'); text(g, 78, x.y + 1, cut(L[1], 26), 'b'); text(g, 78, x.y + 19, meta, 's'); } else { text(g, 78, x.y - 9, cut(L[0], 26), 'b'); text(g, 78, x.y + 11, meta, 's'); }
    bind(g, 'r', x.id);
  });
  heads.forEach(([k, hy, n]) => text(s, X - 18, hy, STATE[k] + ' ' + n, 'h'));
  d.E.forEach(e => {
    const g = svg('g', {class: 'm-i ' + stateOf(e), tabindex: 0, role: 'button', 'aria-label': e.name + ', in ' + listOf(recipesOf(e))}, s), v = at[e.k];
    svg('rect', {x: X - 24, y: v - 13, width: w - X + 24, height: 26, rx: 9}, g); svg('circle', {cx: X - 12, cy: v, r: 5}, g);
    text(g, X + 4, v, cut(e.name, 34)); if (e.rids.size > 1) text(g, w - 10, v, e.rids.size + ' dishes', 's end');
    bind(g, 'i', e.k);
  });
  paint(box, h('div', {class: 'm-top'}, read), h('div', {class: 'm-scroll'}, s)); show();
}
addEventListener('resize', () => { if (tab === 'map' && window.innerWidth !== mapW) renderMap(); });

// ---------- the same on your phone and computer ----------
const SHARE = () => !!navigator.share && matchMedia('(pointer: coarse)').matches;
const offline = () => !!Y && (misses > 1 || navigator.onLine === false);
// On a phone's browser this sheet's address carries the code, so an icon added to the Home Screen from here opens connected.
const installable = () => !!Y && !APP && HERE !== 'computer';
const coded = () => /^#sync=/.test(location.hash), deviceHash = () => installable() ? '#sync=' + spell(Y.code, '-') : '#device';
async function sendLink(title, url) {
  if (SHARE()) { try { await navigator.share({title, url}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied.'); }
  catch (e) { await askBox('Copy this link', h('input', {class: 'cp', readonly: true, value: url, 'aria-label': 'Link', onfocus: e => e.target.select()}), 'Done'); }
}
function codeForm() {
  return h('form', {class: 'own', onsubmit: ev => { ev.preventDefault(); const e = ev.target.elements.c, copy = e.value.match(/#from=([zj][\w-]+)/), c = readCode(e.value);
      if (copy) receive(copy[1]); else if (c) { e.blur(); connect(c); } else toast(e.value.trim() ? 'That isn’t a whole code. It’s 12 letters.' : 'Type the 12 letters from your other device.'); }},
    h('label', null, h('span', {class: 'lab', text: 'Code or link'}), h('input', {name: 'c', 'data-f': 'code', autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', placeholder: '12 letters'})), h('button', {class: 'btn', type: 'submit'}, 'Connect'));
}
function qrCode(url) {
  const m = qr(url), N = m.length, s = svg('svg', {viewBox: '-4 -4 ' + (N + 8) + ' ' + (N + 8), role: 'img', 'aria-label': 'QR code that connects your phone', 'shape-rendering': 'crispEdges'});
  svg('path', {fill: '#000', d: m.map((row, y) => row.map((v, x) => v ? 'M' + x + ' ' + y + 'h1v1h-1z' : '').join('')).join('')}, s);
  return h('div', {class: 'qr'}, s);
}
// opens the sync sheet where you are. The mark in the history survives a reload, and tells it apart from an icon opening the same address.
function openSync() {
  if (location.hash !== deviceHash() || !history.state) history.replaceState({in: !!(history.state && history.state.in), sync: true}, '', deviceHash());
  seenHash = location.hash; showOver({t: 'device'});
}
const title = text => h('h2', {tabindex: -1, autofocus: true, text});
function syncOff() {
  return [title('Sync your phone and computer'),
    h('p', {text: 'Pick recipes on one, shop and cook with the other. Your week, shopping list, ratings and notes stay the same on both, by themselves.'}),
    canSync() ? h('button', {class: 'btn main wide', 'data-f': 'on', onclick: startSyncing}, icon('sync'), 'Turn on sync') : h('p', {class: 'tip', text: 'This browser is too old to sync. Update it, or use another one.'}),
    h('h3', {text: APP ? 'Used Grubi somewhere else before?' : 'Already on somewhere else?'}),
    h('p', {class: 'meta', text: APP ? 'This app starts out empty. Open Grubi where your recipes are, tap “In sync” or “Sync devices” at the top, and type the code it shows here.'
      : HERE === 'computer' ? 'Open Grubi on your phone, tap “In sync” at the top, and type the code it shows here.'
      : 'Open Grubi on your computer and click “In sync” at the top. Point this ' + HERE + '’s camera at the square code, or type the letters under it here.'}),
    codeForm(),
    !APP && fold('copy', 'Send someone a one-time copy', h('p', {class: 'meta', text: 'They get your week, ratings and notes as they are now. What they change stays with them.'}),
      h('button', {class: 'btn', 'data-f': 'send-copy', onclick: async () => sendLink('Grubi: this week’s recipes', HOME + '#from=' + await packState())}, icon('copy'), SHARE() ? 'Send a copy' : 'Copy the link'))];
}
// how to add a Home Screen icon, in the words the phone uses (Apple's iPhone User Guide for iOS 27 and 26)
function homeSteps() {
  const b = text => h('b', {text});
  return h('ol', {class: 'steps'}, /Android/.test(UA) ? h('li', null, h('span', null, 'Open your browser’s menu and tap ', b('Add to Home screen'), '.')) :
    [h('li', null, h('span', null, 'Tap ', icon(/Version\/26/.test(UA) ? 'dots' : 'lines'), ' by the address, then ', b('Share'), '. If you see ', icon('share'), ' instead, tap that.')),
     h('li', null, h('span', null, 'Scroll down and tap ', b('Add to Home Screen'), '.')),
     h('li', null, h('span', null, 'Leave ', b('Open as Web App'), ' on and tap ', b('Add'), '.'))],
    h('li', null, h('span', null, 'Open Grubi from the new icon. It connects by itself, and that’s the one to use from now on.')));
}
const codeBox = () => h('p', {class: 'code', 'aria-label': 'Code: ' + [...Y.code].join(' ')}, Y.code.match(/.{4}/g).map(x => h('span', {text: x})));
function syncOn() {
  const more = others().length > 0, linkBtn = h('button', {class: 'btn', 'data-f': 'link', onclick: () => sendLink('Grubi', syncLink())}, icon('copy'), SHARE() ? 'Send the link' : 'Copy the link');
  const on = h('p', {id: 'sync-say', role: 'status'});
  const care = h('p', {class: 'meta', text: 'Anyone with this code can see and change your list, so only share it with someone you shop with.'});
  const stop = h('button', {class: 'link', 'data-f': 'off', onclick: stopSyncing}, 'Turn off sync');
  if (HERE === 'computer') return [title(more ? 'Sync is on' : 'Now connect your phone'), on,
    h('div', {class: 'dev2'}, h('div', {class: 'qrbox'}, qrCode(syncLink()), codeBox()),
      h('div', null, h('ol', {class: 'steps'}, h('li', null, h('span', {text: 'Point your phone’s camera at the square code and tap the link that comes up.'})), h('li', null, h('span', {text: 'Grubi opens there, connects, and shows you how to put it on your Home Screen.'}))),
        h('p', {class: 'meta', text: 'Already have Grubi on your Home Screen, or connecting another computer? Open Grubi there, tap “Sync devices” and type the 12 letters.'}), linkBtn)),
    care, stop];
  const add = [h('p', {class: 'meta', text: 'On your computer, open ' + HOME.replace(/^https?:\/\//, '').replace(/\/$/, '') + ', click “Sync devices” and type:'}), codeBox(), linkBtn, care];
  return installable() ? [title('Put Grubi on your Home Screen'), on, h('p', {text: 'Do it from this screen. That’s what keeps the new app connected.'}), homeSteps(), fold('more', more ? 'Connect another device' : 'Connect your computer', add), stop]
    : [title(more ? 'Sync is on' : 'Now connect your computer'), on, more && h('h3', {text: 'Connect another device'}), add, stop];
}
function deviceSheet(box) { paint(box, h('div', {class: 'in sync'}, Y ? syncOn() : syncOff())); syncSay(); }
function syncSay() {
  const p = $('#sync-say'); if (!p || !Y) return; const out = offline();
  p.className = out ? 'away' : 'ok'; p.replaceChildren(icon(out ? 'away' : 'check'), out ? 'No connection. What you change here is saved, and goes out when you’re back online.' : Y.news ? 'Sending your changes…' : others().length ? 'In sync with ' + listOf(others()) : 'On. No other device is connected yet.');
}
// the button at the top, and the sheet when something about it changed (another device connected)
let shown = '';
function syncUI() {
  if (starting) return;
  const a = $('.other'), out = offline(), sig = J([!!Y, out, Y && others(), deviceHash()]);
  if (sig !== shown) {
    shown = sig; a.href = deviceHash(); a.classList.toggle('on', !!Y);
    a.replaceChildren(icon(!Y ? 'sync' : out ? 'away' : 'check'), h('span', {text: !Y ? 'Sync devices' : out ? 'Offline' : 'In sync'}));
    $('#kept').textContent = Y ? 'Your picks, ratings and list are kept the same on your devices.' : 'Your picks, ratings and list are saved in this browser.';
    if (over && over.t === 'device' && !typing()) renderSheet();
  }
  syncSay();
}
async function startSyncing(ev) {
  const b = ev.currentTarget; b.disabled = true; b.classList.add('busy');
  try { await turnOn(); } catch (e) { b.disabled = false; b.classList.remove('busy'); return toast('Couldn’t reach the sync server. Check your connection and try again.'); }
  syncUI(); openSync();
}
async function stopSyncing() {
  const i = await askBox('Turn off sync?', h('p', {text: 'Your recipes, ratings and list stay where they are. They just stop following you. Turning it off on every device also deletes the copy on the server, and the code stops working.'}), 'Only on this ' + HERE, 'On every device', 'Cancel');
  if (i !== 0 && i !== 1) return;
  try { await turnOff(i === 1); } catch (e) { return toast('Couldn’t reach the sync server. Check your connection and try again.'); }
  go('#device', true); syncUI(); renderSheet(); toast(i ? 'Sync is off on every device.' : 'This ' + HERE + ' isn’t syncing any more.');
}
function ended() { if (coded()) go('#device', true); syncUI(); toast('Sync was turned off from another device. This ' + HERE + ' keeps what it has.'); }
// two devices with different weeks: you choose, once
async function whichWeek(ids) {
  const say = L => L.length > 5 ? listOf([...L.slice(0, 4), (L.length - 4) + ' more']) : listOf(L), new_ = ids.filter(id => !S.recipes[id]), names = {};
  if (new_.length) try { for (const x of await j(API + 'wprm_recipe?per_page=100&include=' + new_.slice(0, 100).join(',') + '&_fields=id,recipe.name')) names[x.id] = short(x.recipe.name); } catch (e) {}
  const theirs = ids.map(id => S.recipes[id] ? nm(S.recipes[id]) : names[id]).filter(Boolean), mine = picked().map(([r]) => nm(r));
  const i = await askBox('Which week do you want?', [h('p', null, h('b', {text: 'On your other device: '}), (theirs.length ? say(theirs) : many(ids.length, 'recipe')) + '.'), h('p', null, h('b', {text: 'On this ' + HERE + ': '}), say(mine) + '.'),
    h('p', {class: 'meta', text: 'You’re only asked now. Your recipes, ratings and notes come together either way.'})], 'The other device’s', 'This ' + HERE + '’s', 'Both together');
  return ['theirs', 'mine', 'both'][i];
}
let connecting = false;
async function connect(code) {
  if (connecting) return; connecting = true;
  try {
    toast('Connecting…'); let L;
    try { L = await look(code); } catch (e) {
      if (e.gone) { go('#device', true); return toast('That code isn’t in use. Check the letters, or look at “Sync devices” on your other device.'); }
      return toast('Couldn’t reach the sync server. Check your connection.', 'Try again', () => connect(code));
    }
    const ids = weekIn(L.R), mine = picked().map(([r]) => String(r.id)), two = ids.length && mine.length && J([...ids].sort()) !== J([...mine].sort());
    if (two) hush(); const week = two ? await whichWeek(ids) : mine.length || S.extra.length ? 'both' : 'theirs';
    if (!week) { go('#week', true); return toast('Not connected. Nothing changed.'); }
    join(L, week);
    await fill(n => toast('Loading ' + many(n, 'recipe') + ' from The Woks of Life…'));
    sync(); hush(); syncUI(); const t = picked().length ? 'week' : 'recipes', n = unloaded().length;
    if (installable()) { hideOver(); showTab(t); openSync(); } else go('#' + t, true);
    update(); if (!installable() || n) toast('Connected. What you change here shows up on your other device, and the other way round.' + (n ? ' ' + many(n, 'recipe') + ' couldn’t load from The Woks of Life yet. Grubi keeps trying.' : ''));
  } finally { connecting = false; }
}
// a question with up to three answers. Resolves to the number of the answer, or -1 for Esc.
function askBox(title, body, ...answers) {
  return new Promise(res => {
    const d = $('#ask'), end = v => { d.close(); d.replaceChildren(); res(v); };
    d.replaceChildren(h('h2', {text: title}), h('div', {class: 'say'}, body), h('div', {class: 'acts'}, answers.map((t, i) => h('button', {class: 'btn' + (i ? '' : ' main'), onclick: () => end(i)}, t))));
    d.oncancel = e => { e.preventDefault(); end(-1); }; if (!d.open) d.showModal();
  });
}
// a one-time copy someone sent (or a link made before devices could sync)
let taking = false;
async function receive(code) {
  if (taking) return; taking = true;
  try {
    let d; try { d = await unpackState(code); } catch (e) { go('#recipes', true); toast('That link is broken or cut off. Ask for it again.'); return; }
    const p = d.p || {}, n = Object.keys(p).length, now = picked(), sig = o => JSON.stringify(Object.entries(o).sort());
    if (now.length && sig(S.picks) !== sig(p)) {
      const names = now.map(([r]) => nm(r)), list = names.length > 5 ? names.slice(0, 4).join(', ') + ' and ' + (names.length - 4) + ' more' : listOf(names);
      if (await askBox('Replace this week?', h('p', {text: 'The link has ' + many(n, 'recipe') + '. You already have a different week here: ' + list + '. Recipes and ratings you have here are kept either way.'}), 'Use the link’s week', 'Keep this one') !== 0) { go('#week', true); toast('Nothing changed.'); return; }
    }
    if (over) { over = null; $('#sheet').close(); }
    let got; try { got = await take(d, t => toast(t)); } catch (e) { go('#recipes', true); toast('Couldn’t reach The Woks of Life for the recipes. Check your connection and open the link again.'); return; }
    go(got.got ? '#week' : '#recipes', true); update();
    toast('Loaded: ' + many(got.got, 'recipe') + ' this week, plus the ratings.' + (got.missing > 0 ? ' ' + got.missing + ' couldn’t be found.' : ''));
  } finally { taking = false; }
}

// ---------- getting around ----------
const RENDER = {recipes: renderRecipes, week: renderWeek, shop: renderShop, map: renderMap};
function renderNav() {
  const n = {week: todo().length, shop: shop().filter(e => stateOf(e) === 'buy').length + S.extra.filter(x => !x.got).length};
  for (const a of document.querySelectorAll('#nav a')) {
    const t = a.dataset.t, c = $('.count', a); a.toggleAttribute('aria-current', t === tab); if (t === tab) a.setAttribute('aria-current', 'page');
    if (c) { c.textContent = n[t] || ''; c.hidden = !n[t]; }
  }
  document.title = (over && over.id && S.recipes[over.id] ? nm(S.recipes[over.id]) : TABS[tab]) + ' · Grubi';
}
function update() { renderNav(); RENDER[tab](); if (tab !== 'recipes') renderStrip(); if (over && over.t !== 'device') renderSheet(); }
function showTab(t) {
  if (t !== tab) { pos[tab] = window.scrollY; tab = t; for (const k in TABS) $('#t-' + k).hidden = k !== t; update(); window.scrollTo(0, pos[t] || 0); }
  else update();
}
function renderSheet() {
  const box = $('#sheet-in'), r = S.recipes[over.id];
  if (over.t === 'device') deviceSheet(box); else { paint(box, over.t === 'cook' ? cookSheet(r) : recipeSheet(r)); if (over.t === 'cook') awake(!S.cooked[r.id]); }
}
function showOver(o) {
  const d = $('#sheet'), fresh = !over || over.t !== o.t || over.id !== o.id; over = o; hush(); d.className = o.t;
  renderSheet(); if (!d.open) d.showModal(); if (fresh) $('#sheet-in').scrollTop = 0; renderNav();
}
function hideOver() { if (!over) return; over = null; awake(false); $('#sheet').close(); $('#sheet-in').replaceChildren(); }
// a step inside the app: add to the history (or replace the last entry), then draw what the address says
function go(hash, replace) {
  if (location.hash !== hash) history[replace ? 'replaceState' : 'pushState']({in: replace ? !!(history.state && history.state.in) : true}, '', hash);
  route();
}
function closeOver() { if (history.state && history.state.in) history.back(); else go('#' + tab, true); }
let seenHash = null;
function route() {
  const x = location.hash.slice(1); seenHash = location.hash; let m; if (!coded()) setTimeout(keepPlace);
  if ((m = x.match(/^from=([zj][\w-]+)/))) { if (!over) showTab(tab); receive(m[1]); return; }
  if ((m = x.match(/^(r|cook)-(\d+)$/)) && S.recipes[m[2]]) { if (!over) showTab(tab); showOver({t: m[1] === 'r' ? 'recipe' : 'cook', id: +m[2]}); return; }
  if (x === 'device') { if (!over) showTab(tab); return openSync(); }
  if (/^sync=/.test(x)) {
    const c = readCode('#' + x), known = !!Y && Y.code === c; if (!over) showTab(tab);
    if (!c) { go('#device', true); return toast('That link is cut off. Type the 12 letters instead.'); }
    const mine = history.state && (history.state.in || history.state.sync);   // not the address an icon always opens with
    if (APP ? known || leftCode() === c : known && installable() && !mine) return resume();
    return known ? openSync() : connect(c);
  }
  hideOver(); showTab(TABS[x] ? x : 'recipes');
}
// the app on your Home Screen always starts at the same address, so it goes back to where you were (if that's not long ago)
const PLACE = 'grubi-place', keepPlace = () => { if (APP) try { localStorage.setItem(PLACE, J([location.hash, tab, Date.now()])); } catch (e) {} };
function resume() {
  let p; try { p = JSON.parse(localStorage.getItem(PLACE)); } catch (e) {}
  const [hash, t, at] = Array.isArray(p) ? p : []; if (!(Date.now() - at < 4 * 36e5)) return go('#recipes', true);
  if (TABS[t]) showTab(t); go(/^#(sync|from)=|^$/.test(hash) ? '#' + tab : hash, true);
}
const moved = () => { if (location.hash !== seenHash) route(); };
addEventListener('popstate', moved); addEventListener('hashchange', moved);
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault(); const to = a.getAttribute('href');
  if (to === '#' + tab && !over) window.scrollTo({top: 0, behavior: 'smooth'});
  else go(to, !!over && (a.dataset.over || TABS[to.slice(1)]));
});
$('#sheet').addEventListener('cancel', e => { e.preventDefault(); closeOver(); });
$('#sheet').addEventListener('click', e => { if (e.target === e.currentTarget) closeOver(); });
$('#sheet-x').addEventListener('click', closeOver);
// on a phone, pull a sheet down to close it (not the cooking view: wet hands shouldn't lose your place)
{ const d = $('#sheet'), box = $('#sheet-in'); let from = null, dy = 0;
  d.addEventListener('touchstart', e => { const t = e.touches[0]; from = e.touches.length === 1 && window.innerWidth < 760 && box.scrollTop <= 0 && over && over.t !== 'cook' && !e.target.closest('input,textarea') ? [t.clientX, t.clientY] : null; dy = 0; }, {passive: true});
  d.addEventListener('touchmove', e => {
    if (!from) return; const t = e.touches[0], y = t.clientY - from[1];
    if (!dy && (y <= 0 || Math.abs(t.clientX - from[0]) > y)) { from = null; return; }   // scrolling, not pulling
    if (e.cancelable) e.preventDefault(); dy = Math.max(.1, y); d.style.transform = 'translateY(' + dy + 'px)';
  }, {passive: false});
  const end = () => { if (!from) return; from = null; d.style.transform = ''; if (dy > 110) closeOver(); };
  d.addEventListener('touchend', end); d.addEventListener('touchcancel', () => { dy = 0; end(); }); }
$('#find').addEventListener('submit', e => { e.preventDefault(); $('#q').blur(); });   // the keyboard's Search key shows your matches; the button adds new ones
$('#find .more').addEventListener('click', () => find());
$('#q').addEventListener('input', () => renderRecipes());
$('#q-x').addEventListener('click', () => { $('#q').value = ''; renderRecipes(); $('#q').focus(); });

// ---------- start ----------
history.scrollRestoration = 'manual';
for (const s of document.querySelectorAll('[data-i]')) s.prepend(icon(s.dataset.i));
const met = (() => { try { return !!localStorage.getItem(KEY); } catch (e) { return true; } })();
save(); startSync(); syncUI();
if (!Y && !location.hash && inJar() && inJar() !== leftCode()) history.replaceState(null, '', '#sync=' + inJar());
if (location.hash) route(); else if (APP && Y) resume(); else if (APP && !met) go('#device', true); else route();
// connecting needs a connection: if the first try had none, go on when there is one
addEventListener('online', () => { if (!Y && coded()) route(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !Y && coded()) route(); });
// an app on the Home Screen can stay open for days: when you come back to it, see if there's a newer Grubi
let looked = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (!APP || document.hidden || Date.now() - looked < 36e5) return; looked = Date.now();
  try {
    const v = /app\.js\?v=(\d+)/, t = await (await fetch(HOME, {cache: 'no-store'})).text();
    if (+v.exec(t)[1] > +v.exec(document.documentElement.outerHTML)[1] && !over && !typing()) location.reload();
  } catch (e) {}
});
