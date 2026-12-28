#!/usr/bin/env python3
"""Maltid Maker server. Standard library only, Python 3.7 or newer.

Listens on 127.0.0.1 only. Tailscale Serve puts it on your private network with HTTPS.
"""
import html, http.client, ipaddress, json, os, re, socket, sqlite3, ssl, threading, time
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urljoin, urlsplit

PORT = int(os.environ.get("MM_PORT", "8080"))
DATA = Path(os.environ.get("MM_DATA", str(Path.home() / "maltid-data")))
PUBLIC = Path(__file__).resolve().parent / "public"
KEEP_BACKUPS = 30
DOC_ID = re.compile(r"^(?:[riu]-[a-z0-9-]{1,100}|taste|extras)$")
FILES = {"/": ("index.html", "text/html; charset=utf-8"), "/sw.js": ("sw.js", "text/javascript"),
         "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json"),
         "/icon.png": ("icon.png", "image/png")}
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src https://fonts.gstatic.com; connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; "
       "img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
lock = threading.Lock()


# ---------- storage ----------
def connect():
    DATA.mkdir(parents=True, exist_ok=True)
    os.chmod(str(DATA), 0o700)
    c = sqlite3.connect(str(DATA / "maltid.db"), check_same_thread=False)
    c.execute("CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, body TEXT NOT NULL)")
    c.commit()
    return c


def backup(c):
    """Keep one copy per day, named by date, and drop the oldest."""
    folder = DATA / "backups"
    folder.mkdir(exist_ok=True)
    target = folder / ("maltid-%s.db" % date.today().isoformat())
    if target.exists():
        return
    part = target.with_suffix(".part")
    if part.exists():
        part.unlink()
    out = sqlite3.connect(str(part))
    with lock:
        c.backup(out)
    out.close()
    part.replace(target)
    for old in sorted(folder.glob("maltid-*.db"))[:-KEEP_BACKUPS]:
        old.unlink()


def backup_loop(c):
    while True:
        try:
            backup(c)
        except Exception as e:
            print("Backup failed:", e, flush=True)
        time.sleep(3600)


# ---------- recipes from links ----------
class Refused(Exception):
    pass


def public_ip(host, port):
    try:
        found = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except (OSError, UnicodeError):
        raise Refused("That site couldn’t be found.")
    ips = [i[4][0] for i in found]
    # Never let a link reach the Pi itself or anything else on the home network.
    if not ips or any(not ipaddress.ip_address(ip.split("%")[0]).is_global for ip in ips):
        raise Refused("That link isn’t a public website.")
    return ips[0]


def fetch(url, hops=5):
    for _ in range(hops):
        u = urlsplit(url)
        if u.scheme not in ("http", "https") or not u.hostname or u.username:
            raise Refused("That isn’t a web link.")
        port = u.port or (443 if u.scheme == "https" else 80)
        # Connect to the address that was checked, so it can't change in between.
        s = socket.create_connection((public_ip(u.hostname, port), port), timeout=12)
        if u.scheme == "https":
            s = ssl.create_default_context().wrap_socket(s, server_hostname=u.hostname)
        c = http.client.HTTPConnection(u.hostname, port, timeout=12)
        c.sock = s
        try:
            c.request("GET", (u.path or "/") + ("?" + u.query if u.query else ""),
                      headers={"User-Agent": "Mozilla/5.0 (compatible; RecipeReader/1.0)", "Accept": "text/html", "Accept-Encoding": "identity"})
            r = c.getresponse()
            if r.status in (301, 302, 303, 307, 308) and r.getheader("Location"):
                url = urljoin(url, r.getheader("Location"))
                continue
            if r.status != 200:
                raise Refused("That site refused to share the page.")
            body, end = b"", time.time() + 20
            while len(body) < 4000000 and time.time() < end:
                chunk = r.read(65536)
                if not chunk:
                    break
                body += chunk
            m = re.search(r"charset=([\w-]+)", r.getheader("Content-Type") or "")
            try:
                return body.decode(m.group(1) if m else "utf-8", "replace")
            except LookupError:
                return body.decode("utf-8", "replace")
        finally:
            c.close()
    raise Refused("That link redirects too many times.")


def clean(v):
    s = html.unescape(html.unescape(str(v or "")))
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s)).strip()


def as_list(v):
    return v if isinstance(v, list) else [] if v is None else [v]


def steps(v):
    if isinstance(v, str):
        parts = re.split(r"</(?:p|li)>|<br\s*/?>|\n+", html.unescape(v))
        return [x for x in map(clean, parts) if x]
    if isinstance(v, dict):
        return steps(v["itemListElement"]) if v.get("itemListElement") else [x for x in [clean(v.get("text") or v.get("name"))] if x]
    return [x for i in as_list(v) for x in steps(i)]


def minutes(v):
    m = re.match(r"^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?.*)?$", str(v or ""))
    return sum(int(n or 0) * k for n, k in zip(m.groups(), (1440, 60, 1))) if m else 0


def find_recipe(v):
    if isinstance(v, list):
        for i in v:
            r = find_recipe(i)
            if r:
                return r
    elif isinstance(v, dict):
        if "Recipe" in as_list(v.get("@type")):
            return v
        return find_recipe(v.get("@graph")) or find_recipe(v.get("mainEntity"))
    return None


def read_recipe(page, url):
    """Read the schema.org recipe data that most recipe sites include."""
    for block in re.findall(r"(?is)<script[^>]*application/ld\+json[^>]*>(.*?)</script>", page):
        try:
            r = find_recipe(json.loads(block.strip(), strict=False))
        except ValueError:
            continue
        if r:
            serves = re.search(r"\d+", " ".join(map(str, as_list(r.get("recipeYield")))))
            return {"en": clean(r.get("name")), "cuisine": clean((as_list(r.get("recipeCuisine")) or [""])[0]),
                    "serves": int(serves.group()) if serves else None,
                    "mins": minutes(r.get("totalTime")) or minutes(r.get("prepTime")) + minutes(r.get("cookTime")) or None,
                    "url": url, "ing": [x for x in map(clean, as_list(r.get("recipeIngredient"))) if x],
                    "st": steps(r.get("recipeInstructions"))}
    raise Refused("I couldn’t find a recipe on that page.")


# ---------- web server ----------
class Handler(BaseHTTPRequestHandler):
    server_version, sys_version = "MaltidMaker", ""
    timeout = 60

    def reply(self, code, body, kind="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        for k, v in (("Content-Type", kind), ("Content-Length", str(len(body))), ("Cache-Control", "no-cache" if kind != "application/json" else "no-store"),
                     ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "no-referrer"), ("Content-Security-Policy", CSP)):
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/state":
            with lock:
                rows = self.server.db.execute("SELECT id, body FROM docs").fetchall()
            return self.reply(200, {"docs": {i: json.loads(b) for i, b in rows}})
        if path in FILES:
            name, kind = FILES[path]
            try:
                return self.reply(200, (PUBLIC / name).read_bytes(), kind)
            except FileNotFoundError:
                pass
        self.reply(404, {"error": "Not found"})

    do_HEAD = do_GET

    def body(self):
        # Requiring JSON and a matching origin stops other websites from writing here.
        origin = self.headers.get("Origin")
        if self.headers.get("Content-Type", "").split(";")[0] != "application/json" or (origin and urlsplit(origin).netloc != self.headers.get("Host")):
            self.reply(403, {"error": "Not allowed"})
            return None
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if not 0 < size <= 200000:
                raise ValueError
            v = json.loads(self.rfile.read(size).decode("utf-8"))
            if not isinstance(v, dict):
                raise ValueError
            return v
        except ValueError:
            self.reply(400, {"error": "Bad request"})
            return None

    def do_PUT(self):
        v = self.body()
        if v is None:
            return
        m = re.match(r"^/api/docs/([a-z0-9-]+)$", self.path)
        if not m or not DOC_ID.match(m.group(1)):
            return self.reply(400, {"error": "Bad name"})
        with lock:
            with self.server.db:
                self.server.db.execute("INSERT OR REPLACE INTO docs VALUES (?, ?)", (m.group(1), json.dumps(v, ensure_ascii=False)))
        self.reply(200, {"ok": True})

    def do_POST(self):
        v = self.body()
        if v is None:
            return
        if self.path != "/api/import":
            return self.reply(404, {"error": "Not found"})
        try:
            url = str(v.get("url", "")).strip()
            self.reply(200, read_recipe(fetch(url), url))
        except Refused as e:
            self.reply(422, {"error": str(e)})
        except (OSError, ValueError, http.client.HTTPException):
            self.reply(422, {"error": "That site didn’t answer properly."})

    def log_message(self, fmt, *args):
        pass


def main():
    db = connect()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    server.daemon_threads = True
    server.db = db
    threading.Thread(target=backup_loop, args=(db,), daemon=True).start()
    print("Maltid Maker is running on http://127.0.0.1:%d, data in %s" % (PORT, DATA), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
