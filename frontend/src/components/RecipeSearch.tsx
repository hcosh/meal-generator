import React, { useState, useEffect } from 'react';

interface Recipe {
  id: string;
  name: string;
  source: string;
  cuisine?: string;
  tags?: string[];
  ingredients: any[];
  url: string;
  feedback?: any;
  score?: number;
  meatSavings?: number;
  totalSavings?: number;
  matchedSales?: SaleItem[];
}


interface RecipeSearchProps {
  onSelectRecipe: (recipe: Recipe) => void;
  location: string;
  coords?: { lat: number; lon: number } | null;
  filterTab?: 'all' | 'favorites' | 'fast';
  favoriteIds?: string[];
  searchTerm?: string;
}

interface SaleItem {
  itemId: string;
  name: string;
  regularPrice: number;
  salePrice: number;
  store: string;
}

function RecipeSearch({ onSelectRecipe, location, coords, filterTab = 'all', favoriteIds = [], searchTerm: externalSearchTerm = '' }: RecipeSearchProps) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [sales, setSales] = useState<SaleItem[]>([]);
  const [recipesWithScores, setRecipesWithScores] = useState<Recipe[]>([]);
  const [searchResults, setSearchResults] = useState<{ sales: any[], recipes: any[] } | null>(null);



  // Fetch all recipes on mount
  useEffect(() => {
    const fetchRecipes = async () => {
      try {
        const response = await fetch('http://localhost:5001/api/recipes');
        const data = await response.json();
        setRecipes(data);
      } catch (error) {
        console.error('Failed to fetch recipes:', error);
        setRecipes([]);
      } finally {
        setLoading(false);
      }
    };

    fetchRecipes();
  }, []);

  // Fetch sales data when location/coords change
  useEffect(() => {
    if (!coords) {
      setRecipesWithScores([]);
      return;
    }

    const fetchSales = async () => {
      try {
        console.log('📍 Fetching sales for coords:', coords);
        const response = await fetch(
          `http://localhost:5001/api/sales?lat=${coords.lat}&lon=${coords.lon}&radius=1`
        );
        const data = await response.json();
        console.log('📝 Sales data received:', data.length, 'items');
        setSales(data);
      } catch (error) {
        console.error('Failed to fetch sales:', error);
        setSales([]);
      }
    };

    fetchSales();
  }, [coords]);

  // Search for ingredients and sales when search term changes
  useEffect(() => {
    if (!externalSearchTerm.trim() || !coords) {
      setSearchResults(null);
      return;
    }

    const searchIngredients = async () => {
      try {
        const response = await fetch(
          `http://localhost:5001/api/ingredient-search?q=${encodeURIComponent(externalSearchTerm)}&lat=${coords.lat}&lon=${coords.lon}&radius=1`
        );
        const data = await response.json();
        if (data.sales && data.sales.length > 0) {
          setSearchResults(data);
        } else {
          setSearchResults(null);
        }
      } catch (error) {
        console.error('Failed to search ingredients:', error);
        setSearchResults(null);
      }
    };

    searchIngredients();
  }, [externalSearchTerm, coords]);

  // Score recipes based on ingredient matches with sales
  useEffect(() => {
    if (recipes.length === 0 || sales.length === 0) {
      console.log('Skipping scoring: recipes:', recipes.length, 'sales:', sales.length);
      setRecipesWithScores([]);
      return;
    }

    console.log('🍳 Starting recipe scoring...');
    console.log('📦 Recipes loaded:', recipes.length);
    console.log('💰 Sales items:', sales.length, sales.map(s => s.name));

    const scored = recipes
      .map((recipe) => {
        let matchCount = 0;
        let totalSavings = 0;
        let meatSavings = 0;
        const matches: string[] = [];
        const matchedSales: SaleItem[] = [];

        recipe.ingredients.forEach((ing) => {
          const saleMatch = sales.find((s) => s.name.toLowerCase().includes(ing.name.toLowerCase()));
          if (saleMatch) {
            matchCount++;
            matches.push(`${ing.name} → ${saleMatch.name}`);
            matchedSales.push(saleMatch);
            const savings = saleMatch.regularPrice - saleMatch.salePrice;
            totalSavings += savings;
            
            if (ing.category === 'meat') {
              meatSavings += savings;
              console.log(`  🥩 Meat match: ${ing.name} saves DKK ${savings}`);
            }
          }
        });

        const score = (matchCount / recipe.ingredients.length) * 100 + totalSavings * 2;
        if (matches.length > 0) {
          console.log(`✅ ${recipe.name}: ${matchCount}/${recipe.ingredients.length} ingredients, total_savings=DKK${totalSavings}, score=${score.toFixed(1)}`);
        } else {
          console.log(`❌ ${recipe.name}: no matches`);
        }
        return { ...recipe, score, meatSavings, totalSavings, matchedSales };
      })
      .filter((r) => r.score! > 0)
      .sort((a, b) => (b.totalSavings || 0) - (a.totalSavings || 0) || (b.score || 0) - (a.score || 0));

    console.log('📊 Recipes with score > 0:', scored.length);
    setRecipesWithScores(scored);
  }, [recipes, sales]);

  const displayRecipes = coords && recipesWithScores.length > 0 ? recipesWithScores : recipes;

  const filteredRecipes = displayRecipes
    .filter((recipe) => {
      // Filter by search term (now includes ingredients)
      if (externalSearchTerm) {
        const term = externalSearchTerm.toLowerCase();
        const recipeMatch = (
          recipe.name.toLowerCase().includes(term) ||
          recipe.cuisine?.toLowerCase().includes(term) ||
          recipe.tags?.some((tag) => tag.toLowerCase().includes(term)) ||
          recipe.source?.toLowerCase().includes(term)
        );
        
        // Also search through ingredients
        const ingredientMatch = recipe.ingredients?.some(
          (ing) => ing.name.toLowerCase().includes(term)
        );
        
        if (!recipeMatch && !ingredientMatch) return false;
      }

      // Filter by tab
      if (filterTab === 'favorites') {
        return favoriteIds.includes(recipe.id);
      }
      if (filterTab === 'fast') {
        // Fast dinners: recipes tagged as fast/quick/easy
        return recipe.tags?.some(t => 
          t.toLowerCase().includes('quick') || 
          t.toLowerCase().includes('fast') ||
          t.toLowerCase().includes('easy')
        ) || false;
      }

      return true;
    });

  return (
    <div className="recipe-search-pane">
      {loading && <p>Loading recipes...</p>}

      {!loading && (
        <>
          {/* Show sales results if search matches */}
          {searchResults && searchResults.sales.length > 0 && (
            <div style={{ marginBottom: '20px', padding: '12px', backgroundColor: 'rgba(76, 255, 76, 0.1)', borderRadius: '4px', borderLeft: '3px solid #4cff4c' }}>
              <h4 style={{ margin: '0 0 10px 0', color: '#4cff4c' }}>
                🛒 Stores with "{externalSearchTerm}" on Sale
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {Array.from(new Set(searchResults.sales.map((s: any) => s.store)))
                  .map((store: string) => {
                    const storeItems = searchResults.sales.filter((s: any) => s.store === store);
                    const storeData = storeItems[0];
                    return (
                      <div key={store} style={{ fontSize: '0.9rem', backgroundColor: 'rgba(255, 255, 255, 0.05)', padding: '8px', borderRadius: '3px' }}>
                        <p style={{ margin: '0 0 4px 0', fontWeight: 'bold', color: '#ffffff' }}>{store}</p>
                        <p style={{ margin: '0 0 4px 0', color: '#aaa', fontSize: '0.8rem' }}>{storeData.address}</p>
                        {storeItems.map((item: any, idx: number) => (
                          <p key={idx} style={{ margin: '4px 0', color: '#4cff4c', fontSize: '0.85rem' }}>
                            {item.name}: DKK {item.salePrice} <span style={{ textDecoration: 'line-through', color: '#666' }}>DKK {item.regularPrice}</span>
                          </p>
                        ))}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Show recipe results */}
          <p style={{ fontSize: '0.9rem', color: '#666', margin: '0 0 10px 0' }}>
            {coords
              ? `${filteredRecipes.length} recipes with ingredients on sale`
              : `${filteredRecipes.length} recipes available`}
          </p>

          {coords && filteredRecipes.length === 0 && (
            <p style={{ fontSize: '0.9rem', color: '#999', fontStyle: 'italic' }}>
              No recipes found with current sales. Try a different location.
            </p>
          )}

          {filteredRecipes.map((recipe) => (
            <div key={recipe.id} className="recipe-card" onClick={() => onSelectRecipe(recipe)}>
              <div className="recipe-card-info">
                <h3>{recipe.name}</h3>
                <p className="source">{recipe.source}</p>
                {coords && recipe.totalSavings && recipe.totalSavings > 0 && (
                  <p style={{ color: '#4cff4c', margin: '5px 0', fontWeight: 'bold', fontSize: '0.85rem' }}>
                    Save DKK {Math.round(recipe.totalSavings)}
                  </p>
                )}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export default RecipeSearch;
