"""Create a Studio config without putting the password in command history."""
import argparse
from getpass import getpass
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from werkzeug.security import generate_password_hash


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('config', type=Path)
    parser.add_argument('origin')
    parser.add_argument('--db', required=True, type=Path)
    parser.add_argument('--username', default='owner')
    args = parser.parse_args()
    parsed = urlsplit(args.origin)
    if not parsed.hostname or args.origin != f'https://{parsed.hostname}':
        parser.error('Use the canonical HTTPS origin without a trailing slash.')
    if not (0 < len(args.username) <= 128):
        parser.error('Username must be 1–128 characters.')
    password = getpass('New Studio password (not the SSH password): ')
    if not (16 <= len(password) <= 1024) or getpass('Repeat Studio password: ') != password:
        parser.error('Passwords must match and be 16–1024 characters.')
    with os.fdopen(os.open(args.config, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w', encoding='utf-8') as config:
        json.dump({'db_path': str(args.db.resolve()), 'origin': args.origin, 'username': args.username,
                   'password_hash': generate_password_hash(password)}, config)
    print('Studio config created. Keep it private.')


if __name__ == '__main__':
    main()
