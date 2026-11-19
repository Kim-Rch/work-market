"""Local portfolio catalog and SQLite editor with optional Pillow uploads."""
import argparse
from contextlib import closing
from email import policy
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
from pathlib import Path
import re
import secrets
import sqlite3
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
MAX_REQUEST = 64000
COVER_ID = re.compile(r'[0-9a-f]{32}')
FIELDS = {'title': 90, 'category': 40, 'summary': 200, 'description': 12000, 'cover': 2000, 'link': 2000}
THEMES = ('orchard', 'afterhours', 'fieldnotes', 'monochrome')
EXAMPLES = [
    ('Orchard Supply', 'Websites', 'A sunny storefront for the good stuff.', 'A concept e-commerce site for a neighborhood produce shop. A seasonal catalog and warm typography make it feel like visiting the market in person.', 'orchard'),
    ('After Hours', 'Branding', 'An identity for a listening bar after dark.', 'A concept visual identity for an intimate listening bar. High-contrast type and a record-inspired mark carry across posters, menus, and signage.', 'afterhours'),
    ('Field Notes', 'Experiments', 'A little digital journal for getting outside.', 'A concept journal for recording walks, gathering observations, and revisiting favorite trails.', 'fieldnotes'),
]


def init_db(db_path):
    with closing(sqlite3.connect(db_path)) as db, db:
        db.execute('''CREATE TABLE IF NOT EXISTS projects (
            id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, category TEXT NOT NULL,
            summary TEXT NOT NULL, description TEXT NOT NULL, cover TEXT NOT NULL DEFAULT '',
            link TEXT NOT NULL DEFAULT '', theme TEXT NOT NULL DEFAULT 'monochrome',
            published INTEGER NOT NULL DEFAULT 0, featured INTEGER NOT NULL DEFAULT 0)''')
        db.execute('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY)')
        db.execute('CREATE TABLE IF NOT EXISTS project_covers (project_id INTEGER PRIMARY KEY, key TEXT UNIQUE NOT NULL, image BLOB NOT NULL)')
        if db.execute("INSERT OR IGNORE INTO settings VALUES ('seeded')").rowcount:
            db.executemany('INSERT INTO projects (title,category,summary,description,theme,published,featured) VALUES (?,?,?,?,?,1,?)',
                           [(*project, int(i == 0)) for i, project in enumerate(EXAMPLES)])


def encode_cover(data):
    from PIL import Image, ImageOps
    try:
        with Image.open(io.BytesIO(data), formats=('JPEG', 'PNG', 'WEBP')) as source:
            if source.width * source.height > 4_000_000 or getattr(source, 'is_animated', False):
                raise ValueError('Choose a still image with no more than 4 megapixels.')
            image = ImageOps.exif_transpose(source).convert('RGBA')
            image.info.clear()
            output = io.BytesIO()
            image.save(output, 'WEBP', quality=88)
            return output.getvalue()
    except (OSError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ValueError('Choose a valid JPEG, PNG, or WebP image.') from exc


def read_cover(db, key, studio):
    if not COVER_ID.fullmatch(key):
        return None
    row = db.execute('SELECT image FROM project_covers JOIN projects ON projects.id=project_id WHERE key=?' +
                     ('' if studio else ' AND published=1'), (key,)).fetchone()
    return row[0] if row else None


def handle_project(db, studio, pid, method, token, read_data, cover_file=None):
    if method == 'GET':
        if pid:
            row = db.execute('SELECT * FROM projects WHERE id=?' + ('' if studio else ' AND published=1'), (pid,)).fetchone()
            return (200, dict(row)) if row else (404, {'error':'Project not found.'})
        rows = [dict(row) for row in db.execute('SELECT * FROM projects ' + ('' if studio else 'WHERE published=1 ') + 'ORDER BY featured DESC, id DESC')]
        return 200, {'projects':rows, 'token':token} if studio else rows
    if pid and not db.execute('SELECT 1 FROM projects WHERE id=?', (pid,)).fetchone():
        return 404, {'error':'Project not found.'}
    if method == 'DELETE':
        db.execute('DELETE FROM project_covers WHERE project_id=?', (pid,))
        db.execute('DELETE FROM projects WHERE id=?', (pid,))
        return 200, {'id':int(pid)}
    data = read_data()
    if not isinstance(data, dict):
        raise ValueError('Invalid project data.')
    values = []
    for key, limit in FIELDS.items():
        value = data.get(key, '')
        if not isinstance(value, str) or len(value.strip()) > limit:
            raise ValueError(f'{key.capitalize()} must be at most {limit} characters.')
        value = value.strip()
        if key in ('title','category','summary') and not value:
            raise ValueError(f'{key.capitalize()} is required.')
        if key in ('cover', 'link') and value:
            parsed = urlsplit(value)
            if parsed.scheme != 'https' or not parsed.hostname or any(c.isspace() for c in value):
                raise ValueError(f'{key.capitalize()} must be a full HTTPS URL.')
        values.append(value)
    theme = data.get('theme', 'monochrome')
    if theme not in THEMES:
        raise ValueError('Choose a cover style.')
    cover_slot = list(FIELDS).index('cover')
    new_key = None
    keep_cover = pid and data.get('keep_cover') is True and not values[cover_slot]
    if cover_file is not None:
        image = encode_cover(cover_file)
        new_key = secrets.token_hex(16)
        values[cover_slot] = f'/covers/{new_key}'
    elif keep_cover:
        existing = db.execute('SELECT key FROM project_covers WHERE project_id=?', (pid,)).fetchone()
        if existing:
            values[cover_slot] = f'/covers/{existing[0]}'
    values.extend((theme, int(data.get('published') is True), int(data.get('featured') is True)))
    columns = (*FIELDS, 'theme', 'published', 'featured')
    if pid:
        db.execute('UPDATE projects SET ' + ','.join(f'{column}=?' for column in columns) + ' WHERE id=?', (*values,pid))
        project_id, status = int(pid), 200
    else:
        cursor = db.execute(f"INSERT INTO projects ({','.join(columns)}) VALUES ({','.join('?' for _ in columns)})", values)
        project_id, status = cursor.lastrowid, 201
    if new_key:
        db.execute('INSERT OR REPLACE INTO project_covers (project_id,key,image) VALUES (?,?,?)', (project_id, new_key, image))
    elif not keep_cover:
        db.execute('DELETE FROM project_covers WHERE project_id=?', (project_id,))
    return status, {'id':project_id}

def read_local_data(handler):
    size = int(handler.headers.get('Content-Length', '0'))
    if not 0 < size <= MAX_REQUEST:
        raise ValueError('Invalid request size.')
    try:
        body = handler.rfile.read(size)
        if handler.headers.get_content_type() == 'multipart/form-data':
            content_type = handler.headers['Content-Type'].encode('ascii')
            message = BytesParser(policy=policy.default).parsebytes(b'Content-Type: ' + content_type + bytes((13, 10, 13, 10)) + body)
            parts = list(message.iter_parts())
            fields = {part.get_param('name', header='Content-Disposition'): part.get_payload(decode=True) for part in parts}
            if len(parts) != 2 or set(fields) != {'project', 'cover_file'}:
                raise ValueError('Missing project or cover file.')
            return json.loads(fields['project']), fields['cover_file']
        return json.loads(body), None
    except (ValueError, UnicodeError):
        raise ValueError('Invalid project data.') from None



def create_server(db_path, port=8000):
    init_db(db_path)
    token = secrets.token_urlsafe(32)

    class Handler(BaseHTTPRequestHandler):
        def reply(self, status, content, mime='application/json; charset=utf-8', extra_headers=()):
            body = json.dumps(content).encode() if mime.startswith('application/json') else content
            self.send_response(status)
            self.send_header('Content-Type', mime)
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('Content-Security-Policy', "default-src 'self'; img-src 'self' https:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
            for name, value in extra_headers:
                self.send_header(name, value)
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self): self.route()
        def do_POST(self): self.route()
        def do_PUT(self): self.route()
        def do_DELETE(self): self.route()

        def route(self):
            path = self.path.partition('?')[0]
            host = self.headers.get('Host', '')
            if host not in {f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}'}:
                return self.reply(403, {'error':'Use the local preview address.'})
            static = {'/': ('index.html','text/html'), '/studio': ('studio.html','text/html'),
                      '/style.css': ('style.css','text/css'), '/shop.js': ('shop.js','text/javascript'),
                      '/studio.js': ('studio.js','text/javascript'),
                      '/market-drawn.css': ('market-drawn.css','text/css')}
            if self.command == 'GET' and path == '/cat-pop.webm':
                try:
                    video = (ROOT / 'cat-pop.webm').read_bytes()
                except FileNotFoundError:
                    return self.reply(404, {'error':'Animation not rendered.'})
                size = len(video)
                headers = [('Accept-Ranges', 'bytes')]
                byte_range = re.fullmatch(r'bytes=([0-9]{1,18})-([0-9]{0,18})', self.headers.get('Range', ''))
                if byte_range:
                    first, last = byte_range.groups()
                    first, last = int(first), min(int(last) if last else size - 1, size - 1)
                    if first > last:
                        return self.reply(416, b'', 'video/webm', headers + [('Content-Range', f'bytes */{size}')])
                    return self.reply(206, video[first:last+1], 'video/webm', headers + [('Content-Range', f'bytes {first}-{last}/{size}')])
                return self.reply(200, video, 'video/webm', headers)
            if self.command == 'GET' and re.fullmatch(r'/projects/[0-9]{1,18}', path):
                path = '/'
            if self.command == 'GET' and path in static:
                name, mime = static[path]
                return self.reply(200, (ROOT / name).read_bytes(), mime + '; charset=utf-8')
            if self.command == 'GET' and path.startswith('/covers/'):
                with closing(sqlite3.connect(db_path)) as db:
                    image = read_cover(db, path.removeprefix('/covers/'), True)
                return self.reply(200, image, 'image/webp') if image is not None else self.reply(404, {'error':'Cover not found.'})
            match = re.fullmatch(r'/api/(projects|studio)(?:/([0-9]{1,18}))?', path)
            if not match:
                return self.reply(404, {'error':'Not found.'})
            scope, pid = match.groups()
            studio = scope == 'studio'
            if self.command != 'GET':
                if not studio or self.headers.get('Origin') != 'http://' + host or not secrets.compare_digest(self.headers.get('X-Market-Token', '').encode('utf-8'), token.encode()):
                    return self.reply(403, {'error':'This action must come from the local studio.'})
                if not ((self.command == 'POST' and not pid) or (self.command in ('PUT','DELETE') and pid)):
                    return self.reply(405, {'error':'Method not allowed.'})
            try:
                data, cover_file = read_local_data(self) if self.command in {'POST', 'PUT'} else (None, None)
                with closing(sqlite3.connect(db_path)) as db, db:
                    db.row_factory = sqlite3.Row
                    status, response = handle_project(db, studio, pid, self.command, token, lambda: data, cover_file)
            except ValueError as exc:
                return self.reply(400, {'error':str(exc)})
            except sqlite3.Error:
                return self.reply(500, {'error':'Database error. Please try again.'})
            self.reply(status, response)

    return ThreadingHTTPServer(('127.0.0.1', port), Handler)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8175)
    parser.add_argument('--db', type=Path, default=ROOT / 'portfolio.sqlite3')
    args = parser.parse_args()
    with create_server(args.db, args.port) as server:
        print(f'Portfolio: http://127.0.0.1:{server.server_port}/', flush=True)
        print(f'Studio:    http://127.0.0.1:{server.server_port}/studio', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
