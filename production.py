"""Authenticated Work Market WSGI app. Run behind an HTTPS reverse proxy."""
from contextlib import closing
from hashlib import sha256
import json
import os
from pathlib import Path
import secrets
import sqlite3
import time
from urllib.parse import urlsplit

from flask import Flask, Response, abort, jsonify, redirect, render_template, request, send_from_directory
from werkzeug.security import check_password_hash

from market import MAX_REQUEST, ROOT, handle_project, init_db, read_cover

COOKIE = '__Host-market_studio'
SESSION_TTL = 8 * 60 * 60
CSP = "default-src 'self'; img-src 'self' https:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"


def create_app(db_path, origin, username, password_hash):
    parsed = urlsplit(origin)
    if parsed.scheme != 'https' or not parsed.hostname or origin != f'https://{parsed.hostname}':
        raise ValueError('Set origin to the canonical HTTPS origin, without a trailing slash.')
    if not username or not password_hash.startswith('scrypt:'):
        raise ValueError('Configure the Studio username and scrypt password hash.')
    init_db(db_path)
    with closing(sqlite3.connect(db_path)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS studio_sessions (digest TEXT PRIMARY KEY, csrf TEXT NOT NULL, expires INTEGER NOT NULL)')
    app = Flask(__name__, static_folder=None)
    app.config.update(TRUSTED_HOSTS=[parsed.hostname], MAX_CONTENT_LENGTH=MAX_REQUEST,
                      MAX_FORM_MEMORY_SIZE=8192, MAX_FORM_PARTS=8)

    @app.after_request
    def headers(response):
        response.headers.update({'Cache-Control':'no-store', 'Content-Security-Policy':CSP,
                                 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer'})
        # Native admin form POSTs must send their same-origin Origin header.
        if request.endpoint in {'login', 'studio_page'}:
            response.headers['Referrer-Policy'] = 'same-origin'
        return response

    def current_session():
        session_id = request.cookies.get(COOKIE, '')
        if not session_id or len(session_id) != 43:
            return None
        digest = sha256(session_id.encode()).hexdigest()
        with closing(sqlite3.connect(db_path)) as db:
            return db.execute('SELECT digest,csrf FROM studio_sessions WHERE digest=? AND expires>?',
                              (digest, int(time.time()))).fetchone()

    def is_same_origin():
        return request.is_secure and request.headers.get('Origin') == origin

    def valid_csrf(expected, actual):
        return is_same_origin() and secrets.compare_digest(actual.encode(), expected.encode())

    @app.get('/')
    @app.get('/projects/<int:pid>')
    def storefront(pid=None):
        return send_from_directory(ROOT, 'index.html')

    @app.get('/gallery')
    @app.get('/gallery/<slug>')
    def gallery(slug=None):
        return send_from_directory(ROOT, 'gallery.html')

    @app.get('/<asset>')
    def assets(asset):
        if asset not in {'style.css', 'site.css', 'shop.js', 'wheel.js', 'motion.js', 'works.js', 'catalog.js', 'gallery.js', 'studio.js', 'source-serif.woff2', 'manrope.woff2'}:
            abort(404)
        return send_from_directory(ROOT, asset)

    @app.get('/studio')
    def studio_page():
        if not current_session():
            return redirect('/studio/login')
        return send_from_directory(ROOT, 'studio.html')

    @app.get('/covers/<key>')
    def cover(key):
        studio = bool(current_session())
        with closing(sqlite3.connect(db_path)) as db:
            image = read_cover(db, key, studio)
        if image is None:
            abort(404)
        return Response(image, mimetype='image/webp')

    @app.route('/studio/login', methods=['GET','POST'])
    def login():
        if request.method != 'POST':
            return redirect('/studio') if current_session() else render_template('studio_login.html')
        if not is_same_origin():
            abort(403)
        supplied_user = request.form.get('username', '')
        supplied_password = request.form.get('password', '')
        if not (0 < len(supplied_password) <= 1024 and len(supplied_user) <= 128):
            return render_template('studio_login.html', error=True), 401
        good_password = check_password_hash(password_hash, supplied_password)
        if not (good_password and secrets.compare_digest(supplied_user.encode(), username.encode())):
            return render_template('studio_login.html', error=True), 401
        previous = current_session()
        session_id, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        now = int(time.time())
        with closing(sqlite3.connect(db_path)) as db, db:
            db.execute('DELETE FROM studio_sessions WHERE expires<=?', (now,))
            if previous:
                db.execute('DELETE FROM studio_sessions WHERE digest=?', (previous[0],))
            db.execute('INSERT INTO studio_sessions VALUES (?,?,?)',
                       (sha256(session_id.encode()).hexdigest(), csrf, now + SESSION_TTL))
        response = redirect('/studio', code=303)
        response.set_cookie(COOKIE, session_id, max_age=SESSION_TTL, secure=True, httponly=True, samesite='Lax', path='/')
        return response

    @app.post('/studio/logout')
    def logout():
        session = current_session()
        if not session or not valid_csrf(session[1], request.form.get('csrf', '')):
            abort(403)
        with closing(sqlite3.connect(db_path)) as db, db:
            db.execute('DELETE FROM studio_sessions WHERE digest=?', (session[0],))
        response = redirect('/studio/login', code=303)
        response.delete_cookie(COOKIE, secure=True, httponly=True, samesite='Lax', path='/')
        return response

    def project_response(studio, pid, csrf=''):
        if pid is not None and pid >= 10**18:
            abort(404)
        try:
            data, image = None, None
            if request.method in {'POST','PUT'}:
                if request.mimetype == 'multipart/form-data':
                    request.max_form_memory_size = MAX_REQUEST
                    if set(request.form) != {'project'} or set(request.files) != {'cover_file'} or len(request.form.getlist('project')) != 1 or len(request.files.getlist('cover_file')) != 1:
                        raise ValueError('Missing project or cover file.')
                    data = json.loads(request.form['project'])
                    image = request.files['cover_file'].read()
                elif request.is_json:
                    data = request.get_json(silent=True)
                else:
                    raise ValueError('Expected project data.')
            with closing(sqlite3.connect(db_path)) as db, db:
                db.row_factory = sqlite3.Row
                status, body = handle_project(db, studio, pid, 'GET' if request.method == 'HEAD' else request.method, csrf, lambda: data, image)
        except ValueError as exc:
            return jsonify(error=str(exc)), 400
        except sqlite3.Error:
            app.logger.exception('Project database error')
            return jsonify(error='Database error. Please try again.'), 500
        if studio and request.method == 'GET' and pid is None:
            body['authenticated'] = True
        return jsonify(body), status

    @app.get('/api/projects')
    @app.get('/api/projects/<int:pid>')
    def public_api(pid=None):
        return project_response(False, pid)

    @app.route('/api/studio', methods=['GET','POST'])
    @app.route('/api/studio/<int:pid>', methods=['GET','PUT','DELETE'])
    def private_api(pid=None):
        session = current_session()
        if not session:
            return jsonify(error='Sign in to the Studio to continue.'), 401
        csrf = session[1]
        if request.method not in {'GET','HEAD'} and not valid_csrf(csrf, request.headers.get('X-Market-Token', '')):
            return jsonify(error='Invalid request token or origin.'), 403
        return project_response(True, pid, csrf)

    return app


def configured_app():
    config = json.loads(Path(os.environ['MARKET_CONFIG']).read_text(encoding='utf-8'))
    return create_app(**config)
