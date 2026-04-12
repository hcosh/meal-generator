import React from 'react';
import './App.css';
import RecipeSearch from './components/RecipeSearch';

interface Recipe {
  id: string;
  name: string;
  url: string;
  source?: string;
  cuisine?: string;
  tags?: string[];
  ingredients: any[];
  feedback?: any;
  matchedSales?: any[];
  similarityScore?: number;
}

function App() {
  const [selectedRecipe, setSelectedRecipe] = React.useState<Recipe | null>(null);
  const [recommendations, setRecommendations] = React.useState<Recipe[]>([]);
  const [location, setLocation] = React.useState('Copenhagen, Denmark');
  const [coords, setCoords] = React.useState<{ lat: number; lon: number } | null>(null);
  const [activeTab, setActiveTab] = React.useState<'all' | 'favorites' | 'fast'>('all');
  const [favorites, setFavorites] = React.useState<string[]>([]);
  const [showImportDialog, setShowImportDialog] = React.useState(false);
  const [importUrl, setImportUrl] = React.useState('');
  const [searchTerm, setSearchTerm] = React.useState('');
  const [skippedStores, setSkippedStores] = React.useState<string[]>([]);

  const getNeighborhoodName = (lat: number, lon: number): string => {
    // Copenhagen neighborhoods with approximate coordinates
    const neighborhoods = [
      { name: 'Nørrebro', lat: 55.692, lon: 12.53, radius: 0.015 },
      { name: 'Vesterbro', lat: 55.668, lon: 12.535, radius: 0.015 },
      { name: 'Østerbro', lat: 55.706, lon: 12.57, radius: 0.015 },
      { name: 'Frederiksstaden', lat: 55.688, lon: 12.59, radius: 0.012 },
      { name: 'Christianshavn', lat: 55.672, lon: 12.605, radius: 0.015 },
      { name: 'Amager', lat: 55.66, lon: 12.62, radius: 0.02 },
      { name: 'Indre By', lat: 55.682, lon: 12.568, radius: 0.012 },
    ];

    for (const neighborhood of neighborhoods) {
      const distance = Math.sqrt(
        Math.pow(lat - neighborhood.lat, 2) + Math.pow(lon - neighborhood.lon, 2)
      );
      if (distance < neighborhood.radius) {
        return neighborhood.name;
      }
    }
    
    return 'Copenhagen';
  };

  const convertUnit = (quantity: number, unit: string): { quantity: string; unit: string } => {
    if (unit.toLowerCase() === 'pounds' || unit.toLowerCase() === 'pound') {
      const grams = Math.round(quantity * 453.592); // 1 pound = 453.592 grams
      if (grams >= 1000) {
        const kilos = (grams / 1000).toFixed(1);
        return { quantity: kilos, unit: 'kg' };
      }
      return { quantity: grams.toString(), unit: 'g' };
    }
    return { quantity: quantity.toString(), unit };
  };

  const getRecipeImage = (recipeName: string): string => {
    // Map recipe names to appropriate Unsplash image URLs
    const imageMap: { [key: string]: string } = {
      'No-Waste Tacos de Carnitas': 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=500&h=400&fit=crop',
      'Shakshuka': 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=500&h=400&fit=crop',
      'Sinigang': 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&h=400&fit=crop',
      'Black Pepper Chicken': 'https://images.unsplash.com/photo-1598978675298-d0f59e4e5033?w=500&h=400&fit=crop',
      'Kuře na paprice': 'https://images.unsplash.com/photo-1598103442097-8b74394b95c6?w=500&h=400&fit=crop',
      'Segedinsky Gulaš': 'https://images.unsplash.com/photo-1596560169539-ddd8b02d1e0a?w=500&h=400&fit=crop',
      'Knedlo Vepřo Zelo': 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&h=400&fit=crop',
      'Baked Ziti': 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=500&h=400&fit=crop',
      'Bucatini All\'Amatriciana': 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=500&h=400&fit=crop',
      'Pasta Alla Norma': 'https://images.unsplash.com/photo-1584622180453-e3400ca199e7?w=500&h=400&fit=crop',
      'Cacio e Pepe': 'https://images.unsplash.com/photo-1612874742237-6526221fcf8f?w=500&h=400&fit=crop',
      'Pasta alla Genovese': 'https://images.unsplash.com/photo-1645112411341-6c4ee32510d8?w=500&h=400&fit=crop',
      'Risotto al Tartufo': 'https://images.unsplash.com/photo-1591080876002-5e84fb46a9e5?w=500&h=400&fit=crop',
      'Vietnamese Grilled Pork Chops': 'https://images.unsplash.com/photo-1565958011703-44f9829ba187?w=500&h=400&fit=crop',
      'Thai Larb': 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&h=400&fit=crop',
      'Pad Krapow Mu': 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&h=400&fit=crop',
      'Bibimbap': 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&h=400&fit=crop',
      'Stifado': 'https://images.unsplash.com/photo-1596560169539-ddd8b02d1e0a?w=500&h=400&fit=crop',
      'Vietnamese Beef Noodle Salad': 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&h=400&fit=crop',
    };
    
    for (const [key, url] of Object.entries(imageMap)) {
      if (recipeName.includes(key)) {
        return url;
      }
    }
    
    // Default image based on cuisine
    return 'https://images.unsplash.com/photo-1495695128239-33b83d34119f?w=500&h=400&fit=crop';
  };

  const handleFeedback = async (approved: boolean) => {
    if (!selectedRecipe) return;
    
    try {
      const response = await fetch(`http://localhost:5001/api/recipes/${selectedRecipe.id}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vote: approved ? 'approve' : 'reject' })
      });
      
      if (response.ok) {
        alert(approved ? '✅ Recipe approved!' : '👎 Recipe rejected');
      }
    } catch (error) {
      console.error('Failed to submit feedback:', error);
      alert('Error submitting feedback');
    }
  };

  const handleGetLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          setCoords({ lat: latitude, lon: longitude });
          const neighborhood = getNeighborhoodName(latitude, longitude);
          setLocation(`${neighborhood}, Copenhagen`);
        },
        (error) => {
          console.error('Geolocation error:', error);
          alert('Unable to get your location. Using default: Copenhagen');
        }
      );
    } else {
      alert('Geolocation not supported by your browser');
    }
  };

  // Reset skipped stores when recipe changes
  React.useEffect(() => {
    setSkippedStores([]);
  }, [selectedRecipe?.id]);

  // Fetch recommendations when recipe is selected
  React.useEffect(() => {
    if (selectedRecipe) {
      fetch(`http://localhost:5001/api/recommendations/${selectedRecipe.id}`)
        .then(r => r.json())
        .then(data => setRecommendations(data))
        .catch(err => console.error('Failed to fetch recommendations:', err));
    }
  }, [selectedRecipe?.id]);

  // Load favorites from localStorage
  React.useEffect(() => {
    const saved = localStorage.getItem('meal-generator-favorites');
    if (saved) {
      setFavorites(JSON.parse(saved));
    }
  }, []);

  // Load location from localStorage on mount
  React.useEffect(() => {
    const savedLocation = localStorage.getItem('meal-generator-location');
    if (savedLocation) {
      setLocation(savedLocation);
      // Parse and set coords if they were saved too
      const savedCoords = localStorage.getItem('meal-generator-coords');
      if (savedCoords) {
        setCoords(JSON.parse(savedCoords));
      }
    }
  }, []);

  // Save location to localStorage when it changes
  React.useEffect(() => {
    localStorage.setItem('meal-generator-location', location);
    if (coords) {
      localStorage.setItem('meal-generator-coords', JSON.stringify(coords));
    }
  }, [location, coords]);

  const handleToggleFavorite = (recipeId: string) => {
    const updated = favorites.includes(recipeId)
      ? favorites.filter(id => id !== recipeId)
      : [...favorites, recipeId];
    setFavorites(updated);
    localStorage.setItem('meal-generator-favorites', JSON.stringify(updated));
  };

  const handleImportRecipe = async () => {
    if (!importUrl.trim()) {
      alert('Please enter a URL');
      return;
    }

    try {
      const response = await fetch('http://localhost:5001/api/import-recipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: importUrl })
      });

      if (response.ok) {
        const newRecipe = await response.json();
        alert(`Recipe imported: ${newRecipe.name}`);
        setImportUrl('');
        setShowImportDialog(false);
        // Reload recipes
        window.location.reload();
      } else {
        const error = await response.json();
        alert(`Import failed: ${error.message || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Import error:', error);
      alert('Failed to import recipe');
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-left">
          <div className="logo">M<span>M</span></div>
          <h1>Måltid Maker</h1>
        </div>
        
        <div className="header-center">
          <input
            type="text"
            className="search-input-header"
            placeholder="Search recipes..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="header-right">
          <button 
            onClick={handleGetLocation} 
            className="location-btn-header" 
            title={`Use my location (Current: ${location})`}
          >
            📍 {location.split(',')[0]}
          </button>
          <button 
            className="import-btn-header" 
            onClick={() => setShowImportDialog(true)}
            title="Import a new recipe"
          >
            Import
          </button>
        </div>
      </header>

      {showImportDialog && (
        <div className="modal-overlay" onClick={() => setShowImportDialog(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <h2>Import Recipe from URL</h2>
            <label>Paste recipe website URL:</label>
            <textarea
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="https://example.com/recipe"
            />
            <div className="modal-dialog-buttons">
              <button className="modal-btn cancel" onClick={() => setShowImportDialog(false)}>
                Cancel
              </button>
              <button className="modal-btn" onClick={handleImportRecipe}>
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="app-content">
        <div>
          <div className="tabs">
            <button 
              className={`tab ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              All Recipes
            </button>
            <button 
              className={`tab ${activeTab === 'favorites' ? 'active' : ''}`}
              onClick={() => setActiveTab('favorites')}
            >
              Favorites ({favorites.length})
            </button>
            <button 
              className={`tab ${activeTab === 'fast' ? 'active' : ''}`}
              onClick={() => setActiveTab('fast')}
            >
              Fast Dinners
            </button>
          </div>
          <RecipeSearch 
            onSelectRecipe={setSelectedRecipe} 
            location={location} 
            coords={coords}
            filterTab={activeTab}
            favoriteIds={favorites}
            searchTerm={searchTerm}
          />
        </div>

        {selectedRecipe && (
          <div className="recipe-detail-pane">
            <div className="recipe-detail-header">
              <h2>{selectedRecipe.name}</h2>
              <button 
                className={`heart-btn ${favorites.includes(selectedRecipe.id) ? 'active' : ''}`}
                onClick={() => handleToggleFavorite(selectedRecipe.id)}
                title={favorites.includes(selectedRecipe.id) ? 'Remove from favorites' : 'Add to favorites'}
              >
                {favorites.includes(selectedRecipe.id) ? '♥' : '♡'}
              </button>
            </div>
            <img 
              key={`${selectedRecipe.id}-${selectedRecipe.name}`}
              src={getRecipeImage(selectedRecipe.name)} 
              alt={selectedRecipe.name}
              className="recipe-image-main"
              onError={(e) => { (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1495695128239-33b83d34119f?w=500&h=400&fit=crop'; }}
            />
            <p className="recipe-source">From {selectedRecipe.source}</p>
            <p className="recipe-cuisine">{selectedRecipe.cuisine}</p>
            <div className="recipe-tags">
              {selectedRecipe.tags?.map((tag) => (
                <span key={tag} className="tag">
                  {tag}
                </span>
              ))}
            </div>

            {selectedRecipe.matchedSales && selectedRecipe.matchedSales.length > 0 && (
              <>
                <h3>On Sale At</h3>
                <div className="sales-list">
                  {Array.from(new Set(selectedRecipe.matchedSales.map(s => s.store)))
                    .filter(store => !skippedStores.includes(store))
                    .map((store, idx) => {
                    const storeItems = selectedRecipe.matchedSales!.filter(s => s.store === store);
                    const storeAddress = storeItems[0]?.address;
                    const totalSavings = storeItems.reduce((sum, item) => sum + (item.regularPrice - item.salePrice), 0);
                    return (
                      <div key={store} className="store-sale">
                        <div className="store-header">
                          <div>
                            <p className="store-name"><strong>{store}</strong></p>
                            {storeAddress && <p className="store-address">{storeAddress}</p>}
                          </div>
                          <button 
                            className="store-skip-btn"
                            title="This store is too far, show the next best deal"
                            onClick={() => {
                              setSkippedStores([...skippedStores, store]);
                              const remaining = Array.from(new Set(selectedRecipe.matchedSales!.map(s => s.store))).filter(s => !skippedStores.includes(s) && s !== store);
                              if (remaining.length > 0) {
                                alert(`Skipped. Next best store: ${remaining[0]}`);
                              } else {
                                alert('No more stores available.');
                              }
                            }}
                          >
                            Too Far
                          </button>
                        </div>
                        <ul className="store-items">
                          {storeItems.map((item, idx) => (
                            <li key={idx}>
                              <span>{item.name}</span>
                              <span className="price-tag">
                                <span className="regular-price">DKK {item.regularPrice}</span>
                                <span className="sale-price">DKK {item.salePrice}</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                        <p className="store-savings">Save DKK {Math.round(totalSavings)} at this store</p>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <h3>Ingredients</h3>
            <ul className="ingredients-list">
              {selectedRecipe.ingredients.map((ing, idx) => {
                const isOnSale = selectedRecipe.matchedSales?.some(
                  (s) => s.name.toLowerCase().includes(ing.name.toLowerCase())
                );
                const converted = convertUnit(ing.quantity, ing.unit);
                const ingredientLabel = `${ing.name}, ${converted.quantity} ${converted.unit}`;
                return (
                  <li key={idx} className={`ingredient ${isOnSale ? 'on-sale' : ''}`}>
                    <span><strong>{ingredientLabel}</strong></span>
                    <span>
                      {isOnSale && ' ✅'}
                    </span>
                  </li>
                );
              })}
            </ul>

            <button 
              className="shopping-list-btn"
              onClick={() => {
                const items = selectedRecipe.ingredients
                  .map(ing => {
                    const converted = convertUnit(ing.quantity, ing.unit);
                    return `${converted.quantity} ${converted.unit} ${ing.name}`;
                  })
                  .join('\n');
                const list = `Shopping List for ${selectedRecipe.name}\n\n${items}`;
                navigator.clipboard.writeText(list).then(() => {
                  alert('Shopping list copied to clipboard!');
                });
              }}
            >
              Create Shopping List
            </button>

            <h3>Feedback</h3>
            <div className="feedback-section">
              <button className="feedback-btn thumbs-up" onClick={() => handleFeedback(true)}>Approve</button>
              <button className="feedback-btn thumbs-down" onClick={() => handleFeedback(false)}>Reject</button>
            </div>

            <a href={selectedRecipe.url} target="_blank" rel="noopener noreferrer" className="recipe-link">
              View original recipe →
            </a>

            {recommendations && recommendations.length > 0 && (
              <>
                <h3>Similar Recipes</h3>
                <div className="recommendations-list">
                  {recommendations.map((rec) => (
                    <button 
                      key={rec.id}
                      className="recommendation-card"
                      onClick={() => setSelectedRecipe(rec)}
                    >
                      <p className="rec-name">{rec.name}</p>
                      <p className="rec-cuisine">{rec.cuisine}</p>
                      <p className="rec-score">✨ {Math.round(rec.similarityScore || 0)} pts</p>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
