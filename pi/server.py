#!/usr/bin/env python3
"""Maltid Maker server. Standard library only, Python 3.7 or newer.

Listens on 127.0.0.1 only. Tailscale Serve puts it on your private network with HTTPS.
"""
import html, http.client, ipaddress, json, os, re, socket, sqlite3, ssl, threading, time, unicodedata, zlib
from concurrent import futures
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit
from xml.parsers import expat

PORT = int(os.environ.get("MM_PORT", "8080"))
DATA = Path(os.environ.get("MM_DATA", str(Path.home() / "maltid-data")))
PUBLIC = Path(__file__).resolve().parent / "public"
KEEP_BACKUPS = 30
DOC_ID = re.compile(r"^(?:[riu]-[a-z0-9-]{1,100}|taste|extras|sites)$")
FILES = {"/": ("index.html", "text/html; charset=utf-8"), "/sw.js": ("sw.js", "text/javascript"),
         "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json"),
         "/icon.png": ("icon.png", "image/png")}
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src https://fonts.gstatic.com; connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; "
       "img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
lock = threading.Lock()
AGENT, TOKEN = "Mozilla/5.0 (compatible; RecipeReader/1.0)", "recipereader"
# Search limits, chosen for a Pi with 512 MB. A stored address takes about 300 bytes, so 60,000 is under 20 MB.
DAY, RESULTS, FILES_PER_SITE, MAP_LIMIT, SITE_LIMIT, TOTAL_LIMIT, FILE_LIMIT = 86400, 12, 5, 50000, 10000, 60000, 8000000
SEARCH_SECONDS, SITE_SECONDS = 18, 45
cache_lock, site_cache, robots_cache, running = threading.Lock(), {}, {}, {}
pool = futures.ThreadPoolExecutor(4)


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


class Missing(Refused):
    """The site name doesn't exist."""


class Slow(Refused):
    def __init__(self):
        super().__init__("That site took too long to answer.")


class Closed(Refused):
    """The site said no: by status with no message, or by robots.txt with one."""
    def __str__(self):
        return super().__str__() or "That site refused to share the page."


def outside(ip):
    """True for a public address. Some IPv6 addresses wrap an IPv4 one, which has to be public too."""
    if ip.version == 6:
        inner = ip.ipv4_mapped or ip.sixtofour or (ipaddress.IPv4Address(int(ip) & 0xffffffff) if ip in ipaddress.ip_network("64:ff9b::/96") else None)
        if inner:
            return inner.is_global
    return ip.is_global


def public_ip(host, port):
    try:
        found = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except (OSError, UnicodeError):
        raise Missing("That site couldn’t be found.")
    ips = [i[4][0] for i in found]
    # Never let a link reach the Pi itself or anything else on the home network.
    if not ips or any(not outside(ipaddress.ip_address(ip.split("%")[0])) for ip in ips):
        raise Refused("That link isn’t a public website.")
    return ips[0]


def dial(u, port):
    # Connect to the address that was checked, so it can't change in between.
    return socket.create_connection((public_ip(u.hostname, port), port), timeout=12)


def hang_up(s):
    try:
        socket.socket.shutdown(s, socket.SHUT_RDWR)
    except OSError:
        pass


def visit(url, accept, end, check, take, hops=5):
    """Open an address and return take(final address, response). check(parts) runs before every hop, and may refuse it."""
    for _ in range(hops):
        url = quote(url, safe="%/:=&?~#+!$,;'@()*[]")
        u = urlsplit(url)
        if u.scheme not in ("http", "https") or not u.hostname or u.username:
            raise Refused("That isn’t a web link.")
        check(u)
        if time.monotonic() >= end:
            raise Slow()
        port = u.port or (443 if u.scheme == "https" else 80)
        c = http.client.HTTPConnection(u.hostname, port, timeout=12)
        r = timer = None
        try:
            s = c.sock = dial(u, port)
            if u.scheme == "https":
                s = c.sock = ssl.create_default_context().wrap_socket(s, server_hostname=u.hostname, do_handshake_on_connect=False)
            # A site that sends one byte at a time never hits the 12-second limit, so end the call at a fixed time too.
            timer = threading.Timer(max(0, end - time.monotonic()), hang_up, (s,))
            timer.daemon = True
            timer.start()
            if u.scheme == "https":
                s.do_handshake()
            c.request("GET", (u.path or "/") + ("?" + u.query if u.query else ""),
                      headers={"User-Agent": AGENT, "Accept": accept, "Accept-Encoding": "identity", "Connection": "close"})
            r = c.getresponse()
            if r.status in (301, 302, 303, 307, 308) and r.getheader("Location"):
                url = urljoin(url, r.getheader("Location"))
                continue
            return take(url, r)
        except (OSError, ValueError, http.client.HTTPException):
            if time.monotonic() >= end:
                raise Slow()
            raise
        finally:
            if timer:
                timer.cancel()
            if r:
                r.close()
            c.close()
    raise Refused("That link redirects too many times.")


def chunks(r, limit, end):
    while limit > 0:
        b = r.read(min(65536, limit))
        if b:
            limit -= len(b)
            yield b
        if time.monotonic() >= end:
            raise Slow()
        if not b:
            return


def fetch(url):
    end = time.monotonic() + 30

    def take(_, r):
        if r.status != 200:
            raise Refused("That site refused to share the page.")
        body = b""
        try:
            for b in chunks(r, 4000000, end):
                body += b
        except (Slow, OSError, http.client.HTTPException):
            # The recipe is often near the top, so a page cut off by the time limit is still worth reading.
            if not body or time.monotonic() < end:
                raise
        m = re.search(r"charset=([\w-]+)", r.getheader("Content-Type") or "")
        try:
            return body.decode(m.group(1) if m else "utf-8", "replace")
        except LookupError:
            return body.decode("utf-8", "replace")

    return visit(url, "text/html", end, lambda u: ask_robots(u, end), take)


# ---------- robots.txt ----------
class Rules:
    """The parts of a robots.txt file that apply to this app. The longest matching rule wins (RFC 9309)."""
    def __init__(self, text, url):
        self.url, self.sitemaps = url, []
        groups, names, open_group = {}, [], False
        for line in text.splitlines():
            key, _, value = line.split("#")[0].partition(":")
            key, value = key.strip().lower(), value.strip()
            if key == "user-agent":
                if not open_group:
                    names = []
                names.append(value.split("/")[0].strip().lower())
                groups.setdefault(names[-1], [])
                open_group = True
            elif key in ("allow", "disallow"):
                open_group = False
                if value:
                    for n in set(names):
                        groups[n].append((len(value), key == "allow", value))
            elif key == "sitemap" and value and len(self.sitemaps) < 20:
                self.sitemaps.append(value)
        self.rules = sorted(groups.get(TOKEN, groups.get("*", [])), reverse=True)

    def allows(self, path):
        path = unquote(path)
        return next((ok for _, ok, pattern in self.rules if covers(pattern, path)), True)


def covers(pattern, path):
    """Match robots.txt wildcards without a regular expression, which a hostile pattern could make very slow."""
    whole = pattern.endswith("$")
    first, *rest = [unquote(x) for x in (pattern[:-1] if whole else pattern).split("*")]
    if not path.startswith(first):
        return False
    at = len(first)
    if not rest:
        return not whole or len(path) == at
    for part in rest[:-1]:
        i = path.find(part, at)
        if i < 0:
            return False
        at = i + len(part)
    return path.endswith(rest[-1]) and len(path) - len(rest[-1]) >= at if whole else path.find(rest[-1], at) >= 0


def origin_of(u):
    return "%s://%s" % (u.scheme, u.netloc.lower())


def robots(origin, end):
    with cache_lock:
        hit = robots_cache.get(origin)
        if hit and hit[0] > time.monotonic():
            return hit[1]

    def take(url, r):
        if r.status in (401, 402, 403):
            raise Closed()
        if r.status == 429 or r.status >= 500:
            raise Refused("That site is busy or having trouble just now.")
        return Rules(b"".join(chunks(r, 500000, end)).decode("utf-8-sig", "replace") if r.status == 200 else "", url)

    rules = visit(origin + "/robots.txt", "text/plain", end, lambda u: None, take)
    with cache_lock:
        final = urlsplit(rules.url)
        for key in {origin, origin_of(final) if final.path == "/robots.txt" else origin}:
            robots_cache.pop(key, None)
            robots_cache[key] = (time.monotonic() + DAY, rules)
        while len(robots_cache) > 100:
            del robots_cache[next(iter(robots_cache))]
    return rules


def ask_robots(u, end):
    if not robots(origin_of(u), end).allows((u.path or "/") + ("?" + u.query if u.query else "")):
        raise Closed("That site asks apps not to read this page.")


# ---------- finding recipes ----------
HOST = re.compile(r"^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])$")
SMALL_WORDS = set("a an and the of with in for to on or my how make recipe recipes".split())
# Sitemaps and folders that list other pages, or hold something other than recipes.
NOT_POSTS = re.compile(r"(?:^|[^a-z])(?:categor(?:y|ies)|tags?|authors?|users?|products?|images?|videos?|news|(?:web-)?stor(?:y|ies)|taxonom(?:y|ies)|archives?|format)(?![a-z])")
FOLDERS = set("category categories tag tags author authors page search shop product products collection collections roundup roundups "
              "web-stories privacy-policy about about-us contact contact-us feed amp cart account wp-content gallery video videos".split())
RECIPE_FOLDER = re.compile(r"/(?:recipes?|recept[a-z]*|recettes?|rezepte?|ricett[ae]|recetas?|chef)/", re.I)
LISTS = set("recipes recipe recipe-index blog home index news press faq terms disclosure disclaimer newsletter subscribe cookbook cookbooks".split())
ROUNDUP = re.compile(r"(?:^| )(?:recipes|ideas|roundup|giveaway|meal plan)(?: |$)|^(?:the )?(?:top )?\d+ (?:\w+ )?(?:best|easy|favou?rite|great|delicious|quick|healthy|simple|ways)(?: |$)")
LETTERS = str.maketrans({"ø": "o", "ł": "l", "đ": "d", "ß": "ss", "æ": "ae", "œ": "oe", "ı": "i"})


def words(text):
    plain = unicodedata.normalize("NFKD", text.lower().replace("’", "").replace("'", "").translate(LETTERS))
    return re.findall(r"[^\W_]+", "".join(c for c in plain if not unicodedata.combining(c)))


def stem(w):
    """Give singular and plural the same form: berry and berries, tomato and tomatoes, noodle and noodles."""
    if len(w) > 3 and w.endswith("s") and not w.endswith(("ss", "us", "is")):
        w = w[:-1]
    if len(w) > 2 and w.endswith("e"):
        w = w[:-1]
    return w[:-1] + "i" if len(w) > 2 and w.endswith("y") else w


def on_site(host, site):
    host = (host or "").lower()
    return host == site or host.endswith("." + site) or site == "www." + host


def slug_of(path):
    """The part of an address that names the recipe, without its extension or number."""
    for part in reversed([p for p in path.split("/") if p]):
        part = re.sub(r"\.(?:html?|php|aspx?)$", "", unquote(part))
        part = re.sub(r"^\d{3,}[-_](?!k?cal)|[-_](?:\d|\d{4,})$", "", part)
        if re.search(r"[^\W\d_]{3}", part):
            return part
    return ""


def title_of(url):
    t = " ".join(re.sub(r"[-_+\s\x00-\x1f]+", " ", slug_of(urlsplit(url).path)).split())
    t = re.sub(r"(?i) recipe$", "", t)[:120]
    return t[:1].upper() + t[1:]


def as_entry(url, site, rules):
    """Return (address, words to match), or None if this is not a page worth offering."""
    if len(url) > 500 or re.search(r"[\s\x00-\x1f\\<>\"]", url):
        return None
    try:
        u = urlsplit(url)
        if u.scheme != "https" or u.username is not None or u.port not in (None, 443) or not on_site(u.hostname, site):
            return None
    except ValueError:
        return None
    parts = [p.lower() for p in u.path.split("/") if p]
    slug = slug_of(u.path)
    if not slug or FOLDERS.intersection(parts) or parts[-1] in LISTS or not rules.allows(u.path + ("?" + u.query if u.query else "")):
        return None
    found = words(slug)
    if ROUNDUP.search(" ".join(found)):
        return None
    return url, " %s " % " ".join(map(stem, found))


def unzip(parts, limit):
    """Unpack gzip a little at a time and stop at the limit, so a small file can't fill the memory."""
    z = None
    for i, b in enumerate(parts):
        if i == 0 and b[:2] == b"\x1f\x8b":
            z = zlib.decompressobj(31)
        if not z:
            yield b
            continue
        while b and not z.eof:
            out = z.decompress(b, 65536)
            b = z.unconsumed_tail
            limit -= len(out)
            yield out
            if limit <= 0:
                return
    if z:
        yield z.flush()


def read_sitemap(parts):
    """Return (is an index, addresses). Reads as it arrives and refuses anything a plain sitemap doesn't need."""
    path, found, text, state = [], [], [], {"seen": 0, "event": 0, "index": False}

    def start(name, _):
        state["event"] = state["seen"]
        name = name.split(":")[-1] if not name.startswith(("image:", "video:", "news:")) else name
        if not path:
            if name not in ("urlset", "sitemapindex"):
                raise Refused("not a sitemap")
            state["index"] = name == "sitemapindex"
        path.append(name)
        if len(path) > 12:
            raise Refused("not a sitemap")
        del text[:]

    def end(_):
        state["event"] = state["seen"]
        if path[1:] in (["url", "loc"], ["sitemap", "loc"]) and len(found) < MAP_LIMIT:
            found.append("".join(text).strip())
        path.pop()

    def data(s):
        state["event"] = state["seen"]
        if path[-1:] == ["loc"] and len(text) < 50:
            text.append(s[:2000])

    def other(_):
        state["event"] = state["seen"]

    def doctype(*_):
        raise Refused("not a sitemap")

    p = expat.ParserCreate()
    p.StartElementHandler, p.EndElementHandler, p.CharacterDataHandler = start, end, data
    # Document types are how XML files expand without limit or ask for local files.
    p.DefaultHandler, p.StartDoctypeDeclHandler = other, doctype
    begun = False
    try:
        for b in parts:
            if not begun:
                b = b.lstrip()  # some sites send blank lines first, which is not valid XML
                begun = bool(b)
            if b:
                state["seen"] += len(b)
                p.Parse(b, False)
            if state["seen"] - state["event"] > 500000:
                raise Refused("not a sitemap")
            if len(found) >= MAP_LIMIT:
                break
    except (expat.ExpatError, zlib.error):
        if not found:
            raise Refused("not a sitemap")
    return state["index"], found


def pick_sitemaps(urls, site):
    """Keep the sitemaps on this site, most likely to hold recipes first."""
    ranked = {}
    for url in urls:
        try:
            u = urlsplit(url)
        except ValueError:
            continue
        path = u.path.lower()
        if on_site(u.hostname, site) and not NOT_POSTS.search(path):
            ranked[url] = 0 if "recipe" in path else 1 if "post" in path else 3 if re.search(r"(?:^|[^a-z])pages?(?![a-z])", path) else 2
    best = min(ranked.values(), default=0)
    return sorted((u for u in ranked if ranked[u] <= max(best, 1)), key=ranked.get)


def first_rules(site, end):
    """Read robots.txt, trying the other of example.com and www.example.com only if the first can't be reached."""
    other = site[4:] if site.startswith("www.") else "www." + site
    try:
        return robots("https://" + site, end)
    except (Missing, OSError) as e:
        try:
            return robots("https://" + other, end)
        except (Missing, OSError):
            raise e


def read_site(site):
    """Return (entries, seconds to keep them)."""
    end = time.monotonic() + SITE_SECONDS
    rules = first_rules(site, end)
    base = urlsplit(rules.url)
    if not on_site(base.hostname, site):
        raise Refused("This site has moved to %s." % base.hostname)

    def check(u):
        if not on_site(u.hostname, site):
            raise Missing("That list is on another site.")
        ask_robots(u, end)

    def take(_, r):
        if r.status in (401, 402, 403):
            raise Closed()
        if r.status == 429 or r.status >= 500:
            raise Refused("This site is busy or having trouble just now.")
        if r.status != 200:
            return False, []
        try:
            return read_sitemap(unzip(chunks(r, FILE_LIMIT, end), FILE_LIMIT))
        except Refused as e:
            if type(e) is not Refused:
                raise
            return False, []

    entries, files, seen, blocked, listed = {}, 0, set(), None, False
    for group in (pick_sitemaps([urljoin(rules.url, m) for m in rules.sitemaps], site),
                  [origin_of(base) + "/sitemap_index.xml"], [origin_of(base) + "/sitemap.xml"]):
        queue = list(group)
        while queue and files < FILES_PER_SITE and len(entries) < SITE_LIMIT:
            url = queue.pop(0)
            if url in seen:
                continue
            seen.add(url)
            files += 1
            try:
                index, found = visit(url, "application/xml, text/xml", end, check, take)
            except (Refused, OSError, http.client.HTTPException) as e:
                # Use what was already read, but look again soon.
                if entries:
                    return list(entries.values()), 600
                if isinstance(e, Missing):
                    continue
                if isinstance(e, Closed) and e.args:
                    blocked = e
                    continue
                # Anything else is an answer, so don't try another way in.
                raise
            if index:
                queue = pick_sitemaps(found, site) + queue
            else:
                listed = listed or bool(found)
                # Shops and magazines mix recipes with other pages. If there is a well-filled recipe folder, use only that.
                recipes = [f for f in found if RECIPE_FOLDER.search(f)]
                found = recipes if len(recipes) >= 100 else found
                for f in found:
                    if time.monotonic() >= end:
                        break
                    e = as_entry(f, site, rules)
                    if e and len(entries) < SITE_LIMIT:
                        entries[e[0]] = e
        if entries or listed:
            break
    if entries:
        return list(entries.values()), DAY
    raise blocked or Refused("I couldn’t find any recipes in this site’s list of pages." if listed else "This site doesn’t offer a list of its pages that I can read.")


def load_site(site):
    """Return (entries, why not). Runs in the pool, and carries on after a slow search so the next one is quick."""
    entries, why, keep = [], "", 600
    try:
        entries, keep = read_site(site)
    except Slow:
        why, keep = "This site was too slow to answer. Try again in a minute.", 0
    except Closed as e:
        why = "This site asks apps not to read its list of pages." if e.args else "This site doesn’t allow apps to read it."
    except Refused as e:
        why = str(e)
    except Exception:
        why, keep = "This site didn’t answer properly.", 0
    with cache_lock:
        if keep:
            site_cache.pop(site, None)
            site_cache[site] = (time.monotonic() + keep, entries, why)
            while len(site_cache) > 200 or sum(len(v[1]) for v in site_cache.values()) > TOTAL_LIMIT:
                del site_cache[next(iter(site_cache))]
        running.pop(site, None)
    return entries, why


def lookup(site):
    with cache_lock:
        hit = site_cache.get(site)
        if hit and hit[0] > time.monotonic():
            site_cache[site] = site_cache.pop(site)  # the last used stays longest
            done = futures.Future()
            done.set_result(hit[1:])
            return done
        if site not in running:
            if len(running) >= 40:
                done = futures.Future()
                done.set_result(([], "Too many searches at once. Try again in a minute."))
                return done
            running[site] = pool.submit(load_site, site)
        return running[site]


def check_search(v):
    query, sites = v.get("query"), v.get("sites")
    query = " ".join(query.split()) if isinstance(query, str) else ""
    if not 1 <= len(query) <= 120 or not words(query):
        raise Refused("Type what you’d like to cook, in 120 characters or fewer.")
    if not isinstance(sites, list) or not 1 <= len(sites) <= 20:
        raise Refused("Choose between 1 and 20 websites to search.")
    names = {}
    for s in sites:
        try:
            host = s.strip().lower().encode("idna").decode() if isinstance(s, str) else ""
        except UnicodeError:
            host = ""
        if not HOST.match(host):
            raise Refused("“%s” isn’t a website name. Use a form like example.com." % str(s)[:60])
        if not any(on_site(h, host) and on_site(host, h) or h == "www." + host for h in names):
            names[host] = s
    return query, names


def search(query, names):
    stop = time.monotonic() + SEARCH_SECONDS
    every = words(query)
    wanted = set(map(stem, [w for w in every if w not in SMALL_WORDS] or every))
    # Also match a word that an address splits in two: "mapo" finds "ma-po-tofu".
    forms = [[" %s " % w] + [" %s %s " % (w[:i], w[i:]) for i in range(2, len(w) - 1)] for w in wanted]
    jobs = [(site, lookup(site)) for site in names]
    ranked, missed = [], []
    for order, (site, job) in enumerate(jobs):
        try:
            entries, why = job.result(max(0, stop - time.monotonic()))
        except futures.TimeoutError:
            entries, why = [], "This site was too slow to answer. Try again in a minute."
        if why:
            missed.append({"site": names[site], "why": why})
        hits = []
        for url, text in entries:
            n = sum(any(f in text for f in form) for form in forms)
            if n and n * 2 >= len(wanted):
                hits.append((-n, text.count(" "), url))
        # Among equal matches, prefer shorter names and take turns between sites so that one can't fill the list.
        turn = {}
        for n, extra, url in sorted(hits)[:RESULTS]:
            turn[n] = turn.get(n, 0) + 1
            ranked.append((n, turn[n], extra, order, url, names[site]))
    results, seen = [], set()
    for *_, url, site in sorted(ranked, key=lambda x: x[:5]):
        if url not in seen and len(results) < RESULTS:
            seen.add(url)
            results.append({"en": title_of(url), "url": url, "site": site, "about": ""})
    return {"results": results, "missed": missed}


def clean(v):
    s = html.unescape(html.unescape(str(v or "")))
    return re.sub(r"\s+", " ", re.sub(r"<[^<>]+>", " ", s)).strip()


def tidy(v):
    """Some sites wrap notes twice: "oil ((divided))"."""
    return re.sub(r",?\s*\(\(([^()]*)\)\)", r" (\1)", clean(v)).replace(", (", " (")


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


def json_blocks(page):
    """Yield the text of each JSON-LD script. One pass, because a single pattern for this can take minutes on a hostile page."""
    opening, closing, at = re.compile(r"(?i)<script"), re.compile(r"(?i)</script"), 0
    while True:
        m = opening.search(page, at)
        start = page.find(">", m.end()) if m else -1
        stop = closing.search(page, start) if start >= 0 else None
        if not stop:
            return
        if "application/ld+json" in page[m.end():start].lower():
            yield page[start + 1:stop.start()]
        at = stop.end()


def read_recipe(page, url):
    """Read the schema.org recipe data that most recipe sites include."""
    for block in json_blocks(page):
        try:
            r = find_recipe(json.loads(block.strip(), strict=False))
        except (ValueError, RecursionError):
            continue
        if r:
            serves = re.search(r"\d+", " ".join(map(str, as_list(r.get("recipeYield")))))
            return {"en": clean(r.get("name")), "cuisine": clean((as_list(r.get("recipeCuisine")) or [""])[0]),
                    "serves": int(serves.group()) if serves else None,
                    "prep": minutes(r.get("prepTime")) or None, "cook": minutes(r.get("cookTime")) or None,
                    "mins": minutes(r.get("totalTime")) or minutes(r.get("prepTime")) + minutes(r.get("cookTime")) or None,
                    "url": url, "ing": [x for x in map(tidy, as_list(r.get("recipeIngredient"))) if x],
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
        except (ValueError, RecursionError):
            self.reply(400, {"error": "Bad request"})
            return None

    def do_PUT(self, merge=False):
        v = self.body()
        if v is None:
            return
        m = re.match(r"^/api/docs/([a-z0-9-]+)$", self.path)
        if not m or not DOC_ID.match(m.group(1)):
            return self.reply(400, {"error": "Bad name"})
        with lock:
            with self.server.db:
                if merge:
                    row = self.server.db.execute("SELECT body FROM docs WHERE id = ?", (m.group(1),)).fetchone()
                    v = dict(json.loads(row[0]) if row else {}, **v)
                self.server.db.execute("INSERT OR REPLACE INTO docs VALUES (?, ?)", (m.group(1), json.dumps(v, ensure_ascii=False)))
        self.reply(200, {"ok": True})

    def do_PATCH(self):
        """Change only the fields sent, so two devices don't undo each other's edits."""
        self.do_PUT(merge=True)

    def do_POST(self):
        v = self.body()
        if v is None:
            return
        if self.path == "/api/search":
            try:
                found = search(*check_search(v))
            except Refused as e:
                return self.reply(422, {"error": str(e)})
            return self.reply(200, found)
        if self.path != "/api/import":
            return self.reply(404, {"error": "Not found"})
        try:
            url = str(v.get("url", "")).strip()
            self.reply(200, read_recipe(fetch(url), url))
        except Refused as e:
            self.reply(422, {"error": str(e)})
        except (OSError, ValueError, RecursionError, http.client.HTTPException):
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
