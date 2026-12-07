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
- **Shared kitchen sync** — one permanent notebook for Annie & Drew on the live site (no codes). Inventory, plan, favorites, leftovers, and custom recipes sync automatically. Pick **Annie** or **Drew** on each phone so assigns are stamped with who did them.
- **Persistence** — `localStorage` plus cloud sync; seeded household data still migrates on version bumps
- **PWA** — manifest, icons, light offline shell

### How sync works

1. First open: pick who’s on this phone (Annie or Drew).
2. Both phones always sync the same hardcoded Yums kitchen — no household codes.
3. Edits debounce-push (pull+merge first); phones also pull on focus and about every 20s.
4. Concurrent edits merge by item. Same-field clashes keep both values (yours + a note for theirs) and show a warning banner.
5. Switch Annie ↔ Drew anytime from the header or **Us → Shared kitchen**.

## Build

```bash
npm run build
npm run preview
```

