# Grubi

Picks the week's Woks of Life recipes, turns them into one shopping list with the cheapest Weee packs, and says how long the food lasts. Named Grubi on Dec 30 2026; before that it was "Woks of Life picker", and the address and the saved-data key (`woks-picker-v1`) still use the old name. Don't change the key: it would lose everyone's saved picks.

Live at https://thewilliamyao.github.io/woks-recipes/ (public repo thewilliamyao/woks-recipes, GitHub Pages from `main`). Plain HTML, CSS and JS, no build step.

## The screens (redesigned Jan 1 2027, `?v=15`)

Four tabs, the same on phone (bottom bar) and computer (top bar). A recipe, its cooking view and "Other device" open in a sheet on top. Each has its own address (`#week`, `#r-26344`, `#cook-26344`, `#device`), so Back works.

- **Recipes:** one craving box that filters your recipes as you type and drives "Find 20 more". Plates with one + button. A recipe's sheet has what to buy, what's at home, the rating (Make again, OK, Not for me) and your note. This week sits next to the recipes on wide screens, and in a green strip above the tabs on phones.
- **This week:** what to cook, how many times, the "Will it last?" meter, and a cooking view (amounts scaled, tick things off, the screen stays on, link to the steps on Woks of Life) that ends in "I cooked this" and a rating.
- **Shopping:** by aisle, ticks are for this week only. An item comes back with a note when a recipe added later needs it too. "I always have this at home" and "Run out of any?" move things between the list and the pantry. Your own items. "Copy for Claude" has his rules in it: the exact cut, "X or Y" means X, fewest packs, every change listed first and OK'd.
- **Map:** which dishes share which ingredients.

## The files

- `core.js`: what the app knows (saved state, names and amounts, packs, how long it lasts, the shopping list, "Find 20", the link for another device). `app.js`: the screens. `style.css`, `index.html`. `qr.js`: our own QR code maker.
- `plate.svg` the logo, `icon.svg` the home-screen icon's source, `icon-180.png` the icon. `fonts/`: Bagel Fat One (SIL Open Font License), headings only.
- `seed.js`: the 16 recipes William already knew, with Woks of Life's recipe-card data. Rebuild with `python3 recipes-page/tools/seed.py` (edit `SEED` there).
- `weee.js`: for each fresh ingredient, the cheapest Weee pack per pound (or per egg), checked Dec 21 2026. Rebuild with `python3 recipes-page/tools/weee.py` (about 2 minutes; edit `ITEMS` there). Prices go stale, so the app always shows the date.
- `map.html`: only sends old bookmarks to the Map tab.
- `split/`: the source of the Hotpot Grocery Split artifact. Not part of Grubi.

"Will it last?" counts each recipe by its main ingredient (the meat, seafood, eggs or tofu you spend the most on, else its biggest vegetable or noodles), assuming the cheap extras are topped up.

"Find 20" asks Woks of Life's site from the visitor's browser, only when tapped. Empty box: recipes sharing ingredients with the ones rated Make again or OK. With words: their own search, every word must match (3+ words: all but one), ranked by taste; "quick" means 30 minutes or less. Don't scrape their site into the repo (their robots.txt asks bots to stay off the feed), and never copy the cooking steps: link to them.

Everything is saved in the browser, per device. "Other device" packs picks, ratings, notes, ticks, pantry and settings into a link (and a QR code on wide screens) after `#from=`, so it never reaches a server. Opening it replaces that browser's week after asking. Links made before Jan 1 2027 still work. There's no live sync: that would need a small server, which isn't set up.

## Changing it

Preview: the "recipes-page" entry in `.claude/launch.json` (port 8046). Tests, a few seconds each, can run at the same time:

```bash
cd recipes-page/test
node flow.cjs phone; node flow.cjs computer; node device.cjs; node find.cjs; node pull.cjs; node widths.cjs 320 375 430 768 1280 1440
```

Check Safari's engine too (`test/safari.swift`, how to run it is at the top): iPhones use it, and it draws some things differently from Chrome. `BASE=https://thewilliamyao.github.io/woks-recipes/ node flow.cjs phone` tests the live site.

Publishing: bump `?v=` in `index.html`, then put every changed file in the public repo in **one commit** (clone it, copy, push), because the live page must never mix an old `index.html` with a new `app.js`. Everything here goes except `split/`, `test/`, `tools/` and `icon.svg`. Pages takes about a minute, and browsers keep the old page for up to 10 minutes.
