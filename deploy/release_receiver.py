"""Work Market's server-installed, forced-command release receiver."""
import io
import os
import signal
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path('/opt/portfolio-market')
HOST = 'portfolio.rachman.my.id'
SERVICE = 'work-market.service'
MAX_BYTES = 8 * 1024 * 1024
FILES = ('market.py', 'production.py', 'style.css', 'site.css', 'shop.js', 'wheel.js', 'motion.js',
         'works.js', 'catalog.js', 'gallery.js', 'gallery.html',
         'studio.html', 'studio.js', 'templates/studio_login.html', 'index.html',
         'source-serif.woff2', 'manrope.woff2')


def unpack(payload, directory):
    contents = {}
    with tarfile.open(fileobj=io.BytesIO(payload), mode='r:') as archive:
        for entry in archive:
            if entry.name not in FILES or entry.name in contents or not entry.isfile():
                raise ValueError('Unexpected release archive entry')
            contents[entry.name] = archive.extractfile(entry).read()
    if set(contents) != set(FILES) or not all(contents.values()):
        raise ValueError('Incomplete release')
    for name, data in contents.items():
        path = directory / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return contents


def install(path, content):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        temporary = Path(tmp.name)
        try:
            tmp.write(content)
            tmp.close()
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)


def reload_app():
    pid = int(subprocess.check_output(['systemctl', 'show', '-p', 'MainPID', '--value', SERVICE]))
    if pid <= 1 or (Path('/proc') / str(pid)).stat().st_uid != os.getuid():
        raise RuntimeError('The expected Work Market master is not running as this account')
    os.kill(pid, signal.SIGHUP)


def verify(contents):
    base = 'https://' + HOST
    for _ in range(12):
        try:
            for name in ('index.html', 'site.css', 'shop.js', 'wheel.js', 'motion.js', 'works.js', 'catalog.js', 'gallery.js'):
                route = '/' if name == 'index.html' else '/' + name
                with urlopen(Request(base + route, headers={'Cache-Control':'no-cache'}), timeout=4) as response:
                    if response.read() != contents[name]:
                        raise ValueError('Live asset does not match release')
            try:
                with urlopen(base + '/api/studio', timeout=4):
                    raise ValueError('Studio API should require login')
            except HTTPError as exc:
                if exc.code != 401:
                    raise
            return
        except (URLError, ValueError, TimeoutError):
            time.sleep(1)
    raise RuntimeError('Live HTTPS smoke check failed')


def main():
    import fcntl
    if os.environ.get('SSH_ORIGINAL_COMMAND') != 'deploy-work-market':
        raise SystemExit('Only deploy-work-market is allowed')
    os.umask(0o077)
    payload = sys.stdin.buffer.read(MAX_BYTES + 1)
    if len(payload) > MAX_BYTES:
        raise SystemExit('Release exceeds size limit')
    with (ROOT / '.release.lock').open('a') as lock, tempfile.TemporaryDirectory(dir=ROOT, prefix='.release.') as directory:
        fcntl.flock(lock, fcntl.LOCK_EX)
        contents = unpack(payload, Path(directory))
        for name, data in contents.items():
            if name.endswith('.py'):
                compile(data, name, 'exec')
        previous = {name: (ROOT / name).read_bytes() for name in FILES if (ROOT / name).is_file()}
        try:
            for name in FILES:
                install(ROOT / name, contents[name])
            reload_app()
            verify(contents)
        except Exception:
            for name in FILES:
                if name in previous:
                    install(ROOT / name, previous[name])
                else:
                    (ROOT / name).unlink(missing_ok=True)
            reload_app()
            raise
        print('Work Market deployed; public HTTPS and Studio access checks passed.')


if __name__ == '__main__':
    main()
