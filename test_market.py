import json, tempfile, threading, unittest
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.error import HTTPError

class MarketTest(unittest.TestCase):
    def test_publishing_and_persistence(self):
        from market import create_server
        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / 'test.sqlite3'
            def start():
                server = create_server(db, 0)
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                return server, thread, f'http://127.0.0.1:{server.server_port}'
            def request(path, data=None, method=None, token=None):
                headers = {'Content-Type': 'application/json'}
                if token: headers.update({'X-Market-Token': token, 'Origin': base})
                with urlopen(Request(base + path, None if data is None else json.dumps(data).encode(), headers, method=method), timeout=4) as r:
                    return json.load(r)
            server, thread, base = start()
            try:
                self.assertGreater(len(request('/api/projects')), 0)
                with self.assertRaises(HTTPError) as denied:
                    request('/api/studio', {'title':'Forbidden'})
                self.assertEqual(denied.exception.code, 403)
                denied.exception.close()
                token = request('/api/studio')['token']
                project = {'title':'Test project', 'category':'Websites', 'summary':'Short summary', 'description':'Case study', 'published':False}
                saved = request('/api/studio', project, token=token)
                self.assertNotIn(saved['id'], [p['id'] for p in request('/api/projects')])
                with self.assertRaises(HTTPError) as hidden:
                    request(f"/api/projects/{saved['id']}")
                self.assertEqual(hidden.exception.code, 404)
                hidden.exception.close()
                project.update(published=True, title='Edited project')
                request(f"/api/studio/{saved['id']}", project, 'PUT', token)
            finally:
                server.shutdown(); server.server_close(); thread.join()
            server, thread, base = start()
            try:
                self.assertEqual(request(f"/api/projects/{saved['id']}")['title'], 'Edited project')
                request(f"/api/studio/{saved['id']}", method='DELETE', token=request('/api/studio')['token'])
                self.assertNotIn(saved['id'], [p['id'] for p in request('/api/projects')])
            finally:
                server.shutdown(); server.server_close(); thread.join()
