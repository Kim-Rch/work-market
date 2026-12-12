# Work Market

A marketplace-style portfolio with a local SQLite CMS. Install Pillow to enable file uploads.

## Run locally

From this folder, run `uv run --no-project --with-requirements requirements-production.txt python market.py`. Open `http://127.0.0.1:8175/` for the storefront and `http://127.0.0.1:8175/studio` to manage listings. Keep port 8175 for this project's local preview; if the server needs a restart, restart it on the same port. Ctrl+C stops the server.

The first run creates `portfolio.sqlite3` and adds three fictional projects. Edit or delete the samples in the studio, or create a new listing. Drafts stay out of the catalog. Publish to put a listing live on the local storefront; **Recommend on the home page** gives it a large spot on the home page and a badge in the gallery. With nothing recommended, the home page shows the six newest projects. Select a JPG, PNG, or WebP file under 20 MB in Studio to upload a cover; the browser optimizes it for the catalog and the server stores it in SQLite. You can also use a direct HTTPS image URL or a built-in cover style.

Edit `index.html` to personalize the name and About text. Back up `portfolio.sqlite3` with the server stopped to keep your content. For the local-only integration test, use `python3 -m unittest test_market -v`.

## Add the curated GitHub mods

Run `python3 import_games_mod.py` to add the two published Games Mod listings to the local database (or pass `--db` with an explicit existing Work Market database path). Run it once per database; afterward the entries can be edited, unpublished, or deleted in Studio without being restored on re-runs.

## The wheel

`wheel.js` draws the eight-handled wheel as halftone dots on a canvas, with no images or libraries. `mountWheel(canvas)` returns `turn(notches)` and `rotate(radians)`. `motion.js` holds the smooth scrolling, the word reveals and the pinned wheel scene; all of it switches off for visitors who prefer reduced motion. Colors and layout live in `site.css`; `style.css` only styles Studio and its login page.

Each listing's category is one kind of work from `works.js`, such as Landing pages or Game mods. That list drives Studio's category dropdown, the home page filters, and the `/gallery/<slug>` pages; `/gallery` shows everything. The wheel there is a dial: click for the next gallery, or drag to spin through them. When you add a kind of work, add its link to the Range section in `index.html` too (a test checks they match). `catalog.js` is shared by the home page (`shop.js`) and the gallery (`gallery.js`).

The fonts, Source Serif 4 and Manrope, are self-hosted under the SIL Open Font License because the CSP blocks other origins.

`deploy/release_receiver.py` has a fixed file list. When that list changes, reinstall the receiver on the VPS before pushing to `main`, or the deploy is rejected.

## Hosting

Never expose the `market.py` preview server. Use the authenticated Flask application from `production.py` for hosting. See `deploy/README.md` for the VPS checklist. The public and production Studio apps both use the existing SQLite project schema.

Run both local and production tests with `uv run --no-project --with-requirements requirements-production.txt python -m unittest -v`.
