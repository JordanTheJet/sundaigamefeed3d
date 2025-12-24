# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A TikTok-style vertical feed of 4-8 second pass/fail microgames. Users swipe through games, play instantly, and can fork/create their own. Mobile-first web deployment.

## Commands

### Frontend (from `frontend/` directory)
```bash
npm run dev      # Start dev server on port 3000
npm run build    # TypeScript check + Vite build
npm run lint     # ESLint check
npm run preview  # Preview production build
```

### Backend (from `backend/` directory)
```bash
npm run dev              # Start local Supabase
npm run db:migrate       # Push migrations to Supabase
npm run db:reset         # Reset database
npm run deploy:functions # Deploy edge functions
npm run seed             # Seed demo data
```

## Architecture

**Tech Stack**: React 18 + Phaser 3.80 + Zustand + Supabase

### Key Directories
- `frontend/src/engine/` - Microgame base class and game loader
- `frontend/src/feed/` - Feed state management (Zustand)
- `frontend/src/session/` - Score/streak persistence
- `frontend/src/creator/` - Game validation and publishing
- `frontend/games/` - Built-in demo games
- `backend/supabase/functions/` - Deno edge functions (feed, validate, publish)

### Game System

All games extend `Microgame` (in `src/engine/Microgame.ts`) which is a Phaser.Scene subclass. The base class handles:
- Timer and beat-synced timing (120 BPM)
- Score tracking with pass/fail outcome (score > 0 = pass)
- Speed multiplier integration (1.0-5.0x difficulty scaling)

Games must implement:
- `setup()` - Initialize game objects
- `tick(delta)` - Game logic (called until `setOutcome()`)

Games call `addScore(points)` for wins and `setOutcome()` when determined.

### Feed Flow
1. `FeedManager` fetches games from Supabase
2. `GameLoader` dynamically imports game modules from storage
3. `GameCanvas` creates Phaser instance and mounts the scene
4. Results flow back through `SessionManager` (persisted to localStorage)

### Speed Multiplier Rules
Apply to movement/spawn rates. Do NOT apply to:
- Collision shapes
- Delta time (already frame-independent)
- Visual sizes

```typescript
// Correct
const speed = BASE_SPEED * this.speedMultiplier;
sprite.x += speed * delta;
```

## Game File Format

Each game is a single `main.ts` with:
- `metadata` export: `{ instruction, duration: 4|8, tags }`
- Default export: class extending `Microgame`

Canvas is always 640x640. Touch/mouse via Phaser pointer events.

## Forbidden in Game Code

eval, Function constructor, fetch, localStorage, dynamic imports, external URLs - enforced by `src/creator/validator.ts`.
