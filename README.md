# MealFlow

Smart weekly meal planner with drag-and-drop calendar, recipe library, auto-generated grocery lists, and nutritional tracking for busy professionals

Built with [Builddy](https://builddy.app) — AI-powered app builder using GLM 5.1.

## Features

- Drag-and-drop weekly meal calendar with B/L/D/S slots
- Recipe library with quick-prep and batch-cook filters
- Smart Plan auto-generator based on dietary preferences
- Lazy Week quick planner for minimal-effort weeks
- Consolidated grocery list sorted by store section with export
- Pantry inventory tracker with expiry alerts
- Nutritional dashboard with daily calories and macros
- Favorites system with custom meal collections
- Weekend batch prep mode for make-ahead cooking
- Dark mode support with smooth transitions

## Quick Start

### Local Development

```bash
npm install
npm run dev
```

Open http://localhost:3000

### Docker

```bash
docker compose up
```

### Deploy to Railway/Render

1. Push this directory to a GitHub repo
2. Connect to Railway or Render
3. It auto-detects the Dockerfile
4. Done!

## Tech Stack

- **Frontend**: HTML/CSS/JS + Tailwind CSS
- **Backend**: Express.js
- **Database**: SQLite
- **Deployment**: Docker