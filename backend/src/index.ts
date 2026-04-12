import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Load recipe data
const recipesPath = path.join(__dirname, '../data/recipes.json');
let recipes: any[] = [];
if (fs.existsSync(recipesPath)) {
  recipes = JSON.parse(fs.readFileSync(recipesPath, 'utf-8'));
}

// Copenhagen stores with coordinates and addresses
const STORES = [
  // Netto
  { id: 'store_1', name: 'Netto Østerbro', lat: 55.7095, lon: 12.5680, address: 'Rantzausgade 47, 2100 København Ø' },
  { id: 'store_2', name: 'Netto Vesterbro', lat: 55.6745, lon: 12.5390, address: 'Istedgade 112, 1650 København V' },
  // Super Brugsen
  { id: 'store_3', name: 'Super Brugsen Østerbro', lat: 55.7105, lon: 12.5665, address: 'Jagtvej 69, 2100 København Ø' },
  { id: 'store_4', name: 'Super Brugsen Vesterbro', lat: 55.6760, lon: 12.5410, address: 'Vesterbrogade 68, 1620 København V' },
  // Rema 1000
  { id: 'store_5', name: 'Rema 1000 Østerbro', lat: 55.7115, lon: 12.5690, address: 'Loftvej 8, 2100 København Ø' },
  { id: 'store_6', name: 'Rema 1000 Vesterbro', lat: 55.6755, lon: 12.5385, address: 'Falkoner Alle 48, 1639 København V' },
  // Føtex
  { id: 'store_7', name: 'Føtex Østerbro', lat: 55.7125, lon: 12.5700, address: 'Nørrebrogade 185, 2100 København Ø' },
  { id: 'store_8', name: 'Føtex Indre By', lat: 55.6820, lon: 12.5750, address: 'Nørregade 45, 1165 København K' },
  { id: 'store_9', name: 'Føtex Amager', lat: 55.6580, lon: 12.5950, address: 'Amagerbrogade 78, 2300 København S' },
  // Bilka
  { id: 'store_10', name: 'Bilka Nørrebro', lat: 55.6895, lon: 12.5340, address: 'Rantzausgade 59, 2100 København N' },
  { id: 'store_11', name: 'Bilka Amager', lat: 55.6560, lon: 12.5970, address: 'Amager Center Vest, 2300 København S' },
  // Irma
  { id: 'store_12', name: 'Irma Nørrebro', lat: 55.6920, lon: 12.5360, address: 'Rantzausgade 70, 2100 København N' },
  // Lidl
  { id: 'store_13', name: 'Lidl Nørrebro', lat: 55.6900, lon: 12.5350, address: 'Rantzausgade 61, 2100 København N' },
  // Meny
  { id: 'store_14', name: 'Meny Indre By', lat: 55.6820, lon: 12.5720, address: 'Nørregade 33, 1165 København K' },
];

// Routes

// Get all recipes or filter by search
app.get('/api/recipes', (req, res) => {
  const search = req.query.search as string;
  let filtered = recipes;

  if (search) {
    const q = search.toLowerCase();
    filtered = recipes.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.cuisine?.toLowerCase().includes(q) ||
        r.tags?.some((tag: string) => tag.toLowerCase().includes(q))
    );
  }

  res.json(filtered);
});

// Get recipe by ID
app.get('/api/recipes/:id', (req, res) => {
  const recipe = recipes.find((r) => r.id === req.params.id);
  if (!recipe) {
    return res.status(404).json({ error: 'Recipe not found' });
  }
  res.json(recipe);
});

// Submit feedback on a recipe
app.post('/api/recipes/:id/feedback', (req, res) => {
  const { vote, flag, comment } = req.body;
  const feedbackPath = path.join(__dirname, '../data/feedback.json');

  let feedback: any[] = [];
  if (fs.existsSync(feedbackPath)) {
    feedback = JSON.parse(fs.readFileSync(feedbackPath, 'utf-8'));
  }

  const entry = {
    recipeId: req.params.id,
    timestamp: new Date().toISOString(),
    vote,
    flag,
    comment,
  };

  feedback.push(entry);
  fs.writeFileSync(feedbackPath, JSON.stringify(feedback, null, 2));

  res.json({ success: true, entry });
});

// Get stores near a location
app.get('/api/stores', (req, res) => {
  const lat = parseFloat(req.query.lat as string);
  const lon = parseFloat(req.query.lon as string);
  const radius = parseFloat(req.query.radius as string) || 1;

  // Calculate distance in km
  const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const nearbyStores = STORES.filter(s => {
    const distance = getDistance(lat, lon, s.lat, s.lon);
    return distance <= radius;
  });

  res.json(nearbyStores);
});

// Get sales/on-sale items
app.get('/api/sales', (req, res) => {
  const lat = parseFloat(req.query.lat as string);
  const lon = parseFloat(req.query.lon as string);
  const radius = parseFloat(req.query.radius as string) || 1;

  // Calculate distance in km using haversine formula
  const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Earth radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  // Filter stores by radius
  const nearbyStores = STORES.filter(s => {
    const distance = getDistance(lat, lon, s.lat, s.lon);
    return distance <= radius;
  });

  // Sale items - expanded across more stores
  const allSales = [
    // Netto Østerbro
    { itemId: 'sale_1', name: 'pork shoulder', regularPrice: 89, salePrice: 59, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_2', name: 'onion', regularPrice: 7, salePrice: 4, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_3', name: 'garlic', regularPrice: 8, salePrice: 5, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_4', name: 'cilantro', regularPrice: 6, salePrice: 4, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_5', name: 'tomatillos', regularPrice: 18, salePrice: 12, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_6', name: 'lime', regularPrice: 5, salePrice: 3, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    // Netto Vesterbro
    { itemId: 'sale_7', name: 'ground beef', regularPrice: 99, salePrice: 65, store: 'Netto Vesterbro', address: 'Istedgade 112, 1650 København V' },
    { itemId: 'sale_8', name: 'bell pepper', regularPrice: 12, salePrice: 7, store: 'Netto Vesterbro', address: 'Istedgade 112, 1650 København V' },
    // Super Brugsen Østerbro
    { itemId: 'sale_9', name: 'chicken breast', regularPrice: 79, salePrice: 49, store: 'Super Brugsen Østerbro', address: 'Jagtvej 69, 2100 København Ø' },
    { itemId: 'sale_10', name: 'cabbage', regularPrice: 12, salePrice: 8, store: 'Super Brugsen Østerbro', address: 'Jagtvej 69, 2100 København Ø' },
    { itemId: 'sale_11', name: 'eggs', regularPrice: 25, salePrice: 18, store: 'Super Brugsen Østerbro', address: 'Jagtvej 69, 2100 København Ø' },
    { itemId: 'sale_12', name: 'pasta', regularPrice: 12, salePrice: 8.5, store: 'Super Brugsen Østerbro', address: 'Jagtvej 69, 2100 København Ø' },
    { itemId: 'sale_13', name: 'tomatoes', regularPrice: 15, salePrice: 10, store: 'Super Brugsen Østerbro', address: 'Jagtvej 69, 2100 København Ø' },
    // Super Brugsen Vesterbro
    { itemId: 'sale_14', name: 'butter', regularPrice: 35, salePrice: 24, store: 'Super Brugsen Vesterbro', address: 'Vesterbrogade 68, 1620 København V' },
    // Rema 1000 Østerbro
    { itemId: 'sale_15', name: 'ground pork', regularPrice: 85, salePrice: 55, store: 'Rema 1000 Østerbro', address: 'Loftvej 8, 2100 København Ø' },
    { itemId: 'sale_16', name: 'beef sirloin', regularPrice: 129, salePrice: 89, store: 'Rema 1000 Østerbro', address: 'Loftvej 8, 2100 København Ø' },
    { itemId: 'sale_17', name: 'salmon', regularPrice: 139, salePrice: 89, store: 'Rema 1000 Østerbro', address: 'Loftvej 8, 2100 København Ø' },
    { itemId: 'sale_18', name: 'ginger', regularPrice: 10, salePrice: 6, store: 'Rema 1000 Østerbro', address: 'Loftvej 8, 2100 København Ø' },
    { itemId: 'sale_19', name: 'silk tofu', regularPrice: 15, salePrice: 10, store: 'Rema 1000 Østerbro', address: 'Loftvej 8, 2100 København Ø' },
    // Føtex Østerbro
    { itemId: 'sale_20', name: 'chicken thighs', regularPrice: 69, salePrice: 44, store: 'Føtex Østerbro', address: 'Nørrebrogade 185, 2100 København Ø' },
    { itemId: 'sale_21', name: 'mozzarella', regularPrice: 35, salePrice: 24, store: 'Føtex Østerbro', address: 'Nørrebrogade 185, 2100 København Ø' },
    // Føtex Indre By
    { itemId: 'sale_22', name: 'fish sauce', regularPrice: 14, salePrice: 9, store: 'Føtex Indre By', address: 'Nørregade 45, 1165 København K' },
    { itemId: 'sale_23', name: 'chili oil', regularPrice: 16, salePrice: 11, store: 'Føtex Indre By', address: 'Nørregade 45, 1165 København K' },
    // Føtex Amager
    { itemId: 'sale_24', name: 'pork chops', regularPrice: 99, salePrice: 69, store: 'Føtex Amager', address: 'Amagerbrogade 78, 2300 København S' },
    // Bilka Nørrebro
    { itemId: 'sale_25', name: 'lemongrass', regularPrice: 4, salePrice: 2.5, store: 'Bilka Nørrebro', address: 'Rantzausgade 59, 2100 København N' },
    { itemId: 'sale_26', name: 'coconut milk', regularPrice: 12, salePrice: 8, store: 'Bilka Nørrebro', address: 'Rantzausgade 59, 2100 København N' },
    // Bilka Amager
    { itemId: 'sale_27', name: 'beef steak', regularPrice: 159, salePrice: 109, store: 'Bilka Amager', address: 'Amager Center Vest, 2300 København S' },
    // Irma Nørrebro
    { itemId: 'sale_28', name: 'shrimp', regularPrice: 149, salePrice: 99, store: 'Irma Nørrebro', address: 'Rantzausgade 70, 2100 København N' },
    // Lidl Nørrebro
    { itemId: 'sale_29', name: 'bacon', regularPrice: 69, salePrice: 49, store: 'Lidl Nørrebro', address: 'Rantzausgade 61, 2100 København N' },
    { itemId: 'sale_30', name: 'rice', regularPrice: 18, salePrice: 12, store: 'Lidl Nørrebro', address: 'Rantzausgade 61, 2100 København N' },
    // Meny Indre By
    { itemId: 'sale_31', name: 'miso paste', regularPrice: 18, salePrice: 12, store: 'Meny Indre By', address: 'Nørregade 33, 1165 København K' },
    { itemId: 'sale_32', name: 'soy sauce', regularPrice: 15, salePrice: 10, store: 'Meny Indre By', address: 'Nørregade 33, 1165 København K' },
  ];

  // Filter sales to only include nearby stores
  const nearbyStoreNames = nearbyStores.map(s => s.name);
  const filteredSales = allSales.filter(sale => nearbyStoreNames.includes(sale.store));

  res.json(filteredSales);
});

// Generate recipe suggestions and recommendations (includes database matches + suggestions)
app.get('/api/recommendations/:id', (req, res) => {
  const recipeId = req.params.id;
  const currentRecipe = recipes.find((r: any) => r.id === recipeId);
  
  if (!currentRecipe) {
    return res.status(404).json({ error: 'Recipe not found' });
  }

  // PART 1: Score similar recipes from database
  const dbMatches = recipes
    .filter((r: any) => r.id !== recipeId)
    .map((recipe: any) => {
      let score = 0;

      // Same cuisine
      if (recipe.cuisine === currentRecipe.cuisine) {
        score += 3;
      }

      // Shared tags
      const sharedTags = recipe.tags?.filter((tag: any) => currentRecipe.tags?.includes(tag)) || [];
      score += sharedTags.length * 2;

      // Shared ingredients
      const currentIngNames = currentRecipe.ingredients.map((i: any) => i.name.toLowerCase());
      const sharedIngs = recipe.ingredients.filter((i: any) => 
        currentIngNames.some((ing: any) => ing.includes(i.name.toLowerCase()) || i.name.toLowerCase().includes(ing))
      );
      score += sharedIngs.length;

      return { 
        ...recipe, 
        similarityScore: score, 
        source: 'database'
      };
    })
    .filter((r: any) => r.similarityScore > 0)
    .sort((a: any, b: any) => b.similarityScore - a.similarityScore);

  // PART 2: Generate recipe suggestions (beyond seed database)
  // Find related dishes using cooking technique + cuisine + difficulty
  
  // Group recipes by difficulty (cookTime)
  const easyRecipes = recipes.filter((r: any) => (r.cookTime || 0) < 20 && r.id !== recipeId);
  const mediumRecipes = recipes.filter((r: any) => (r.cookTime || 0) >= 20 && (r.cookTime || 0) <= 60 && r.id !== recipeId);
  const hardRecipes = recipes.filter((r: any) => (r.cookTime || 0) > 60 && r.id !== recipeId);
  
  // Find related cuisines that share ingredients/techniques
  const samesizeRecipes = recipes.filter((r: any) => 
    r.id !== recipeId &&
    Math.abs((r.cookTime || 0) - (currentRecipe.cookTime || 0)) < 30 &&
    r.tags?.some((t: any) => currentRecipe.tags?.includes(t))
  );
  
  // Find cooking style variations
  const alternativeDifficulty: any[] = [];
  if ((currentRecipe.cookTime || 0) > 40) {
    // Current recipe is complex, suggest easier version
    alternativeDifficulty.push(...easyRecipes.slice(0, 1));
  } else {
    // Current recipe is simple, suggest harder version
    alternativeDifficulty.push(...hardRecipes.slice(0, 1));
  }
  
  // Combine suggestions: prefer same cuisine, then same difficulty, then alternatives
  const suggestions = [
    ...samesizeRecipes.slice(0, 2),
    ...alternativeDifficulty.slice(0, 1)
  ]
    .filter((recipe: any, idx: number, arr: any[]) => arr.indexOf(recipe) === idx) // Deduplicate
    .filter((r: any) => r.id !== recipeId)
    .filter((r: any) => !dbMatches.some((m: any) => m.id === r.id)) // Don't duplicate database matches
    .slice(0, 3)
    .map((r: any) => ({ 
      ...r, 
      similarityScore: 4,
      source: 'suggestion'
    }));

  // PART 3: Find external recipes with similar cuisine/tags
  const externalMatches = EXTERNAL_RECIPES
    .map((recipe: any) => {
      let score = 0;

      // Same cuisine
      if (recipe.cuisine === currentRecipe.cuisine) {
        score += 3;
      }

      // Shared tags
      const sharedTags = recipe.tags?.filter((tag: any) => currentRecipe.tags?.includes(tag)) || [];
      score += sharedTags.length * 2;

      return {
        ...recipe,
        similarityScore: score,
        source: 'external'
      };
    })
    .filter((r: any) => r.similarityScore > 0)
    .sort((a: any, b: any) => b.similarityScore - a.similarityScore);

  // Combine results: database matches first (up to 3), then external (up to 2)
  const allRecommendations = [
    ...dbMatches.slice(0, 3).map((r: any) => ({ ...r, source: 'database' })),
    ...externalMatches.slice(0, 2)
  ].slice(0, 6);
  
  res.json(allRecommendations);
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', version: '0.1.0', recipes: recipes.length });
});

// External recipe database - can be extended to call actual APIs
// Currently uses a curated list of recipes that could come from external sources
const EXTERNAL_RECIPES = [
  {
    id: 'ext_001',
    name: 'Thai Green Curry Shrimp',
    url: 'https://www.seriouseats.com/thai-green-curry-shrimp-recipe',
    cuisine: 'Thai',
    prepTime: 20,
    cookTime: 15,
    servings: 4,
    ingredients: [
      { name: 'shrimp', quantity: 800, unit: 'g', category: 'meat' },
      { name: 'green curry paste', quantity: 3, unit: 'tbsp', category: 'pantry' },
      { name: 'coconut milk', quantity: 400, unit: 'ml', category: 'dairy' },
      { name: 'thai basil', quantity: 10, unit: 'leaves', category: 'produce' },
      { name: 'lime', quantity: 1, unit: 'piece', category: 'produce' },
    ],
    tags: ['spicy', 'quick', 'seafood'],
    similarityScore: 0,
    source: 'external'
  },
  {
    id: 'ext_002',
    name: 'Spanish Chorizo & Potato Stew',
    url: 'https://www.seriouseats.com/spanish-chorizo-stew-recipe',
    cuisine: 'Spanish',
    prepTime: 15,
    cookTime: 30,
    servings: 4,
    ingredients: [
      { name: 'chorizo sausage', quantity: 300, unit: 'g', category: 'meat' },
      { name: 'potato', quantity: 400, unit: 'g', category: 'produce' },
      { name: 'onion', quantity: 2, unit: 'piece', category: 'produce' },
      { name: 'paprika', quantity: 1, unit: 'tbsp', category: 'pantry' },
      { name: 'chicken broth', quantity: 500, unit: 'ml', category: 'pantry' },
    ],
    tags: ['comfort', '30-min', 'sausage'],
    similarityScore: 0,
    source: 'external'
  },
  {
    id: 'ext_003',
    name: 'Vietnamese Lemongrass Fish',
    url: 'https://thewoksoflife.com/vietnamese-grilled-fish-ca-nuong-sa',
    cuisine: 'Vietnamese',
    prepTime: 20,
    cookTime: 15,
    servings: 4,
    ingredients: [
      { name: 'white fish fillet', quantity: 800, unit: 'g', category: 'meat' },
      { name: 'lemongrass', quantity: 3, unit: 'stalks', category: 'produce' },
      { name: 'fish sauce', quantity: 3, unit: 'tbsp', category: 'pantry' },
      { name: 'garlic', quantity: 5, unit: 'cloves', category: 'produce' },
      { name: 'shallot', quantity: 3, unit: 'piece', category: 'produce' },
    ],
    tags: ['grilled', 'seafood', 'aromatic'],
    similarityScore: 0,
    source: 'external'
  },
  {
    id: 'ext_004',
    name: 'Italian Beef Ragu',
    url: 'https://www.seriouseats.com/italian-beef-ragu-recipe',
    cuisine: 'Italian',
    prepTime: 20,
    cookTime: 120,
    servings: 6,
    ingredients: [
      { name: 'beef ground', quantity: 500, unit: 'g', category: 'meat' },
      { name: 'pork ground', quantity: 250, unit: 'g', category: 'meat' },
      { name: 'tomato paste', quantity: 100, unit: 'g', category: 'pantry' },
      { name: 'whole tomatoes (canned)', quantity: 800, unit: 'g', category: 'pantry' },
      { name: 'red wine', quantity: 250, unit: 'ml', category: 'pantry' },
    ],
    tags: ['slow-cooked', 'pasta', 'rich'],
    similarityScore: 0,
    source: 'external'
  },
  {
    id: 'ext_005',
    name: 'Indian Tandoori Chicken',
    url: 'https://www.seriouseats.com/tandoori-chicken-recipe',
    cuisine: 'Indian',
    prepTime: 30,
    cookTime: 45,
    servings: 4,
    ingredients: [
      { name: 'chicken thighs', quantity: 1000, unit: 'g', category: 'meat' },
      { name: 'greek yogurt', quantity: 200, unit: 'g', category: 'dairy' },
      { name: 'tandoori spice blend', quantity: 3, unit: 'tbsp', category: 'pantry' },
      { name: 'lime', quantity: 2, unit: 'piece', category: 'produce' },
      { name: 'cilantro', quantity: 30, unit: 'g', category: 'produce' },
    ],
    tags: ['spiced', 'grilled', 'protein'],
    similarityScore: 0,
    source: 'external'
  }
];

// Search external recipes by cuisine and tags
app.get('/api/external-recipes', (req, res) => {
  const cuisine = req.query.cuisine as string;
  const tags = (req.query.tags as string)?.split(',') || [];
  const limit = parseInt(req.query.limit as string) || 3;

  let results = EXTERNAL_RECIPES;

  if (cuisine) {
    // Filter by cuisine
    results = results.filter(r => 
      r.cuisine?.toLowerCase().includes(cuisine.toLowerCase())
    );
  }

  if (tags.length > 0) {
    // Score by matching tags
    results = results.map(r => ({
      ...r,
      tagScore: r.tags?.filter(t => tags.includes(t)).length || 0
    })).sort((a: any, b: any) => b.tagScore - a.tagScore);
  }

  res.json(results.slice(0, limit));
});

// Import recipe from URL
app.post('/api/import-recipe', async (req, res) => {
  const { url } = req.body;

  if (!url) {
    return res.status(400).json({ message: 'URL is required' });
  }

  try {
    // Simple recipe parsing - in production, use a proper recipe parser
    // For now, create a placeholder recipe from the URL
    const newRecipe: any = {
      id: `recipe_${Date.now()}`,
      name: `Imported Recipe from ${new URL(url).hostname}`,
      url: url,
      source: new URL(url).hostname || 'Imported Source',
      cuisine: 'Unknown',
      prepTime: 20,
      cookTime: 30,
      servings: 4,
      ingredients: [
        { name: 'main ingredient', quantity: 500, unit: 'g', category: 'protein' },
        { name: 'supporting ingredient', quantity: 2, unit: 'pieces', category: 'produce' },
      ],
      tags: ['imported', 'user-submitted'],
      feedback: {},
      source_type: 'imported'
    };

    // Add to recipes array
    recipes.push(newRecipe);

    // Save to file
    fs.writeFileSync(recipesPath, JSON.stringify(recipes, null, 2));

    res.json(newRecipe);
  } catch (error) {
    console.error('Import error:', error);
    res.status(500).json({ message: 'Failed to import recipe', error: (error as Error).message });
  }
});

// Search for ingredients and find recipes/stores
app.get('/api/ingredient-search', (req, res) => {
  const query = (req.query.q as string)?.toLowerCase() || '';
  const lat = parseFloat(req.query.lat as string);
  const lon = parseFloat(req.query.lon as string);
  const radius = parseFloat(req.query.radius as string) || 1;

  if (!query) {
    return res.json({ recipes: [], sales: [] });
  }

  // Calculate distance in km using haversine formula
  const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Earth radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  // All possible sales (same as /api/sales endpoint)
  const allSales = [
    { itemId: 'sale_1', name: 'pork shoulder', regularPrice: 89, salePrice: 59, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_2', name: 'onion', regularPrice: 7, salePrice: 4, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_3', name: 'garlic', regularPrice: 8, salePrice: 5, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_4', name: 'cilantro', regularPrice: 6, salePrice: 4, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_5', name: 'tomatillos', regularPrice: 18, salePrice: 12, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_6', name: 'lime', regularPrice: 5, salePrice: 3, store: 'Netto Østerbro', address: 'Rantzausgade 47, 2100 København Ø' },
    { itemId: 'sale_7', name: 'ground beef', regularPrice: 99, salePrice: 65, store: 'Netto Vesterbro', address: 'Istedgade 112, 1650 København V' },
    { itemId: 'sale_8', name: 'bell pepper', regularPrice: 12, salePrice: 7, store: 'Netto Vesterbro', address: 'Istedgade 112, 1650 København V' },
    { itemId: 'sale_9', name: 'chicken breast', regularPrice: 79, salePrice: 49, store: 'Super Brugsen Østerbro', address: 'Jagtvej 69, 2100 København Ø' },
    { itemId: 'sale_10', name: 'cabbage', regularPrice: 12, salePrice: 8, store: 'Super Brugsen Østerbro', address: 'Jagtvej 69, 2100 København Ø' },
    { itemId: 'sale_11', name: 'eggs', regularPrice: 25, salePrice: 18, store: 'Super Brugsen Østerbro', address: 'Jagtvej 69, 2100 København Ø' },
    { itemId: 'sale_12', name: 'pasta', regularPrice: 12, salePrice: 8.5, store: 'Super Brugsen Østerbro', address: 'Jagtvej 69, 2100 København Ø' },
    { itemId: 'sale_13', name: 'tomatoes', regularPrice: 15, salePrice: 10, store: 'Super Brugsen Østerbro', address: 'Jagtvej 69, 2100 København Ø' },
    { itemId: 'sale_14', name: 'butter', regularPrice: 35, salePrice: 24, store: 'Super Brugsen Vesterbro', address: 'Vesterbrogade 68, 1620 København V' },
    { itemId: 'sale_15', name: 'ground pork', regularPrice: 85, salePrice: 55, store: 'Rema 1000 Østerbro', address: 'Loftvej 8, 2100 København Ø' },
    { itemId: 'sale_16', name: 'beef sirloin', regularPrice: 129, salePrice: 89, store: 'Rema 1000 Østerbro', address: 'Loftvej 8, 2100 København Ø' },
    { itemId: 'sale_17', name: 'salmon', regularPrice: 139, salePrice: 89, store: 'Rema 1000 Østerbro', address: 'Loftvej 8, 2100 København Ø' },
    { itemId: 'sale_18', name: 'ginger', regularPrice: 10, salePrice: 6, store: 'Rema 1000 Østerbro', address: 'Loftvej 8, 2100 København Ø' },
    { itemId: 'sale_19', name: 'silk tofu', regularPrice: 15, salePrice: 10, store: 'Rema 1000 Østerbro', address: 'Loftvej 8, 2100 København Ø' },
    { itemId: 'sale_20', name: 'chicken thighs', regularPrice: 69, salePrice: 44, store: 'Føtex Østerbro', address: 'Nørrebrogade 185, 2100 København Ø' },
    { itemId: 'sale_21', name: 'mozzarella', regularPrice: 35, salePrice: 24, store: 'Føtex Østerbro', address: 'Nørrebrogade 185, 2100 København Ø' },
    { itemId: 'sale_22', name: 'fish sauce', regularPrice: 14, salePrice: 9, store: 'Føtex Indre By', address: 'Nørregade 45, 1165 København K' },
    { itemId: 'sale_23', name: 'chili oil', regularPrice: 16, salePrice: 11, store: 'Føtex Indre By', address: 'Nørregade 45, 1165 København K' },
    { itemId: 'sale_24', name: 'pork chops', regularPrice: 99, salePrice: 69, store: 'Føtex Amager', address: 'Amagerbrogade 78, 2300 København S' },
    { itemId: 'sale_25', name: 'lemongrass', regularPrice: 4, salePrice: 2.5, store: 'Bilka Nørrebro', address: 'Rantzausgade 59, 2100 København N' },
    { itemId: 'sale_26', name: 'coconut milk', regularPrice: 12, salePrice: 8, store: 'Bilka Nørrebro', address: 'Rantzausgade 59, 2100 København N' },
    { itemId: 'sale_27', name: 'beef steak', regularPrice: 159, salePrice: 109, store: 'Bilka Amager', address: 'Amager Center Vest, 2300 København S' },
    { itemId: 'sale_28', name: 'shrimp', regularPrice: 149, salePrice: 99, store: 'Irma Nørrebro', address: 'Rantzausgade 70, 2100 København N' },
    { itemId: 'sale_29', name: 'bacon', regularPrice: 69, salePrice: 49, store: 'Lidl Nørrebro', address: 'Rantzausgade 61, 2100 København N' },
    { itemId: 'sale_30', name: 'rice', regularPrice: 18, salePrice: 12, store: 'Lidl Nørrebro', address: 'Rantzausgade 61, 2100 København N' },
    { itemId: 'sale_31', name: 'miso paste', regularPrice: 18, salePrice: 12, store: 'Meny Indre By', address: 'Nørregade 33, 1165 København K' },
    { itemId: 'sale_32', name: 'soy sauce', regularPrice: 15, salePrice: 10, store: 'Meny Indre By', address: 'Nørregade 33, 1165 København K' },
  ];

  // Filter sales by location if coords provided
  let filteredSales = allSales;
  if (!isNaN(lat) && !isNaN(lon)) {
    const nearbyStores = STORES.filter(s => {
      const distance = getDistance(lat, lon, s.lat, s.lon);
      return distance <= radius;
    });
    const nearbyStoreNames = nearbyStores.map(s => s.name);
    filteredSales = allSales.filter(sale => nearbyStoreNames.includes(sale.store));
  }

  // Search for matching sales
  const matchingSales = filteredSales.filter(sale => 
    sale.name.toLowerCase().includes(query)
  );

  // Find recipes that contain matching ingredients
  const matchingRecipes = recipes.filter(recipe =>
    recipe.ingredients.some((ing: any) =>
      ing.name.toLowerCase().includes(query)
    )
  ).map((recipe: any) => ({
    ...recipe,
    matchingSalesCount: matchingSales.length,
    relatedInSalesCount: recipe.ingredients.filter((ing: any) => 
      matchingSales.some((sale: any) => 
        sale.name.toLowerCase().includes(ing.name.toLowerCase())
      )
    ).length
  })).sort((a: any, b: any) => 
    b.relatedInSalesCount - a.relatedInSalesCount
  ).slice(0, 10);

  res.json({
    query,
    sales: matchingSales,
    recipes: matchingRecipes,
    salesCount: matchingSales.length,
    recipesCount: matchingRecipes.length
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
  console.log(`Loaded ${recipes.length} recipes`);
});
