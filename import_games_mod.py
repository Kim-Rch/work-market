"""Import the curated GitHub mods once into the existing Work Market CMS."""
import argparse
from contextlib import closing
from pathlib import Path
import sqlite3

from market import ROOT, init_db

CATEGORY = 'Games Mod'
MODS = (
    ('Valley Exchange', 'A stock market, production chains, hired crews, and a guild dungeon for Stardew Valley.',
     'Valley Exchange adds a farmer-run economy to Stardew Valley through SMAPI. Trade stocks, refine oil, or hire crews for work such as farming, mining, deliveries, and research. The Guild Master also offers an endless dungeon. See GitHub for installation requirements and source code.',
     'https://github.com/Kim-Rch/ValleyExchange', 'afterhours'),
    ('Brawnie Hollow', 'A little village with neighbors who have their own routines, crops, and a rival farmer.',
     'Brawnie Hollow is a playable village prototype for Stardew Valley. Meet Bram the rival farmer, Mira the well keeper, and Pip the fisher. The settlement has cottages, a shared field with persistent crops, a pond, and an evening hearth. See GitHub for the prototype and its setup notes.',
     'https://github.com/Kim-Rch/BrawnieHollow', 'orchard'),
)


def import_games_mod(path):
    with closing(sqlite3.connect(path)) as db, db:
        if not db.execute("INSERT OR IGNORE INTO settings(key) VALUES ('import-kim-rch-mods-v1')").rowcount:
            return 0
        added = 0
        for title, summary, description, link, theme in MODS:
            if db.execute('SELECT 1 FROM projects WHERE link=?', (link,)).fetchone():
                continue
            db.execute('INSERT INTO projects (title, category, summary, description, link, theme, published, featured) VALUES (?, ?, ?, ?, ?, ?, 1, 0)',
                       (title, CATEGORY, summary, description, link, theme))
            added += 1
        return added


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--db', type=Path, default=ROOT / 'portfolio.sqlite3')
    args = parser.parse_args()
    if not args.db.is_file():
        parser.error('Specify an existing Work Market database.')
    init_db(args.db)
    print(f'Added {import_games_mod(args.db)} published Games Mod listings.')
