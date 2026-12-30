# Roomwright

Plan a room in 2D and 3D, then design simple furniture to build for it. "Roomwright" is a working name: change it in `src/config.ts` and `index.html`.

Everything runs in the browser. There is no server, no account and no paid API.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev        # open the address it prints
npm test           # checks the design logic
npm run build      # makes the finished website in dist/
```

`npm run test:e2e` drives the built site in a real browser. It needs Playwright once: `npm i -D playwright && npx playwright install chromium`.

## What works and what is a prototype

| Area | Working | Prototype or limit |
|---|---|---|
| Room | Any rectangle from 4 to 49 ft, ceiling height, wall and floor colors, three floor finishes | Rectangles only. All four walls share one color |
| 2D plan | Add, drag, rotate, resize, duplicate, remove, zoom, pan, overlap warnings, wall distances | |
| 3D view | Live, orbit and zoom, click to select | You move furniture in the plan, not in 3D |
| Furniture | 28 items, editable size, color, name and price | Simple shapes, not real products |
| Doors and windows | Snap to walls | Drawn on the wall. They do not cut a hole, and door swing is not checked for clashes |
| Measuring | Hooks onto corners and walls, saved with the design | |
| Budget | Totals, target, owned items, furniture list | Prices are placeholders typed into the catalog |
| Saving | Automatic, plus reopen, copy, delete, undo and redo | Kept in one browser on one device. Clearing browser data deletes it |
| Export | Design file, plan PNG, 3D PNG, CSV list | |
| DIY builder | Desk, shelving, entertainment center: size, bays, shelves, doors, 3D view, cut list, materials, add to a room | Estimates only. No joinery, load limits, saw layout or drilling. Not construction plans |
| Phone | Browse, view, add, move, edit, 3D | Split view is desktop only |
| Community, accounts, cloud, AI, payments | | Not built |

## Keyboard

`V` select, `M` measure, `R` rotate, arrows nudge (Shift for bigger steps), `Ctrl/Cmd+D` duplicate, `Delete` remove, `Ctrl/Cmd+Z` undo, `Ctrl/Cmd+Shift+Z` redo, `Ctrl/Cmd+S` save. Hold Shift while rotating for single degrees, or Alt while dragging to stop snapping to walls.

## Where things are

```
src/domain/     The rules, with no screens: catalog, geometry, DIY builds, budget, templates, file reading
src/state/      The open design, undo history, autosave, page addresses
src/services/   The outside world: storage.ts (saving) and files.ts (exports)
src/features/   One folder per screen: home, editor, builder
src/ui/         Shared pieces: fields, plan drawing, 3D meshes
```

- **Add furniture:** one entry in `domain/catalog.ts` and one shape in `domain/parts.ts`. The same shape draws the plan and the 3D view.
- **Cloud saving and accounts:** write another version of `Collection` in `services/storage.ts`. The screens already treat saving as asynchronous.
- **AI features:** have the AI return a design as JSON and pass it through `readProject` in `domain/design.ts`, which repairs or rejects bad data. Keep API keys on a server, never in this code.
- **Subscriptions:** need accounts first, and must be enforced on a server.
