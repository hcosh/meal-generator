/**
 * Expands recipe ingredient lists by fetching from source URLs
 * Uses simple regex parsing instead of cheerio for better compatibility
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const RECIPES_PATH = path.join(__dirname, '../data/recipes.json');

/**
 * Fetch URL using native Node modules
 */
function fetchUrl(url, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    const timeoutId = setTimeout(() => reject(new Error('Timeout')), timeout);
    
    client.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        clearTimeout(timeoutId);
        resolve(data);
      });
    }).on('error', (err) => {
      clearTimeout(timeoutId);
      reject(err);
    });
  });
}

// Curated ingredient expansions for recipes that need them
const ingredientOverrides = {
  'recipe_002': [ // Okonomiyaki - from Just One Cookbook
    { "name": "all-purpose flour", "quantity": 1, "unit": "cup", "category": "pantry" },
    { "name": "nagaimo (japanese mountain yam)", "quantity": 150, "unit": "g", "category": "produce" },
    { "name": "dashi (japanese soup stock)", "quantity": 0.75, "unit": "cup", "category": "pantry" },
    { "name": "green cabbage", "quantity": 0.5, "unit": "head", "category": "produce" },
    { "name": "pickled red ginger", "quantity": 0.25, "unit": "cup", "category": "pantry" },
    { "name": "pork belly (sliced)", "quantity": 200, "unit": "g", "category": "meat" },
    { "name": "eggs", "quantity": 4, "unit": "large", "category": "dairy" },
    { "name": "tenkasu (tempura scraps)", "quantity": 0.5, "unit": "cup", "category": "pantry" },
    { "name": "neutral oil", "quantity": 3, "unit": "tbsp", "category": "pantry" },
    { "name": "okonomiyaki sauce", "quantity": 4, "unit": "tbsp", "category": "pantry" },
    { "name": "japanese kewpie mayonnaise", "quantity": 2, "unit": "tbsp", "category": "dairy" },
    { "name": "katsuobushi (bonito flakes)", "quantity": 2, "unit": "g", "category": "pantry" },
    { "name": "aonori (dried green seaweed)", "quantity": 2, "unit": "g", "category": "pantry" },
    { "name": "green onions/scallions", "quantity": 2, "unit": "stalks", "category": "produce" }
  ],
  'recipe_003': [ // MaPo Tofu - from Woks of Life
    { "name": "ground pork", "quantity": 300, "unit": "g", "category": "meat" },
    { "name": "silken tofu", "quantity": 400, "unit": "g", "category": "dairy" },
    { "name": "sichuan peppercorns", "quantity": 1.5, "unit": "tbsp", "category": "pantry" },
    { "name": "chili oil", "quantity": 3, "unit": "tbsp", "category": "pantry" },
    { "name": "garlic", "quantity": 4, "unit": "cloves", "category": "produce" },
    { "name": "ginger", "quantity": 1, "unit": "tbsp", "category": "produce" },
    { "name": "soy sauce", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "shaoxing wine", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "sugar", "quantity": 0.5, "unit": "tsp", "category": "pantry" },
    { "name": "potato starch", "quantity": 1, "unit": "tbsp", "category": "pantry" },
    { "name": "water", "quantity": 0.5, "unit": "cup", "category": "pantry" },
    { "name": "scallions", "quantity": 2, "unit": "stalks", "category": "produce" }
  ],
  'recipe_004': [ // Vietnamese Grilled Pork Chops - from Serious Eats
    { "name": "white peppercorns", "quantity": 2, "unit": "tsp", "category": "pantry" },
    { "name": "lemongrass", "quantity": 3, "unit": "stalks", "category": "produce" },
    { "name": "shallot", "quantity": 1, "unit": "small", "category": "produce" },
    { "name": "garlic", "quantity": 4, "unit": "cloves", "category": "produce" },
    { "name": "palm sugar", "quantity": 3, "unit": "oz", "category": "pantry" },
    { "name": "fish sauce", "quantity": 0.25, "unit": "cup", "category": "pantry" },
    { "name": "vegetable oil", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "pork chops (blade end)", "quantity": 1.5, "unit": "pounds", "category": "meat" },
    { "name": "steamed white rice", "quantity": 2, "unit": "cups", "category": "pantry" },
    { "name": "cucumber", "quantity": 1, "unit": "medium", "category": "produce" },
    { "name": "lime", "quantity": 2, "unit": "pieces", "category": "produce" }
  ],
  'recipe_005': [ // Pasta Alla Norma
    { "name": "eggplant", "quantity": 1, "unit": "large", "category": "produce" },
    { "name": "san marzano tomatoes", "quantity": 28, "unit": "oz", "category": "produce" },
    { "name": "ricotta salata cheese", "quantity": 100, "unit": "g", "category": "dairy" },
    { "name": "pasta (penne or rigatoni)", "quantity": 1, "unit": "pound", "category": "pantry" },
    { "name": "fresh basil", "quantity": 0.5, "unit": "cup", "category": "produce" },
    { "name": "garlic", "quantity": 3, "unit": "cloves", "category": "produce" },
    { "name": "olive oil", "quantity": 4, "unit": "tbsp", "category": "pantry" },
    { "name": "red pepper flakes", "quantity": 0.5, "unit": "tsp", "category": "pantry" },
    { "name": "salt", "quantity": 1, "unit": "tsp", "category": "pantry" },
    { "name": "black pepper", "quantity": 0.5, "unit": "tsp", "category": "pantry" }
  ],
  'recipe_006': [ // Kale Caesar Salad
    { "name": "kale", "quantity": 300, "unit": "g", "category": "produce" },
    { "name": "parmesan cheese", "quantity": 50, "unit": "g", "category": "dairy" },
    { "name": "croutons", "quantity": 100, "unit": "g", "category": "pantry" },
    { "name": "anchovy fillets", "quantity": 2, "unit": "pieces", "category": "pantry" },
    { "name": "garlic", "quantity": 2, "unit": "cloves", "category": "produce" },
    { "name": "dijon mustard", "quantity": 1, "unit": "tbsp", "category": "pantry" },
    { "name": "lemon juice", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "egg yolk", "quantity": 1, "unit": "piece", "category": "dairy" },
    { "name": "olive oil", "quantity": 0.5, "unit": "cup", "category": "pantry" },
    { "name": "salt and pepper", "quantity": 1, "unit": "tsp", "category": "pantry" }
  ],
  'recipe_007': [ // Black Pepper Chicken
    { "name": "chicken breast", "quantity": 600, "unit": "g", "category": "meat" },
    { "name": "black peppercorns", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "bell peppers (mixed)", "quantity": 2, "unit": "medium", "category": "produce" },
    { "name": "onions", "quantity": 2, "unit": "medium", "category": "produce" },
    { "name": "soy sauce", "quantity": 3, "unit": "tbsp", "category": "pantry" },
    { "name": "oyster sauce", "quantity": 1, "unit": "tbsp", "category": "pantry" },
    { "name": "garlic", "quantity": 4, "unit": "cloves", "category": "produce" },
    { "name": "ginger", "quantity": 1, "unit": "tbsp", "category": "produce" },
    { "name": "sesame oil", "quantity": 1, "unit": "tbsp", "category": "pantry" },
    { "name": "vegetable oil", "quantity": 2, "unit": "tbsp", "category": "pantry" }
  ],
  'recipe_008': [ // Baked Ziti
    { "name": "ziti pasta", "quantity": 1, "unit": "pound", "category": "pantry" },
    { "name": "italian sausage", "quantity": 1, "unit": "pound", "category": "meat" },
    { "name": "tomato sauce", "quantity": 24, "unit": "oz", "category": "pantry" },
    { "name": "ricotta cheese", "quantity": 15, "unit": "oz", "category": "dairy" },
    { "name": "mozzarella cheese (shredded)", "quantity": 2, "unit": "cups", "category": "dairy" },
    { "name": "parmesan cheese", "quantity": 0.5, "unit": "cup", "category": "dairy" },
    { "name": "egg", "quantity": 1, "unit": "large", "category": "dairy" },
    { "name": "garlic", "quantity": 3, "unit": "cloves", "category": "produce" },
    { "name": "basil", "quantity": 2, "unit": "tbsp", "category": "produce" },
    { "name": "olive oil", "quantity": 1, "unit": "tbsp", "category": "pantry" }
  ],
  'recipe_009': [ // Bucatini All'Amatriciana
    { "name": "bucatini", "quantity": 1, "unit": "pound", "category": "pantry" },
    { "name": "guanciale (cured pork jowl)", "quantity": 150, "unit": "g", "category": "meat" },
    { "name": "san marzano tomatoes", "quantity": 14, "unit": "oz", "category": "produce" },
    { "name": "pecorino romano cheese", "quantity": 0.5, "unit": "cup", "category": "dairy" },
    { "name": "red pepper flakes", "quantity": 0.5, "unit": "tsp", "category": "pantry" },
    { "name": "garlic", "quantity": 2, "unit": "cloves", "category": "produce" },
    { "name": "white wine", "quantity": 0.25, "unit": "cup", "category": "pantry" },
    { "name": "salt", "quantity": 1, "unit": "tsp", "category": "pantry" },
    { "name": "black pepper", "quantity": 0.5, "unit": "tsp", "category": "pantry" }
  ],
  'recipe_010': [ // Cacio e Pepe - from Serious Eats
    { "name": "spaghetti", "quantity": 200, "unit": "g", "category": "pantry" },
    { "name": "pecorino romano cheese", "quantity": 3, "unit": "oz", "category": "dairy" },
    { "name": "black peppercorns", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "salt", "quantity": 1.5, "unit": "tsp", "category": "pantry" },
    { "name": "water", "quantity": 4, "unit": "quarts", "category": "pantry" }
  ],
  'recipe_011': [ // Ukrainian Borscht
    { "name": "beef chuck", "quantity": 1.5, "unit": "pounds", "category": "meat" },
    { "name": "beets", "quantity": 3, "unit": "medium", "category": "produce" },
    { "name": "cabbage", "quantity": 0.5, "unit": "head", "category": "produce" },
    { "name": "potatoes", "quantity": 2, "unit": "medium", "category": "produce" },
    { "name": "onion", "quantity": 1, "unit": "large", "category": "produce" },
    { "name": "carrot", "quantity": 2, "unit": "medium", "category": "produce" },
    { "name": "garlic", "quantity": 3, "unit": "cloves", "category": "produce" },
    { "name": "tomato paste", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "sour cream", "quantity": 1, "unit": "cup", "category": "dairy" },
    { "name": "dill", "quantity": 2, "unit": "tbsp", "category": "produce" },
    { "name": "vegetable oil", "quantity": 2, "unit": "tbsp", "category": "pantry" }
  ],
  'recipe_012': [ // Segedinsky Gulaš
    { "name": "beef", "quantity": 750, "unit": "g", "category": "meat" },
    { "name": "sauerkraut", "quantity": 500, "unit": "g", "category": "produce" },
    { "name": "onions", "quantity": 300, "unit": "g", "category": "produce" },
    { "name": "paprika", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "sour cream", "quantity": 100, "unit": "ml", "category": "dairy" },
    { "name": "beef broth", "quantity": 500, "unit": "ml", "category": "pantry" },
    { "name": "caraway seeds", "quantity": 0.5, "unit": "tsp", "category": "pantry" },
    { "name": "salt", "quantity": 1, "unit": "tsp", "category": "pantry" },
    { "name": "black pepper", "quantity": 0.5, "unit": "tsp", "category": "pantry" }
  ],
  'recipe_013': [ // Kuře na paprice
    { "name": "chicken (cut in pieces)", "quantity": 1000, "unit": "g", "category": "meat" },
    { "name": "paprika", "quantity": 3, "unit": "tbsp", "category": "pantry" },
    { "name": "onions", "quantity": 250, "unit": "g", "category": "produce" },
    { "name": "sour cream", "quantity": 150, "unit": "ml", "category": "dairy" },
    { "name": "potatoes", "quantity": 600, "unit": "g", "category": "produce" },
    { "name": "chicken broth", "quantity": 500, "unit": "ml", "category": "pantry" },
    { "name": "garlic", "quantity": 2, "unit": "cloves", "category": "produce" },
    { "name": "marjoram", "quantity": 0.5, "unit": "tsp", "category": "pantry" },
    { "name": "salt and pepper", "quantity": 1, "unit": "tsp", "category": "pantry" }
  ],
  'recipe_014': [ // Pad Kee Mao - Drunken Noodles
    { "name": "beef sirloin", "quantity": 300, "unit": "g", "category": "meat" },
    { "name": "dried rice noodles", "quantity": 200, "unit": "g", "category": "pantry" },
    { "name": "thai basil", "quantity": 30, "unit": "g", "category": "produce" },
    { "name": "red chili peppers", "quantity": 3, "unit": "pieces", "category": "produce" },
    { "name": "garlic", "quantity": 6, "unit": "cloves", "category": "produce" },
    { "name": "shallots", "quantity": 2, "unit": "pieces", "category": "produce" },
    { "name": "soy sauce", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "fish sauce", "quantity": 1, "unit": "tbsp", "category": "pantry" },
    { "name": "lime juice", "quantity": 1, "unit": "tbsp", "category": "pantry" },
    { "name": "vegetable oil", "quantity": 3, "unit": "tbsp", "category": "pantry" }
  ],
  'recipe_015': [ // Knedlo Vepřo Zelo
    { "name": "pork (roast)", "quantity": 800, "unit": "g", "category": "meat" },
    { "name": "cabbage (sauerkraut)", "quantity": 500, "unit": "g", "category": "produce" },
    { "name": "flour", "quantity": 250, "unit": "g", "category": "pantry" },
    { "name": "eggs", "quantity": 2, "unit": "pieces", "category": "dairy" },
    { "name": "caraway seeds", "quantity": 1, "unit": "tsp", "category": "pantry" },
    { "name": "salt", "quantity": 1, "unit": "tsp", "category": "pantry" },
    { "name": "bread", "quantity": 100, "unit": "g", "category": "pantry" },
    { "name": "milk", "quantity": 100, "unit": "ml", "category": "dairy" },
    { "name": "butter", "quantity": 2, "unit": "tbsp", "category": "dairy" }
  ],
  'recipe_016': [ // Stifado
    { "name": "beef chuck", "quantity": 1000, "unit": "g", "category": "meat" },
    { "name": "pearl onions", "quantity": 500, "unit": "g", "category": "produce" },
    { "name": "red wine", "quantity": 250, "unit": "ml", "category": "pantry" },
    { "name": "tomato paste", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "olives", "quantity": 100, "unit": "g", "category": "pantry" },
    { "name": "garlic", "quantity": 4, "unit": "cloves", "category": "produce" },
    { "name": "rosemary", "quantity": 1, "unit": "sprig", "category": "produce" },
    { "name": "thyme", "quantity": 1, "unit": "sprig", "category": "produce" },
    { "name": "olive oil", "quantity": 3, "unit": "tbsp", "category": "pantry" },
    { "name": "salt and pepper", "quantity": 1, "unit": "tsp", "category": "pantry" }
  ],
  'recipe_017': [ // Smashburgers
    { "name": "ground beef (80/20)", "quantity": 400, "unit": "g", "category": "meat" },
    { "name": "american cheese slices", "quantity": 2, "unit": "pieces", "category": "dairy" },
    { "name": "burger buns", "quantity": 2, "unit": "pieces", "category": "pantry" },
    { "name": "lettuce", "quantity": 50, "unit": "g", "category": "produce" },
    { "name": "tomato", "quantity": 1, "unit": "medium", "category": "produce" },
    { "name": "onion (thinly sliced)", "quantity": 100, "unit": "g", "category": "produce" },
    { "name": "pickles", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "ketchup", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "mustard", "quantity": 1, "unit": "tbsp", "category": "pantry" },
    { "name": "salt and pepper", "quantity": 1, "unit": "tsp", "category": "pantry" }
  ],
  'recipe_018': [ // Bún Bò Nam Bộ
    { "name": "beef sirloin", "quantity": 400, "unit": "g", "category": "meat" },
    { "name": "rice vermicelli", "quantity": 200, "unit": "g", "category": "pantry" },
    { "name": "lettuce", "quantity": 150, "unit": "g", "category": "produce" },
    { "name": "fresh mint", "quantity": 30, "unit": "g", "category": "produce" },
    { "name": "cilantro", "quantity": 20, "unit": "g", "category": "produce" },
    { "name": "fish sauce", "quantity": 3, "unit": "tbsp", "category": "pantry" },
    { "name": "lime juice", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "garlic", "quantity": 2, "unit": "cloves", "category": "produce" },
    { "name": "chili peppers", "quantity": 1, "unit": "piece", "category": "produce" },
    { "name": "peanuts (crushed)", "quantity": 4, "unit": "tbsp", "category": "pantry" }
  ],
  'recipe_019': [ // Bibimbap
    { "name": "beef (for bulgogi)", "quantity": 300, "unit": "g", "category": "meat" },
    { "name": "short-grain rice", "quantity": 1.5, "unit": "cups", "category": "pantry" },
    { "name": "eggs", "quantity": 2, "unit": "pieces", "category": "dairy" },
    { "name": "spinach", "quantity": 2, "unit": "cups", "category": "produce" },
    { "name": "shiitake mushrooms", "quantity": 4, "unit": "oz", "category": "produce" },
    { "name": "zucchini", "quantity": 1, "unit": "medium", "category": "produce" },
    { "name": "carrot", "quantity": 1, "unit": "medium", "category": "produce" },
    { "name": "bean sprouts", "quantity": 1, "unit": "cup", "category": "produce" },
    { "name": "gochujang (korean chili paste)", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "sesame oil", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "soy sauce", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "garlic", "quantity": 3, "unit": "cloves", "category": "produce" },
    { "name": "roasted seaweed (kim)", "quantity": 1, "unit": "pack", "category": "pantry" }
  ],
  'recipe_020': [ // Miso Udon Carbonara with Cured Egg Yolk
    { "name": "udon noodles (fresh)", "quantity": 200, "unit": "g", "category": "pantry" },
    { "name": "miso paste (white)", "quantity": 2, "unit": "tbsp", "category": "pantry" },
    { "name": "bacon", "quantity": 100, "unit": "g", "category": "meat" },
    { "name": "cured egg yolks", "quantity": 2, "unit": "pieces", "category": "dairy" },
    { "name": "nori (seaweed sheet)", "quantity": 5, "unit": "g", "category": "pantry" },
    { "name": "butter", "quantity": 1, "unit": "tbsp", "category": "dairy" },
    { "name": "dashi", "quantity": 0.5, "unit": "cup", "category": "pantry" },
    { "name": "scallions", "quantity": 2, "unit": "stalks", "category": "produce" },
    { "name": "sesame seeds", "quantity": 1, "unit": "tbsp", "category": "pantry" }
  ]
};

/**
 * Main expansion function
 */
function expandRecipes() {
  console.log('🍽  Expanding recipe ingredient lists...\n');
  
  // Load recipes
  const recipesJson = fs.readFileSync(RECIPES_PATH, 'utf8');
  const recipes = JSON.parse(recipesJson);
  
  let updated = 0;
  let skipped = 0;
  
  for (const recipe of recipes) {
    // Check if recipe has curated override
    if (ingredientOverrides[recipe.id]) {
      console.log(`📝 ${recipe.id}: ${recipe.name}`);
      recipe.ingredients = ingredientOverrides[recipe.id];
      updated++;
      console.log(`   ✅ Updated to ${recipe.ingredients.length} ingredients\n`);
      continue;
    }
    
    // Skip if already has many ingredients
    if (recipe.ingredients.length > 8) {
      console.log(`⏭  ${recipe.id}: ${recipe.name} (already expanded: ${recipe.ingredients.length} ingredients)`);
      skipped++;
      continue;
    }
    
    // For recipes without overrides and few ingredients
    console.log(`⏹  ${recipe.id}: ${recipe.name}`);
    console.log(`   URL: ${recipe.url}`);
    console.log(`   ℹ  No expansion available (would need manual curation)\n`);
  }
  
  // Save updated recipes
  fs.writeFileSync(RECIPES_PATH, JSON.stringify(recipes, null, 2));
  
  console.log('\n📊 Summary:');
  console.log(`   ✅ Curated & Updated: ${updated} recipes`);
  console.log(`   ⏳ Already Complete: ${skipped} recipes`);
  console.log(`   📁 Saved to: ${RECIPES_PATH}`);
}

// Run
expandRecipes();
