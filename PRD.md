# Sundai Game Feed - Product Requirements Document

## Overview

A TikTok-style vertical feed of 4-8 second pass/fail microgames. Users play games in a constant feed alternating between games and 4 second intermissions. The games play instantly, and users can generate their own with AI. In the intermissions users can do meta activities such as like, share or replay. We use data from that to improve a recommendation algorithm that takes into consideration, plays, wins, likes, replays, shares, and the rates of these metrics and game specific meta data such as length, theming and genre. Mobile-first web deployment.

---

## Current State (What's Built)

### Core Experience

| Feature | Status | Description |
|---------|--------|-------------|
| Vertical Feed | Done | Swipe up/down to navigate games | --if you Swipe up and down to navigate games, it will affect gameplay. You can maybe do this on intermission screens but intermission is so short it seems unnecessary
| Game Canvas | Done | 640x640 Babylon.js 3D renderer | --this is a suggested resolution to be large enough but also universal between screens but I am open to suggestions for larger sizes or sizes that fit games better no matter if user uses mobile, tablet or desktop. Preference is mobile first though.
| Pass/Fail Scoring | Done | Score > 0 = pass, triggers win animation | We want to count streaks as score but also points, Users can get points for replaying games but they should decrease the more and more they are replayed. Scores should go up to 100 approximately
| Speed Multiplier | Done | 1.0x → 2.0x, increases on wins, resets on fail | Games should get faster every 4 games
| Streak Tracking | Done | Consecutive wins |
| Intermission | Done | Beat-synced (120 BPM) result screen | at the 120 bpm, 4 seconds is 8 beats and 8 seconds is 16 beats. Intermission is 2seconds 4 beats or 4 seconds, 8 beats. 
| Likes | Done | One-like-per-play, optimistic UI | -- also add lines about share, replay?

### Game Engine (Microgame3D)

| Capability | Status | Details |
|------------|--------|---------|
| 2.5D Perspective | Done | Side-scrolling X-Y plane (default) |
| Isometric Perspective | Done | Top-down 45° X-Z plane |
| Primitive Shapes | Done | Box, Sphere, Cylinder, Cone, Ground |
| Collision Detection | Done | Bounding box intersection |
| Shadow System | Done | Dynamic shadows with blur |
| Pointer Input | Done | Normalized 0-1 coordinates |
| Beat Sync | Done | 120 BPM timing utilities |

### AI Game Generation

| Feature | Status | Details |
|---------|--------|---------|
| Prompt-to-Game | Done | LLM generates JavaScript | -- we use Gemini API for pro 3.0 but it can change and should change to whatever is best and cost efficient
| Code Validation | Done | Syntax + structure + security checks |
| Preview Before Publish | Done | Play generated game before saving | --We can have manual QA by having the user play their own game and have at least 1 win and 1 loss before publishing. The game should be generated and run locally to test before uploaded to the platform.
| Auto-Publish | Done | Saves to Supabase Storage + Database | --Once game is validated

### Audio

| Feature | Status | Details |
|---------|--------|---------|
| Adaptive BGM | Done | 9 intensity levels tied to speed | --why only 9 intensity levels? Can 
| Sound Effects | Done | Win, fail, tap, impact sounds |
| Howler.js Integration | Done | Global audio manager |

### Backend

| Component | Status | Details |
|-----------|--------|---------|
| Supabase Database | Done | PostgreSQL with RLS |
| Game Storage | Done | JavaScript files in Storage bucket |
| Edge Functions | Done | /feed, /generate-game, /publish |
| Like System | Done | Atomic counters, toggle function |

### Built-in Games (4)

1. **TAP!** - Tap the pulsing target before time runs out
2. **DODGE!** - Avoid bouncing red cubes
3. **CATCH!** - Collect 3 falling items with paddle
4. **FLAP!** - Flappy bird style obstacle avoidance

---

## Known Issues

| Issue | Priority | Notes |
|-------|----------|-------|
| Some AI games don't load | High | LLM hallucinates non-existent methods |
| No error display for failed games | Medium | Silent failure on game load errors |
| Sound spam on bounces | Low | Creating new Howl per sound event |
| Mesh cleanup inconsistent | Low | Some games don't dispose() properly |

---

## Future Roadmap

### Phase 1: Stability & Polish

| Feature | Priority | Description |
|---------|----------|-------------|
| Error Boundaries | High | Show friendly message when game fails to load |
| LLM Prompt Refinement | High | Reduce hallucinated API calls |
| Sound Pooling | Medium | Reuse Howl instances instead of creating new |
| Loading States | Medium | Skeleton UI while games load |
| Haptic Feedback | Low | Vibration on mobile for wins/fails |

### Phase 2: Social Features

| Feature | Priority | Description |
|---------|----------|-------------|
| User Profiles | High | View created games, stats, followers |
| Share to Social | High | Generate preview image/video, share link |
| Comments | Medium | Threaded comments on games |
| Follow Creators | Medium | Schema exists, needs UI |
| Leaderboards | Medium | Daily/weekly/all-time high scores |

### Phase 3: Discovery & Curation

| Feature | Priority | Description |
|---------|----------|-------------|
| Search | High | Find games by tag, creator, instruction |
| Trending Algorithm | High | Surface popular/engaging games |
| Categories/Tags | Medium | Browse by genre (tap, dodge, collect, etc.) |
| Editor's Picks | Low | Curated featured games |
| Report/Flag | Medium | Community moderation |

### Phase 4: Creator Tools

| Feature | Priority | Description |
|---------|----------|-------------|
| Fork & Remix | High | Copy existing game, modify, publish |
| Code Editor | Medium | Monaco editor with live preview |
| Asset Library | Medium | Reusable 3D models, sounds |
| Templates | Low | Starter templates for common mechanics |
| Analytics | Low | Play counts, pass rates, engagement |

### Phase 5: Monetization (Future)

| Feature | Priority | Description |
|---------|----------|-------------|
| Premium Games | TBD | Unlock with purchase |
| Creator Tips | TBD | Support favorite creators |
| Ad-Free Tier | TBD | Subscription for no ads |
| Branded Games | TBD | Sponsored/partner games |

---

## Technical Specifications

### Coordinate Systems

**2.5D (Default)**
- Visible area: X: -320 to 320, Y: -320 to 320
- Safe area for objects: ±280 (leave margin for object sizes)
- Camera: Orthographic, looking straight at X-Y plane
- Use for: Side-scrollers, flappy-style, platformers, dodge games

**Isometric**
- Visible area: X: -8 to 8, Z: -8 to 8
- Camera: Orthographic, 45° angle
- Use for: Top-down, puzzle, board games

### Object Size Guidelines

| Object Type | 2.5D Size | Isometric Size |
|-------------|-----------|----------------|
| Player | 40-60 diameter | 0.5-1.0 units |
| Obstacles | 50-100 wide | 0.5-1.5 units |
| Collectibles | 30-50 diameter | 0.3-0.6 units |

### Game Lifecycle

```
constructor(config) → setup() → tick(delta) loop → cleanup()
                                      ↓
                              setOutcome() called
                                      ↓
                              endGame() automatic
```

### Win/Lose Logic

```javascript
// WIN: Add score, then set outcome
this.addScore(100);
this.setOutcome();

// LOSE: Just set outcome (no score = fail)
this.setOutcome();
```

---

## Database Schema

```
games
├── id (UUID)
├── creator_id (UUID → profiles)
├── instruction (TEXT, ≤12 chars)
├── duration (4 | 8 seconds)
├── tags (TEXT[])
├── code_path (TEXT → Storage)
├── forked_from (UUID, nullable)
└── status (draft | published | removed)

game_stats (materialized)
├── game_id (UUID)
├── plays, passes, likes, forks (INT)
└── pass_rate (NUMERIC, generated)

play_sessions
├── user_id, game_id
├── passed, score
├── speed_multiplier, time_elapsed
└── created_at

likes
└── (user_id, game_id) composite PK
```

---

## Success Metrics

| Metric | Target | Current |
|--------|--------|---------|
| Games Played / Session | 10+ | TBD |
| Session Duration | 3+ min | TBD |
| Pass Rate (avg) | 60-70% | TBD |
| Games Generated / Day | 50+ | TBD |
| Like Rate | 10%+ of plays | TBD |
| Return Rate (7-day) | 30%+ | TBD |

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Zustand
- **Game Engine**: Babylon.js 8.x
- **Audio**: Howler.js
- **Backend**: Supabase (PostgreSQL, Auth, Storage, Edge Functions)
- **AI**: Google Gemini API
- **Deployment**: Vercel (frontend), Supabase (backend)

---

*Last Updated: December 2024*
