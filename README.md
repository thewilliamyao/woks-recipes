# Grubi

Picks the week's Woks of Life recipes, turns them into one shopping list with the cheapest Weee packs, and says how long the food lasts. Named Grubi on Dec 30 2026; before that it was "Woks of Life picker", and the address and the saved-data key (`woks-picker-v1`) still use the old name. Don't change the key: it would lose everyone's saved picks.

Live at https://thewilliamyao.github.io/woks-recipes/ (public repo thewilliamyao/woks-recipes, GitHub Pages from `main`). Plain HTML, CSS and JS, no build step.

## The screens (redesigned Jan 1 2027)

Four tabs, the same on phone (bottom bar) and computer (top bar). A recipe, its cooking view and "Sync devices" open in a sheet on top. Each has its own address (`#week`, `#r-26344`, `#cook-26344`, `#device`), so Back works.

- **Recipes:** one craving box that filters your recipes as you type and drives "Find 20 more". Plates with one + button. A recipe's sheet has what to buy, what's at home, the rating (Make again, OK, Not for me) and your note. This week sits next to the recipes on wide screens, and in a green strip above the tabs on phones.
- **This week:** what to cook, how many times, the "Will it last?" meter, and a cooking view (amounts scaled, tick things off, the screen stays on, link to the steps on Woks of Life) that ends in "I cooked this" and a rating.
- **Shopping:** by aisle, ticks are for this week only. An item comes back with a note when a recipe added later needs it too. "I always have this at home" and "Run out of any?" move things between the list and the pantry. Your own items. "Copy for Claude" has his rules in it: the exact cut, "X or Y" means X, fewest packs, every change listed first and OK'd.
- **Map:** which dishes share which ingredients.

## The files

- `core.js`: what the app knows (saved state, names and amounts, packs, how long it lasts, the shopping list, "Find 20", one-time copies). `sync.js`: keeping devices the same. `app.js`: the screens. `style.css`, `index.html`. `qr.js`: our own QR code maker.
- `server/` (private repo only): the sync server, a Cloudflare Worker with a D1 database.
- `plate.svg` the logo, `icon.svg` the home-screen icon's source, `icon-180.png` the icon. `fonts/`: Bagel Fat One (SIL Open Font License), headings only.
- `seed.js`: the 16 recipes William already knew, with Woks of Life's recipe-card data. Rebuild with `python3 recipes-page/tools/seed.py` (edit `SEED` there).
- `weee.js`: for each fresh ingredient, the cheapest Weee pack per pound (or per egg), checked Dec 21 2026. Rebuild with `python3 recipes-page/tools/weee.py` (about 2 minutes; edit `ITEMS` there). Prices go stale, so the app always shows the date.
- `map.html`: only sends old bookmarks to the Map tab.
- `split/`: the source of the Hotpot Grocery Split artifact. Not part of Grubi.

"Will it last?" counts each recipe by its main ingredient (the meat, seafood, eggs or tofu you spend the most on, else its biggest vegetable or noodles), assuming the cheap extras are topped up.

"Find 20" asks Woks of Life's site from the visitor's browser, only when tapped. Empty box: recipes sharing ingredients with the ones rated Make again or OK. With words: their own search, every word must match (3+ words: all but one), ranked by taste; "quick" means 30 minutes or less. Don't scrape their site into the repo (their robots.txt asks bots to stay off the feed), and never copy the cooking steps: link to them.

Everything is saved in the browser first, so Grubi works the same without sync and without a connection (it does need one to open).

## Sync (Jan 2 2027)

"Sync devices" at the top turns it on and shows a QR code and a 12-letter code. Any device that scans, types or opens the code joins; if it already has a different week it asks once which one to keep (the other device's, its own, or both). Ratings, notes, recipes and the pantry always come together. After that every change goes out in under a second and arrives within about 4 seconds while Grubi is open, or right away when it's opened again.

- **How changes meet:** everything that should follow you is a flat list of `key: [value, when it changed]` (`flat()` and `put()` in `sync.js`). The newer value of each key wins, so changes made on both devices, or offline, come together. "Start a new week" has its own time stamp that wipes older week keys on every device. `flat()` and `put()` must be exact opposites, or two devices would correct each other for ever: `sync.cjs rules` checks that. Anything new that should follow the user needs a key in both.
- **Privacy:** the list is encrypted in the browser with the code (PBKDF2, AES-GCM). The server gets an id made from the code one way, and the scrambled list. Anyone with the code can see and change the list; "Turn off sync" → "On every device" deletes the server's copy and ends the code.
- **Recipes** themselves aren't sent, only their numbers: a device that doesn't have one asks The Woks of Life for it, once.
- **Home Screen on iPhone:** a Home Screen app has its own storage, apart from Safari's. Three things carry the code over, in this order: the address the icon was added from (`#sync=…`, which is why the Home Screen steps are on that sheet), a cookie (iOS copies cookies to a new Home Screen app), and typing the code. So **don't add a web app manifest**: its start address would replace the one with the code. The app remembers where you were for 4 hours, and loads a newer Grubi when you come back to it after an hour or more. The steps only show right after connecting or when you tap the button, never because an icon opened that address. Not yet seen on a real iPhone: this Mac has no iPhone simulator.
- **One-time copies** (`#from=` links) still work, including old ones, for sending someone a week without connecting them.

The server lives at https://grubi-sync.clearance-index.workers.dev. It allows 300 questions and 6 new lists a minute per internet address, 300 lists in all, and forgets lists nobody changed for 200 days (a device that still has one starts it again by itself). Deploy from `recipes-page/server/` with `wrangler deploy`; the table is in `schema.sql` (`wrangler d1 execute grubi-sync --remote --file schema.sql`).

## Changing it

Preview: the "recipes-page" entry in `.claude/launch.json` (port 8046). On this Mac Grubi uses a local sync server on port 8047, never the real one; start it in `recipes-page/server/`:

```bash
wrangler d1 execute grubi-sync --local --file schema.sql
wrangler dev --local --port 8047 --var LOCAL:1
```

Tests can run at the same time. Only `sync.cjs` needs the local server; its parts take up to 40 seconds:

```bash
cd recipes-page/test
node flow.cjs phone; node flow.cjs computer; node copy.cjs; node find.cjs; node pull.cjs; node widths.cjs 320 375 430 768 1280 1440
for t in join ask live apart wake app off rules; do node sync.cjs $t & done; wait
```

Check Safari's engine too (`test/safari.swift`, how to run it is at the top; `safari-sync.js` is the syncing part): iPhones use it, and it draws some things differently from Chrome. `BASE=https://thewilliamyao.github.io/woks-recipes/ node flow.cjs phone` tests the live site.

Publishing: bump `?v=` in `index.html`, then put every changed file in the public repo in **one commit** (clone it, copy, push), because the live page must never mix an old `index.html` with a new `app.js`. Everything here goes except `split/`, `test/`, `tools/`, `server/` and `icon.svg`. When the sync server changes, deploy it first. Pages takes about a minute, and browsers keep the old page for up to 10 minutes.
