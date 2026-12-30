# Måltid Maker: rules for every agent

A personal recipe app for one person, used mostly on an iPhone. Three tabs: For you, Recipes, List.
Read [docs/contracts.md](docs/contracts.md) before changing code. The workflow is in [docs/SOP.md](docs/SOP.md).

## Decisions the owner has made
- This app is the only product. The first app (`backend/`, `frontend/`) was retired in December 2026; do not bring it back.
- Cook mode is one page to scroll, never one step at a time. Recipe thumbnails show prep and cook times, and mark estimates.
- No location, store, price or sales features. No TheMealDB.
- Online recipe search is wanted. It uses websites the owner trusts, and the owner can edit that list.
- The shopping list goes to iOS Reminders: copy the list, then run a shortcut called "Meal list". This works on the owner's iPhone. Links that open other apps do not work inside the Claude page, so only the Pi version shows that button.
- It runs as a private Claude page and on a Raspberry Pi of unknown model, reached only through Tailscale. Never suggest Tailscale Funnel or opening a router port.
- The Pi server uses the Python 3.7+ standard library only. The app has no framework and no npm packages.

## Rules
- **This repository is public.** Never commit `web/thai.js`, `web/originals.json`, a built `index.html`, PDFs, saved data, email addresses or keys. The first three contain recipes adapted from a cookbook or from websites.
- Never invent a quantity, time or step. Keep the original and flag the problem. One exception the owner asked for: prep and cook times may be estimated where the source gives none, marked `est: true` and shown as estimates.
- Do not get around a site that refuses automated readers. Respect `robots.txt`.
- Text from recipes, websites, Claude or saved data is untrusted. Escape it with `esc()` before it joins HTML, and only link to `http` or `https` addresses.
- Saved data must keep loading. Do not rename saved keys or fields.
- Interface text: plain English, sentence case, no emoji. Touch targets at least 44px, inputs at least 16px, no sideways scroll at 360px, light and dark.
- This is a 4-core laptop. Run one heavy command at a time, and stop any server you start.

## Working as a helper
- Change only the files the contract gives you. If you need another file changed, say so in your report.
- Run `node web/check.js` before you finish. Report its last line, what you tested, and what you did not.
- Do not commit, push, or publish anything. The orchestrator (the main chat) reviews and does that.
- If the contract is wrong or unclear, report it instead of working around it.
