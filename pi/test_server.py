#!/usr/bin/env python3
"""Tests that need no internet. Run from anywhere: python3 pi/test_server.py

A small local web server plays every site. dial() is replaced so that all site names lead to it.
"""
import gzip, http.client, json, socket, sqlite3, sys, threading, time, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import server

PAGES, ASKED = {}, []


class Site(BaseHTTPRequestHandler):
    def do_GET(self):
        host = self.headers["Host"].split(":")[0]
        ASKED.append(host + self.path)
        status, body, extra = 404, b"", {}
        page = PAGES.get(host + self.path)
        if callable(page):
            return page(self)
        if isinstance(page, tuple):
            status, extra = page[0], {"Location": page[1]} if page[1] else {}
        elif page is not None:
            status, body = 200, page if isinstance(page, bytes) else page.encode()
        self.send_response(status)
        for k, v in extra.items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


def urlset(*urls):
    return '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">%s</urlset>' % "".join("<url><loc>%s</loc></url>" % u for u in urls)


def index(*urls):
    return "<sitemapindex>%s</sitemapindex>" % "".join("<sitemap><loc>%s</loc></sitemap>" % u for u in urls)


class Case(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.web = ThreadingHTTPServer(("127.0.0.1", 0), Site)
        cls.web.daemon_threads = True
        threading.Thread(target=cls.web.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.web.shutdown()
        cls.web.server_close()

    def setUp(self):
        PAGES.clear()
        del ASKED[:]
        server.site_cache.clear()
        server.robots_cache.clear()
        self.gone = set()

        def dial(u, port):
            if u.hostname in self.gone:
                raise server.Missing("That site couldn’t be found.")
            return socket.create_connection(self.web.server_address, timeout=12)

        def no_tls(context, s, **k):
            s.do_handshake = lambda: None
            return s

        class Plain(socket.socket):
            """A socket that accepts the do_handshake attribute."""

        def plain(u, port):
            s = dial(u, port)
            p = Plain(fileno=s.detach())
            p.settimeout(12)
            return p

        for p in (mock.patch.object(server, "dial", plain), mock.patch.object(server.ssl.SSLContext, "wrap_socket", no_tls)):
            p.start()
            self.addCleanup(p.stop)

    def find(self, query, *sites):
        return server.search(*server.check_search({"query": query, "sites": list(sites)}))

    def why(self, site="a.com"):
        r = self.find("soup", site)
        self.assertEqual(r["results"], [])
        return r["missed"][0]["why"]


class Robots(unittest.TestCase):
    def allows(self, text, path):
        return server.Rules(text, "https://a.com/robots.txt").allows(path)

    def test_rules(self):
        t = "User-agent: *\nDisallow: /wp-json/\nDisallow: /*?s=\nDisallow: /a/\nAllow: /a/b\nDisallow: /*.pdf$\nDisallow:\n"
        for path, ok in (("/", True), ("/wp-json/x", False), ("/?s=soup", False), ("/a/c", False), ("/a/bc", True), ("/x.pdf", False), ("/x.pdf?1", True), ("/%61/c", False)):
            self.assertEqual(self.allows(t, path), ok, path)

    def test_own_group_replaces_the_general_one(self):
        t = "User-agent: *\nDisallow: /\n\nUser-agent: other\nUser-agent: RecipeReader/2.0\nDisallow: /no\n"
        self.assertTrue(self.allows(t, "/yes"))
        self.assertFalse(self.allows(t, "/no"))
        self.assertTrue(self.allows("User-agent: other\nDisallow: /", "/x"))

    def test_hostile_pattern_is_quick(self):
        t = "User-agent: *\nDisallow: /" + "*a" * 5000 + "b$"
        begun = time.monotonic()
        self.assertTrue(self.allows(t, "/" + "a" * 5000))
        self.assertLess(time.monotonic() - begun, 1)


class Words(unittest.TestCase):
    def test_doubled_brackets(self):
        self.assertEqual([server.tidy(x) for x in ("½ cup oil ((divided))", "4 cloves garlic, (minced)", "1 egg (large)")],
                         ["½ cup oil (divided)", "4 cloves garlic (minced)", "1 egg (large)"])

    def test_plurals_and_accents(self):
        for a, b in (("berry", "berries"), ("tomato", "tomatoes"), ("noodle", "noodles"), ("cookie", "cookies"), ("pie", "pies"),
                     ("cheese", "cheeses"), ("radish", "radishes"), ("jalapeno", "Jalapeños"), ("kure", "Kuře")):
            self.assertEqual(*[[server.stem(w) for w in server.words(x)] for x in (a, b)])
        self.assertEqual(server.stem("asparagus"), "asparagus")

    def test_titles(self):
        for path, title in (("/ma-po-tofu/", "Ma po tofu"), ("/recipes/beef-stew-recipe-5180", "Beef stew"), ("/r/123456/beef-stew.html", "Beef stew"),
                            ("/beef-stew/123456", "Beef stew"), ("/chicken-65/", "Chicken 65"), ("/chef/247-tiramisu", "Tiramisu"), ("/300-calorie-soup", "300 calorie soup"), ("/ku%C5%99e-na-paprice", "Kuře na paprice")):
            self.assertEqual(server.title_of("https://a.com" + path), title)

    def test_pages_left_out(self):
        rules = server.Rules("User-agent: *\nDisallow: /secret", "")
        keep = lambda u, site="a.com": server.as_entry(u, site, rules) is not None
        for u in ("https://a.com/beef-soup/", "https://www.a.com/30-minute-beef-soup/", "https://a.com/recipes/beef-soup"):
            self.assertTrue(keep(u), u)
        self.assertTrue(keep("https://a.com/soup", "www.a.com"))
        for u in ("https://a.com/", "https://a.com/category/soup/", "https://a.com/tag/soup", "https://a.com/recipes/", "https://a.com/best-soup-recipes/",
                  "https://a.com/15-best-soups/", "https://a.com/secret-soup", "http://a.com/soup", "https://evil.com/soup", "https://nota.com/soup",
                  "https://a.com@evil.com/soup", "https://a.com:8443/soup", "https://a.com:x/soup", "javascript:alert(1)", "https://a.com/soup\"x", "https://a.com/" + "a" * 600):
            self.assertFalse(keep(u), u)


class Sitemaps(unittest.TestCase):
    def test_reads_only_page_addresses(self):
        x = '\n <urlset xmlns:image="i"><url><loc> https://a.com/x </loc><image:image><image:loc>https://a.com/p.jpg</image:loc></image:image></url></urlset>'
        self.assertEqual(server.read_sitemap([x.encode()]), (False, ["https://a.com/x"]))

    def test_split_anywhere(self):
        x = urlset("https://a.com/x?a=1&amp;b=2").encode()
        self.assertEqual(server.read_sitemap([x[i:i + 1] for i in range(len(x))])[1], ["https://a.com/x?a=1&b=2"])

    def test_hostile(self):
        bomb = '<!DOCTYPE x [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]><urlset><url><loc>&b;</loc></url></urlset>'
        local = '<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]><urlset><url><loc>&a;</loc></url></urlset>'
        for x in (bomb, local, "<!DOCTYPE html><html></html>", "<html></html>", "<urlset>" + "<a>" * 50, "not xml"):
            with self.assertRaises(server.Refused, msg=x[:40]):
                server.read_sitemap([x.encode()])

    def test_one_huge_piece_is_refused_early(self):
        read = []

        def parts():
            yield b'<urlset x="'
            for _ in range(1000):
                read.append(1)
                yield b"a" * 65536
        with self.assertRaises(server.Refused):
            server.read_sitemap(parts())
        self.assertLess(len(read), 20)

    def test_gzip_bomb_stops_at_the_limit(self):
        packed = gzip.compress(b"a" * 20000000)
        self.assertLessEqual(sum(map(len, server.unzip([packed], 1000000))), 1000000 + 65536)
        self.assertEqual(b"".join(server.unzip([gzip.compress(b"hello")], 100)), b"hello")
        self.assertEqual(b"".join(server.unzip([b"he", b"llo"], 100)), b"hello")

    def test_choice_of_sitemaps(self):
        u = ["https://a.com/%s-sitemap.xml" % n for n in ("page", "category", "post_tag", "post", "recipe", "author")] + ["https://evil.com/post.xml"]
        self.assertEqual(server.pick_sitemaps(u, "a.com"), ["https://a.com/recipe-sitemap.xml", "https://a.com/post-sitemap.xml"])
        self.assertEqual(server.pick_sitemaps(u[:2], "a.com"), u[:1])


class Search(Case):
    def test_words_split_by_the_address(self):
        PAGES.update({"b.com/robots.txt": "Sitemap: https://b.com/post-sitemap.xml",
                      "b.com/post-sitemap.xml": urlset("https://b.com/ma-po-tofu-real-deal/", "https://b.com/licorice-cake/")})
        self.assertEqual([x["en"] for x in self.find("mapo tofu", "b.com")["results"]], ["Ma po tofu real deal"])
        self.assertEqual(self.find("rice", "b.com")["results"], [])

    def test_index_ranking_and_cache(self):
        PAGES.update({"a.com/robots.txt": "Sitemap: https://a.com/index.xml", "a.com/index.xml": index("https://a.com/page-sitemap.xml", "https://a.com/post-sitemap.xml.gz"),
                      "a.com/post-sitemap.xml.gz": gzip.compress(urlset("https://a.com/chicken-noodle-soup/", "https://a.com/beef-stew/", "https://a.com/spicy-beef-noodles/",
                                                                        "https://a.com/beef-noodles/", "https://a.com/cake/", "https://evil.com/beef-noodles/").encode())})
        r = self.find("Beef noodle recipe", "a.com")
        self.assertEqual([x["en"] for x in r["results"]], ["Beef noodles", "Spicy beef noodles", "Beef stew", "Chicken noodle soup"])
        self.assertEqual(r["results"][0], {"en": "Beef noodles", "url": "https://a.com/beef-noodles/", "site": "a.com", "about": ""})
        self.assertEqual(r["missed"], [])
        self.assertEqual(ASKED, ["a.com/robots.txt", "a.com/index.xml", "a.com/post-sitemap.xml.gz"])
        self.find("cake", "a.com")
        self.assertEqual(len(ASKED), 3)
        server.site_cache["a.com"] = (0,) + server.site_cache["a.com"][1:]
        self.find("cake", "a.com")
        self.assertEqual(len(ASKED), 5)

    def test_default_addresses_and_limit_of_files(self):
        PAGES["a.com/sitemap.xml"] = index(*["https://a.com/post-%d.xml" % i for i in range(20)])
        for i in range(20):
            PAGES["a.com/post-%d.xml" % i] = urlset("https://a.com/soup-number-%d-x/" % i)
        self.assertEqual(len(self.find("soup", "a.com")["results"]), 3)
        self.assertEqual(len(ASKED), 1 + server.FILES_PER_SITE)

    def test_recipe_folder_wins_in_a_shop(self):
        PAGES["a.com/sitemap.xml"] = urlset("https://a.com/soup-spoon", *["https://a.com/chef/%d-soup" % (1000 + i) for i in range(100)])
        PAGES["b.com/sitemap.xml"] = urlset("https://b.com/soup-spoon", "https://b.com/chef/1000-soup")
        self.find("soup", "a.com", "b.com")
        self.assertEqual([len(server.site_cache[s][1]) for s in ("a.com", "b.com")], [100, 2])

    def test_sites_take_turns_and_stop_at_twelve(self):
        for s in ("a.com", "b.com"):
            PAGES[s + "/sitemap.xml"] = urlset(*["https://%s/%s-soup/" % (s, w) for w in "one two three four five six seven eight nine ten".split()])
        r = self.find("soup", "a.com", "b.com")["results"]
        self.assertEqual([x["site"] for x in r], ["a.com", "b.com"] * 6)

    def test_www_either_way(self):
        self.gone = {"a.com", "www.b.com"}
        PAGES["www.a.com/sitemap.xml"] = urlset("https://www.a.com/soup/")
        PAGES["b.com/sitemap.xml"] = urlset("https://b.com/soup/")
        r = self.find("soup", "a.com", "WWW.b.com", "www.a.com")
        self.assertEqual([x["site"] for x in r["results"]], ["a.com", "WWW.b.com"])
        self.assertEqual(r["missed"], [])

    def test_redirects(self):
        PAGES.update({"a.com/robots.txt": (301, "https://www.a.com/robots.txt"), "www.a.com/sitemap.xml": urlset("https://www.a.com/soup/")})
        self.assertEqual(len(self.find("soup", "a.com")["results"]), 1)
        PAGES["b.com/robots.txt"] = (301, "https://c.com/robots.txt")
        self.assertIn("moved to c.com", self.why("b.com"))
        PAGES["d.com/sitemap.xml"] = (302, "https://evil.com/list.xml")
        self.why("d.com")
        self.assertNotIn("evil.com/list.xml", ASKED)

    def test_refusals(self):
        for status in (401, 402, 403):
            site = "s%d.com" % status
            PAGES[site + "/robots.txt"] = (status, None)
            self.assertIn("doesn’t allow", self.why(site))
            PAGES["t" + site + "/sitemap_index.xml"] = (status, None)
            self.assertIn("doesn’t allow", self.why("t" + site))
        self.assertEqual([a for a in ASKED if a.startswith(("s4", "www"))], ["s%d.com/robots.txt" % s for s in (401, 402, 403)])
        self.assertNotIn("ts403.com/sitemap.xml", ASKED)

    def test_robots_keeps_us_out(self):
        PAGES.update({"a.com/robots.txt": "User-agent: *\nDisallow: /", "a.com/sitemap.xml": urlset("https://a.com/soup/")})
        self.assertIn("asks apps not to", self.why())
        self.assertEqual(ASKED, ["a.com/robots.txt"])

    def test_other_reasons(self):
        self.assertIn("doesn’t offer a list", self.why())
        PAGES["b.com/robots.txt"] = (503, None)
        self.assertIn("busy", self.why("b.com"))
        self.gone = {"c.com", "www.c.com"}
        self.assertIn("couldn’t be found", self.why("c.com"))

    def test_slow_site_does_not_hold_up_the_rest(self):
        def drip(h):
            for _ in range(60):
                try:
                    h.wfile.write(b"x")
                except OSError:
                    return
                time.sleep(0.05)
        PAGES.update({"slow.com/robots.txt": drip, "a.com/sitemap.xml": urlset("https://a.com/soup/")})
        with mock.patch.object(server, "SEARCH_SECONDS", 0.5), mock.patch.object(server, "SITE_SECONDS", 1):
            begun = time.monotonic()
            r = self.find("soup", "slow.com", "a.com")
            self.assertLess(time.monotonic() - begun, 1)
            self.assertEqual(len(r["results"]), 1)
            self.assertEqual(r["missed"][0]["site"], "slow.com")
            self.assertIn("too slow", r["missed"][0]["why"])
            time.sleep(1)
            self.assertNotIn("slow.com", server.running)

    def test_robots_applies_to_import(self):
        page = '<script type="application/ld+json">{"@type":"Recipe","name":"Soup","recipeIngredient":["1 onion"]}</script>'
        PAGES.update({"a.com/robots.txt": "User-agent: *\nDisallow: /no/", "a.com/soup": page, "a.com/no/soup": page, "a.com/go": (302, "/no/soup")})
        self.assertEqual(server.read_recipe(server.fetch("https://a.com/soup"), "u")["en"], "Soup")
        for path in ("/no/soup", "/go"):
            with self.assertRaisesRegex(server.Refused, "asks apps not to"):
                server.fetch("https://a.com" + path)
        self.assertNotIn("a.com/no/soup", ASKED)


class Hostile(unittest.TestCase):
    def test_pages_that_try_to_stall(self):
        t = time.monotonic()
        for page in ("<script " * 200000, "<script " * 200000 + ">", "<script>" * 200000, '<script type="application/ld+json">' + "[" * 200000 + "</script>"):
            with self.assertRaises(server.Refused):
                server.read_recipe(page, "https://a.com/x/")
        server.clean("<" * 500000)
        self.assertLess(time.monotonic() - t, 5)

    def test_wrapped_addresses(self):
        for ip, ok in (("64:ff9b::c0a8:101", False), ("2002:c0a8:101::1", False), ("::ffff:10.0.0.1", False), ("100.64.0.1", False), ("8.8.8.8", True), ("2606:4700::1111", True)):
            self.assertEqual(server.outside(server.ipaddress.ip_address(ip)), ok, ip)


class Private(unittest.TestCase):
    def test_home_network_is_refused(self):
        for ip in ("127.0.0.1", "192.168.1.1", "10.0.0.1", "100.100.1.1", "169.254.1.1", "::1", "fd00::1"):
            found = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443)), (socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, 443))]
            server.robots_cache.clear()
            with mock.patch.object(server.socket, "getaddrinfo", return_value=found), mock.patch.object(server.socket, "create_connection") as call:
                with self.assertRaisesRegex(server.Refused, "public website"):
                    server.fetch("https://a.com/x")
                self.assertIn("public website", server.load_site("a.com")[1])
                call.assert_not_called()


class Endpoint(Case):
    def setUp(self):
        super().setUp()
        self.app = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        self.app.daemon_threads = True
        threading.Thread(target=self.app.serve_forever, daemon=True).start()
        self.addCleanup(self.app.server_close)
        self.addCleanup(self.app.shutdown)

    def post(self, body, path="/api/search", **headers):
        c = http.client.HTTPConnection(*self.app.server_address, timeout=10)
        c.request("POST", path, json.dumps(body), dict({"Content-Type": "application/json"}, **headers))
        r = c.getresponse()
        out = r.status, json.loads(r.read().decode())
        c.close()
        return out

    def test_search(self):
        PAGES["a.com/sitemap.xml"] = urlset("https://a.com/soup/")
        status, v = self.post({"query": "soup", "sites": ["a.com"]})
        self.assertEqual((status, [r["url"] for r in v["results"]]), (200, ["https://a.com/soup/"]))

    def test_patch_keeps_other_fields(self):
        self.app.db = sqlite3.connect(":memory:", check_same_thread=False)
        self.addCleanup(self.app.db.close)
        self.app.db.execute("CREATE TABLE docs (id TEXT PRIMARY KEY, body TEXT NOT NULL)")

        def send(method, body, name="r-a"):
            c = http.client.HTTPConnection(*self.app.server_address, timeout=10)
            c.request(method, "/api/docs/" + name, json.dumps(body), {"Content-Type": "application/json"})
            status = c.getresponse().status
            c.close()
            return status
        self.assertEqual(send("PATCH", {"note": "new"}), 200)
        self.assertEqual(send("PATCH", {"love": "loved"}), 200)
        self.assertEqual(json.loads(self.app.db.execute("SELECT body FROM docs").fetchone()[0]), {"note": "new", "love": "loved"})
        self.assertEqual(send("PUT", {"x": 1}), 200)
        self.assertEqual(json.loads(self.app.db.execute("SELECT body FROM docs").fetchone()[0]), {"x": 1})
        self.assertEqual(send("PATCH", {}, "nope"), 400)

    def test_bad_requests(self):
        ok = ["a.com"]
        for body in ({}, {"query": "", "sites": ok}, {"query": " ?! ", "sites": ok}, {"query": "x" * 121, "sites": ok}, {"query": 5, "sites": ok}, {"query": "soup"},
                     {"query": "soup", "sites": []}, {"query": "soup", "sites": "a.com"}, {"query": "soup", "sites": ["s%d.com" % i for i in range(21)]},
                     *[{"query": "soup", "sites": [s]} for s in ("localhost", "127.0.0.1", "[::1]", "https://a.com", "a.com/x", "a.com:80", "a..com", "-a.com", "", None, {})]):
            status, v = self.post(body)
            self.assertEqual(status, 422, body)
            self.assertGreater(len(v["error"]), 10)
        self.assertEqual(ASKED, [])
        self.assertEqual(self.post({"query": "soup", "sites": ok}, Origin="https://evil.com")[0], 403)


if __name__ == "__main__":
    unittest.main()
