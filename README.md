# Yums

Shared dinner-planning for Annie and her partner — inventory, tastes & staples, and a weekly plan that leans on what’s already in the kitchen.

## Run locally

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually `http://localhost:5173`).

## What’s included (v1)

- **Inventory** — fridge / freezer / pantry with urgency (`use-soon`, `this-week`, `fine`, `staple`), add/edit/filter, days-since-added
- **Week plan** — suggest mild shared dinners from on-hand food (Annie hates spicy; optional heat for Drew), dinner/lunch labels, shopping-gap list
- **Tastes & gear** — Annie vs Drew prefs, full sauces/seasonings seed, kitchen equipment
- **Persistence** — `localStorage` so data survives refresh; seeded with Annie’s real household inventory

## Build

```bash
npm run build
npm run preview
```
