interface Ingredient {
  name: string;
  quantity?: number;
  unit?: string;
  category: 'meat' | 'produce' | 'dairy' | 'pantry' | 'other';
}

export interface Recipe {
  id: string;
  name: string;
  url: string;
  source: string;
  cuisine?: string;
  prepTime?: number;
  cookTime?: number;
  servings?: number;
  ingredients: Ingredient[];
  instructions?: string;
  tags?: string[];
  feedback?: {
    approved: boolean | null;
    votes: number;
    thumbsUp: number;
    thumbsDown: number;
    comments: any[];
  };
}

export interface Sale {
  itemId: string;
  name: string;
  regularPrice: number;
  salePrice: number;
  store: string;
  validUntil: string;
}

export interface ShoppingListItem {
  ingredientName: string;
  quantity: number;
  unit: string;
  stores: {
    name: string;
    price: number;
    isSale: boolean;
  }[];
}
