import re
import io
import json
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from werkzeug.security import generate_password_hash
from production import create_app


class StudioLoginTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.password = 'an example test password, not for deployment'
        cls.password_hash = generate_password_hash(cls.password)

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.origin = 'https://portfolio.example'
        self.app = create_app(Path(self.tmp.name) / 'test.sqlite3', self.origin, 'owner', self.password_hash)
        self.client = self.app.test_client()

    def request(self, method, path, origin=None, **kw):
        headers = kw.pop('headers', {})
        if origin is not None:
            headers['Origin'] = origin
        base_url = kw.pop('base_url', self.origin)
        return self.client.open(path, method=method, base_url=base_url, headers=headers, buffered=True, **kw)

    def login(self):
        return self.request('POST', '/studio/login', self.origin, data={'username':'owner', 'password':self.password})

    def test_storefront_assets_are_served_without_restyling_studio(self):
        for path in ('/', '/projects/1'):
            html = self.request('GET', path).get_data(as_text=True)
            for asset in ('/site.css', '/wheel.js', '/motion.js', '/shop.js'):
                self.assertIn(f'"{asset}"', html)
        for asset in ('/site.css', '/wheel.js', '/motion.js', '/works.js', '/catalog.js', '/gallery.js', '/source-serif.woff2', '/manrope.woff2'):
            with self.request('GET', asset) as response:
                self.assertEqual(response.status_code, 200, asset)
        login = self.request('GET', '/studio/login').get_data(as_text=True)
        self.assertNotIn('/site.css', login)
        self.assertEqual(self.login().status_code, 303)
        studio = self.request('GET', '/studio').get_data(as_text=True)
        self.assertNotIn('/site.css', studio)

    def test_every_kind_of_work_has_a_linked_gallery_page(self):
        with self.request('GET', '/works.js') as response:
            slugs = re.findall(r"slug: '([^']+)'", response.get_data(as_text=True))
        self.assertTrue(slugs)
        home = self.request('GET', '/').get_data(as_text=True)
        self.assertEqual(re.findall(r'href="/gallery/([^"]+)"', home), slugs)
        for path in ('/gallery', *(f'/gallery/{slug}' for slug in slugs)):
            page = self.request('GET', path)
            self.assertEqual(page.status_code, 200, path)
            self.assertIn('id="pieces"', page.get_data(as_text=True))

    def test_uploaded_cover_is_private_until_published_and_removed_with_project(self):
        self.assertEqual(self.request('POST', '/api/studio', self.origin).status_code, 401)
        self.assertEqual(self.login().status_code, 303)
        headers = {'X-Market-Token': self.request('GET', '/api/studio').json['token']}
        project = {'title':'Image test', 'category':'Websites', 'summary':'Video-free cover'}
        def upload(content):
            return self.request('POST', '/api/studio', self.origin, headers=headers.copy(),
                                data={'project':json.dumps(project), 'cover_file':(content, 'cover.png')})
        self.assertEqual(upload(io.BytesIO(b'<svg/>')).status_code, 400)
        png = io.BytesIO()
        Image.new('RGB', (16, 12), 'blue').save(png, 'PNG')
        png.seek(0)
        response = upload(png)
        self.assertEqual(response.status_code, 201)
        path = '/api/studio/' + str(response.json['id'])
        cover = self.request('GET', path).json['cover']
        self.assertTrue(cover.startswith('/covers/'))
        self.assertEqual(self.request('GET', cover).mimetype, 'image/webp')
        guest = self.app.test_client()
        self.assertEqual(guest.get(cover, base_url=self.origin).status_code, 404)
        project.update(published=True, keep_cover=True)
        self.assertEqual(self.request('PUT', path, self.origin, headers=headers.copy(), json=project).status_code, 200)
        public = guest.get(cover, base_url=self.origin)
        self.assertEqual(public.status_code, 200)
        self.assertEqual(Image.open(io.BytesIO(public.data)).size, (16, 12))
        self.assertEqual(self.request('DELETE', path, self.origin, headers=headers.copy()).status_code, 200)
        self.assertEqual(guest.get(cover, base_url=self.origin).status_code, 404)

    def test_public_catalog_and_private_endpoints(self):
        self.assertEqual(self.request('GET', '/').status_code, 200)
        self.assertTrue(self.request('GET', '/api/projects').json)
        self.assertIn('/studio/login', self.request('GET', '/studio').location)
        for method, path in [('GET','/api/studio'), ('GET','/api/studio/1'), ('POST','/api/studio'), ('PUT','/api/studio/1'), ('DELETE','/api/studio/1')]:
            self.assertEqual(self.request(method, path, self.origin).status_code, 401)
        self.assertEqual(self.request('GET', '/portfolio.sqlite3').status_code, 404)

    def test_rejects_bad_password_and_cross_origin_login(self):
        self.assertEqual(self.request('POST', '/studio/login', self.origin, data={'username':'owner', 'password':'wrong'}).status_code, 401)
        self.assertEqual(self.request('POST', '/studio/login', 'https://other.example', data={'username':'owner','password':self.password}).status_code, 403)
        self.assertEqual(self.request('POST', '/studio/login', self.origin, base_url='http://portfolio.example', data={'username':'owner','password':self.password}).status_code, 403)
        self.assertEqual(self.request('GET', '/', base_url='https://other.example').status_code, 400)

    def test_browser_forms_preserve_origin_without_allowing_null(self):
        self.assertEqual(self.request('GET', '/studio/login').headers['Referrer-Policy'], 'same-origin')
        self.assertEqual(self.request('POST', '/studio/login', 'null', data={'username':'owner','password':self.password}).status_code, 403)
        self.assertEqual(self.login().status_code, 303)
        self.assertEqual(self.request('GET', '/studio').headers['Referrer-Policy'], 'same-origin')

    def test_login_publish_csrf_and_logout(self):
        response = self.login()
        self.assertEqual(response.status_code, 303)
        cookie = response.headers['Set-Cookie']
        for setting in ('Secure', 'HttpOnly', 'SameSite=Lax'):
            self.assertIn(setting, cookie)
        token = self.request('GET', '/api/studio').json['token']
        self.assertEqual(self.request('GET', '/studio').status_code, 200)
        project = {'title':'New test project','category':'Websites','summary':'Summary','published':True}
        self.assertEqual(self.request('POST', '/api/studio', self.origin, json=project).status_code, 403)
        headers = {'X-Market-Token':token}
        self.assertEqual(self.request('POST', '/api/studio', 'https://other.example', json=project, headers=headers.copy()).status_code, 403)
        response = self.request('POST', '/api/studio', self.origin, json=project, headers=headers.copy())
        self.assertEqual(response.status_code, 201)
        self.assertIn('New test project', [p['title'] for p in self.request('GET', '/api/projects').json])
        self.assertEqual(self.request('POST', '/studio/logout', self.origin).status_code, 403)
        self.assertEqual(self.request('POST', '/studio/logout', self.origin, data={'csrf':token}).status_code, 303)
        self.assertEqual(self.request('GET', '/api/studio').status_code, 401)
        # Replaying the pre-logout cookie does not restore access.
        self.client.set_cookie('__Host-market_studio', cookie.split(';', 1)[0].split('=', 1)[1], domain='portfolio.example', secure=True)
        self.assertEqual(self.request('GET', '/api/studio').status_code, 401)
