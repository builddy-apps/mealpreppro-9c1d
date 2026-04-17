import Database from 'better-sqlite3';
import fs from 'fs';
import crypto from 'crypto';

// Create data directory if it doesn't exist
fs.mkdirSync('./data', { recursive: true });

const db = new Database('./data/app.db');

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Check if data already exists
const count = db.prepare('SELECT COUNT(*) as count FROM users').get();
if (count.count > 0) {
  console.log('Data already seeded, skipping...');
  process.exit(0);
}

// Helper function to generate password hash
function generatePasswordHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return salt + ':' + hash;
}

// Helper function to get date offset from now
function daysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

// Helper function to get future date
function daysFromNow(days) {
  return new Date(Date.now() + days * 86400000).toISOString().split('T')[0];
}

// Get Monday of current week
function getWeekStart(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  return monday.toISOString().split('T')[0];
}

const seedData = db.transaction(() => {
  // ==================== USERS ====================
  const insertUser = db.prepare(`
    INSERT INTO users (email, password_hash, name, dietary_preferences, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  const password123 = generatePasswordHash('password123');

  insertUser.run(
    'sarah.chen@email.com',
    password123,
    'Sarah Chen',
    'vegetarian',
    daysAgo(25)
  );

  insertUser.run(
    'm.johnson@email.com',
    password123,
    'Marcus Johnson',
    'keto',
    daysAgo(18)
  );

  insertUser.run(
    'elena.r@email.com',
    password123,
    'Elena Rodriguez',
    null,
    daysAgo(12)
  );

  // ==================== HOUSEHOLDS ====================
  const insertHousehold = db.prepare(`
    INSERT INTO households (name, created_at)
    VALUES (?, ?)
  `);

  insertHousehold.run('Chen-Rodriguez Household', daysAgo(15));

  const insertHouseholdMember = db.prepare(`
    INSERT INTO household_members (household_id, user_id, role)
    VALUES (?, ?, ?)
  `);

  insertHouseholdMember.run(1, 1, 'admin');
  insertHouseholdMember.run(1, 3, 'member');

  // ==================== RECIPES ====================
  const insertRecipe = db.prepare(`
    INSERT INTO recipes (name, prep_time, cook_time, servings, calories, protein, carbs, fat, instructions, is_batch_friendly, difficulty, category, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Breakfast recipes
  insertRecipe.run(
    'Overnight Oats with Berries',
    10, 0, 2, 380, 14.2, 52.0, 12.5,
    '1. Mix oats, milk, chia seeds, and honey in a jar\n2. Stir well and refrigerate overnight\n3. Top with fresh berries and nuts before serving',
    1, 'easy', 'breakfast', daysAgo(20)
  );

  insertRecipe.run(
    'Avocado Toast with Poached Egg',
    5, 10, 1, 420, 16.8, 34.0, 25.2,
    '1. Toast sourdough bread until golden\n2. Mash avocado with lemon juice, salt, and pepper\n3. Poach eggs in simmering water for 3-4 minutes\n4. Spread avocado on toast and top with poached egg',
    0, 'medium', 'breakfast', daysAgo(19)
  );

  insertRecipe.run(
    'Greek Yogurt Parfait',
    5, 0, 1, 310, 18.5, 42.0, 8.2,
    '1. Layer Greek yogurt in a glass\n2. Add granola and mixed berries\n3. Drizzle with honey\n4. Repeat layers and top with a few berries',
    0, 'easy', 'breakfast', daysAgo(18)
  );

  insertRecipe.run(
    'Green Smoothie Bowl',
    15, 0, 1, 290, 12.0, 48.0, 6.5,
    '1. Blend spinach, banana, mango, and almond milk until thick\n2. Pour into a bowl\n3. Top with sliced banana, coconut flakes, and hemp seeds',
    0, 'easy', 'breakfast', daysAgo(15)
  );

  insertRecipe.run(
    'Egg Muffin Cups',
    15, 25, 6, 145, 10.2, 2.5, 9.8,
    '1. Preheat oven to 375°F\n2. Whisk eggs with salt, pepper, and milk\n3. Add diced vegetables and cheese\n4. Pour into greased muffin tin\n5. Bake for 20-25 minutes until set',
    1, 'easy', 'breakfast', daysAgo(14)
  );

  // Lunch recipes
  insertRecipe.run(
    'Mediterranean Quinoa Bowl',
    20, 15, 2, 485, 22.0, 58.0, 18.5,
    '1. Cook quinoa according to package directions\n2. Dice cucumber, tomatoes, and red onion\n3. Mix with chickpeas, olives, and feta cheese\n4. Make dressing with olive oil, lemon juice, and herbs\n5. Assemble bowls and drizzle with dressing',
    1, 'easy', 'lunch', daysAgo(17)
  );

  insertRecipe.run(
    'Chicken Caesar Wrap',
    10, 0, 1, 520, 35.0, 38.0, 24.0,
    '1. Slice grilled chicken breast\n2. Chop romaine lettuce\n3. Mix with Caesar dressing and parmesan\n4. Wrap in a flour tortilla\n5. Cut in half and serve',
    0, 'easy', 'lunch', daysAgo(16)
  );

  insertRecipe.run(
    'Lentil Vegetable Soup',
    15, 35, 4, 285, 16.0, 42.0, 5.2,
    '1. Sauté onions, carrots, and celery in olive oil\n2. Add garlic, cumin, and paprika\n3. Add lentils, broth, and diced tomatoes\n4. Simmer for 30 minutes until lentils are tender\n5. Season with salt, pepper, and lemon juice',
    1, 'easy', 'lunch', daysAgo(13)
  );

  insertRecipe.run(
    'Turkey and Avocado Club Sandwich',
    10, 0, 1, 580, 32.0, 42.0, 28.5,
    '1. Toast three slices of whole grain bread\n2. Layer turkey, bacon, lettuce, and tomato\n3. Add sliced avocado and mayo\n4. Stack into a triple-decker sandwich\n5. Secure with toothpicks and cut into quarters',
    0, 'easy', 'lunch', daysAgo(11)
  );

  insertRecipe.run(
    'Asian Sesame Slaw',
    15, 0, 4, 195, 8.5, 22.0, 9.0,
    '1. Shred cabbage, carrots, and bell peppers\n2. Make dressing with sesame oil, rice vinegar, and soy sauce\n3. Add shredded chicken or tofu\n4. Toss everything together\n5. Top with sesame seeds and green onions',
    1, 'easy', 'lunch', daysAgo(10)
  );

  // Dinner recipes
  insertRecipe.run(
    'Baked Salmon with Roasted Vegetables',
    10, 25, 2, 520, 42.0, 28.0, 24.5,
    '1. Preheat oven to 400°F\n2. Season salmon with lemon, dill, salt, and pepper\n3. Toss broccoli and sweet potatoes with olive oil\n4. Roast vegetables for 15 minutes\n5. Add salmon and cook for 12-15 more minutes',
    0, 'medium', 'dinner', daysAgo(22)
  );

  insertRecipe.run(
    'Pasta Primavera',
    15, 20, 4, 480, 16.0, 68.0, 15.0,
    '1. Cook pasta according to package directions\n2. Sauté zucchini, bell peppers, and cherry tomatoes\n3. Add garlic and herbs\n4. Toss pasta with vegetables and olive oil\n5. Top with parmesan cheese and fresh basil',
    0, 'easy', 'dinner', daysAgo(21)
  );

  insertRecipe.run(
    'Chicken Tikka Masala',
    20, 35, 4, 580, 38.0, 32.0, 30.0,
    '1. Marinate chicken in yogurt and spices for 30 minutes\n2. Grill or bake chicken until charred\n3. Sauté onions, garlic, and ginger\n4. Add tomatoes, cream, and spices\n5. Simmer sauce and add cooked chicken\n6. Serve with basmati rice',
    1, 'medium', 'dinner', daysAgo(19)
  );

  insertRecipe.run(
    'Beef Tacos',
    15, 15, 4, 420, 24.0, 35.0, 20.0,
    '1. Brown ground beef with taco seasoning\n2. Warm tortillas in a dry skillet\n3. Prepare toppings: lettuce, tomato, cheese, sour cream\n4. Fill tortillas with beef and toppings\n5. Serve with lime wedges and salsa',
    0, 'easy', 'dinner', daysAgo(17)
  );

  insertRecipe.run(
    'Vegetarian Chili',
    15, 45, 6, 320, 18.0, 48.0, 8.5,
    '1. Sauté onions, peppers, and garlic\n2. Add spices: chili powder, cumin, oregano\n3. Add beans, tomatoes, and vegetable broth\n4. Simmer for 40 minutes\n5. Top with avocado, cilantro, and cheese',
    1, 'easy', 'dinner', daysAgo(15)
  );

  insertRecipe.run(
    'Sheet Pan Chicken Fajitas',
    10, 25, 4, 410, 32.0, 30.0, 16.0,
    '1. Preheat oven to 425°F\n2. Slice chicken, bell peppers, and onions\n3. Toss with olive oil and fajita seasoning\n4. Spread on sheet pan in single layer\n5. Roast for 20-25 minutes\n6. Serve with warm tortillas',
    0, 'easy', 'dinner', daysAgo(12)
  );

  // Snack recipes
  insertRecipe.run(
    'Energy Balls',
    10, 0, 12, 145, 4.5, 18.0, 7.0,
    '1. Mix oats, peanut butter, honey, and chocolate chips\n2. Stir until well combined\n3. Roll into 1-inch balls\n4. Refrigerate for 30 minutes until firm\n5. Store in airtight container',
    1, 'easy', 'snack', daysAgo(18)
  );

  insertRecipe.run(
    'Hummus with Veggie Sticks',
    10, 0, 4, 180, 6.0, 22.0, 8.5,
    '1. Drain and rinse chickpeas\n2. Blend with tahini, lemon juice, and garlic\n3. Add olive oil and season to taste\n4. Cut carrots, celery, and bell peppers into sticks\n5. Serve hummus with vegetable sticks',
    1, 'easy', 'snack', daysAgo(16)
  );

  // ==================== RECIPE INGREDIENTS ====================
  const insertIngredient = db.prepare(`
    INSERT INTO recipe_ingredients (recipe_id, name, quantity, unit, section)
    VALUES (?, ?, ?, ?, ?)
  `);

  // Overnight Oats (recipe 1)
  const ingredients = [
    // Overnight Oats
    [1, 'Rolled oats', 1, 'cup', 'Pantry'],
    [1, 'Almond milk', 1, 'cup', 'Dairy'],
    [1, 'Chia seeds', 2, 'tbsp', 'Pantry'],
    [1, 'Honey', 1, 'tbsp', 'Pantry'],
    [1, 'Mixed berries', 0.5, 'cup', 'Produce'],
    [1, 'Chopped nuts', 2, 'tbsp', 'Pantry'],
    
    // Avocado Toast
    [2, 'Sourdough bread', 1, 'slice', 'Bakery'],
    [2, 'Avocado', 0.5, 'whole', 'Produce'],
    [2, 'Eggs', 1, 'whole', 'Dairy'],
    [2, 'Lemon juice', 1, 'tsp', 'Produce'],
    
    // Greek Yogurt Parfait
    [3, 'Greek yogurt', 1, 'cup', 'Dairy'],
    [3, 'Granola', 0.25, 'cup', 'Pantry'],
    [3, 'Mixed berries', 0.5, 'cup', 'Produce'],
    [3, 'Honey', 1, 'tbsp', 'Pantry'],
    
    // Green Smoothie Bowl
    [4, 'Fresh spinach', 2, 'cups', 'Produce'],
    [4, 'Banana', 1, 'whole', 'Produce'],
    [4, 'Frozen mango', 0.5, 'cup', 'Frozen'],
    [4, 'Almond milk', 0.5, 'cup', 'Dairy'],
    [4, 'Coconut flakes', 1, 'tbsp', 'Pantry'],
    [4, 'Hemp seeds', 1, 'tsp', 'Pantry'],
    
    // Egg Muffin Cups
    [5, 'Eggs', 6, 'whole', 'Dairy'],
    [5, 'Bell peppers', 1, 'whole', 'Produce'],
    [5, 'Spinach', 1, 'cup', 'Produce'],
    [5, 'Cheddar cheese', 0.5, 'cup', 'Dairy'],
    [5, 'Milk', 0.25, 'cup', 'Dairy'],
    
    // Mediterranean Quinoa Bowl
    [6, 'Quinoa', 1, 'cup', 'Pantry'],
    [6, 'Cucumber', 1, 'whole', 'Produce'],
    [6, 'Cherry tomatoes', 1, 'cup', 'Produce'],
    [6, 'Red onion', 0.5, 'whole', 'Produce'],
    [6, 'Chickpeas', 1, 'can', 'Pantry'],
    [6, 'Kalamata olives', 0.25, 'cup', 'Pantry'],
    [6, 'Feta cheese', 0.25, 'cup', 'Dairy'],
    [6, 'Olive oil', 2, 'tbsp', 'Pantry'],
    [6, 'Lemon juice', 2, 'tbsp', 'Produce'],
    
    // Chicken Caesar Wrap
    [7, 'Grilled chicken breast', 1, 'piece', 'Meat'],
    [7, 'Romaine lettuce', 2, 'cups', 'Produce'],
    [7, 'Parmesan cheese', 2, 'tbsp', 'Dairy'],
    [7, 'Caesar dressing', 2, 'tbsp', 'Pantry'],
    [7, 'Flour tortilla', 1, 'whole', 'Bakery'],
    
    // Lentil Soup
    [8, 'Green lentils', 1, 'cup', 'Pantry'],
    [8, 'Onion', 1, 'whole', 'Produce'],
    [8, 'Carrots', 2, 'whole', 'Produce'],
    [8, 'Celery', 2, 'stalks', 'Produce'],
    [8, 'Garlic', 3, 'cloves', 'Produce'],
    [8, 'Vegetable broth', 4, 'cups', 'Pantry'],
    [8, 'Diced tomatoes', 1, 'can', 'Pantry'],
    
    // Turkey Club
    [9, 'Whole grain bread', 3, 'slices', 'Bakery'],
    [9, 'Turkey breast', 4, 'oz', 'Meat'],
    [9, 'Bacon', 3, 'slices', 'Meat'],
    [9, 'Avocado', 0.5, 'whole', 'Produce'],
    [9, 'Lettuce', 2, 'leaves', 'Produce'],
    [9, 'Tomato', 2, 'slices', 'Produce'],
    [9, 'Mayonnaise', 1, 'tbsp', 'Pantry'],
    
    // Asian Sesame Slaw
    [10, 'Napa cabbage', 4, 'cups', 'Produce'],
    [10, 'Carrots', 2, 'whole', 'Produce'],
    [10, 'Bell peppers', 1, 'whole', 'Produce'],
    [10, 'Sesame oil', 2, 'tbsp', 'Pantry'],
    [10, 'Rice vinegar', 2, 'tbsp', 'Pantry'],
    [10, 'Soy sauce', 1, 'tbsp', 'Pantry'],
    [10, 'Sesame seeds', 1, 'tbsp', 'Pantry'],
    
    // Baked Salmon
    [11, 'Salmon fillets', 2, 'pieces', 'Seafood'],
    [11, 'Broccoli', 2, 'cups', 'Produce'],
    [11, 'Sweet potatoes', 2, 'whole', 'Produce'],
    [11, 'Lemon', 1, 'whole', 'Produce'],
    [11, 'Fresh dill', 2, 'tbsp', 'Produce'],
    [11, 'Olive oil', 2, 'tbsp', 'Pantry'],
    
    // Pasta Primavera
    [12, 'Penne pasta', 12, 'oz', 'Pantry'],
    [12, 'Zucchini', 1, 'whole', 'Produce'],
    [12, 'Bell peppers', 2, 'whole', 'Produce'],
    [12, 'Cherry tomatoes', 1, 'cup', 'Produce'],
    [12, 'Garlic', 3, 'cloves', 'Produce'],
    [12, 'Parmesan cheese', 0.25, 'cup', 'Dairy'],
    [12, 'Olive oil', 3, 'tbsp', 'Pantry'],
    
    // Chicken Tikka Masala
    [13, 'Chicken thighs', 1.5, 'lbs', 'Meat'],
    [13, 'Greek yogurt', 0.5, 'cup', 'Dairy'],
    [13, 'Heavy cream', 1, 'cup', 'Dairy'],
    [13, 'Crushed tomatoes', 1, 'can', 'Pantry'],
    [13, 'Onion', 1, 'whole', 'Produce'],
    [13, 'Garlic', 4, 'cloves', 'Produce'],
    [13, 'Ginger', 1, 'tbsp', 'Produce'],
    [13, 'Basmati rice', 2, 'cups', 'Pantry'],
    [13, 'Tikka masala spice blend', 2, 'tbsp', 'Spices'],
    
    // Beef Tacos
    [14, 'Ground beef', 1, 'lb', 'Meat'],
    [14, 'Taco shells', 8, 'whole', 'Pantry'],
    [14, 'Lettuce', 1, 'cup', 'Produce'],
    [14, 'Tomatoes', 2, 'whole', 'Produce'],
    [14, 'Cheddar cheese', 1, 'cup', 'Dairy'],
    [14, 'Sour cream', 0.5, 'cup', 'Dairy'],
    [14, 'Taco seasoning', 1, 'packet', 'Spices'],
    
    // Vegetarian Chili
    [15, 'Black beans', 1, 'can', 'Pantry'],
    [15, 'Kidney beans', 1, 'can', 'Pantry'],
    [15, 'Chickpeas', 1, 'can', 'Pantry'],
    [15, 'Crushed tomatoes', 1, 'can', 'Pantry'],
    [15, 'Onion', 1, 'whole', 'Produce'],
    [15, 'Bell peppers', 2, 'whole', 'Produce'],
    [15, 'Vegetable broth', 2, 'cups', 'Pantry'],
    [15, 'Chili powder', 2, 'tbsp', 'Spices'],
    [15, 'Cumin', 1, 'tbsp', 'Spices'],
    
    // Sheet Pan Chicken Fajitas
    [16, 'Chicken breasts', 1.5, 'lbs', 'Meat'],
    [16, 'Bell peppers', 3, 'whole', 'Produce'],
    [16, 'Onion', 1, 'whole', 'Produce'],
    [16, 'Flour tortillas', 8, 'whole', 'Bakery'],
    [16, 'Fajita seasoning', 2, 'tbsp', 'Spices'],
    [16, 'Olive oil', 2, 'tbsp', 'Pantry'],
    
    // Energy Balls
    [17, 'Rolled oats', 1, 'cup', 'Pantry'],
    [17, 'Peanut butter', 0.5, 'cup', 'Pantry'],
    [17, 'Honey', 0.33, 'cup', 'Pantry'],
    [17, 'Chocolate chips', 0.25, 'cup', 'Pantry'],
    
    // Hummus
    [18, 'Chickpeas', 1, 'can', 'Pantry'],
    [18, 'Tahini', 3, 'tbsp', 'Pantry'],
    [18, 'Lemon juice', 3, 'tbsp', 'Produce'],
    [18, 'Garlic', 2, 'cloves', 'Produce'],
    [18, 'Olive oil', 2, 'tbsp', 'Pantry'],
    [18, 'Carrots', 2, 'whole', 'Produce'],
    [18, 'Celery', 2, 'stalks', 'Produce'],
    [18, 'Bell peppers', 1, 'whole', 'Produce']
  ];

  for (const ing of ingredients) {
    insertIngredient.run(...ing);
  }

  // ==================== MEAL PLANS ====================
  const insertMealPlan = db.prepare(`
    INSERT INTO meal_plans (user_id, week_start, household_id, created_at)
    VALUES (?, ?, ?, ?)
  `);

  const thisWeekStart = getWeekStart();
  const lastWeekStart = getWeekStart(new Date(Date.now() - 7 * 86400000));

  // Current week plans
  insertMealPlan.run(1, thisWeekStart, 1, daysAgo(2));
  insertMealPlan.run(2, thisWeekStart, null, daysAgo(1));
  insertMealPlan.run(3, thisWeekStart, 1, daysAgo(3));

  // Last week plan for Sarah
  insertMealPlan.run(1, lastWeekStart, 1, daysAgo(9));

  // ==================== MEAL SLOTS ====================
  const insertMealSlot = db.prepare(`
    INSERT INTO meal_slots (meal_plan_id, recipe_id, date, meal_type, servings)
    VALUES (?, ?, ?, ?, ?)
  `);

  // Helper to get date string from week start + day offset
  function getMealDate(weekStart, dayOffset) {
    const d = new Date(weekStart + 'T00:00:00');
    d.setDate(d.getDate() + dayOffset);
    return d.toISOString().split('T')[0];
  }

  // Sarah's current week meals (plan id 1)
  const sarahCurrentMeals = [
    // Monday
    [1, 5, 0, 'breakfast', 2],
    [1, 6, 0, 'lunch', 1],
    [1, 12, 0, 'dinner', 2],
    // Tuesday
    [1, 1, 1, 'breakfast', 1],
    [1, 7, 1, 'lunch', 1],
    [1, 13, 1, 'dinner', 4],
    [1, 17, 1, 'snack', 2],
    // Wednesday
    [1, 4, 2, 'breakfast', 1],
    [1, 8, 2, 'lunch', 2],
    [1, 11, 2, 'dinner', 2],
    // Thursday
    [1, 2, 3, 'breakfast', 1],
    [1, 10, 3, 'lunch', 2],
    [1, 15, 3, 'dinner', 4],
    [1, 18, 3, 'snack', 2],
    // Friday
    [1, 3, 4, 'breakfast', 1],
    [1, 9, 4, 'lunch', 1],
    [1, 14, 4, 'dinner', 4],
    // Saturday
    [1, 5, 5, 'breakfast', 4],
    [1, 16, 5, 'dinner', 4],
    // Sunday
    [1, 1, 6, 'breakfast', 2],
    [1, 15, 6, 'dinner', 6],
    [1, 17, 6, 'snack', 4]
  ];

  for (const slot of sarahCurrentMeals) {
    const [planId, recipeId, dayOffset, mealType, servings] = slot;
    const date = getMealDate(thisWeekStart, dayOffset);
    insertMealSlot.run(planId, recipeId, date, mealType, servings);
  }

  // Marcus's current week meals (plan id 2)
  const marcusCurrentMeals = [
    // Monday
    [2, 2, 0, 'breakfast', 1],
    [2, 7, 0, 'lunch', 1],
    [2, 11, 0, 'dinner', 2],
    // Tuesday
    [2, 5, 1, 'breakfast', 2],
    [2, 10, 1, 'lunch', 2],
    [2, 13, 1, 'dinner', 2],
    [2, 17, 1, 'snack', 4],
    // Wednesday
    [2, 2, 2, 'breakfast', 1],
    [2, 9, 2, 'lunch', 1],
    [2, 16, 2, 'dinner', 2],
    // Thursday
    [2, 5, 3, 'breakfast', 3],
    [2, 7, 3, 'lunch', 1],
    [2, 14, 3, 'dinner', 4],
    [2, 18, 3, 'snack', 2],
    // Friday
    [2, 2, 4, 'breakfast', 1],
    [2, 10, 4, 'lunch', 2],
    [2, 11, 4, 'dinner', 2]
  ];

  for (const slot of marcusCurrentMeals) {
    const [planId, recipeId, dayOffset, mealType, servings] = slot;
    const date = getMealDate(thisWeekStart, dayOffset);
    insertMealSlot.run(planId, recipeId, date, mealType, servings);
  }

  // Elena's current week meals (plan id 3)
  const elenaCurrentMeals = [
    // Monday
    [3, 3, 0, 'breakfast', 1],
    [3, 6, 0, 'lunch', 2],
    [3, 12, 0, 'dinner', 2],
    // Tuesday
    [3, 1, 1, 'breakfast', 1],
    [3, 8, 1, 'lunch', 2],
    [3, 15, 1, 'dinner', 3],
    // Wednesday
    [3, 4, 2, 'breakfast', 1],
    [3, 7, 2, 'lunch', 1],
    [3, 11, 2, 'dinner', 2],
    [3, 18, 2, 'snack', 2],
    // Thursday
    [3, 2, 3, 'breakfast', 1],
    [3, 6, 3, 'lunch', 1],
    [3, 13, 3, 'dinner', 2],
    // Friday
    [3, 1, 4, 'breakfast', 1],
    [3, 9, 4, 'lunch', 1],
    [3, 16, 4, 'dinner', 2],
    [3, 17, 4, 'snack', 3]
  ];

  for (const slot of elenaCurrentMeals) {
    const [planId, recipeId, dayOffset, mealType, servings] = slot;
    const date = getMealDate(thisWeekStart, dayOffset);
    insertMealSlot.run(planId, recipeId, date, mealType, servings);
  }

  // ==================== PANTRY ITEMS ====================
  const insertPantryItem = db.prepare(`
    INSERT INTO pantry_items (user_id, name, quantity, unit, expiry_date, category, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  // Sarah's pantry
  const sarahPantry = [
    [1, 'Rolled oats', 2, 'cups', daysFromNow(60), 'Pantry', daysAgo(5)],
    [1, 'Almond milk', 1, 'gallon', daysFromNow(7), 'Dairy', daysAgo(2)],
    [1, 'Chickpeas', 3, 'cans', daysFromNow(180), 'Pantry', daysAgo(8)],
    [1, 'Cherry tomatoes', 1, 'pint', daysFromNow(5), 'Produce', daysAgo(1)],
    [1, 'Greek yogurt', 2, 'cups', daysFromNow(10), 'Dairy', daysAgo(3)],
    [1, 'Spinach', 1, 'bag', daysFromNow(4), 'Produce', daysAgo(2)],
    [1, 'Cheddar cheese', 1, 'block', daysFromNow(14), 'Dairy', daysAgo(4)],
    [1, 'Brown rice', 2, 'lbs', daysFromNow(180), 'Pantry', daysAgo(10)],
    [1, 'Olive oil', 1, 'bottle', daysFromNow(365), 'Pantry', daysAgo(20)],
    [1, 'Bananas', 4, 'whole', daysFromNow(5), 'Produce', daysAgo(1)],
    [1, 'Eggs', 1, 'dozen', daysFromNow(14), 'Dairy', daysAgo(3)],
    [1, 'Avocados', 3, 'whole', daysFromNow(4), 'Produce', daysAgo(1)],
    [1, 'Bell peppers', 4, 'whole', daysFromNow(7), 'Produce', daysAgo(2)],
    [1, 'Chicken broth', 2, 'cans', daysFromNow(120), 'Pantry', daysAgo(15)],
    [1, 'Peanut butter', 1, 'jar', daysFromNow(180), 'Pantry', daysAgo(25)]
  ];

  for (const item of sarahPantry) {
    insertPantryItem.run(...item);
  }

  // Marcus's pantry
  const marcusPantry = [
    [2, 'Chicken breasts', 2, 'lbs', daysFromNow(3), 'Meat', daysAgo(1)],
    [2, 'Bacon', 1, 'package', daysFromNow(7), 'Meat', daysAgo(2)],
    [2, 'Eggs', 2, 'dozen', daysFromNow(14), 'Dairy', daysAgo(3)],
    [2, 'Cream cheese', 1, 'block', daysFromNow(14), 'Dairy', daysAgo(4)],
    [2, 'Broccoli', 2, 'heads', daysFromNow(6), 'Produce', daysAgo(1)],
    [2, 'Spinach', 1, 'bag', daysFromNow(3), 'Produce', daysAgo(3)],
    [2, 'Almond flour', 1, 'bag', daysFromNow(90), 'Pantry', daysAgo(12)],
    [2, 'Coconut oil', 1, 'jar', daysFromNow(180), 'Pantry', daysAgo(20)],
    [2, 'Salmon fillets', 2, 'pieces', daysFromNow(2), 'Seafood', daysAgo(1)],
    [2, 'Mixed greens', 1, 'bag', daysFromNow(4), 'Produce', daysAgo(2)],
    [2, 'Feta cheese', 1, 'block', daysFromNow(10), 'Dairy', daysAgo(5)]
  ];

  for (const item of marcusPantry) {
    insertPantryItem.run(...item);
  }

  // Elena's pantry
  const elenaPantry = [
    [3, 'Pasta', 3, 'boxes', daysFromNow(180), 'Pantry', daysAgo(7)],
    [3, 'Crushed tomatoes', 4, 'cans', daysFromNow(180), 'Pantry', daysAgo(14)],
    [3, 'Onions', 4, 'whole', daysFromNow(14), 'Produce', daysAgo(2)],
    [3, 'Garlic', 2, 'heads', daysFromNow(21), 'Produce', daysAgo(3)],
    [3, 'Quinoa', 1, 'bag', daysFromNow(180), 'Pantry', daysAgo(10)],
    [3, 'Milk', 1, 'gallon', daysFromNow(7), 'Dairy', daysAgo(1)],
    [3, 'Cheddar cheese', 1, 'block', daysFromNow(14), 'Dairy', daysAgo(4)],
    [3, 'Ground beef', 1, 'lb', daysFromNow(3), 'Meat', daysAgo(1)],
    [3, 'Tortillas', 1, 'package', daysFromNow(10), 'Bakery', daysAgo(3)],
    [3, 'Sweet potatoes', 4, 'whole', daysFromNow(14), 'Produce', daysAgo(2)],
    [3, 'Cumin', 1, 'bottle', daysFromNow(365), 'Spices', daysAgo(30)],
    [3, 'Honey', 1, 'bottle', daysFromNow(365), 'Pantry', daysAgo(20)]
  ];

  for (const item of elenaPantry) {
    insertPantryItem.run(...item);
  }

  // ==================== FAVORITES ====================
  const insertFavorite = db.prepare(`
    INSERT INTO favorites (user_id, recipe_id, collection_name, created_at)
    VALUES (?, ?, ?, ?)
  `);

  // Sarah's favorites
  const sarahFavorites = [
    [1, 1, 'Weekday Breakfasts', daysAgo(15)],
    [1, 5, 'Weekday Breakfasts', daysAgo(14)],
    [1, 6, 'Quick Lunches', daysAgo(12)],
    [1, 8, 'Quick Lunches', daysAgo(10)],
    [1, 12, 'Favorites', daysAgo(18)],
    [1, 15, 'Batch Cooking', daysAgo(16)],
    [1, 11, 'Favorites', daysAgo(20)],
    [1, 17, 'Meal Prep', daysAgo(8)]
  ];

  for (const fav of sarahFavorites) {
    insertFavorite.run(...fav);
  }

  // Marcus's favorites
  const marcusFavorites = [
    [2, 2, 'Favorites', daysAgo(10)],
    [2, 11, 'Favorites', daysAgo(8)],
    [2, 16, 'Quick Dinner', daysAgo(6)],
    [2, 13, 'Favorites', daysAgo(12)],
    [2, 9, 'Lunch', daysAgo(9)],
    [2, 5, 'Batch Cooking', daysAgo(5)]
  ];

  for (const fav of marcusFavorites) {
    insertFavorite.run(...fav);
  }

  // Elena's favorites
  const elenaFavorites = [
    [3, 12, 'Favorites', daysAgo(7)],
    [3, 14, 'Family Favorites', daysAgo(5)],
    [3, 15, 'Batch Cooking', daysAgo(6)],
    [3, 1, 'Breakfast', daysAgo(4)],
    [3, 6, 'Healthy Lunch', daysAgo(3)],
    [3, 17, 'Snacks', daysAgo(2)],
    [3, 8, 'Comfort Food', daysAgo(8)]
  ];

  for (const fav of elenaFavorites) {
    insertFavorite.run(...fav);
  }
});

seedData();

// Get final counts for summary
const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
const recipeCount = db.prepare('SELECT COUNT(*) as count FROM recipes').get().count;
const ingredientCount = db.prepare('SELECT COUNT(*) as count FROM recipe_ingredients').get().count;
const planCount = db.prepare('SELECT COUNT(*) as count FROM meal_plans').get().count;
const slotCount = db.prepare('SELECT COUNT(*) as count FROM meal_slots').get().count;
const pantryCount = db.prepare('SELECT COUNT(*) as count FROM pantry_items').get().count;
const favoriteCount = db.prepare('SELECT COUNT(*) as count FROM favorites').get().count;
const householdCount = db.prepare('SELECT COUNT(*) as count FROM households').get().count;

db.close();

console.log('✅ MealFlow database seeded successfully!');
console.log(`Seeded: ${userCount} users, ${recipeCount} recipes, ${ingredientCount} ingredients`);
console.log(`       ${planCount} meal plans, ${slotCount} meal slots`);
console.log(`       ${pantryCount} pantry items, ${favoriteCount} favorites, ${householdCount} households`);
console.log('');
console.log('Demo users:');
console.log('  sarah.chen@email.com / password123 (vegetarian)');
console.log('  m.johnson@email.com / password123 (keto)');
console.log('  elena.r@email.com / password123');