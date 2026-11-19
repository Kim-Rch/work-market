import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from market import handle_project, init_db


class GamesModTest(unittest.TestCase):
    def test_import_preserves_edits_and_does_not_recreate_deleted_entries(self):
        from import_games_mod import import_games_mod
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'portfolio.sqlite3'
            init_db(path)
            first = import_games_mod(path)
            self.assertEqual(first, 2)
            with closing(sqlite3.connect(path)) as db, db:
                db.row_factory = sqlite3.Row
                _, projects = handle_project(db, False, None, 'GET', '', None)
                mods = [p for p in projects if p['category'] == 'Games Mod']
                self.assertEqual({p['link'] for p in mods}, {
                    'https://github.com/Kim-Rch/BrawnieHollow',
                    'https://github.com/Kim-Rch/ValleyExchange',
                })
                db.execute('UPDATE projects SET summary=? WHERE id=?', ('Edited in Studio', mods[0]['id']))
                db.execute('DELETE FROM projects WHERE id=?', (mods[1]['id'],))
            self.assertEqual(import_games_mod(path), 0)
            with closing(sqlite3.connect(path)) as db:
                self.assertEqual(db.execute('SELECT summary FROM projects WHERE category=?', ('Games Mod',)).fetchall(), [('Edited in Studio',)])
