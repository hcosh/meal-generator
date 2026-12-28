# Meal Generator - v0.1

Store recipes, get suggestions based on your taste, and send a shopping list to iOS Reminders.

The current app is in `web/` and has three tabs: For you, Recipes and List. Build it with `node web/build.js`. The build needs `web/thai.js`, which is not in this public repository because it is adapted from a cookbook.

To run it on a Raspberry Pi, follow [pi/README.md](pi/README.md).

Everything below from Project Structure onwards describes the older app in `backend/` and `frontend/`. Its location, search and sales features are no longer part of the plan.

**Start here:** [docs/SOP.md](docs/SOP.md) covers how recipes are added, and what a person does in the app. The brief behind it is [docs/cookbook-prompt.md](docs/cookbook-prompt.md).

## Project Structure

```
.
├── backend/              # Express.js + TypeScript backend
│   ├── src/
│   │   ├── index.ts           # Main server
│   │   ├── types.ts           # TypeScript interfaces
│   │   └── scrapers/
│   │       └── etilbudsavis.ts # Sales data scraper (placeholder)
│   └── data/
│       ├── recipes.json        # 20 curated recipes
│       ├── feedback.json       # User feedback on recipes
│       └── sales-cache.json    # Cached sales data
├── frontend/             # React + TypeScript frontend
│   ├── src/
│   │   ├── App.tsx            # Main app layout
│   │   ├── App.css            # Styles
│   │   ├── index.tsx          # React entry point
│   │   └── components/
│   │       └── RecipeSearch.tsx # Search & browse recipes
│   └── public/
│       └── index.html         # HTML entry point
└── package.json          # Monorepo root
```

## Features (v0.1 MVP)

- ✅ 20 curated authentic recipes from Serious Eats, Just One Cookbook, etc.
- ✅ Split-pane UI (recipe viewer + ingredient list)
- ✅ Meat prioritization (highlights meat-focused recipes)
- ✅ Feedback system for recipe validation (thumbs ±, flags)
- ✅ Search by recipe name or cuisine
- ✅ Location picker (Copenhagen)
- 🚧 etilbudsavis.dk integration (in progress)
- 🚧 Shopping list generator (in progress)
- 🚧 Multi-store recommendations (in progress)

## Quick Start

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Install

```bash
cd /Users/hankcoshnear/Documents/Code/Meal\ Generator
npm install
```

### Development

```bash
# Run both backend (port 5000) and frontend (port 3000)
npm run dev
```

The frontend currently calls port 5001, so `npm run dev` alone will not load recipes. Until that is fixed, run them separately:

```bash
# Terminal 1: Backend
cd backend && PORT=5001 npm run dev

# Terminal 2: Frontend
cd frontend && npm run dev
```

### Build

```bash
npm run build
```

## API Endpoints

### Recipes

- `GET /api/recipes` - Get all recipes (supports `?search=` query)
- `GET /api/recipes/:id` - Get recipe by ID
- `POST /api/recipes/:id/feedback` - Submit feedback (thumbs, flag, comment)
- `GET /api/health` - Health check

Request body for feedback:

```json
{
  "vote": "up|down",
  "flag": "source unclear|wrong cuisine|inaccurate ingredients|acceptable",
  "comment": "optional text"
}
```

## Data Format

### Recipe

```json
{
  "id": "recipe_001",
  "name": "Recipe Name",
  "url": "https://...",
  "source": "Serious Eats",
  "cuisine": "Italian",
  "prepTime": 15,
  "cookTime": 30,
  "servings": 4,
  "ingredients": [
    {
      "name": "beef",
      "quantity": 500,
      "unit": "g",
      "category": "meat"
    }
  ],
  "tags": ["authentic", "meat"],
  "feedback": {
    "approved": null,
    "votes": 0,
    "thumbsUp": 0,
    "thumbsDown": 0,
    "comments": []
  }
}
```

## Next Steps (v0.2+)

- [ ] Integrate etilbudsavis.dk scraper for real sales data
- [ ] Store geolocation + set location radius
- [ ] Shopping list generation from selected recipe
- [ ] Multi-store recommendations
- [ ] Purchase history tracking
- [ ] Dashboard with big savings highlights
- [ ] Recipe source validation workflow
- [ ] Database (MongoDB or PostgreSQL) instead of JSON files

## Roadmap

**v0.1** (current) - MVP with curated recipes and feedback system  
**v0.2** - etilbudsavis.dk integration + shopping lists  
**v0.3** - Multi-store optimization + purchase tracking  
**v1.0** - Production-ready with real user feedback validation

## Development Notes

- Backend uses TypeScript for type safety
- Frontend uses React 18 with functional components
- Split-pane layout: left = search + recipe cards, right = recipe detail
- Meat prioritization: ingredient category `"meat"` is highlighted
- Feedback stored in JSON; can be migrated to DB later
- CORS enabled for local frontend → backend requests

## License

MIT
