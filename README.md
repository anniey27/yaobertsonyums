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
- **Shared household sync** — both phones use the same household code; inventory, plan, favorites, leftovers, and custom recipes sync in the cloud (encrypted with the code). Pick **Annie** or **Drew** on each phone so assigns are stamped with who did them.
- **Persistence** — `localStorage` plus cloud sync; seeded household data still migrates on version bumps
- **PWA** — manifest, icons, light offline shell

### How sync works

1. First open: create a household (or join with the shared code) and pick who’s on this phone.
2. Share that code with the other phone and join as the other person.
3. Edits debounce-push to the shared notebook; phones also pull on focus and about every 20s.
4. Switch Annie ↔ Drew anytime from the header or **Us → Household sync**.

## Build

```bash
npm run build
npm run preview
```

