# Woks of Life picker

Live at https://thewilliamyao.github.io/woks-recipes/ (public repo thewilliamyao/woks-recipes, GitHub Pages from `main`).

- `index.html` + `app.js`: the app. Pick recipes for the week, rate them (♥ make again, OK fine, ✕ hide), "Add 20" (empty craving box: recipes sharing ingredients with the ♥/OK ones; with words: Woks of Life's own search, every word must match (3+ words: all but one), ranked by taste; "quick" = under 30 min), and the This week tab: how long the food lasts and the Buy on Weee list (Weee search links per item, "Copy list for Claude" to have Claude fill the cart).
- `seed.js`: the 16 recipes William already knows, with Woks of Life's recipe-card data (servings, times, ingredients). Rebuild with `python3 recipes-page/tools/seed.py` (edit `SEED` there to change the list or ratings).
- `weee.js`: for each fresh ingredient (meat, seafood, eggs, tofu, produce, fresh noodles), the cheapest Weee pack per pound (or per egg), from Weee's public search pages. Rebuild with `python3 recipes-page/tools/weee.py` (about 2 minutes; edit `ITEMS` there to add an ingredient or fix a match). The This week tab uses it to name the pack to buy, the leftover, the cost, and how many meals the packs make: each recipe is counted by its main ingredient (the meat, seafood, eggs or tofu you spend the most on, else its biggest vegetable or noodles), assuming the cheap extras are topped up. Prices go stale, so rerun it before a big shop.
- `map.html`: the earlier ingredient map for the Nov 25 Weee order, with the Three Cup Chicken meal prep notes.

Add 20 asks Woks of Life's site from the browser when tapped (their recipe feed allows requests from the GitHub Pages address). Nothing is copied in bulk: Woks of Life's robots.txt opts out of Anthropic's crawlers and asks bots to stay off the feed, so don't scrape the whole site into the repo.

Picks, ratings and added recipes are saved in the browser (localStorage `woks-picker-v1`), per device.

Publishing: upload changed files with `gh api -X PUT repos/thewilliamyao/woks-recipes/contents/<file>` (see git history for the command), and bump the `?v=` on the script tags in `index.html` so phones don't keep the old `app.js` (Pages caches for 10 minutes).

Local preview: the "recipes-page" entry in `.claude/launch.json` (port 8046).
