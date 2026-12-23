#!/usr/bin/env python3
"""Serve the project on this computer and save Roadmap Editor edits to roadmap/project.json.

Usage (from the project root):
    python tools/roadmap_server.py                       # http://127.0.0.1:4173/
    python tools/roadmap_server.py --port 4180 --dir .   # port 0 picks a free port

Then open http://127.0.0.1:4173/roadmap/editor/CINDER-Roadmap-Editor.html

API, limited to roadmap/project.json inside --dir:
    GET  /api/roadmap/status         {ok, mode, path, mtime, version, bytes, hasBackup}
    GET  /api/roadmap/project.json   the file on disk, never cached
    POST /api/roadmap/save           the whole project as JSON (application/json or text/plain, 20 MB at most)

Optional query fields on save, sent by the editor:
    base=<version>            refuse with 409 if the file on disk is no longer that version
    session=<id>&seq=<n>      drop saves that arrive after a newer one from the same page
    splice=1&of=<n>           the body is {start, remove, insert}, applied to this page's save number n.
                              Browsers cap a page-close beacon at 64 KB, so large projects send only the change.

Every save backs up the previous file to roadmap/.project.autosave.bak.json, replaces project.json in one
step, then refreshes roadmap/PROGRESS.md and index.html when their tools are present. It listens on
127.0.0.1 only and refuses requests from other sites. Standard library only.
"""
import argparse
import json
import os
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

HOST = '127.0.0.1'
MAX_BYTES = 20 * 1024 * 1024
REL_PATH = 'roadmap/project.json'
EDITOR_URL = 'roadmap/editor/CINDER-Roadmap-Editor.html'

# Runs in its own process, so a broken tool cannot take the server down. -X utf8 makes both tools read and
# write UTF-8 on every platform. roadmap_graph.main() also needs Graphify, so only its table is used here.
REFRESH = r'''
import importlib.util, json, os, sys
root, out = sys.argv[1], {}
def load(name):
    path = os.path.join(root, 'tools', name + '.py')
    if not os.path.isfile(path):
        raise FileNotFoundError('tools/' + name + '.py is not here')
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod
def step(key, fn):
    try:
        fn()
        out[key] = 'updated'
    except (Exception, SystemExit) as e:
        out[key] = 'skipped: ' + (str(e) or type(e).__name__)
def progress():
    with open(os.path.join(root, 'roadmap', 'project.json'), encoding='utf-8') as f:
        load('roadmap_graph').progress_md(json.load(f))
real, sys.stdout = sys.stdout, open(os.devnull, 'w', encoding='utf-8')
step('progress', progress)
step('map', lambda: load('build_map').main())
real.write(json.dumps(out))
'''


class SaveError(Exception):
    def __init__(self, status, message, **extra):
        super().__init__(message)
        self.status, self.extra = status, extra


def reject_constant(name):
    raise ValueError(name + ' is not valid JSON')


def parse_project(text):
    """Return the project, or raise SaveError(400) if it is not one."""
    try:
        data = json.loads(text, parse_constant=reject_constant)
    except (ValueError, RecursionError) as e:
        raise SaveError(400, f'Invalid JSON: {e}')
    if not isinstance(data, dict):
        raise SaveError(400, 'The project must be a JSON object.')
    missing = [k for k in ('branches', 'phases', 'decisions') if not isinstance(data.get(k), list)]
    if missing:
        raise SaveError(400, 'Missing arrays: ' + ', '.join(missing))
    return data


def replace_file(path, content):
    """Write to a temporary file beside `path`, then swap it in, so readers never see half a file."""
    tmp = path.with_name(f'.{path.name.lstrip(".")}.{os.getpid()}.tmp')
    try:
        with open(tmp, 'wb') as f:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
        for attempt in range(20):
            try:
                os.replace(tmp, path)
                return
            except PermissionError:  # Windows: another program has the file open for a moment
                if attempt == 19:
                    raise
                time.sleep(0.05)
    finally:
        tmp.unlink(missing_ok=True)


class Store:
    """The only code that writes. Both paths are fixed when the server starts."""

    def __init__(self, root):
        self.root = Path(root).resolve()
        self.path = self.root / 'roadmap' / 'project.json'
        self.backup = self.root / 'roadmap' / '.project.autosave.bak.json'
        self.lock = threading.Lock()
        self.refresh_lock = threading.Lock()
        self.writes = 0
        self.last = None  # the newest save: {session, seq, version, text}

    def info(self):
        try:
            st = self.path.stat()
        except FileNotFoundError:
            return {'mtime': None, 'version': None, 'bytes': 0}
        return {'mtime': st.st_mtime_ns // 1_000_000, 'version': f'{st.st_mtime_ns}-{st.st_size}', 'bytes': st.st_size}

    def status(self):
        return {'ok': True, 'mode': 'local-disk', 'path': REL_PATH, **self.info(), 'hasBackup': self.backup.is_file()}

    def read(self):
        with self.lock:
            return self.path.read_bytes(), self.info()

    def save(self, text, base=None, session=None, seq=None, splice=False, of=None):
        with self.lock:
            now, last = self.info(), self.last
            # True while the file on disk is still what this same page wrote last.
            own = bool(last and session and last['session'] == session and last['version'] == now['version'])
            if own and seq is not None and last['seq'] is not None and seq <= last['seq']:
                return {'ok': True, 'stale': True, 'savedAt': utc_now(), **now}, None
            if base and base != now['version'] and not own:
                raise SaveError(409, 'project.json changed on disk since this page loaded it.', **now)
            if splice:
                if not own or of is None or of != last['seq']:
                    raise SaveError(409, 'That earlier save is not the latest one here.', **now)
                text = apply_splice(last['text'], text)
            # The same layout as the repository file, so Git diffs stay small.
            content = json.dumps(parse_project(text), indent=1, ensure_ascii=True).encode('ascii')
            old = self.path.read_bytes() if now['version'] else None
            if old is not None and b'\r\n' in old:
                content = content.replace(b'\n', b'\r\n')
            changed = content != old
            if old is not None and (changed or not self.backup.is_file()):
                replace_file(self.backup, old)
            if changed:
                replace_file(self.path, content)
                self.writes += 1
            info, write = self.info(), self.writes
            if session:
                self.last = {'session': session, 'seq': seq, 'version': info['version'], 'text': text}
        return {'ok': True, 'savedAt': utc_now(), **info}, write if changed else None

    def refresh(self, write):
        """Rebuild PROGRESS.md and index.html. The save has already succeeded, so problems are only reported."""
        with self.refresh_lock:
            if write != self.writes:
                return 'skipped: a newer save follows'
            try:
                p = subprocess.run([sys.executable, '-I', '-B', '-X', 'utf8', '-c', REFRESH, str(self.root)],
                                   cwd=self.root, stdin=subprocess.DEVNULL, capture_output=True, timeout=30)
                return json.loads(p.stdout.decode('utf-8'))
            except (OSError, ValueError, subprocess.SubprocessError) as e:
                return f'skipped: {type(e).__name__}'


def apply_splice(before, body):
    """Positions count UTF-16 units, as JavaScript strings do."""
    try:
        p = json.loads(body)
        start, remove, insert = p['start'], p['remove'], p['insert']
        if type(start) is not int or type(remove) is not int or not isinstance(insert, str) or start < 0 or remove < 0:
            raise ValueError('bad field')
        raw = before.encode('utf-16-le', 'surrogatepass')
        if (start + remove) * 2 > len(raw):
            raise ValueError('out of range')
        raw = raw[:start * 2] + insert.encode('utf-16-le', 'surrogatepass') + raw[(start + remove) * 2:]
        return raw.decode('utf-16-le', 'surrogatepass')
    except (ValueError, KeyError, TypeError, RecursionError) as e:
        raise SaveError(400, f'Invalid splice: {e}')


def utc_now():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


class Handler(SimpleHTTPRequestHandler):
    timeout = 30  # seconds before an idle connection is dropped
    server_version = 'CinderRoadmap'
    # Windows takes these from the registry, where .js is often wrong.
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript; charset=utf-8',
                      '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
                      '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8',
                      '.md': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml'}

    def __init__(self, *args, store, **kwargs):
        self.store = store
        super().__init__(*args, **kwargs)

    def log_message(self, fmt, *args):
        pass  # saves are reported in do_POST, page loads are noise

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store' if self.path.startswith('/api/') else 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def reply(self, status, payload, headers=()):
        body = payload if isinstance(payload, bytes) else json.dumps(payload).encode('ascii')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        for name, value in headers:
            self.send_header(name, str(value))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def allowed(self):
        """Any website can send a request to 127.0.0.1, so only this server's own pages may use it."""
        port = self.server.server_address[1]
        hosts = {f'{HOST}:{port}', f'localhost:{port}'} | ({HOST, 'localhost'} if port == 80 else set())
        host, origin = self.headers.get('Host', '').lower(), self.headers.get('Origin')
        if host not in hosts:
            return False
        if self.command in ('GET', 'HEAD'):
            return True
        return (origin is None or origin.lower() in {'http://' + h for h in hosts}) \
            and self.headers.get('Sec-Fetch-Site', 'same-origin') in ('same-origin', 'none')

    def do_GET(self):
        self.serve()

    def do_HEAD(self):
        self.serve()

    def serve(self):
        if not self.allowed():
            return self.reply(403, {'ok': False, 'error': 'Only pages from this server may use it.'})
        path = unquote(urlsplit(self.path).path)
        if path == '/api/roadmap/status':
            return self.reply(200, self.store.status())
        if path == '/api/roadmap/project.json':
            try:
                body, info = self.store.read()
            except FileNotFoundError:
                return self.reply(404, {'ok': False, 'error': REL_PATH + ' does not exist.'})
            return self.reply(200, body, [('X-Roadmap-Version', info['version']), ('X-Roadmap-Mtime', info['mtime'])])
        if path.startswith('/api/'):
            return self.reply(404, {'ok': False, 'error': 'Unknown API path.'})
        if path == '/favicon.ico' and not (self.store.root / 'favicon.ico').is_file():
            self.send_response(204)  # browsers ask for one on their own, and a 404 is logged as an error
            return self.end_headers()
        # Keep .git, .env and the backup private, and stay inside --dir even through links.
        if any(part.startswith('.') for part in path.replace('\\', '/').split('/') if part):
            return self.send_error(404)
        target = Path(self.translate_path(self.path)).resolve()
        if target != self.store.root and self.store.root not in target.parents:
            return self.send_error(404)
        if self.command == 'HEAD':
            super().do_HEAD()
        else:
            super().do_GET()

    def read_body(self):
        try:
            length = int(self.headers.get('Content-Length', ''))
        except ValueError:
            raise SaveError(411, 'Content-Length is required.')
        if length < 0:
            raise SaveError(400, 'Invalid Content-Length.')
        if length > MAX_BYTES:
            # Read a little past the limit, or the browser reports a dropped connection instead of this answer.
            left = min(length, 2 * MAX_BYTES)
            while left > 0:
                chunk = self.rfile.read(min(left, 1 << 16))
                if not chunk:
                    break
                left -= len(chunk)
            raise SaveError(413, 'The project is larger than 20 MB.')
        body = self.rfile.read(length)
        if len(body) != length:
            raise SaveError(400, 'The upload was cut short.')
        try:
            return body.decode('utf-8-sig')
        except UnicodeDecodeError:
            raise SaveError(400, 'The project must be UTF-8 text.')

    def do_POST(self):
        try:
            if not self.allowed():
                raise SaveError(403, 'Only pages from this server may save.')
            url = urlsplit(self.path)
            if url.path != '/api/roadmap/save':
                raise SaveError(404, 'Unknown API path.')
            kind = self.headers.get('Content-Type', 'text/plain').split(';')[0].strip().lower()
            if kind not in ('application/json', 'text/plain'):
                raise SaveError(415, 'Send application/json or text/plain.')
            text = self.read_body()
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            seq, of = (int(q[k]) if q.get(k, '').isascii() and q.get(k, '').isdigit() else None for k in ('seq', 'of'))
            result, write = self.store.save(text, q.get('base'), q.get('session'), seq, q.get('splice') == '1', of)
            if write is not None:
                result['refreshed'] = self.store.refresh(write)
                print(f"{time.strftime('%H:%M:%S')}  saved {REL_PATH} ({result['bytes']:,} bytes)", flush=True)
            self.reply(200, result)
        except SaveError as e:
            self.reply(e.status, {'ok': False, 'error': str(e), **e.extra})
        except ConnectionError:
            pass  # the page closed before the answer; the save itself is complete
        except OSError as e:
            print(f'SAVE FAILED: {e}', file=sys.stderr, flush=True)
            self.reply(500, {'ok': False, 'error': f'Could not write {REL_PATH}: {e.strerror or type(e).__name__}'})


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64  # the default of 5 makes Windows refuse a burst of requests
    # On Windows this option would let two servers share one port without an error.
    allow_reuse_address = os.name != 'nt'

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):
            super().handle_error(request, client_address)


def main():
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding='utf-8', errors='replace')
    ap = argparse.ArgumentParser(description='Serve CINDER locally and auto-save the roadmap to disk.')
    ap.add_argument('--port', type=int, default=4173, help='default 4173, 0 picks a free port')
    ap.add_argument('--dir', default=str(Path(__file__).resolve().parent.parent), help='project root, default this repository')
    args = ap.parse_args()
    store = Store(args.dir)
    if not store.path.parent.is_dir():
        sys.exit(f'No roadmap folder in {store.root}. Pass the project root with --dir.')
    try:
        server = Server((HOST, args.port), partial(Handler, store=store, directory=str(store.root)))
    except (OSError, OverflowError) as e:
        sys.exit(f'Cannot use port {args.port}: {e}. Is the server already running? Try --port {args.port + 1}.')
    url = f'http://{HOST}:{server.server_address[1]}/'
    print(f'Serving {store.root}\n  Project map     {url}\n  Roadmap Editor  {url}{EDITOR_URL}\n'
          f'Edits save to {REL_PATH}. Press Ctrl+C to stop.', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
