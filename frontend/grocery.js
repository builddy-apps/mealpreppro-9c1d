import { fetchWithAuth, toast, dateUtils, appState, darkMode } from './app.js';
import { checkAuthAndRedirect, isAuthenticated } from './auth-client.js';

let groceryList = [];
let pantryItems = [];
let checkedItems = new Set();
let matchPantry = false;

const SECTION_ORDER = ['Produce', 'Meat & Seafood', 'Dairy', 'Pantry', 'Frozen', 'Other'];

async function initGrocery() {
  if (!isAuthenticated()) {
    checkAuthAndRedirect(true);
    return;
  }

  loadCheckedState();
  setupEventListeners();
  await loadData();
}

function setupEventListeners() {
  const matchToggle = document.getElementById('match-pantry-toggle');
  if (matchToggle) {
    matchToggle.addEventListener('change', async (e) => {
      matchPantry = e.target.checked;
      await loadData();
    });
  }

  const exportBtn = document.getElementById('export-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', exportToClipboard);
  }

  const refreshBtn = document.getElementById('refresh-btn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', loadData);
  }
}

async function loadData() {
  showLoading(true);
  try {
    await Promise.all([fetchGroceryList(), fetchPantryItems()]);
    const aggregated = aggregateIngredients(groceryList);
    if (matchPantry) {
      matchPantryItems(aggregated);
    }
    const grouped = groupBySection(aggregated);
    renderGroceryList(grouped);
    updateSummaryStats(aggregated);
  } catch (error) {
    console.error('Failed to load grocery list:', error);
    showErrorState(error.message);
  } finally {
    showLoading(false);
  }
}

async function fetchGroceryList() {
  try {
    const result = await fetchWithAuth('/api/grocery-list');
    if (result.success) {
      groceryList = result.data.items || [];
      return groceryList;
    }
    throw new Error(result.error || 'Failed to fetch grocery list');
  } catch (error) {
    groceryList = [];
    throw error;
  }
}

async function fetchPantryItems() {
  try {
    const result = await fetchWithAuth('/api/pantry');
    if (result.success) {
      pantryItems = result.data || [];
      return pantryItems;
    }
    return [];
  } catch (error) {
    pantryItems = [];
    return [];
  }
}

function aggregateIngredients(meals) {
  const aggregated = {};

  meals.forEach(meal => {
    const { recipe, date, meal_type, servings } = meal;
    
    if (!recipe || !recipe.ingredients) return;

    const baseServings = recipe.servings || 1;
    const scaleFactor = servings ? servings / baseServings : 1;

    recipe.ingredients.forEach(ingredient => {
      const key = `${ingredient.name}-${ingredient.unit || ''}`;
      
      if (!aggregated[key]) {
        aggregated[key] = {
          id: key,
          name: ingredient.name,
          quantity: 0,
          unit: ingredient.unit || '',
          section: ingredient.section || 'Other',
          sources: []
        };
      }

      const scaledQuantity = (ingredient.quantity || 0) * scaleFactor;
      aggregated[key].quantity += scaledQuantity;
      
      aggregated[key].sources.push({
        recipeName: recipe.name,
        date: date,
        mealType: meal_type
      });
    });
  });

  Object.values(aggregated).forEach(item => {
    item.quantity = Math.round(item.quantity * 100) / 100;
  });

  return Object.values(aggregated);
}

function groupBySection(items) {
  const grouped = {};
  
  SECTION_ORDER.forEach(section => {
    grouped[section] = [];
  });

  items.forEach(item => {
    const section = item.section || 'Other';
    if (!grouped[section]) {
      grouped[section] = [];
    }
    grouped[section].push(item);
  });

  Object.keys(grouped).forEach(section => {
    grouped[section].sort((a, b) => a.name.localeCompare(b.name));
  });

  return grouped;
}

function matchPantryItems(items) {
  items.forEach(item => {
    const pantryMatch = pantryItems.find(pantryItem => {
      const normalizedName = pantryItem.name.toLowerCase().trim();
      const itemNormalizedName = item.name.toLowerCase().trim();
      return normalizedName === itemNormalizedName || 
             normalizedName.includes(itemNormalizedName) ||
             itemNormalizedName.includes(normalizedName);
    });

    if (pantryMatch && pantryMatch.quantity > 0) {
      const pantryQuantity = pantryMatch.quantity || 0;
      if (item.unit === pantryMatch.unit || (!item.unit && !pantryMatch.unit)) {
        item.quantity = Math.max(0, item.quantity - pantryQuantity);
        if (item.quantity > 0) {
          item.fromPantry = pantryQuantity;
        }
      } else {
        item.fromPantry = pantryQuantity;
      }
      
      if (item.quantity <= 0.01) {
        item.inPantry = true;
        item.quantity = 0;
      }
    }
  });

  return items.filter(item => item.quantity > 0 || !item.inPantry);
}

function renderGroceryList(grouped) {
  const container = document.getElementById('grocery-container');
  const emptyState = document.getElementById('empty-state');
  const summaryStats = document.getElementById('summary-stats');

  if (!container) return;

  const totalItems = Object.values(grouped).flat().filter(item => !item.inPantry).length;
  
  if (totalItems === 0) {
    container.innerHTML = '';
    container.classList.add('hidden');
    if (emptyState) emptyState.classList.remove('hidden');
    if (summaryStats) summaryStats.classList.add('hidden');
    return;
  }

  container.innerHTML = '';
  container.classList.remove('hidden');
  if (emptyState) emptyState.classList.add('hidden');
  if (summaryStats) summaryStats.classList.remove('hidden');

  SECTION_ORDER.forEach((section, index) => {
    const items = grouped[section];
    if (!items || items.length === 0) return;

    const sectionEl = renderSection(section, items, index);
    container.appendChild(sectionEl);
  });
}

function renderSection(section, items, index) {
  const sectionDiv = document.createElement('div');
  sectionDiv.className = `mb-6 animate-fade-in`;
  sectionDiv.style.animationDelay = `${index * 0.1}s`;
  sectionDiv.style.opacity = '0';

  const sectionHeader = document.createElement('h3');
  sectionHeader.className = 'text-lg font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2';
  sectionHeader.innerHTML = `
    <span class="w-2 h-2 rounded-full bg-primary-500"></span>
    ${section}
  `;
  sectionDiv.appendChild(sectionHeader);

  const itemsContainer = document.createElement('div');
  itemsContainer.className = 'bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm divide-y divide-slate-100 dark:divide-slate-800';

  items.forEach((item, itemIndex) => {
    if (item.inPantry) return;

    const itemEl = document.createElement('div');
    itemEl.className = `flex items-center gap-4 p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${checkedItems.has(item.id) ? 'bg-slate-50 dark:bg-slate-800/30' : ''}`;
    itemEl.style.animationDelay = `${(index * 0.1) + (itemIndex * 0.05)}s`;

    const isChecked = checkedItems.has(item.id);

    itemEl.innerHTML = `
      <input type="checkbox" 
             id="item-${item.id}" 
             class="w-5 h-5 rounded border-slate-300 dark:border-slate-700 text-primary-600 focus:ring-primary-500 bg-white dark:bg-slate-800 cursor-pointer transition-all"
             ${isChecked ? 'checked' : ''}>
      <div class="flex-1 min-w-0">
        <label for="item-${item.id}" 
               class="block text-sm font-medium text-slate-900 dark:text-white cursor-pointer ${isChecked ? 'line-through text-slate-400 dark:text-slate-500' : ''}">
          ${item.name}
        </label>
        ${item.fromPantry ? `
          <span class="text-xs text-accent-600 dark:text-accent-400">
            ${item.fromPantry} ${item.unit} in pantry
          </span>
        ` : ''}
      </div>
      <div class="text-right">
        <span class="text-sm font-medium text-slate-700 dark:text-slate-300 ${isChecked ? 'line-through text-slate-400 dark:text-slate-500' : ''}">
          ${formatQuantity(item.quantity)} ${item.unit}
        </span>
      </div>
    `;

    const checkbox = itemEl.querySelector('input[type="checkbox"]');
    checkbox.addEventListener('change', () => toggleItemChecked(item.id, itemEl));

    itemsContainer.appendChild(itemEl);
  });

  sectionDiv.appendChild(itemsContainer);
  return sectionDiv;
}

function formatQuantity(quantity) {
  if (quantity === 0) return '';
  const rounded = Math.round(quantity * 100) / 100;
  return rounded % 1 === 0 ? rounded.toString() : rounded.toFixed(2).replace(/\.?0+$/, '');
}

function toggleItemChecked(id, element) {
  if (checkedItems.has(id)) {
    checkedItems.delete(id);
    element.classList.remove('bg-slate-50', 'dark:bg-slate-800/30');
    element.querySelector('label').classList.remove('line-through', 'text-slate-400', 'dark:text-slate-500');
    element.querySelector('.text-right span').classList.remove('line-through', 'text-slate-400', 'dark:text-slate-500');
  } else {
    checkedItems.add(id);
    element.classList.add('bg-slate-50', 'dark:bg-slate-800/30');
    element.querySelector('label').classList.add('line-through', 'text-slate-400', 'dark:text-slate-500');
    element.querySelector('.text-right span').classList.add('line-through', 'text-slate-400', 'dark:text-slate-500');
  }
  
  updateCheckedState();
  updateSummaryStats();
}

function updateCheckedState() {
  try {
    localStorage.setItem('groceryCheckedItems', JSON.stringify([...checkedItems]));
  } catch (error) {
    console.error('Failed to save checked state:', error);
  }
}

function loadCheckedState() {
  try {
    const saved = localStorage.getItem('groceryCheckedItems');
    if (saved) {
      checkedItems = new Set(JSON.parse(saved));
    }
  } catch (error) {
    console.error('Failed to load checked state:', error);
    checkedItems = new Set();
  }
}

function updateSummaryStats(items) {
  const totalCountEl = document.getElementById('total-count');
  const remainingCountEl = document.getElementById('remaining-count');
  const checkedCountEl = document.getElementById('checked-count');
  const pantryCountEl = document.getElementById('pantry-count');

  const allItems = items || groceryList.flatMap(meal => meal.recipe?.ingredients || []);
  const total = allItems.length;
  const checked = checkedItems.size;
  const remaining = total - checked;
  const pantryMatched = pantryItems.length;

  if (totalCountEl) totalCountEl.textContent = total;
  if (remainingCountEl) remainingCountEl.textContent = remaining;
  if (checkedCountEl) checkedCountEl.textContent = checked;
  if (pantryCountEl) pantryCountEl.textContent = pantryMatched;
}

async function exportToClipboard() {
  try {
    const aggregated = aggregateIngredients(groceryList);
    if (matchPantry) {
      matchPantryItems(aggregated);
    }
    const grouped = groupBySection(aggregated);

    let text = '🛒 Grocery List\n';
    text += '================\n\n';
    text += `Generated: ${dateUtils.formatDate(new Date(), 'long')}\n\n`;

    SECTION_ORDER.forEach(section => {
      const items = grouped[section];
      if (!items || items.length === 0) return;

      text += `\n[${section}]\n`;
      text += '─'.repeat(20) + '\n';

      items.forEach(item => {
        if (item.inPantry) return;
        const checkbox = checkedItems.has(item.id) ? '☑' : '☐';
        text += `${checkbox} ${formatQuantity(item.quantity)} ${item.unit} ${item.name}\n`;
      });
    });

    text += '\n================\n';
    text += 'Generated by MealFlow 🍽️';

    await navigator.clipboard.writeText(text);
    toast.success('Grocery list copied to clipboard!');
  } catch (error) {
    console.error('Failed to export:', error);
    toast.error('Failed to copy to clipboard');
  }
}

function showLoading(show) {
  const loadingEl = document.getElementById('loading-state');
  const contentEl = document.getElementById('grocery-content');
  
  if (loadingEl) {
    loadingEl.classList.toggle('hidden', !show);
  }
  if (contentEl) {
    contentEl.classList.toggle('hidden', show);
  }
}

function showErrorState(message) {
  const container = document.getElementById('grocery-container');
  const emptyState = document.getElementById('empty-state');
  
  if (container) {
    container.innerHTML = '';
    container.classList.add('hidden');
  }
  
  if (emptyState) {
    emptyState.classList.remove('hidden');
    emptyState.querySelector('p').textContent = message || 'Unable to load grocery list';
  }
}

document.addEventListener('DOMContentLoaded', initGrocery);