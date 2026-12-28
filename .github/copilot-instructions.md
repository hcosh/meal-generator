# Meal Generator - Workspace Setup

## Working Rules

Follow [docs/SOP.md](../docs/SOP.md) for adding recipes and changing the app. In short:

- Copy source quantities exactly. Put a visible note on gaps or likely mistakes; never fix them silently.
- Write recipe steps in your own words. Do not copy source text or photos, or commit source PDFs. The repository is public.
- Label anything that did not come from the source.
- Do not present sample or placeholder data as real. Sales, prices, stores and imported ingredients are placeholders today.
- Update the user-step table in the SOP whenever a step or its status changes.

## Project Overview

Meal Generator is a full-stack web app for discovering authentic recipes with Copenhagen grocery sales integration.

- **Backend**: Express.js + TypeScript with 20 curated recipes
- **Frontend**: React + TypeScript with split-pane UI
- **Data**: JSON-based (recipes, feedback, sales cache)
- **Status**: v0.1 MVP

## Setup Checklist

- [x] Clarify project requirements
- [x] Scaffold project structure (backend + frontend monorepo)
- [x] Create package.json files with dependencies
- [x] Create TypeScript configs
- [x] Implement backend server (Express)
- [x] Populate 20 curated recipes (from Recipe Seeds.xlsx)
- [x] Create frontend app (React split-pane layout)
- [x] Create README with API docs
- [ ] Install dependencies (`npm install`)
- [ ] Test backend (`npm run dev -w backend`)
- [ ] Test frontend (`npm run dev -w frontend`)
- [ ] Validate API health check

## Install Dependencies

```bash
cd /Users/hankcoshnear/Documents/Code/Meal\ Generator
npm install
```

This installs:
- Backend: express, cors, cheerio, axios, typescript, ts-node-dev
- Frontend: react, react-dom, react-scripts

## Run Development

```bash
npm run dev
```

This launches:
- Backend on **http://localhost:5000** (the frontend calls 5001; see Known problems in the SOP)
- Frontend on **http://localhost:3000**

Backend will load 20 recipes from `backend/data/recipes.json`.

## Project Files

### Backend
- `backend/src/index.ts` - Express server with recipe/feedback API
- `backend/src/types.ts` - TypeScript interfaces
- `backend/src/scrapers/etilbudsavis.ts` - Placeholder for sales scraper
- `backend/data/recipes.json` - 20 curated recipes
- `backend/data/feedback.json` - User feedback (initially empty)

### Frontend
- `frontend/src/App.tsx` - Main layout (header + split-pane)
- `frontend/src/components/RecipeSearch.tsx` - Search & browse
- `frontend/src/App.css` - Styling
- `frontend/public/index.html` - HTML entry

### Root
- `package.json` - Monorepo with workspaces
- `README.md` - Full documentation
- `.gitignore` - Git ignore rules

## API Endpoints

- `GET /api/recipes` - List all recipes (filter with ?search=)
- `GET /api/recipes/:id` - Get recipe by ID
- `POST /api/recipes/:id/feedback` - Submit feedback
- `GET /api/health` - Server status

## Next Steps

1. Install dependencies: `npm install`
2. Start dev: `npm run dev`
3. Open http://localhost:3000
4. Search recipes, review ingredients
5. Submit feedback on recipe quality (thumbs, flags)
6. Check backend/data/feedback.json for collected feedback
7. Later: integrate etilbudsavis.dk scraper + shopping lists

## Notes

- All 20 recipes are from authentic sources (Serious Eats, Just One Cookbook, etc.)
- Meat ingredients are priority-tagged and highlighted in UI
- Feedback system lets you validate recipe sources iteratively
- Backend API ready for etilbudsavis.dk integration in v0.2
- Frontend split-pane ready for shopping list pane in v0.2

See README.md for full project details and roadmap.
