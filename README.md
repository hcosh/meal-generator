# Måltid Maker

A personal recipe app: store recipes, find new ones on websites you trust, get suggestions based on your taste, and send a shopping list to iOS Reminders.

It has three tabs: For you, Recipes and List. The same code runs in two places:

- a private Claude page that saves to the owner's account
- a Raspberry Pi, reached only through Tailscale ([setup guide](pi/README.md))

## Build and check

```bash
node web/build.js
```

```bash
node web/check.js
```

```bash
python3 pi/test_server.py
```

There is nothing to install: no framework and no npm packages. The build needs `web/thai.js`, which is not in this public repository because it is adapted from a cookbook. `web/originals.json`, with details taken from recipe websites, is left out too; without it, seven older recipes show a warning.

## What is where

| Path | Holds |
| --- | --- |
| `web/app.js`, `web/page.html` | The app and its styles |
| `web/recipes.json`, `web/merge.js` | The 20 older recipes, and how they become app recipes |
| `web/search.js` | Online search on the Claude page |
| `web/check.js`, `web/test.js` | Automatic checks |
| `pi/` | The Raspberry Pi server, its search and its tests |
| `docs/SOP.md` | How recipes are added, and what a person does in the app |
| `docs/contracts.md` | Rules the parts must keep: recipe shape, saved data, search |
| `CLAUDE.md` | Decisions and rules for AI agents |

The first version, a React and Express app with grocery sales, was retired in December 2026. Its code is in the Git history up to commit `b1ef6f9`.

## License

MIT
