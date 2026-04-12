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
  matchedSales?: SaleItem[];
}


interface RecipeSearchProps {
  onSelectRecipe: (recipe: Recipe) => void;
  location: string;
  coords?: { lat: number; lon: number } | null;
}

interface SaleItem {
  itemId: string;
  name: string;
  regularPrice: number;
  salePrice: number;
  store: string;
}

function RecipeSearch({ onSelectRecipe, location, coords }: RecipeSearchProps) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [sales, setSales] = useState<SaleItem[]>([]);
  const [recipesWithScores, setRecipesWithScores] = useState<Recipe[]>([]);

  const getRecipeImage = (recipeName: string): string => {
    // Map recipe names to appropriate Unsplash image URLs
    const imageMap: { [key: string]: string } = {
      'No-Waste Tacos de Carnitas': 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=100&h=100&fit=crop',
      'Shakshuka': 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=100&h=100&fit=crop',
      'Sinigang': 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=100&h=100&fit=crop',
      'Black Pepper Chicken': 'https://images.unsplash.com/photo-1598978675298-d0f59e4e5033?w=100&h=100&fit=crop',
      'Kuře na paprice': 'https://images.unsplash.com/photo-1598103442097-8b74394b95c6?w=100&h=100&fit=crop',
      'Segedinsky Gulaš': 'https://images.unsplash.com/photo-1596560169539-ddd8b02d1e0a?w=100&h=100&fit=crop',
      'Knedlo Vepřo Zelo': 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=100&h=100&fit=crop',
      'Baked Ziti': 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=100&h=100&fit=crop',
      'Bucatini All\'Amatriciana': 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=100&h=100&fit=crop',
      'Pasta Alla Norma': 'https://images.unsplash.com/photo-1584622180453-e3400ca199e7?w=100&h=100&fit=crop',
      'Cacio e Pepe': 'https://images.unsplash.com/photo-1612874742237-6526221fcf8f?w=100&h=100&fit=crop',
    };
    
    for (const [key, url] of Object.entries(imageMap)) {
      if (recipeName.includes(key)) {
        return url;
      }
    }
    
    // Default image
    return 'https://images.unsplash.com/photo-1495695128239-33b83d34119f?w=100&h=100&fit=crop';
  };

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
        let meatSavings = 0;
        const matches: string[] = [];
        const matchedSales: SaleItem[] = [];

        recipe.ingredients.forEach((ing) => {
          const saleMatch = sales.find((s) => s.name.toLowerCase().includes(ing.name.toLowerCase()));
          if (saleMatch) {
            matchCount++;
            matches.push(`${ing.name} → ${saleMatch.name}`);
            matchedSales.push(saleMatch);
            if (ing.category === 'meat') {
              const savings = saleMatch.regularPrice - saleMatch.salePrice;
              meatSavings += savings;
              console.log(`  🥩 Meat match: ${ing.name} saves DKK ${savings}`);
            }
          }
        });

        const score = (matchCount / recipe.ingredients.length) * 100 + meatSavings * 2;
        if (matches.length > 0) {
          console.log(`✅ ${recipe.name}: ${matchCount}/${recipe.ingredients.length} ingredients, score=${score.toFixed(1)}`);
        } else {
          console.log(`❌ ${recipe.name}: no matches`);
        }
        return { ...recipe, score, meatSavings, matchedSales };
      })
      .filter((r) => r.score! > 0)
      .sort((a, b) => (b.meatSavings || 0) - (a.meatSavings || 0) || (b.score || 0) - (a.score || 0));

    console.log('📊 Recipes with score > 0:', scored.length);
    setRecipesWithScores(scored);
  }, [recipes, sales]);

  const displayRecipes = coords && recipesWithScores.length > 0 ? recipesWithScores : recipes;

  const filteredRecipes = displayRecipes.filter((recipe) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      recipe.name.toLowerCase().includes(term) ||
      recipe.cuisine?.toLowerCase().includes(term) ||
      recipe.tags?.some((tag) => tag.toLowerCase().includes(term)) ||
      recipe.source?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="recipe-search-pane">
      <input
        type="text"
        className="search-input"
        placeholder="Search recipes by name or cuisine..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
      />

      {loading && <p>Loading recipes...</p>}

      {!loading && (
        <>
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
              <img 
                src={getRecipeImage(recipe.name)} 
                alt={recipe.name}
                className="recipe-card-image"
                onError={(e) => { (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1495695128239-33b83d34119f?w=100&h=100&fit=crop'; }}
              />
              <div className="recipe-card-info">
                <h3>{recipe.name}</h3>
                <p className="source">{recipe.source}</p>
                {coords && recipe.meatSavings && recipe.meatSavings > 0 && (
                  <p style={{ color: '#4cff4c', margin: '5px 0', fontWeight: 'bold', fontSize: '0.85rem' }}>
                    Save DKK {Math.round(recipe.meatSavings)}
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
