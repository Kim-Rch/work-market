# Work Market

A marketplace-style portfolio with a local SQLite CMS. Install Pillow to enable file uploads.

## Run locally

From this folder, run `uv run --no-project --with-requirements requirements-production.txt python market.py`. Open `http://127.0.0.1:8175/` for the storefront and `http://127.0.0.1:8175/studio` to manage listings. Keep port 8175 for this project's local preview; if the server needs a restart, restart it on the same port. Ctrl+C stops the server.

The first run creates `portfolio.sqlite3` and adds three fictional projects. Edit or delete the samples in the studio, or create a new listing. Drafts stay out of the catalog. Publish to put a listing live on the local storefront; the featured checkbox moves it to the front. Select a JPG, PNG, or WebP file under 20 MB in Studio to upload a cover; the browser optimizes it for the catalog and the server stores it in SQLite. You can also use a direct HTTPS image URL or a built-in cover style. Shortlists are stored only in the visitor’s browser.

Edit `index.html` to personalize the name and About text. Back up `portfolio.sqlite3` with the server stopped to keep your content. For the local-only integration test, use `python3 -m unittest test_market -v`.

## Add the curated GitHub mods

Run `python3 import_games_mod.py` to add the two published Games Mod listings to the local database (or pass `--db` with an explicit existing Work Market database path). Run it once per database; afterward the entries can be edited, unpublished, or deleted in Studio without being restored on re-runs.

## Edit the cat animation

The storefront plays the pre-rendered `cat-pop.webm`; Node is not needed to serve it. In `animation/`, run `npm ci` and `npm run studio` to edit the Remotion composition, or `npm run render` to rebuild the WebM. The render reuses the layered SVG in `index.html`.

## Hosting

Never expose the `market.py` preview server. Use the authenticated Flask application from `production.py` for hosting. See `deploy/README.md` for the VPS checklist. The public and production Studio apps both use the existing SQLite project schema.

Run both local and production tests with `uv run --no-project --with-requirements requirements-production.txt python -m unittest -v`.
