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
          setLocation(`📍 ${neighborhood}, Copenhagen`);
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

  // Fetch recommendations when recipe is selected
  React.useEffect(() => {
    if (selectedRecipe) {
      fetch(`http://localhost:5001/api/recommendations/${selectedRecipe.id}`)
        .then(r => r.json())
        .then(data => setRecommendations(data))
        .catch(err => console.error('Failed to fetch recommendations:', err));
    }
  }, [selectedRecipe?.id]);

  return (
    <div className="app">
      <header className="app-header">
        <h1>🍽️ Meal Generator</h1>
        <p>Authentic recipes with Copenhagen grocery sales</p>
      </header>

      <div className="location-bar">
        <label>📍 Location:</label>
        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Enter location or use current"
        />
        <button onClick={handleGetLocation} className="location-btn" title="Use current location">
          📌 Use My Location
        </button>
      </div>

      <div className="app-content">
        <RecipeSearch onSelectRecipe={setSelectedRecipe} location={location} coords={coords} />

        {selectedRecipe && (
          <div className="recipe-detail-pane">
            <h2>{selectedRecipe.name}</h2>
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
                <h3>🏪 On Sale At</h3>
                <div className="sales-list">
                  {Array.from(new Set(selectedRecipe.matchedSales.map(s => s.store))).map((store) => {
                    const storeItems = selectedRecipe.matchedSales!.filter(s => s.store === store);
                    const storeAddress = storeItems[0]?.address;
                    const totalSavings = storeItems.reduce((sum, item) => sum + (item.regularPrice - item.salePrice), 0);
                    return (
                      <div key={store} className="store-sale">
                        <p className="store-name"><strong>{store}</strong></p>
                        {storeAddress && <p className="store-address">📍 {storeAddress}</p>}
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
                        <p className="store-savings">💰 Save DKK {Math.round(totalSavings)} at this store</p>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <h3>📋 Ingredients</h3>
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
              📝 Create Shopping List
            </button>

            <h3>Feedback</h3>
            <div className="feedback-section">
              <button className="feedback-btn thumbs-up" onClick={() => handleFeedback(true)}>👍 Approve</button>
              <button className="feedback-btn thumbs-down" onClick={() => handleFeedback(false)}>👎 Reject</button>
            </div>

            <a href={selectedRecipe.url} target="_blank" rel="noopener noreferrer" className="recipe-link">
              View original recipe →
            </a>

            {recommendations && recommendations.length > 0 && (
              <>
                <h3>🎯 Similar Recipes</h3>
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
