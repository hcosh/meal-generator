# Standard operating procedure

How recipes get into Meal Generator (Måltid Maker), and how a person uses it. The rules come from the brief in [cookbook-prompt.md](cookbook-prompt.md). Update this file in the same commit as any change to a user step.

## 1. Add recipes from a cookbook or website

1. **Read the whole source.** List every recipe before extracting any, and check the count against the contents page.
2. **Record each recipe:** name, original-language name, course or cuisine, servings, source, and page number or URL.
3. **Copy quantities exactly.** Keep ranges ("2-3"), optional swaps and unusual units. Do not convert or round stored values; convert only for display.
4. **Rewrite the steps** in short, clear English. Do not copy the source's wording or photos.
5. **Flag gaps, never fix them silently.** If an ingredient is never used, a unit is missing or an amount looks wrong, keep the original and add a visible note with a suggested fix.
6. **Label additions.** Substitutes, tips and translations that are not in the source must say so.
7. **Add timers only where the source gives a time.** For a range, time the lower end and show the full range.
8. **Use one name per ingredient** so that search, pantry and shopping totals match.
9. **Check before saving.** Compare every quantity with the source, in order, and resolve every difference.

Do not commit source PDFs or scans. This repository is public.

## 2. What a person does in the app

**Works** means the code does it with the data it has. **Sample data** means the screen works but what it shows is not real. **Not built** means it is not in this app.

| Step | What happens | Status |
| --- | --- | --- |
| 1. Set location | Tap the location button; the browser supplies coordinates | Works; Copenhagen only |
| 2. Find a recipe | Search by name, cuisine, tag, source or ingredient; switch tabs | Works; Fast Dinners is always empty |
| 3. See what is on sale | Recipes are ranked by savings at stores within 1 km | Sample data |
| 4. Open a recipe | Ingredients, sale matches and similar recipes | Works; one stock photo for every recipe |
| 5. Skip a store | "Too Far" hides a store until another recipe is opened | Works |
| 6. Shop | Copies one recipe's ingredients to the clipboard | Works; no list is kept |
| 7. Cook | Opens the original website | No steps in the app |
| 8. Save or rate | Heart saves in this browser; Approve or Reject goes to `feedback.json` | Works; ratings are never shown |
| 9. Import a recipe | Paste a URL | Placeholder: saves made-up ingredients, not the page's |

### Behaviour specified in the brief, not built here

- Scale servings, and leave out allergens.
- Choose homemade or bought curry paste.
- Follow one large step at a time, with timers.
- Add several dishes to a menu and get one shopping list, grouped by aisle, minus what is at home.
- Keep a pantry, and see which ingredients unlock the most dishes.
- Keep notes and a cooked count across devices.

A separate Thai cooking dashboard, outside this repository, already does these. Which of them move into this app is still to be decided.

## 3. Change the app

1. Work on a branch.
2. Read the code before describing a feature. Do not list sample or placeholder data as finished.
3. Check scaling, timers, filters and shopping totals against hand-worked examples when a change touches them.
4. Check phone width (390 px), laptop width, light mode and dark mode where the screen supports them.
5. Update section 2 and the README if a step or status changed.
6. Report what was tested and what was not.

## 4. Known problems

- **Ports do not match.** The backend defaults to 5000 but the frontend calls 5001. Until fixed, start them separately: `PORT=5001 npm run dev -w backend`, then `npm run dev -w frontend`.
- **Sales, prices and stores are hard-coded** in `backend/src/index.ts`. `etilbudsavis.ts` does not fetch offers.
- **Import writes placeholder recipes** into `backend/data/recipes.json`.
- **Fast Dinners is empty** because no recipe is tagged quick, fast or easy.
- **Every recipe shows the same photo.** The search keyword is worked out but not used.
- **Approve and Reject** send `approve` and `reject`; the README documents `up` and `down`.
