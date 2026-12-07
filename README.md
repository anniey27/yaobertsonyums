# Yums

Shared dinner-planning for Annie & Drew — inventory, tastes & gear, and a weekly plan that leans on what’s already in the kitchen.

Mobile-friendly website for Chrome + Safari (phone-first). Light PWA / Add to Home Screen supported. Not a native app.

## Run locally

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually `http://localhost:5173`). On a phone, use your machine’s LAN IP or a tunnel; HTTPS helps Add to Home Screen on iOS.

## What’s included (v1)

- **Kitchen** — fridge / freezer / pantry, urgency, leftovers
- **Plan** — cookable options → assign to days; steps + time; missing ingredients; favorites; TBD / dine-out slots; leftovers log; who cooks
- **Us** — Annie vs Drew prefs, sauces/seasonings, gear (reference only)
- **Yaobert** — chat for groceries, swaps, recipe paste, leftovers, parking meals
- **Persistence** — `localStorage`; seeded household data
- **PWA** — manifest, icons, light offline shell

## Build

```bash
npm run build
npm run preview
```

