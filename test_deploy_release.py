import io
import tarfile
import tempfile
import unittest
from pathlib import Path


class ReleaseArchiveTest(unittest.TestCase):
    def pack(self, names, symlink=False):
        output = io.BytesIO()
        with tarfile.open(fileobj=output, mode='w') as archive:
            for name in names:
                member = tarfile.TarInfo(name)
                if symlink:
                    member.type = tarfile.SYMTYPE
                    member.linkname = '/etc/passwd'
                    archive.addfile(member)
                else:
                    member.size = 1
                    archive.addfile(member, io.BytesIO(b'x'))
        return output.getvalue()

    def test_release_only_extracts_exact_regular_allowlisted_files(self):
        from deploy.release_receiver import FILES, unpack
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assertEqual(set(unpack(self.pack(FILES), root)), set(FILES))
            for invalid in (self.pack(['../production.py']), self.pack(['portfolio.sqlite3']),
                            self.pack([FILES[0]], symlink=True), self.pack([*FILES, FILES[0]]),
                            self.pack(FILES[:-1])):
                with self.assertRaises(ValueError):
                    unpack(invalid, root)
