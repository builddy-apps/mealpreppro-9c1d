import { fetchWithAuth, toast, dateUtils, debounce, appState, darkMode } from './app.js';
import { checkAuthAndRedirect } from './auth-client.js';

let currentWeekStart = dateUtils.getWeekStart();
let mealSlots = {};
let lazyWeekMode = false;
let isBatchPrepMode = false;
let dragData = null;
let recipePopover = null;

const mealTypeColors = {
  Breakfast: { bg: 'bg-breakfast-bg', text: 'text-breakfast-text', darkBg: 'dark:bg-breakfast-darkBg', darkText: 'dark:text-breakfast-darkText' },
  Lunch: { bg: 'bg-lunch-bg', text: 'text-lunch-text', darkBg: 'dark:bg-lunch-darkBg', darkText: 'dark:text-lunch-darkText' },
  Dinner: { bg: 'bg-dinner-bg', text: 'text-dinner-text', darkBg: 'dark:bg-dinner-darkBg', darkText: 'dark:text-dinner-darkText' },
  Snack: { bg: 'bg-snack-bg', text: 'text-snack-text', darkBg: 'dark:bg-snack-darkBg', darkText: 'dark:text-snack-darkText' }
};

const mealTypes = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

async function initCalendar() {
  checkAuthAndRedirect(true);
  setupEventListeners();
  await loadCurrentWeekPlan();
  renderCalendar();
  await loadRecipesSidebar();
}

function setupEventListeners() {
  document.getElementById('prev-week').addEventListener('click', () => navigateWeek(-1));
  document.getElementById('next-week').addEventListener('click', () => navigateWeek(1));
  document.getElementById('lazy-week-toggle').addEventListener('change', handleLazyWeekToggle);
  document.getElementById('smart-plan-btn').addEventListener('click', openSmartPlanModal);
  document.getElementById('close-modal').addEventListener('click', closeSmartPlanModal);
  document.getElementById('generate-plan-btn').addEventListener('click', generateSmartPlan);
  document.getElementById('batch-prep-toggle').addEventListener('change', handleBatchPrepToggle);
  document.getElementById('recipe-search').addEventListener('input', debounce(searchRecipes, 300));

  document.addEventListener('click', (e) => {
    if (recipePopover && !recipePopover.contains(e.target) && !e.target.closest('.meal-slot')) {
      closeRecipePopover();
    }
  });
}

function navigateWeek(direction) {
  currentWeekStart.setDate(currentWeekStart.getDate() + (direction * 7));
  renderCalendar();
  loadCurrentWeekPlan();
}

async function handleLazyWeekToggle(event) {
  lazyWeekMode = event.target.checked;
  await loadRecipesSidebar();
}

function handleBatchPrepToggle(event) {
  isBatchPrepMode = event.target.checked;
  renderCalendar();
}

async function loadCurrentWeekPlan() {
  try {
    const weekStartStr = dateUtils.toISODate(currentWeekStart);
    const result = await fetchWithAuth(`/api/meal-plans/current?week_start=${weekStartStr}`);
    
    if (result.success && result.data) {
      appState.setMealPlan(result.data);
      mealSlots = {};
      result.data.slots.forEach(slot => {
        const key = `${slot.date}-${slot.meal_type}`;
        mealSlots[key] = slot;
      });
    } else {
      mealSlots = {};
    }
    
    renderCalendar();
  } catch (error) {
    console.error('Failed to load meal plan:', error);
    mealSlots = {};
    renderCalendar();
  }
}

function openSmartPlanModal() {
  const user = appState.getUser();
  if (!user) return;

  const dietarySelect = document.getElementById('dietary-preference');
  dietarySelect.innerHTML = '<option value="">No Preference</option>';
  ['Keto', 'Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free', 'Low-Carb', 'Paleo'].forEach(diet => {
    const option = document.createElement('option');
    option.value = diet;
    option.textContent = diet;
    dietarySelect.appendChild(option);
  });

  document.getElementById('max-cook-time').value = 30;
  
  const modal = document.getElementById('smart-plan-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeSmartPlanModal() {
  const modal = document.getElementById('smart-plan-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function generateSmartPlan() {
  const dietaryPreference = document.getElementById('dietary-preference').value;
  const maxCookTime = parseInt(document.getElementById('max-cook-time').value) || 30;

  try {
    const weekStartStr = dateUtils.toISODate(currentWeekStart);
    const result = await fetchWithAuth('/api/meal-plans/smart-generate', {
      method: 'POST',
      body: JSON.stringify({
        week_start: weekStartStr,
        dietary_preferences: dietaryPreference,
        max_cook_time: maxCookTime,
        lazy_week: lazyWeekMode
      })
    });

    if (result.success) {
      toast.success('Smart plan generated!');
      await loadCurrentWeekPlan();
      closeSmartPlanModal();
    }
  } catch (error) {
    toast.error('Failed to generate smart plan');
  }
}

function renderCalendar() {
  const weekDates = dateUtils.getWeekDates(currentWeekStart);
  const weekendDays = [5, 6];
  const isWeekend = (dayIndex) => weekendDays.includes(dayIndex);

  const weekDisplay = document.getElementById('week-display');
  const start = weekDates[0];
  const end = weekDates[6];
  weekDisplay.textContent = `${dateUtils.formatDate(start, 'short')} - ${dateUtils.formatDate(end, 'short')}`;

  const calendarGrid = document.getElementById('calendar-grid');
  calendarGrid.innerHTML = '';

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  
  dayNames.forEach((day, index) => {
    const dayColumn = document.createElement('div');
    dayColumn.className = 'flex flex-col gap-2 animate-fade-in';
    dayColumn.style.animationDelay = `${index * 0.05}s`;

    const dayHeader = document.createElement('div');
    const isWeekendDay = isWeekend(index);
    const batchPrepHighlight = isBatchPrepMode && isWeekendDay ? 'ring-2 ring-accent-500' : '';
    
    dayHeader.className = `text-center py-2 rounded-t-lg ${mealTypeColors[index < 5 ? 'Lunch' : 'Dinner'].bg} ${batchPrepHighlight}`;
    dayHeader.innerHTML = `
      <div class="text-xs font-medium text-slate-600 dark:text-slate-700">${day}</div>
      <div class="text-lg font-bold text-slate-800 dark:text-slate-200">${weekDates[index].getDate()}</div>
    `;
    dayColumn.appendChild(dayHeader);

    mealTypes.forEach((mealType, mealIndex) => {
      const dateStr = dateUtils.toISODate(weekDates[index]);
      const slotId = `${dateStr}-${mealType}`;
      const slot = mealSlots[slotId];
      const colors = mealTypeColors[mealType];
      const slotIsWeekend = isBatchPrepMode && isWeekendDay;

      const slotEl = document.createElement('div');
      slotEl.className = `meal-slot drop-zone p-2 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 ${slotIsWeekend ? 'bg-accent-50/50 dark:bg-accent-950/20' : 'bg-white dark:bg-slate-900'} transition-all hover:border-primary-400 dark:hover:border-primary-500`;
      slotEl.dataset.date = dateStr;
      slotEl.dataset.mealType = mealType;

      slotEl.addEventListener('dragover', handleDragOver);
      slotEl.addEventListener('dragleave', handleDragLeave);
      slotEl.addEventListener('drop', handleDrop);
      slotEl.addEventListener('click', (e) => {
        if (slot && !e.target.closest('.recipe-card')) {
          showRecipePopover(slot.recipe, slotEl);
        }
      });

      if (slot && slot.recipe) {
        const recipe = slot.recipe;
        const totalTime = (recipe.prep_time || 0) + (recipe.cook_time || 0);
        
        slotEl.innerHTML = `
          <div class="recipe-card cursor-pointer ${colors.bg} ${colors.darkBg} ${colors.text} ${colors.darkText} p-2 rounded-lg shadow-sm hover:shadow-md transition-all hover:scale-105" data-recipe-id="${recipe.id}">
            <div class="text-xs font-semibold truncate">${recipe.name}</div>
            <div class="flex items-center gap-2 mt-1 text-xs opacity-75">
              <span>${dateUtils.formatDuration(totalTime)}</span>
              ${recipe.calories ? `<span>${recipe.calories} cal</span>` : ''}
            </div>
            <button class="delete-btn absolute top-1 right-1 p-1 rounded-full bg-red-500 text-white opacity-0 hover:opacity-100 transition-opacity" aria-label="Remove recipe">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>
        `;

        const deleteBtn = slotEl.querySelector('.delete-btn');
        deleteBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await removeMealSlot(slot.id, slotId);
        });
      } else {
        slotEl.innerHTML = `
          <div class="h-full flex items-center justify-center text-slate-400 dark:text-slate-600 text-sm">
            Drop recipe
          </div>
        `;
      }

      dayColumn.appendChild(slotEl);
    });

    calendarGrid.appendChild(dayColumn);
  });
}

function showRecipePopover(recipe, slotEl) {
  closeRecipePopover();

  const totalTime = (recipe.prep_time || 0) + (recipe.cook_time || 0);
  
  recipePopover = document.createElement('div');
  recipePopover.className = 'fixed z-50 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 p-4 min-w-[280px] max-w-sm animate-scale-in';
  recipePopover.innerHTML = `
    <div class="flex items-start justify-between mb-3">
      <h3 class="text-lg font-bold text-slate-900 dark:text-white">${recipe.name}</h3>
      <button class="close-popover p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
    </div>
    <div class="space-y-2 text-sm text-slate-600 dark:text-slate-400">
      <div class="flex items-center gap-2">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        <span>${dateUtils.formatDuration(totalTime)} total time</span>
      </div>
      ${recipe.calories ? `
      <div class="flex items-center gap-2">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z"/></svg>
        <span>${recipe.calories} calories</span>
      </div>` : ''}
      <div class="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
        ${recipe.protein ? `<div class="text-center"><div class="font-semibold text-primary-600 dark:text-primary-400">${recipe.protein}g</div><div class="text-xs">Protein</div></div>` : ''}
        ${recipe.carbs ? `<div class="text-center"><div class="font-semibold text-blue-600 dark:text-blue-400">${recipe.carbs}g</div><div class="text-xs">Carbs</div></div>` : ''}
        ${recipe.fat ? `<div class="text-center"><div class="font-semibold text-accent-600 dark:text-accent-400">${recipe.fat}g</div><div class="text-xs">Fat</div></div>` : ''}
      </div>
    </div>
    <a href="recipes.html" class="mt-4 block w-full text-center px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-medium transition-colors">
      View Full Recipe
    </a>
  `;

  const rect = slotEl.getBoundingClientRect();
  recipePopover.style.top = `${rect.bottom + 8}px`;
  recipePopover.style.left = `${Math.min(rect.left, window.innerWidth - 300)}px`;

  recipePopover.querySelector('.close-popover').addEventListener('click', closeRecipePopover);
  document.body.appendChild(recipePopover);
}

function closeRecipePopover() {
  if (recipePopover) {
    recipePopover.remove();
    recipePopover = null;
  }
}

async function loadRecipesSidebar() {
  try {
    const filters = new URLSearchParams();
    if (lazyWeekMode) {
      filters.append('max_prep_time', '30');
    }
    if (isBatchPrepMode) {
      filters.append('batch_friendly', 'true');
    }

    const result = await fetchWithAuth(`/api/recipes?${filters}`);
    
    if (result.success) {
      renderRecipeCards(result.data);
    }
  } catch (error) {
    console.error('Failed to load recipes:', error);
  }
}

function renderRecipeCards(recipes) {
  const container = document.getElementById('recipe-list');
  container.innerHTML = '';

  if (!recipes || recipes.length === 0) {
    container.innerHTML = `
      <div class="text-center py-8 text-slate-500 dark:text-slate-400">
        <svg class="w-12 h-12 mx-auto mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
        <p>No recipes found</p>
        <p class="text-sm">Try adjusting your filters</p>
      </div>
    `;
    return;
  }

  recipes.forEach((recipe, index) => {
    const card = document.createElement('div');
    const totalTime = (recipe.prep_time || 0) + (recipe.cook_time || 0);
    const colors = mealTypeColors[recipe.category] || mealTypeColors.Lunch;
    
    card.className = `recipe-card bg-white dark:bg-slate-900 rounded-lg p-3 shadow-sm hover:shadow-md transition-all hover:scale-105 cursor-grab active:cursor-grabbing border border-slate-200 dark:border-slate-800 animate-slide-up`;
    card.style.animationDelay = `${index * 0.05}s`;
    card.draggable = true;
    card.dataset.recipeId = recipe.id;
    card.dataset.recipe = JSON.stringify(recipe);

    card.innerHTML = `
      <div class="flex items-start gap-3">
        <div class="flex-shrink-0 w-10 h-10 ${colors.bg} ${colors.darkBg} rounded-lg flex items-center justify-center">
          <svg class="w-5 h-5 ${colors.text} ${colors.darkText}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
        </div>
        <div class="flex-1 min-w-0">
          <h4 class="font-semibold text-slate-900 dark:text-white text-sm truncate">${recipe.name}</h4>
          <div class="flex items-center gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span>${dateUtils.formatDuration(totalTime)}</span>
            ${recipe.calories ? `<span>• ${recipe.calories} cal</span>` : ''}
          </div>
        </div>
      </div>
      ${recipe.is_batch_friendly ? `<div class="mt-2 flex items-center gap-1 text-xs text-accent-600 dark:text-accent-400"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/></svg>Batch Prep</div>` : ''}
    `;

    card.addEventListener('dragstart', handleDragStart);
    card.addEventListener('dragend', handleDragEnd);
    card.addEventListener('click', () => {
      window.location.href = `recipes.html?recipe=${recipe.id}`;
    });

    container.appendChild(card);
  });
}

function handleDragStart(event) {
  dragData = JSON.parse(event.target.dataset.recipe);
  event.target.classList.add('dragging');
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', JSON.stringify(dragData));
}

function handleDragEnd(event) {
  event.target.classList.remove('dragging');
  dragData = null;
  
  document.querySelectorAll('.drop-zone').forEach(zone => {
    zone.classList.remove('drag-over');
  });
}

function handleDragOver(event) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  event.currentTarget.classList.add('drag-over');
}

function handleDragLeave(event) {
  event.currentTarget.classList.remove('drag-over');
}

function handleDrop(event) {
  event.preventDefault();
  event.currentTarget.classList.remove('drag-over');

  if (!dragData) return;

  const date = event.currentTarget.dataset.date;
  const mealType = event.currentTarget.dataset.mealType;

  assignRecipeToSlot(dragData, date, mealType);
}

const debouncedSave = debounce(async (date, mealType, recipe) => {
  await saveMealSlot(date, mealType, recipe);
}, 500);

async function assignRecipeToSlot(recipe, date, mealType) {
  const key = `${date}-${mealType}`;
  
  mealSlots[key] = {
    date,
    meal_type: mealType,
    recipe,
    servings: recipe.servings || 4
  };

  renderCalendar();
  debouncedSave(date, mealType, recipe);
}

async function saveMealSlot(date, mealType, recipe) {
  try {
    const weekStartStr = dateUtils.toISODate(currentWeekStart);
    const plan = appState.getMealPlan();
    
    const existingSlot = Object.values(mealSlots).find(
      s => s.date === date && s.meal_type === mealType
    );

    const url = existingSlot?.id 
      ? `/api/meal-plans/slots/${existingSlot.id}`
      : '/api/meal-plans/slots';
    
    const method = existingSlot?.id ? 'PUT' : 'POST';

    const result = await fetchWithAuth(url, {
      method,
      body: JSON.stringify({
        meal_plan_id: plan?.id,
        recipe_id: recipe.id,
        date,
        meal_type: mealType,
        servings: recipe.servings || 4
      })
    });

    if (result.success) {
      toast.success('Meal saved!');
      if (result.data) {
        mealSlots[key] = { ...mealSlots[key], id: result.data.id };
      }
    }
  } catch (error) {
    toast.error('Failed to save meal');
  }
}

async function removeMealSlot(slotId, key) {
  try {
    if (slotId) {
      await fetchWithAuth(`/api/meal-plans/slots/${slotId}`, { method: 'DELETE' });
    }
    
    delete mealSlots[key];
    renderCalendar();
    toast.success('Meal removed');
  } catch (error) {
    toast.error('Failed to remove meal');
  }
}

async function searchRecipes(event) {
  const query = event.target.value.trim();
  
  try {
    const filters = new URLSearchParams();
    if (query) filters.append('search', query);
    if (lazyWeekMode) filters.append('max_prep_time', '30');
    if (isBatchPrepMode) filters.append('batch_friendly', 'true');

    const result = await fetchWithAuth(`/api/recipes?${filters}`);
    
    if (result.success) {
      renderRecipeCards(result.data);
    }
  } catch (error) {
    console.error('Search failed:', error);
  }
}

function updateActiveNavLink() {
  const navLinks = document.querySelectorAll('.nav-link');
  navLinks.forEach(link => {
    if (link.getAttribute('href') === 'calendar.html') {
      link.classList.add('bg-primary-50', 'dark:bg-primary-950/50', 'text-primary-600', 'dark:text-primary-400');
      link.classList.remove('text-slate-600', 'dark:text-slate-400');
    } else {
      link.classList.remove('bg-primary-50', 'dark:bg-primary-950/50', 'text-primary-600', 'dark:text-primary-400');
      link.classList.add('text-slate-600', 'dark:text-slate-400');
    }
  });
}

document.getElementById('menu-toggle')?.addEventListener('click', () => {
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('-translate-x-full');
});

darkMode.init();
updateActiveNavLink();
initCalendar();