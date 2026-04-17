import express from 'express';
import cors from 'cors';
import db, { query } from './db.js';
import { hashPassword, comparePassword, generateToken, authenticateToken, optionalAuth, getUserIdFromToken } from './auth.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('frontend'));

app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

app.get('/api/health', (req, res) => res.json({ success: true, status: 'ok' }));

app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name, dietary_preferences } = req.body;
    if (!email || !password || !name) {
      return res.status(400).json({ success: false, error: 'Email, password, and name required' });
    }
    const existing = query.get('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      return res.status(409).json({ success: false, error: 'Email already registered' });
    }
    const password_hash = await hashPassword(password);
    const result = query.run(
      'INSERT INTO users (email, password_hash, name, dietary_preferences) VALUES (?, ?, ?, ?)',
      [email, password_hash, name, dietary_preferences || null]
    );
    const token = generateToken(result.lastInsertRowid, email);
    res.json({ success: true, data: { token, user: { id: result.lastInsertRowid, email, name, dietary_preferences } } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password required' });
    }
    const user = query.get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user || !(await comparePassword(password, user.password_hash))) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }
    const token = generateToken(user.id, user.email);
    res.json({ success: true, data: { token, user: { id: user.id, email: user.email, name: user.name, dietary_preferences: user.dietary_preferences } } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
  const user = query.get('SELECT id, email, name, dietary_preferences FROM users WHERE id = ?', [req.user.userId]);
  if (!user) return res.status(404).json({ success: false, error: 'User not found' });
  res.json({ success: true, data: user });
});

app.get('/api/recipes', optionalAuth, (req, res) => {
  const { meal_type, max_prep_time, batch_friendly, difficulty, dietary_tags, search } = req.query;
  let sql = 'SELECT r.*, GROUP_CONCAT(DISTINCT ri.name) as ingredient_names FROM recipes r LEFT JOIN recipe_ingredients ri ON r.id = ri.recipe_id WHERE 1=1';
  const params = [];
  if (meal_type) { sql += ' AND r.category = ?'; params.push(meal_type); }
  if (max_prep_time) { sql += ' AND (r.prep_time + COALESCE(r.cook_time, 0)) <= ?'; params.push(max_prep_time); }
  if (batch_friendly === 'true') { sql += ' AND r.is_batch_friendly = 1'; }
  if (difficulty) { sql += ' AND r.difficulty = ?'; params.push(difficulty); }
  if (search) { sql += ' AND r.name LIKE ?'; params.push(`%${search}%`); }
  sql += ' GROUP BY r.id ORDER BY r.name';
  const recipes = query.all(sql, params).map(r => ({ ...r, ingredient_names: r.ingredient_names ? r.ingredient_names.split(',') : [] }));
  res.json({ success: true, data: recipes });
});

app.get('/api/recipes/:id', optionalAuth, (req, res) => {
  const recipe = query.get('SELECT * FROM recipes WHERE id = ?', [req.params.id]);
  if (!recipe) return res.status(404).json({ success: false, error: 'Recipe not found' });
  const ingredients = query.all('SELECT * FROM recipe_ingredients WHERE recipe_id = ?', [req.params.id]);
  res.json({ success: true, data: { ...recipe, ingredients } });
});

app.post('/api/recipes', authenticateToken, (req, res) => {
  const { name, prep_time, cook_time, servings, calories, protein, carbs, fat, instructions, is_batch_friendly, difficulty, category, ingredients } = req.body;
  const result = query.run(
    'INSERT INTO recipes (name, prep_time, cook_time, servings, calories, protein, carbs, fat, instructions, is_batch_friendly, difficulty, category) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [name, prep_time, cook_time, servings, calories, protein, carbs, fat, instructions, is_batch_friendly ? 1 : 0, difficulty, category]
  );
  if (ingredients?.length) {
    const insertIng = db.prepare('INSERT INTO recipe_ingredients (recipe_id, name, quantity, unit, section) VALUES (?, ?, ?, ?, ?)');
    ingredients.forEach(ing => insertIng.run(result.lastInsertRowid, ing.name, ing.quantity, ing.unit, ing.section));
  }
  res.json({ success: true, data: { id: result.lastInsertRowid } });
});

app.get('/api/recipes/search', optionalAuth, (req, res) => {
  const { q } = req.query;
  const recipes = query.all('SELECT * FROM recipes WHERE name LIKE ? OR instructions LIKE ?', [`%${q}%`, `%${q}%`]);
  res.json({ success: true, data: recipes });
});

function getWeekStart(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff)).toISOString().split('T')[0];
}

app.get('/api/meal-plans/current', authenticateToken, (req, res) => {
  const weekStart = getWeekStart();
  let plan = query.get('SELECT * FROM meal_plans WHERE user_id = ? AND week_start = ?', [req.user.userId, weekStart]);
  if (!plan) {
    const result = query.run('INSERT INTO meal_plans (user_id, week_start) VALUES (?, ?)', [req.user.userId, weekStart]);
    plan = query.get('SELECT * FROM meal_plans WHERE id = ?', [result.lastInsertRowid]);
  }
  const slots = query.all('SELECT ms.*, r.name as recipe_name, r.calories, r.protein, r.carbs, r.fat FROM meal_slots ms JOIN recipes r ON ms.recipe_id = r.id WHERE ms.meal_plan_id = ?', [plan.id]);
  res.json({ success: true, data: { plan, slots } });
});

app.post('/api/meal-plans/smart-generate', authenticateToken, (req, res) => {
  const { dietary_preferences, max_cook_time, servings } = req.body;
  const weekStart = getWeekStart();
  const planResult = query.run('INSERT OR IGNORE INTO meal_plans (user_id, week_start) VALUES (?, ?)', [req.user.userId, weekStart]);
  const plan = query.get('SELECT * FROM meal_plans WHERE user_id = ? AND week_start = ?', [req.user.userId, weekStart]);
  query.run('DELETE FROM meal_slots WHERE meal_plan_id = ?', [plan.id]);
  const mealTypes = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
  const insertSlot = db.prepare('INSERT INTO meal_slots (meal_plan_id, recipe_id, date, meal_type, servings) VALUES (?, ?, ?, ?, ?)');
  for (let i = 0; i < 7; i++) {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + i);
    const dateStr = date.toISOString().split('T')[0];
    mealTypes.forEach(type => {
      let sql = 'SELECT id FROM recipes WHERE category = ? OR category IS NULL';
      const params = [type];
      if (max_cook_time) { sql += ' AND (prep_time + COALESCE(cook_time, 0)) <= ?'; params.push(max_cook_time); }
      sql += ' ORDER BY RANDOM() LIMIT 1';
      const recipe = query.get(sql, params);
      if (recipe) insertSlot.run(plan.id, recipe.id, dateStr, type, servings || 4);
    });
  }
  res.json({ success: true, data: { plan_id: plan.id } });
});

app.post('/api/meal-plans/slots', authenticateToken, (req, res) => {
  const { recipe_id, date, meal_type, servings } = req.body;
  const weekStart = getWeekStart(date);
  let plan = query.get('SELECT * FROM meal_plans WHERE user_id = ? AND week_start = ?', [req.user.userId, weekStart]);
  if (!plan) {
    const result = query.run('INSERT INTO meal_plans (user_id, week_start) VALUES (?, ?)', [req.user.userId, weekStart]);
    plan = query.get('SELECT * FROM meal_plans WHERE id = ?', [result.lastInsertRowid]);
  }
  const result = query.run('INSERT INTO meal_slots (meal_plan_id, recipe_id, date, meal_type, servings) VALUES (?, ?, ?, ?, ?)', [plan.id, recipe_id, date, meal_type, servings]);
  res.json({ success: true, data: { id: result.lastInsertRowid } });
});

app.put('/api/meal-plans/slots/:id', authenticateToken, (req, res) => {
  const { recipe_id, servings } = req.body;
  query.run('UPDATE meal_slots SET recipe_id = ?, servings = ? WHERE id = ?', [recipe_id, servings, req.params.id]);
  res.json({ success: true });
});

app.delete('/api/meal-plans/slots/:id', authenticateToken, (req, res) => {
  query.run('DELETE FROM meal_slots WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.get('/api/grocery-list', authenticateToken, (req, res) => {
  const weekStart = getWeekStart();
  const plan = query.get('SELECT * FROM meal_plans WHERE user_id = ? AND week_start = ?', [req.user.userId, weekStart]);
  if (!plan) return res.json({ success: true, data: [] });
  const items = query.all(`
    SELECT ri.name, ri.quantity, ri.unit, ri.section, ms.date, ms.meal_type, ms.servings, r.servings as recipe_servings
    FROM meal_slots ms
    JOIN recipes r ON ms.recipe_id = r.id
    JOIN recipe_ingredients ri ON r.id = ri.recipe_id
    WHERE ms.meal_plan_id = ?
  `, [plan.id]);
  const pantry = query.all('SELECT name, quantity, unit FROM pantry_items WHERE user_id = ?', [req.user.userId]);
  const grouped = {};
  items.forEach(item => {
    const scaledQty = (item.quantity * item.servings) / item.recipe_servings;
    const key = `${item.name}|${item.unit}`;
    if (!grouped[key]) grouped[key] = { name: item.name, quantity: 0, unit: item.unit, section: item.section, sources: [] };
    grouped[key].quantity += scaledQty;
    grouped[key].sources.push({ date: item.date, meal_type: item.meal_type });
  });
  Object.values(grouped).forEach(g => {
    const pantryItem = pantry.find(p => p.name.toLowerCase() === g.name.toLowerCase() && p.unit === g.unit);
    if (pantryItem) g.quantity -= pantryItem.quantity;
  });
  res.json({ success: true, data: Object.values(grouped).filter(g => g.quantity > 0).sort((a, b) => (a.section || '').localeCompare(b.section || '')) });
});

app.post('/api/grocery-list/export', authenticateToken, (req, res) => {
  const weekStart = getWeekStart();
  const plan = query.get('SELECT * FROM meal_plans WHERE user_id = ? AND week_start = ?', [req.user.userId, weekStart]);
  if (!plan) return res.json({ success: true, data: { text: '' } });
  const items = query.all(`
    SELECT ri.name, ri.quantity, ri.unit, ri.section, ms.date, ms.meal_type, ms.servings, r.servings as recipe_servings
    FROM meal_slots ms JOIN recipes r ON ms.recipe_id = r.id JOIN recipe_ingredients ri ON r.id = ri.recipe_id WHERE ms.meal_plan_id = ?
  `, [plan.id]);
  const sections = {};
  items.forEach(item => {
    if (!sections[item.section]) sections[item.section] = [];
    const qty = (item.quantity * item.servings) / item.recipe_servings;
    sections[item.section].push(`- ${qty} ${item.unit} ${item.name}`);
  });
  const text = Object.entries(sections).map(([sec, items]) => `${sec}\n${items.join('\n')}`).join('\n\n');
  res.json({ success: true, data: { text } });
});

app.get('/api/pantry', authenticateToken, (req, res) => {
  const items = query.all('SELECT * FROM pantry_items WHERE user_id = ? ORDER BY expiry_date ASC', [req.user.userId]);
  res.json({ success: true, data: items });
});

app.post('/api/pantry', authenticateToken, (req, res) => {
  const { name, quantity, unit, expiry_date, category } = req.body;
  const result = query.run('INSERT INTO pantry_items (user_id, name, quantity, unit, expiry_date, category) VALUES (?, ?, ?, ?, ?, ?)', [req.user.userId, name, quantity, unit, expiry_date, category]);
  res.json({ success: true, data: { id: result.lastInsertRowid } });
});

app.put('/api/pantry/:id', authenticateToken, (req, res) => {
  const { name, quantity, unit, expiry_date, category } = req.body;
  query.run('UPDATE pantry_items SET name = ?, quantity = ?, unit = ?, expiry_date = ?, category = ? WHERE id = ?', [name, quantity, unit, expiry_date, category, req.params.id]);
  res.json({ success: true });
});

app.delete('/api/pantry/:id', authenticateToken, (req, res) => {
  query.run('DELETE FROM pantry_items WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.get('/api/nutrition/summary', authenticateToken, (req, res) => {
  const weekStart = getWeekStart();
  const plan = query.get('SELECT * FROM meal_plans WHERE user_id = ? AND week_start = ?', [req.user.userId, weekStart]);
  if (!plan) return res.json({ success: true, data: { daily: [] } });
  const daily = query.all(`
    SELECT ms.date, SUM(r.calories * ms.servings / r.servings) as calories, SUM(r.protein * ms.servings / r.servings) as protein, SUM(r.carbs * ms.servings / r.servings) as carbs, SUM(r.fat * ms.servings / r.servings) as fat
    FROM meal_slots ms JOIN recipes r ON ms.recipe_id = r.id WHERE ms.meal_plan_id = ? GROUP BY ms.date ORDER BY ms.date
  `, [plan.id]);
  res.json({ success: true, data: { daily } });
});

app.get('/api/nutrition/daily/:date', authenticateToken, (req, res) => {
  const { date } = req.params;
  const plan = query.get('SELECT * FROM meal_plans WHERE user_id = ? AND week_start = ?', [req.user.userId, getWeekStart(date)]);
  if (!plan) return res.json({ success: true, data: { meals: [], totals: {} } });
  const meals = query.all('SELECT ms.*, r.name, r.calories, r.protein, r.carbs, r.fat FROM meal_slots ms JOIN recipes r ON ms.recipe_id = r.id WHERE ms.meal_plan_id = ? AND ms.date = ?', [plan.id, date]);
  const totals = meals.reduce((acc, m) => ({ calories: acc.calories + m.calories, protein: acc.protein + m.protein, carbs: acc.carbs + m.carbs, fat: acc.fat + m.fat }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
  res.json({ success: true, data: { meals, totals } });
});

app.get('/api/favorites', authenticateToken, (req, res) => {
  const { collection } = req.query;
  let sql = 'SELECT f.*, r.name, r.category, r.prep_time, r.cook_time, r.calories, r.is_batch_friendly FROM favorites f JOIN recipes r ON f.recipe_id = r.id WHERE f.user_id = ?';
  const params = [req.user.userId];
  if (collection) { sql += ' AND f.collection_name = ?'; params.push(collection); }
  const favorites = query.all(sql, params);
  res.json({ success: true, data: favorites });
});

app.post('/api/favorites', authenticateToken, (req, res) => {
  const { recipe_id, collection_name } = req.body;
  try {
    const result = query.run('INSERT OR IGNORE INTO favorites (user_id, recipe_id, collection_name) VALUES (?, ?, ?)', [req.user.userId, recipe_id, collection_name || 'Favorites']);
    res.json({ success: true, data: { id: result.lastInsertRowid } });
  } catch (err) {
    res.status(409).json({ success: false, error: 'Already in favorites' });
  }
});

app.delete('/api/favorites/:id', authenticateToken, (req, res) => {
  query.run('DELETE FROM favorites WHERE id = ? AND user_id = ?', [req.params.id, req.user.userId]);
  res.json({ success: true });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Not found' });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));