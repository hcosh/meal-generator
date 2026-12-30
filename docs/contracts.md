# Contracts

The orchestrator owns this file. `node web/check.js` tests everything marked **checked**. Before starting helpers, the orchestrator runs `node web/check.js --baseline`; `node web/check.js <helper>` then fails if files outside that helper's list have changed.

## 1. Who changes what

| Owner | Files |
| --- | --- |
| Orchestrator | `web/app.js`, `web/page.html`, `web/build.js`, `web/merge.js`, `web/thai.js`, `web/originals.json`, `web/check.js`, `pi/shell.js`, `docs/`, `CLAUDE.md`, READMEs |
| claude-search | `web/search.js` |
| pi-search | `pi/server.py`, `pi/finder.js`, `pi/test_server.py` |
| recipe-check, review | None. Report only |

## 2. Recipe (checked)

Built-in recipes use `{id, en, cuisine, ing, st, ...}`:
- `id`: lower-case letters, digits and hyphens. Unique, and never changed.
- `ing`: strings of `amount unit|ingredient|preparation`. The amount may be a range (`2-3`) or fraction (`1 1/2`), and may be empty.
- `prep`, `cook`, `mins`: minutes; `mins` is the total. `est: true` means they are estimates, and the app must say so.
- `st`: arrays of `[text, timer minutes, timer label, note]`. Only the text is required.

## 3. Saved data (checked)

One small JSON object per record. The name pattern in `web/app.js` (`KEY`) and `pi/server.py` (`DOC_ID`) must accept the same names.

| Name | Holds |
| --- | --- |
| `r-<recipe id>` | `x` servings multiplier (0 = off the list), `paste`, `note`, `cooked`, `last`, `love`, `skip`, `began` (the day cooking was started, to ask for a rating) |
| `i-<ingredient>` | `have`, `skip` (older records may also hold `got`) |
| `u-<recipe id>` | An added or edited recipe: `en, cuisine, serves, prep, cook, mins, url, ing[], st[], del` (times in minutes, 0 if unknown; `mins` is the total), `part` (true if the source was not fully read) |
| `taste` | `avoid[]`, `words`, `done`, `hide[]` (addresses marked Not for me, without `https://www.`), `passed[]` (the latest 60 of those, as `{u, en, cuisine, keys[]}`, to rank similar dishes lower) |
| `extras` | `items[]` |
| `sites` | `list[]`, the trusted websites as host names, such as `thewoksoflife.com` |

## 4. Finding recipes online (checked)

Each edition sets `window.mmFinder`, or leaves it unset if search is unavailable. The app only uses these calls:

```js
await mmFinder.search(query, sites, {signal})
// -> {results: [{en, url, site, about}], missed: [{site, why}]}
await mmFinder.open(result, {signal})
// -> {en, cuisine, serves, prep, cook, mins, url, ing: [String], st: [String], complete: Boolean}
```

- `query` is what the person typed, or a phrase the app made from loved dishes, 1 to 120 characters. `sites` is 1 to 20 host names.
- `results`: at most 12, best first, no duplicate `url`. `site` is the matching entry from `sites`. Every `url` is `https` and on that site or its subdomain. Anything else is dropped. `about` is at most 160 characters, or empty.
- `missed`: each site that could not be searched, with a short reason to show the person. One failed site never fails the search.
- `open`: ingredients as written by the source ("2 cloves garlic, chopped"). `serves`, `prep`, `cook` and `mins` (total) are whole numbers or `null`. Missing values are `null`, `""` or `[]`, never guesses.
- `complete` is `false` when any ingredient or step may be missing. The app then warns the person. Leave it out only when the whole page was read.
- Both throw `Error` with a plain-English message that can be shown as it is.
- Results are plain text. The app escapes them.
- `search` and `open` send only the query, address and site names. Notes are never sent anywhere.

### Suggestions by taste

Nothing is searched until the person taps Find recipes for me. There are two ways, because only the Claude page has Claude:

- **Claude page:** `mmFinder.suggest({kind, loves: [{dish, cuisine, ingredients}], dislikes, passed, leaveOut, known}, sites, {signal})` returns the `search` result with at most 8 entries, each with `like` (one of the loved dishes, or `""`). The owner asked for this on 30 December 2026. It sends dish names, main ingredients and what to leave out to Claude, and nothing else.
- **Raspberry Pi:** has no `suggest`. `scout()` in `web/app.js` makes up to 6 phrases, calls `search` for each, opens up to 18 pages, 3 at a time, and ranks them with `like()`. Taste stays on the phone and the Pi.

Results are kept in this browser under `mm-new`, and addresses already shown under `mm-seen`. Websites that failed last time are under `mm-missed`.

`MORE` in `web/app.js` lists websites to consider. Add one only after the Pi has searched it and read three recipes in full, and never add it to the owner's list for them.

### Raspberry Pi endpoint

`POST /api/search` with `{"query": "...", "sites": ["..."]}` returns the `search` result. Status 422 with `{"error": "..."}` for a bad request. `pi/finder.js` wraps it, and `open` uses the existing `/api/import`.

How it must search:

- **Use each site's sitemap,** not its search page. Most of these sites ask robots not to use search (`/?s=` and `/wp-json/`). Find the sitemap from the `Sitemap:` line in `robots.txt`, then try `/sitemap_index.xml` and `/sitemap.xml`. Follow sitemap indexes, preferring entries with `post` or `recipe` in the name.
- Obey `robots.txt` for every address fetched. A refusal (401, 402, 403) or a missing sitemap goes in `missed`. Do not disguise the request or retry another way.
- Match the query against the words in each address, allowing for plurals and accents. Rank by how many words match. Make the title from the address. Leave out category, tag and roundup pages where they can be recognised.
- Keep each site's address list in memory for 24 hours, with a size limit suited to a Pi with 512 MB. Fetch at most 5 files per site, 4 sites at once.
- Reuse the protections in `fetch()` in `server.py`, which keep requests away from the home network. Parse XML so that a hostile file cannot exhaust memory or read local files.
- Answer within 20 seconds. Sites that are not ready by then go in `missed`.

### Claude page (`web/search.js`)

`web/search.js` runs before the app and sets `window.mmFinder` to a promise: the finder, or `null` if web search is not available to this viewer. It uses `await claude.use("sample")` and `sample.json(prompt, {webSearch: true, modelTier: "default"})`, and must check `(await sample.limits()).webSearch` first. Only call Claude after the person taps. Never retry in a loop.

Measured on the real page on 28 December 2026, 6 to 8 seconds each:

- **Searching** worked: 10 results from two queries, all real recipe pages on the right sites.
- **Opening** varied. One page came back whole (21 of 21 ingredients). Another returned 5 of 20 ingredients, with `complete: false`. Claude sees search extracts, not the page, so treat every opened recipe as `complete: false` unless there is a good reason not to.
- `missed` came back as plain strings, once as a sentence. Accept only entries that name one of `sites`; a site with no matches is not a failure, so leave it out.

## Saving rules

- Save only the fields that changed: `update()` on the Claude page, `PATCH /api/docs/<name>` on the Pi. Sending a whole record can undo a newer edit from another device. `set()`/`PUT` only creates a record that does not exist yet.
- `extras` is merged item by item with the other device's list (`mergeItems`).
- Unfinished forms are kept per recipe in this browser under `mm-drafts`. `mm-draft` is read once, for forms left by earlier versions.
- Unknown servings are saved as 0 and scaled by batch. Never fill in a number.
- `web/test.js` runs the real app against a stand-in page. `node web/check.js` includes it. Add a case there for every fault you fix.
