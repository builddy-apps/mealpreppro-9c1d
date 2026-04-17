import { fetchWithAuth, toast, dateUtils, debounce, appState, darkMode } from './app.js';
import { checkAuthAndRedirect, isAuthenticated } from './auth-client.js';

let allRecipes = [];
let filteredRecipes = [];
let currentRecipe = null;
let favoriteStatuses = new Set();
let currentFilters = {
  mealType: 'All',
  maxPrepTime: null,
  batchFriendly: false,
  difficulty: null,
  dietaryTags: [],
  searchQuery: ''
};

const mealTypeColors = {
  Breakfast: { bg: 'bg-yellow-100 dark:bg-yellow-900/30', text: 'text-yellow-800 dark:text-yellow-300', badge: 'bg-yellow-500' },
  Lunch: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-800 dark:text-green-300', badge: 'bg-green-500' },
  Dinner: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-800 dark:text-blue-300', badge: 'bg-blue-500' },
  Snack: { bg: 'bg-pink-100 dark:bg-pink-900/30', text: 'text-pink-800 dark:text-pink-300', badge: 'bg-pink-500' }
};

const difficultyColors = {
  Easy: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  Medium: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  Hard: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400'
};

async function initRecipes() {
  if (!isAuthenticated()) {
    checkAuthAndRedirect(true);
    return;
  }
  
  setupEventListeners();
  await loadRecipes();
  await loadFavorites();
  applyFilters();
}

function setupEventListeners() {
  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('input', debounce((e) => {
      currentFilters.searchQuery = e.target.value;
      applyFilters();
    }, 300));
  }

  const prepTimeSlider = document.getElementById('prep-time-slider');
  if (prepTimeSlider) {
    prepTimeSlider.addEventListener('input', (e) => {
      const value = parseInt(e.target.value);
      const display = document.getElementById('prep-time-display');
      if (display) {
        display.textContent = value >= 120 ? 'Any' : `${value} min`;
      }
      currentFilters.maxPrepTime = value >= 120 ? null : value;
      applyFilters();
    });
  }

  const batchToggle = document.getElementById('batch-friendly-toggle');
  if (batchToggle) {
    batchToggle.addEventListener('change', (e) => {
      currentFilters.batchFriendly = e.target.checked;
      applyFilters();
    });
  }

  document.querySelectorAll('.meal-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.meal-type-btn').forEach(b => {
        b.classList.remove('bg-primary-100', 'text-primary-700', 'dark:bg-primary-900/50', 'dark:text-primary-300', 'border-primary-200', 'dark:border-primary-800');
        b.classList.add('bg-slate-100', 'text-slate-600', 'dark:bg-slate-800', 'dark:text-slate-400', 'border-slate-200', 'dark:border-slate-700');
      });
      btn.classList.remove('bg-slate-100', 'text-slate-600', 'dark:bg-slate-800', 'dark:text-slate-400', 'border-slate-200', 'dark:border-slate-700');
      btn.classList.add('bg-primary-100', 'text-primary-700', 'dark:bg-primary-900/50', 'dark:text-primary-300', 'border-primary-200', 'dark:border-primary-800');
      currentFilters.mealType = btn.dataset.type;
      applyFilters();
    });
  });

  document.querySelectorAll('.difficulty-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const isActive = btn.classList.contains('ring-2', 'ring-primary-500');
      document.querySelectorAll('.difficulty-btn').forEach(b => {
        b.classList.remove('ring-2', 'ring-primary-500', 'bg-primary-50', 'dark:bg-primary-900/50');
      });
      if (!isActive) {
        btn.classList.add('ring-2', 'ring-primary-500', 'bg-primary-50', 'dark:bg-primary-900/50');
        currentFilters.difficulty = btn.dataset.difficulty;
      } else {
        currentFilters.difficulty = null;
      }
      applyFilters();
    });
  });

  document.querySelectorAll('.dietary-tag').forEach(tag => {
    tag.addEventListener('click', () => {
      const tagName = tag.dataset.tag;
      const index = currentFilters.dietaryTags.indexOf(tagName);
      if (index > -1) {
        currentFilters.dietaryTags.splice(index, 1);
        tag.classList.remove('bg-primary-500', 'text-white', 'border-transparent');
        tag.classList.add('bg-white', 'text-slate-600', 'dark:bg-slate-800', 'dark:text-slate-300', 'border-slate-200', 'dark:border-slate-700');
      } else {
        currentFilters.dietaryTags.push(tagName);
        tag.classList.remove('bg-white', 'text-slate-600', 'dark:bg-slate-800', 'dark:text-slate-300', 'border-slate-200', 'dark:border-slate-700');
        tag.classList.add('bg-primary-500', 'text-white', 'border-transparent');
      }
      applyFilters();
    });
  });

  const closeModalBtn = document.getElementById('close-modal');
  if (closeModalBtn) {
    closeModalBtn.addEventListener('click', closeRecipeDetail);
  }

  const modalOverlay = document.getElementById('modal-overlay');
  if (modalOverlay) {
    modalOverlay.addEventListener('click', closeRecipeDetail);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeRecipeDetail();
    }
  });
}

async function loadRecipes() {
  try {
    const result = await fetchWithAuth('/api/recipes');
    if (result.success) {
      allRecipes = result.data;
    }
  } catch (error) {
    console.error('Failed to load recipes:', error);
    allRecipes = [];
  }
}

async function loadFavorites() {
  try {
    const result = await fetchWithAuth('/api/favorites');
    if (result.success) {
      favoriteStatuses = new Set(result.data.map(f => f.recipe_id));
    }
  } catch (error) {
    console.error('Failed to load favorites:', error);
  }
}

function applyFilters() {
  filteredRecipes = allRecipes.filter(recipe => {
    if (currentFilters.mealType !== 'All' && recipe.category !== currentFilters.mealType) {
      return false;
    }

    if (currentFilters.maxPrepTime !== null) {
      const totalTime = (recipe.prep_time || 0) + (recipe.cook_time || 0);
      if (totalTime > currentFilters.maxPrepTime) {
        return false;
      }
    }

    if (currentFilters.batchFriendly && !recipe.is_batch_friendly) {
      return false;
    }

    if (currentFilters.difficulty && recipe.difficulty !== currentFilters.difficulty) {
      return false;
    }

    if (currentFilters.searchQuery) {
      const query = currentFilters.searchQuery.toLowerCase();
      const nameMatch = recipe.name.toLowerCase().includes(query);
      const ingredientMatch = recipe.ingredient_names?.some(ing => ing.toLowerCase().includes(query));
      if (!nameMatch && !ingredientMatch) {
        return false;
      }
    }

    return true;
  });

  renderRecipeCards(filteredRecipes);
}

async function searchRecipes(query) {
  currentFilters.searchQuery = query;
  if (!query) {
    applyFilters();
    return;
  }

  try {
    const result = await fetchWithAuth(`/api/recipes/search?q=${encodeURIComponent(query)}`);
    if (result.success) {
      allRecipes = result.data;
      applyFilters();
    }
  } catch (error) {
    console.error('Search failed:', error);
  }
}

function renderRecipeCards(recipes) {
  const grid = document.getElementById('recipe-grid');
  if (!grid) return;

  if (recipes.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full flex flex-col items-center justify-center py-16 animate-fade-in">
        <svg class="w-24 h-24 text-slate-300 dark:text-slate-700 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M12 2a10 10 0 100 20 10 10 0 000-20z"/>
        </svg>
        <h3 class="text-xl font-semibold text-slate-700 dark:text-slate-300 mb-2">No recipes found</h3>
        <p class="text-slate-500 dark:text-slate-500 text-center max-w-sm">Try adjusting your filters or search terms to find what you're looking for.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = recipes.map((recipe, index) => {
    const totalTime = (recipe.prep_time || 0) + (recipe.cook_time || 0);
    const isFavorite = favoriteStatuses.has(recipe.id);
    const colors = mealTypeColors[recipe.category] || mealTypeColors.Lunch;
    const difficultyColor = difficultyColors[recipe.difficulty] || difficultyColors.Medium;

    return `
      <div class="recipe-card bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden animate-fade-in hover:shadow-lg cursor-pointer group"
           data-recipe-id="${recipe.id}"
           style="animation-delay: ${Math.min(index * 0.05, 0.3)}s">
        <div class="relative">
          <div class="aspect-video ${colors.bg} flex items-center justify-center">
            <svg class="w-16 h-16 ${colors.text} opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
            </svg>
          </div>
          <button class="absolute top-3 right-3 p-2 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm shadow-sm hover:scale-110 transition-transform favorite-btn"
                  data-recipe-id="${recipe.id}"
                  aria-label="Toggle favorite">
            <svg class="w-5 h-5 ${isFavorite ? 'text-red-500 fill-current' : 'text-slate-400 dark:text-slate-500'}" fill="${isFavorite ? 'currentColor' : 'none'}" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
            </svg>
          </button>
          ${recipe.is_batch_friendly ? `
            <div class="absolute top-3 left-3 px-2 py-1 rounded-full bg-primary-500 text-white text-xs font-medium">
              Batch Friendly
            </div>
          ` : ''}
          <div class="absolute bottom-3 left-3 flex gap-2">
            <span class="px-2 py-1 rounded-full ${colors.badge} text-white text-xs font-medium">
              ${recipe.category || 'Recipe'}
            </span>
          </div>
        </div>
        <div class="p-4">
          <h3 class="font-semibold text-slate-900 dark:text-white mb-2 line-clamp-1 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
            ${recipe.name}
          </h3>
          <div class="flex items-center gap-4 text-sm text-slate-600 dark:text-slate-400 mb-3">
            <div class="flex items-center gap-1">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              <span>${dateUtils.formatDuration(totalTime)}</span>
            </div>
            <div class="flex items-center gap-1">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z"/>
              </svg>
              <span>${recipe.calories || 'N/A'} cal</span>
            </div>
          </div>
          <div class="flex items-center justify-between">
            <span class="px-2 py-1 rounded-md text-xs font-medium ${difficultyColor}">
              ${recipe.difficulty || 'Medium'}
            </span>
            <div class="drag-handle cursor-grab active:cursor-grabbing p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                 draggable="true"
                 data-recipe-id="${recipe.id}">
              <svg class="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 8h16M4 16h16"/>
              </svg>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.favorite-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleRecipeFavorite(parseInt(btn.dataset.recipeId));
    });
  });

  grid.querySelectorAll('.recipe-card').forEach(card => {
    if (!card.querySelector('.favorite-btn:hover')) {
      card.addEventListener('click', () => {
        openRecipeDetail(parseInt(card.dataset.recipeId));
      });
    }
  });

  makeDraggable();
}

async function toggleRecipeFavorite(recipeId) {
  const isFavorite = favoriteStatuses.has(recipeId);
  
  try {
    const result = await fetchWithAuth('/api/favorites', {
      method: isFavorite ? 'DELETE' : 'POST',
      body: JSON.stringify({ recipe_id: recipeId })
    });

    if (result.success) {
      if (isFavorite) {
        favoriteStatuses.delete(recipeId);
        toast.success('Removed from favorites');
      } else {
        favoriteStatuses.add(recipeId);
        toast.success('Added to favorites');
      }
      renderRecipeCards(filteredRecipes);
    }
  } catch (error) {
    console.error('Failed to toggle favorite:', error);
    toast.error('Failed to update favorites');
  }
}

async function toggleFavorite(recipeId) {
  await toggleRecipeFavorite(recipeId);
}

async function openRecipeDetail(recipeId) {
  try {
    const result = await fetchWithAuth(`/api/recipes/${recipeId}`);
    if (result.success) {
      currentRecipe = result.data;
      renderRecipeModal(currentRecipe);
      document.getElementById('recipe-modal').classList.remove('hidden');
      document.body.style.overflow = 'hidden';
    }
  } catch (error) {
    console.error('Failed to load recipe details:', error);
    toast.error('Failed to load recipe details');
  }
}

function renderRecipeModal(recipe) {
  const modal = document.getElementById('recipe-modal-content');
  if (!modal) return;

  const totalTime = (recipe.prep_time || 0) + (recipe.cook_time || 0);
  const colors = mealTypeColors[recipe.category] || mealTypeColors.Lunch;
  const difficultyColor = difficultyColors[recipe.difficulty] || difficultyColors.Medium;

  modal.innerHTML = `
    <div class="flex flex-col lg:flex-row max-h-[85vh] overflow-hidden">
      <div class="w-full lg:w-1/3 ${colors.bg} p-6 flex flex-col items-center justify-center flex-shrink-0">
        <svg class="w-32 h-32 ${colors.text} opacity-50 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
        </svg>
        <h2 class="text-2xl font-bold text-slate-900 dark:text-white text-center">${recipe.name}</h2>
        <div class="flex flex-wrap gap-2 mt-4 justify-center">
          <span class="px-3 py-1 rounded-full ${colors.badge} text-white text-sm font-medium">
            ${recipe.category || 'Recipe'}
          </span>
          <span class="px-3 py-1 rounded-full ${difficultyColor} text-sm font-medium">
            ${recipe.difficulty || 'Medium'}
          </span>
          ${recipe.is_batch_friendly ? `
            <span class="px-3 py-1 rounded-full bg-primary-500 text-white text-sm font-medium">
              Batch Friendly
            </span>
          ` : ''}
        </div>
      </div>
      
      <div class="flex-1 p-6 overflow-y-auto bg-white dark:bg-slate-900">
        <div class="grid grid-cols-3 gap-4 mb-6">
          <div class="text-center p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
            <div class="text-2xl font-bold text-slate-900 dark:text-white">${recipe.prep_time || 0}m</div>
            <div class="text-xs text-slate-500 dark:text-slate-400">Prep</div>
          </div>
          <div class="text-center p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
            <div class="text-2xl font-bold text-slate-900 dark:text-white">${recipe.cook_time || 0}m</div>
            <div class="text-xs text-slate-500 dark:text-slate-400">Cook</div>
          </div>
          <div class="text-center p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
            <div class="text-2xl font-bold text-slate-900 dark:text-white">${totalTime}m</div>
            <div class="text-xs text-slate-500 dark:text-slate-400">Total</div>
          </div>
        </div>

        <div class="mb-6">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-lg font-semibold text-slate-900 dark:text-white">Servings</h3>
            <div class="flex items-center gap-2">
              <button id="decrease-servings" class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4"/>
                </svg>
              </button>
              <span id="servings-display" class="text-lg font-semibold text-slate-900 dark:text-white w-12 text-center">${recipe.servings || 4}</span>
              <button id="increase-servings" class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/>
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div class="grid md:grid-cols-2 gap-6 mb-6">
          <div>
            <h3 class="text-lg font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
              <svg class="w-5 h-5 text-primary-600 dark:text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/>
              </svg>
              Ingredients
            </h3>
            <ul id="ingredients-list" class="space-y-2">
              ${recipe.ingredients ? recipe.ingredients.map(ing => `
                <li class="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                  <svg class="w-4 h-4 text-primary-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/>
                  </svg>
                  <span>
                    <span class="font-medium">${ing.quantity} ${ing.unit}</span> ${ing.name}
                  </span>
                </li>
              `).join('') : '<li class="text-slate-500">No ingredients listed</li>'}
            </ul>
          </div>
          
          <div>
            <h3 class="text-lg font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
              <svg class="w-5 h-5 text-accent-600 dark:text-accent-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"/>
              </svg>
              Nutrition (per serving)
            </h3>
            <div class="grid grid-cols-2 gap-3">
              <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                <div class="text-xl font-bold text-slate-900 dark:text-white">${recipe.calories || 0}</div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Calories</div>
              </div>
              <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                <div class="text-xl font-bold text-primary-600 dark:text-primary-400">${recipe.protein || 0}g</div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Protein</div>
              </div>
              <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                <div class="text-xl font-bold text-accent-600 dark:text-accent-400">${recipe.carbs || 0}g</div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Carbs</div>
              </div>
              <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                <div class="text-xl font-bold text-blue-600 dark:text-blue-400">${recipe.fat || 0}g</div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Fat</div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <h3 class="text-lg font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
            <svg class="w-5 h-5 text-primary-600 dark:text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/>
            </svg>
            Instructions
          </h3>
          <div class="prose prose-sm dark:prose-invert max-w-none">
            ${recipe.instructions ? recipe.instructions.split('\n').map((step, i) => 
              step.trim() ? `<p class="mb-2 text-slate-700 dark:text-slate-300"><span class="font-semibold text-primary-600 dark:text-primary-400">${i + 1}.</span> ${step}</p>` : ''
            ).join('') : '<p class="text-slate-500">No instructions provided</p>'}
          </div>
        </div>
      </div>
    </div>
  `;

  const decreaseBtn = document.getElementById('decrease-servings');
  const increaseBtn = document.getElementById('increase-servings');
  if (decreaseBtn && increaseBtn) {
    decreaseBtn.addEventListener('click', () => scaleIngredients(-1));
    increaseBtn.addEventListener('click', () => scaleIngredients(1));
  }
}

function scaleIngredients(direction) {
  if (!currentRecipe) return;
  
  const servingsDisplay = document.getElementById('servings-display');
  if (!servingsDisplay) return;

  let currentServings = parseInt(servingsDisplay.textContent);
  const baseServings = currentRecipe.servings || 4;
  
  currentServings = Math.max(1, currentServings + direction);
  servingsDisplay.textContent = currentServings;

  const scaleFactor = currentServings / baseServings;
  const ingredientsList = document.getElementById('ingredients-list');
  
  if (ingredientsList && currentRecipe.ingredients) {
    ingredientsList.innerHTML = currentRecipe.ingredients.map(ing => {
      const scaledQuantity = (ing.quantity * scaleFactor).toFixed(ing.quantity % 1 === 0 ? 0 : 1);
      return `
        <li class="flex items-start gap-2 text-slate-700 dark:text-slate-300">
          <svg class="w-4 h-4 text-primary-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/>
          </svg>
          <span>
            <span class="font-medium">${scaledQuantity} ${ing.unit}</span> ${ing.name}
          </span>
        </li>
      `;
    }).join('');
  }
}

function closeRecipeDetail() {
  const modal = document.getElementById('recipe-modal');
  if (modal) {
    modal.classList.add('hidden');
    document.body.style.overflow = '';
    currentRecipe = null;
  }
}

function makeDraggable() {
  const dragHandles = document.querySelectorAll('.drag-handle');
  
  dragHandles.forEach(handle => {
    handle.addEventListener('dragstart', (e) => {
      const recipeId = handle.dataset.recipeId;
      const recipe = allRecipes.find(r => r.id === parseInt(recipeId));
      
      if (recipe) {
        e.dataTransfer.setData('application/json', JSON.stringify({
          type: 'recipe',
          id: recipe.id,
          name: recipe.name,
          category: recipe.category,
          prepTime: recipe.prep_time,
          cookTime: recipe.cook_time,
          calories: recipe.calories
        }));
        e.dataTransfer.effectAllowed = 'copy';
        
        handle.closest('.recipe-card').classList.add('dragging');
      }
    });

    handle.addEventListener('dragend', (e) => {
      handle.closest('.recipe-card')?.classList.remove('dragging');
    });
  });
}

document.addEventListener('DOMContentLoaded', initRecipes);