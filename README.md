# Grubi

Picks the week's Woks of Life recipes and turns them into one Weee shopping list. Named Grubi on Dec 30 2026; before that it was "Woks of Life picker", and the address and the saved-data key still use the old name.

Live at https://thewilliamyao.github.io/woks-recipes/ (public repo thewilliamyao/woks-recipes, GitHub Pages from `main`).

- `index.html` + `app.js`: the app. Pick recipes for the week, rate them (♥ make again, OK fine, ✕ hide), "Add 20" (empty craving box: recipes sharing ingredients with the ♥/OK ones; with words: Woks of Life's own search, every word must match (3+ words: all but one), ranked by taste; "quick" = under 30 min), and the This week tab: how long the food lasts and the Buy on Weee list (Weee search links per item, "Copy list for Claude" to have Claude fill the cart).
- `seed.js`: the 16 recipes William already knows, with Woks of Life's recipe-card data (servings, times, ingredients). Rebuild with `python3 recipes-page/tools/seed.py` (edit `SEED` there to change the list or ratings).
- `weee.js`: for each fresh ingredient (meat, seafood, eggs, tofu, produce, fresh noodles), the cheapest Weee pack per pound (or per egg), from Weee's public search pages. Rebuild with `python3 recipes-page/tools/weee.py` (about 2 minutes; edit `ITEMS` there to add an ingredient or fix a match). The This week tab uses it to name the pack to buy, the leftover, the cost, and how many meals the packs make: each recipe is counted by its main ingredient (the meat, seafood, eggs or tofu you spend the most on, else its biggest vegetable or noodles), assuming the cheap extras are topped up. Prices go stale, so rerun it before a big shop.
- `map.html`: now only sends you to the app's Map tab (`./#map`), which draws this week's picks joined to their ingredients (to buy, already have, optional). The old Nov 25 map is in git history.

Add 20 asks Woks of Life's site from the browser when tapped (their recipe feed allows requests from the GitHub Pages address). Nothing is copied in bulk: Woks of Life's robots.txt opts out of Anthropic's crawlers and asks bots to stay off the feed, so don't scrape the whole site into the repo.

Picks, ratings and added recipes are saved in the browser (localStorage `woks-picker-v1`), per device. Send to another device (bottom of the page) packs this week's picks, ratings, added recipe IDs, the pantry and the settings into a link after `#from=` (deflate + base64url, so it never reaches a server); opening it in another browser fetches any missing recipes from Woks of Life and loads the rest, replacing that browser's week after asking. There's no live sync: that would need a small server, which isn't set up.

Publishing: upload changed files with `gh api -X PUT repos/thewilliamyao/woks-recipes/contents/<file>` (see git history for the command), and bump the `?v=` on the script tags in `index.html` so phones don't keep the old `app.js` (Pages caches for 10 minutes).

Local preview: the "recipes-page" entry in `.claude/launch.json` (port 8046).
