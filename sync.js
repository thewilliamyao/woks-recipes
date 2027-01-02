'use strict';
// Grubi, part 3: keeping your phone and computer the same.
// Everything that should follow you is written as a flat list of "key: value, when it changed". Devices compare lists and the
// newer value of each key wins, so changes made on both at once, or without a connection, come together instead of overwriting
// each other. The list is encrypted here with the code your devices share; the server (server/worker.js) only holds the
// scrambled copy. The screens still read this browser's own copy (core.js), so Grubi works the same while the connection is out.
const LOCAL = /^(localhost|127\.0\.0\.1|grubi\.localhost)$/.test(location.hostname);
const SERVER = LOCAL ? 'http://localhost:8047/l/' : 'https://grubi-sync.clearance-index.workers.dev/l/';
const SYNC_KEY = 'grubi-sync-v1', LEFT_KEY = 'grubi-left', DAY = 864e5;
const J = JSON.stringify, te = new TextEncoder(), td = new TextDecoder();

// ---------- this device ----------
const UA = navigator.userAgent, PHONE = /iPhone|iPod|Android.+Mobile/.test(UA);
const TABLET = !PHONE && (/iPad|Android/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1)), HERE = PHONE ? 'phone' : TABLET ? 'tablet' : 'computer';
// opened from its own icon, not in a browser (an iPhone says so; a page there that isn't in a browser also leaves out the word Safari)
const APP = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || (/iPhone|iPad|iPod/.test(UA) && !/Safari\//.test(UA));
const MY_NAME = (/iPhone/.test(UA) ? 'iPhone' : /Android/.test(UA) ? 'Android ' + HERE : TABLET ? 'iPad' : /Macintosh/.test(UA) ? 'Mac' : /Windows/.test(UA) ? 'Windows PC' : 'computer') + (HERE === 'computer' || APP ? '' : '’s browser');

// ---------- the code ----------
// 12 letters, easy to read out and type. No vowels, so it never spells anything.
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
function newCode(n = 12) { let c = ''; while (c.length < n) for (const x of crypto.getRandomValues(new Uint8Array(32))) if (x < 240 && c.length < n) c += LETTERS[x % 20]; return c; }
const spell = (c, by = ' ') => c.match(/.{4}/g).join(by);
// the code in what someone typed ("kxtr plmq wfhb") or pasted (a link, or a message with the link in it)
function readCode(t) {
  const m = String(t).match(/#sync=([a-z-]+)/i), c = (m ? m[1] : String(t)).toUpperCase().replace(/[^A-Z]/g, '');
  return c.length === 12 && [...c].every(x => LETTERS.includes(x)) ? c : '';
}
const HOME = location.origin + location.pathname.replace(/index\.html$/, '');
const leftCode = () => { try { return localStorage.getItem(LEFT_KEY) || ''; } catch (e) { return ''; } };   // the list this device was taken off
const syncLink = () => HOME + '#sync=' + spell(Y.code, '-');

// An iPhone keeps a Home Screen app's storage apart from Safari's, but copies Safari's cookies over when the icon is added.
// So while you're in sync, Safari holds the code in a cookie, and the new app finds it there and connects by itself.
// (The address it's added from has the code too, and typing it always works.)
const jar = (c, days) => { document.cookie = 'grubi=' + c + ';path=' + location.pathname.replace(/[^/]*$/, '') + ';max-age=' + days * 86400 + ';samesite=strict' + (location.protocol === 'https:' ? ';secure' : ''); };
const holdCode = () => { if (APP) jar('', 0); else if (/^Apple/.test(navigator.vendor)) jar(Y.code, 7); };
const inJar = () => (document.cookie.match(/(?:^|; )grubi=([A-Z]{12})(?:;|$)/) || [])[1] || '';

// ---------- what follows you ----------
// p picked, c cooked, g got while shopping, t ticked while cooking, x your own items (those five are about this week);
// h at home or not, s settings, r rating, n note, a a recipe you added, b how often Find 20 was used.
// Only what differs from a fresh Grubi is listed, and putting a list back must give exactly the same list again.
const WEEK = /^[pcgtx]\//, SEEDS = new Map((window.SEED || []).map(r => [String(r.id), r])), BASE = new Set(PANTRY_DEFAULT.map(key));
function flat() {
  const o = {}, has = new Set(S.pantry);
  for (const id in S.picks) o['p/' + id] = [S.picks[id], S.at[id] || 0];
  for (const id in S.cooked) o['c/' + id] = S.cooked[id];
  for (const k in S.got) o['g/' + k] = S.got[k];
  for (const id in S.tick) for (const n of S.tick[id]) o['t/' + id + '/' + n] = 1;
  for (const x of S.extra) o['x/' + x.n.toLowerCase()] = [x.n, x.got ? 1 : 0, x.at || 0];
  for (const k of has) if (!BASE.has(k)) o['h/' + k] = 1;
  for (const k of BASE) if (!has.has(k)) o['h/' + k] = 0;
  for (const k in SET_DEFAULT) if (S.set[k] !== SET_DEFAULT[k]) o['s/' + k] = S.set[k];
  for (const r of all()) {
    const seed = SEEDS.get(String(r.id)), rt = r.rating || '';
    if (rt !== (seed && seed.rating || '')) o['r/' + r.id] = rt;
    if (r.mine) o['n/' + r.id] = r.mine;
    if (!seed) o['a/' + r.id] = [r.added || 0, r.rank || 0, r.why || '', r.q || ''];
  }
  if (S.batches) o['b/'] = S.batches;
  return o;
}
// sets one key; null puts it back to how a fresh Grubi has it
function put(k, v) {
  const x = k.slice(2), r = S.recipes[x], seed = SEEDS.get(x);
  switch (k[0]) {
    case 'p': if (v) { S.picks[x] = v[0]; S.at[x] = v[1]; } else { delete S.picks[x]; delete S.at[x]; } break;
    case 'c': if (v) S.cooked[x] = v; else delete S.cooked[x]; break;
    case 'g': if (v) S.got[x] = v; else delete S.got[x]; break;
    case 't': { const i = x.lastIndexOf('/'), id = x.slice(0, i), T = new Set(S.tick[id]); T[v ? 'add' : 'delete'](+x.slice(i + 1)); if (T.size) S.tick[id] = [...T]; else delete S.tick[id]; break; }
    case 'x': { const e = S.extra.find(e => e.n.toLowerCase() === x);
      if (!v) S.extra = S.extra.filter(y => y !== e); else if (e) Object.assign(e, {n: v[0], got: !!v[1], at: v[2]}); else S.extra.push({n: v[0], got: !!v[1], at: v[2]});
      S.extra.sort((a, b) => (a.at || 0) - (b.at || 0)); break; }
    case 'h': S.pantry = S.pantry.filter(e => e !== x); if (v ?? BASE.has(x)) S.pantry.push(x); break;
    case 's': S.set[x] = v ?? SET_DEFAULT[x]; break;
    case 'r': if (r) r.rating = (v ?? (seed && seed.rating)) || null; break;
    case 'n': if (r) { if (v) r.mine = v; else delete r.mine; } break;
    case 'a': if (v && !S.seen.includes(+x)) S.seen.push(+x);   // so Find 20 doesn't offer it again while it's loading
      if (r && v && !seed) { [r.added, r.rank] = v; for (const [f, t] of [['why', v[2]], ['q', v[3]]]) if (t) r[f] = t; else delete r[f]; } break;
    case 'b': S.batches = v || 0; break;
  }
}
// what a change did, as the keys to put back to undo it. Anything that arrived from another device since is left alone.
function undoOf(fn) {
  const was = flat(); fn(); const now = flat(), back = {};
  for (const k in {...was, ...now}) if (J(was[k]) !== J(now[k])) back[k] = k in was ? was[k] : null;
  return () => { for (const k in back) put(k, back[k]); };
}

// ---------- scrambling ----------
async function keysOf(code) {
  const pass = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveBits']);
  const raw = new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('Grubi sync'), iterations: 200000}, pass, 512));
  return {id: b64u(raw.subarray(0, 32)), key: await crypto.subtle.importKey('raw', raw.subarray(32), 'AES-GCM', false, ['encrypt', 'decrypt'])};
}
async function seal(d, k) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), x = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, k.key, await pipe(te.encode(J(d)), new CompressionStream('deflate-raw'))));
  const out = new Uint8Array(12 + x.length); out.set(iv); out.set(x, 12); return b64u(out);
}
async function unseal(s, k) {
  const u = unb64u(s), x = new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: u.subarray(0, 12)}, k.key, u.subarray(12)));
  return JSON.parse(td.decode(await pipe(x, new DecompressionStream('deflate-raw'))));
}
const canSync = () => !!(window.crypto && crypto.subtle && window.CompressionStream && AbortSignal.timeout);

// ---------- this device's list ----------
// Y: {code, rev: the server's revision we have, w: when this week was started, me: this device, doc: {key: [value, when]}, news: changes not sent yet}
let Y = null, K = null, clock = 0;
const readY = () => { try { const y = JSON.parse(localStorage.getItem(SYNC_KEY)); return y && y.code && y.doc ? y : null; } catch (e) { return null; } };
const keep = () => { if (Y) try { localStorage.setItem(SYNC_KEY, J(Y)); } catch (e) {} };
// a clock that never runs backwards, and never behind what another device has already written
const stamp = () => clock = Math.max(Date.now(), clock + 1);
const wind = d => { for (const k in d.doc) clock = Math.max(clock, d.doc[k][1]); clock = Math.max(clock, d.w); };
const stale = e => e[0] === null && e[1] < Date.now() - 60 * DAY;   // "this was removed" notes aren't needed forever
const waiting = k => /^[anr]\//.test(k) && !S.recipes[k.slice(2)];   // about a recipe this device is still loading
// after every save: whatever is different from the list changed just now
onSave = () => {
  if (!Y) return;
  const now = flat();
  for (const k in now) if (!Y.doc[k] || J(Y.doc[k][0]) !== J(now[k])) { Y.doc[k] = [now[k], stamp()]; Y.news++; }
  for (const k in Y.doc) if (k[0] !== 'd' && !(k in now) && Y.doc[k][0] !== null && !waiting(k)) { Y.doc[k] = [null, stamp()]; Y.news++; }
  keep(); if (Y.news) soon();
};
// a new week: everything about the week from before this moment is over, on every device
function startWeek() { if (!Y) return; Y.w = stamp(); for (const k in Y.doc) if (WEEK.test(k)) delete Y.doc[k]; Y.news++; }
// brings in another copy of the list. here: something changed on this device. behind: the other copy is missing something of ours.
function merge(R) {
  let here = false, behind = R.w < Y.w; wind(R);
  if (R.w > Y.w) { Y.w = R.w; for (const k in Y.doc) if (WEEK.test(k) && Y.doc[k][1] < Y.w) { if (Y.doc[k][0] !== null) { put(k, null); here = true; } delete Y.doc[k]; } }
  for (const k in R.doc) {
    const r = R.doc[k], l = Y.doc[k];
    if (WEEK.test(k) && r[1] < Y.w) { behind = true; continue; }
    if (stale(r)) continue;
    const newer = !l || r[1] > l[1] || (r[1] === l[1] && J(r[0]) > J(l[0])), same = l && J(l[0]) === J(r[0]);
    if (newer) { Y.doc[k] = r; if (!same && (l || r[0] !== null)) { put(k, r[0]); here = true; } }
    else if (r[1] < l[1] || !same) behind = true;
  }
  for (const k in Y.doc) if (!R.doc[k] && !stale(Y.doc[k])) behind = true;
  return {here, behind};
}

// ---------- talking to the server ----------
let busy = false, hurry = false, timer = 0, misses = 0, halt = null, lastUse = Date.now();
const ask = (k, method, tail, body, signal) => fetch(SERVER + k.id + tail, {method, body, credentials: 'omit', cache: 'no-store', keepalive: !!body && body.length < 60000, signal: AbortSignal.any ? AbortSignal.any([AbortSignal.timeout(15000), ...(signal ? [signal] : [])]) : signal || AbortSignal.timeout(15000)});
function plan(ms) { clearTimeout(timer); if (Y && !(document.hidden && !Y.news)) timer = setTimeout(sync, ms); }
const soon = () => plan(300);
async function sync() {
  clearTimeout(timer); if (!Y || busy) return;
  busy = true; halt = new AbortController(); const mine = Y; let here = false, off = false;
  try {
    const k = K = K || await keysOf(mine.code);
    for (let i = 0; i < 8; i++) {
      const news = Y.news, r = news ? await ask(k, 'POST', '?rev=' + Y.rev, await seal({w: Y.w, doc: Y.doc}, k), halt.signal) : await ask(k, 'GET', '?rev=' + Y.rev, undefined, halt.signal);
      const d = r.status === 200 || r.status === 409 ? await r.json() : null, R = d && d.body ? await unseal(d.body, k) : null;
      if (Y !== mine) break;
      if (r.status === 410) { off = true; break; }
      if (r.status === 404) { Y.rev = 0; Y.news = Y.news || 1; continue; }   // the server cleared an unused list: start it again from this copy
      if (R) { const m = merge(R); here = here || m.here; Y.rev = d.rev; Y.news = m.behind ? Y.news || 1 : 0; keep(); if (Y.news) continue; }
      else if (r.status === 200) { Y.rev = d.rev; if (Y.news === news) Y.news = 0; keep(); if (Y.news) continue; }
      else if (r.status !== 204) throw new Error('The sync server answered ' + r.status);
      break;
    }
    misses = 0;
  } catch (e) { if (!hurry) misses++; }
  busy = false; halt = null;
  if (off && Y === mine) { forgetList(); ended(); return; }
  if (!Y) return;
  if (here) { try { localStorage.setItem(KEY, J(S)); } catch (e) {} lastUse = Date.now(); redraw(); }
  if (!misses) fill();
  syncUI();
  if (hurry) { hurry = false; return sync(); }
  plan(misses ? Math.min(60, 3 * 2 ** misses) * 1000 : Y.news ? 300 : Date.now() - lastUse > 20 * 60000 ? 30000 : 4000);
}
// recipes another device added: this one asks The Woks of Life for them, once
let filling = false, tryAgain = 0; const missing = new Set();
const unloaded = () => [...new Set(Object.keys(Y.doc).filter(k => /^[ap]\//.test(k) && Y.doc[k][0] !== null).map(k => k.slice(2)))].filter(id => !S.recipes[id] && !missing.has(id));
async function fill(say) {
  if (!Y || filling || Date.now() < tryAgain) return; const ids = unloaded(); if (!ids.length) return;
  filling = true; if (say) say(ids.length);
  try {
    await lookup(ids); if (!Y) return;
    for (const id of ids) if (!S.recipes[id]) missing.add(id); else for (const t of 'arn') if (Y.doc[t + '/' + id]) put(t + '/' + id, Y.doc[t + '/' + id][0]);
    save(); redraw();
  } catch (e) { tryAgain = Date.now() + 30000; } finally { filling = false; }
}

// ---------- on, join, off ----------
function hello() { Y.doc['d/' + Y.me] = [MY_NAME, stamp()]; Y.news++; holdCode(); try { localStorage.removeItem(LEFT_KEY); } catch (e) {} }
// the other devices on the list, as you'd say them: "your Mac", "another iPhone"
const others = () => [...new Set(Object.entries(Y.doc).filter(([k, [v, t]]) => k[0] === 'd' && k !== 'd/' + Y.me && v && t > Date.now() - 45 * DAY).sort((a, b) => a[1][1] - b[1][1]).map(([, [v]]) => (v === MY_NAME ? 'another ' : 'your ') + v))];
const idle = async () => { while (busy) await new Promise(r => setTimeout(r, 40)); };
let starting = false;   // nothing says "in sync" until the server really has the list
async function turnOn() {
  await idle(); starting = true;
  const doc = {}, now = flat(); for (const k in now) doc[k] = [now[k], stamp()];
  Y = {code: newCode(), rev: 0, w: 0, me: newCode(6), doc, news: 1}; K = null; misses = 0; hello();
  try { await sync(); if (!Y.rev) { forgetList(); throw new Error('unreachable'); } } finally { starting = false; }
}
// what a code leads to. Throws with .gone when nobody is syncing with it.
async function look(code) {
  const k = await keysOf(code), r = await ask(k, 'GET', '?rev=0');
  if (r.status === 404 || r.status === 410) throw Object.assign(new Error('gone'), {gone: true});
  if (r.status !== 200) throw new Error('The sync server answered ' + r.status);
  const d = await r.json(), R = await unseal(d.body, k); return {code, k, rev: d.rev, R};
}
const weekIn = R => Object.keys(R.doc).filter(k => k[0] === 'p' && R.doc[k][0] && R.doc[k][1] >= R.w).map(k => k.slice(2));
// week: 'theirs', 'mine' or 'both'. Recipes, ratings, notes and what's at home always come together; where both have a say, the list wins.
function join({code, k, rev, R}, week) {
  const now = flat(), doc = {}; wind(R); K = k; misses = 0;
  Y = {code, rev, w: week === 'mine' ? stamp() : R.w, me: newCode(6), doc, news: 1};
  for (const x in R.doc) if (!WEEK.test(x) || R.doc[x][1] >= Y.w) doc[x] = R.doc[x];
  for (const x in now) {
    const open = !doc[x] || doc[x][0] === null, mine = WEEK.test(x) || x[0] === 's';   // the settings go with the week
    if (mine && week === 'theirs' ? false : open || (x[0] === 's' && week === 'mine')) doc[x] = [now[x], stamp()];
  }
  if (week === 'mine') for (const x in doc) if (x[0] === 's' && !(x in now)) doc[x] = [null, stamp()];
  for (const x in now) if (!doc[x] || doc[x][0] === null) put(x, null);
  for (const x in doc) if (doc[x][0] !== null) put(x, doc[x][0]);
  hello(); save();
}
function forgetList() {
  if (Y) try { localStorage.setItem(LEFT_KEY, Y.code); localStorage.removeItem(SYNC_KEY); } catch (e) {}
  jar('', 0); Y = K = null; clearTimeout(timer);
}
// this device only, or every device (the server deletes its copy). What's here stays here either way.
async function turnOff(everywhere) {
  const k = K || await keysOf(Y.code);
  if (everywhere) { const r = await ask(k, 'POST', '/off', ' '); if (!r.ok) throw new Error('The sync server answered ' + r.status); }
  else { await idle(); Y.doc['d/' + Y.me] = [null, stamp()]; Y.news++; await sync(); }
  forgetList();
}

// ---------- when to look ----------
// not while you're typing or pressing something: the new version is drawn right after
let later = false, pressing = false;
const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.id !== 'q' && (matchMedia('(pointer: coarse)').matches || a.value !== a.defaultValue); };
function redraw() { later = pressing || typing(); if (!later) update(); }
const catchUp = ms => setTimeout(() => { if (later) redraw(); }, ms);
document.addEventListener('focusout', () => { if (later) catchUp(350); });
const use = () => { const was = lastUse; lastUse = Date.now(); if (lastUse - was > 20 * 60000) freshen(); };
addEventListener('pointerdown', () => { pressing = true; use(); }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { pressing = false; if (later) catchUp(60); }, true);
addEventListener('keydown', use, true);
const freshen = () => { if (!Y) return; lastUse = Date.now(); if (busy) { hurry = true; halt && halt.abort(); } else sync(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) freshen(); else if (Y && Y.news && !busy) sync(); else if (!busy) clearTimeout(timer); });
addEventListener('online', freshen); addEventListener('pageshow', e => { if (e.persisted) freshen(); });
// another tab of this browser changed something, connected or disconnected
addEventListener('storage', e => {
  if (e.key !== SYNC_KEY) return; const o = readY();
  if (!o) { if (Y) { Y = K = null; clearTimeout(timer); syncUI(); } return; }
  if (!Y || Y.code !== o.code) { S = load(); Y = o; K = null; wind(o); freshen(); redraw(); return syncUI(); }
  const m = merge(o); Y.rev = Math.max(Y.rev, o.rev); Y.news = m.behind ? Y.news || 1 : o.news; if (m.here) redraw(); if (Y.news) soon();
});
function startSync() {
  Y = readY(); if (!Y) return; wind(Y); Y.news = Y.news || 0;
  for (const k in Y.doc) if (stale(Y.doc[k])) delete Y.doc[k];
  const d = Y.doc['d/' + Y.me]; if (!d || d[1] < Date.now() - 7 * DAY) hello(); else holdCode();
  onSave(); sync();
}
