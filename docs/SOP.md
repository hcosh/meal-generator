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
8. **Use one name per ingredient** so that suggestions and shopping totals match.
9. **Check before saving.** Compare every quantity with the source, in order, and resolve every difference.

Do not commit source PDFs, scans, or recipes adapted from a cookbook. This repository is public, so `web/thai.js`, `web/index.html` and `pi/public/index.html` are ignored by git.

## 2. What a person does in the app

The app has three tabs: **For you**, **Recipes** and **List**. Its source is in `web/`. It runs in two places from the same code: a private Claude page that saves to the owner's account, and a Raspberry Pi reached through Tailscale ([setup guide](../pi/README.md)).

| Step | What happens |
| --- | --- |
| 1. Set your taste | First visit: tap a few dishes you love and anything to leave out. Change it later under My taste |
| 2. Decide | For you shows up to three dishes, each with a reason. Tap Add to list, or Not now to hide it until tomorrow |
| 3. Browse | Recipes shows every dish, with filters for loved, 30 minutes or less, added or edited, and cuisine. |
| 4. Find a recipe online | Recipes, then Find online. Searches only the websites you trust, which you can edit there. Save fills in the form to check. Pi version only for now |
| 5. Add a recipe | Paste its text, tap Fill in the form, check every line, save. On the Pi, a link also works if the site allows it |
| 6. Edit a recipe | Change any field, including built-in recipes. Deleted recipes can be restored |
| 7. Open a recipe | Pick servings, tick off ingredients, choose homemade or bought curry paste, write notes |
| 8. Shop | List combines the chosen dishes. Untick what is at home, or tap Always have to keep it off future lists |
| 9. Send to Reminders | Copy for Reminders copies one item per line. Then run the “Meal list” iPhone shortcut, set up once from the List tab |
| 10. Cook | One large step at a time, with timers |
| 11. Back up or move | My taste, then Back up or move my data. Copies everything saved, or loads a copy |
| 12. Rate | Loved it, Fine or Not again. This changes the suggestions |

### How suggestions are chosen

- Left out: dishes with an avoided ingredient, rated Not again, already on the list, cooked in the last 14 days, or skipped today.
- Ranked up: dishes that share a cuisine or uncommon ingredients with loved dishes, or an ingredient with a dish on the list.
- The avoid filter reads listed ingredients only. It is not an allergy check.

### Limits

- **The 20 recipes from `backend/data/recipes.json` are not reliable.** Seven were compared with the pages they link to on 28 December 2026 and none matched. The app marks all 20 until their ingredients are replaced.
- Not yet tested on a real iPhone: account sync, the Pi version's shortcut button and the Home Screen app. Copying the list and running the shortcut by hand works. The Pi version has been tested on a Mac, not on a Pi.
- Your trusted websites start as the 11 sites the 20 older recipes link to. The Pi can search and save from six of them: The Woks of Life, Once Upon a Chef, iFOODreal, Delightful Plate, My Korean Kitchen and Dimitra's Dishes. It can find recipes on foodiekake.substack.com and rohlik.cz but not fill them in, so paste those. It leaves alone the ones that refuse automated readers, such as Serious Eats and Just One Cookbook, and says so. Claude can still find recipes there, and you can always paste a recipe in.

### Removed from the plan

Location, sales, stores, Too Far, Approve/Reject, similar recipes and stock photos. The older app in `backend/` and `frontend/` still contains them.

## 3. Change the app

1. Work on a branch. Edit `web/app.js` or `web/page.html`, then run `node web/build.js`.
2. Read the code before describing a feature. Do not list sample or placeholder data as finished.
3. Check scaling, timers, filters and shopping totals against hand-worked examples when a change touches them.
4. Check phone width (390 px), laptop width, light mode and dark mode where the screen supports them.
5. Update section 2 and the README if a step changed.
6. Report what was tested and what was not.

## 4. Known problems in the older app

These affect `backend/` and `frontend/` only. The three-tab app replaces them.

- **Ports do not match.** The backend defaults to 5000 but the frontend calls 5001. Until fixed, start them separately: `PORT=5001 npm run dev -w backend`, then `npm run dev -w frontend`.
- **Sales, prices and stores are hard-coded** in `backend/src/index.ts`. `etilbudsavis.ts` does not fetch offers.
- **Import writes placeholder recipes** into `backend/data/recipes.json`.
- **Fast Dinners is empty** because no recipe is tagged quick, fast or easy.
- **Every recipe shows the same photo.** The search keyword is worked out but not used.
- **Approve and Reject** send `approve` and `reject`; the README documents `up` and `down`.
