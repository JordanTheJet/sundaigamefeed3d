# Sunday Game Feed: Hackathon Epics and User Stories

A "TikTok for WarioWare-style micro-games" requires a tight **create→store→serve→play** loop that can be demonstrated in minutes. This research synthesis provides the technical architecture, design patterns, and sprint-ready user stories to ship a working MVE with a 4-5 person team.

## The critical path is simple

Build exactly one thing: a user creates a micro-game via AI prompt, it gets stored, and another user plays it in a feed. Everything else—auth, social features, multiple templates—gets cut. The research reveals that **120 BPM with 8-beat (4-second) games** is the sweet spot for WarioWare-style timing, **CSS scroll-snap** delivers TikTok-feel without complexity, and **sandboxed iframes** solve the AI-generated code execution problem without heavy infrastructure.

---

## Technical architecture that ships fast

The stack (React + Phaser.js + Supabase ) is well-suited, but the integration pattern matters more than the tools.

### Recommended architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      React App (Vite)                            │
│  ┌──────────────────┐                    ┌───────────────────┐  │
│  │   CREATE MODE    │                    │    PLAY MODE      │  │
│  │  - Prompt input  │                    │  - Vertical feed  │  │
│  │  - AI generation │                    │  - Snap scroll    │  │
│  │  - Preview       │                    │  - Score/streak   │  │
│  └────────┬─────────┘                    └─────────┬─────────┘  │
│           │                                        │            │
│           └──────────┬─────────────────────────────┘            │
│                      │                                          │
│         ┌────────────▼────────────┐                            │
│         │   GAME SANDBOX IFRAME   │ ← sandboxed iframe         │
│         │   - Phaser instance     │    with postMessage API    │
│         │   - AI-generated code   │                            │
│         └─────────────────────────┘                            │
└─────────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
         ┌─────────┐    ┌─────────┐    ┌─────────┐
         │Supabase │    │Claude/  │    supabase
         │(metadata)│    │Gemini   │    │storage (code) │
         └─────────┘    └─────────┘    └─────────┘
```

### The game manifest contract (define first, build parallel)

Every team member builds against this shared interface:

```typescript
interface GameManifest {
  id: string;
  title: string;
  instruction: string;        // "Dodge!" "Catch!" "Tap!"
  duration: 4 | 8;            // seconds (8 or 16 beats at 120 BPM)
  code: string;               // AI-generated game logic
  createdAt: Date;
}

interface GameAPI {
  createGame(prompt: string): Promise<GameManifest>;
  getGame(id: string): Promise<GameManifest>;
  getGameFeed(cursor?: string): Promise<GameManifest[]>;
}
```

---

## WarioWare timing implementation

The research confirms **beats, not seconds** as the core timing unit. This enables speed-up mechanics to work naturally.

| Game Type | Beats | Duration @ 120 BPM | Use Case |
|-----------|-------|-------------------|----------|
| Standard | 8 | 4 seconds | Most micro-games |
| Extended | 16 | 8 seconds | Puzzle-style games |

**Core timing formula:**
```javascript
const BPM = 120;
const BEAT_DURATION = 60 / BPM; // 0.5 seconds
const GAME_BEATS = 8;
const GAME_DURATION = BEAT_DURATION * GAME_BEATS; // 4 seconds

// Speed-up on streak (increase BPM by ~15 after 5 wins)
const speedMultiplier = 1 + (streak > 5 ? 0.25 : streak > 3 ? 0.15 : 0);
```

**Transition sequence (between games):**
1. Game ends → **Result flash** (WIN/LOSE) for 0.5s
2. **Intermission screen** (score, streak, lives) for 1s
3. **Instruction appears** ("Dodge!") for 0.5s
4. Next game starts immediately

---

## Epic structure by team role

### Epic 1: Game Creation Pipeline (Frontend Create + Backend + Integration)

**Goal:** User enters a prompt, AI generates a playable micro-game, it gets stored.

#### User Stories - Frontend Create Mode

| ID | Story | Acceptance Criteria | Points |
|----|-------|---------------------|--------|
| C1 | As a creator, I can enter a game idea prompt so the AI generates a game | Text input → Submit → Loading state → Preview | 3 |
| C2 | As a creator, I can preview the generated game before publishing | Playable preview in sandbox iframe | 2 |
| C3 | As a creator, I can see the instruction word the AI chose | "Dodge!", "Catch!" etc. displayed in preview | 1 |
| C4 | As a creator, I can publish my game to the feed | Publish button → Success confirmation → Game ID returned | 2 |

**Cut for MVE:** Edit/regenerate, custom assets, difficulty settings

#### User Stories - Backend

| ID | Story | Acceptance Criteria | Points |
|----|-------|---------------------|--------|
| B1 | As the system, I can call Claude/Gemini with a constrained prompt to generate game code | API call returns valid JS matching template | 3 |
| B2 | As the system, I can validate generated code before storing | Syntax check passes, required functions exist | 2 |
| B3 | As the system, I can store game manifest in Supabase | Insert succeeds, returns game ID | 1 |
| B4 | As the system, I can store game code in supabase storage | Code uploadable and retrievable by game ID | 2 |

**AI prompt template (proven pattern):**

```
You generate 4-second browser micro-games. Output JSON matching this exact schema:

{
  "title": "string (3-5 words)",
  "instruction": "string (one word: Dodge!, Catch!, Tap!, etc.)",
  "code": "string (complete JavaScript)"
}

The code must implement these functions:
- init(canvas, ctx) - setup game state
- update(deltaTime, input) - game logic, return {won: bool, lost: bool}
- render(ctx) - draw current state

The game must:
- Be winnable in 4 seconds
- Use only canvas 2D API
- Handle touch input via input.tapX, input.tapY (null if no tap)
- Have ONE clear objective matching the instruction

User's game idea: [PROMPT]
```

---

### Epic 2: Game Playback Feed (Frontend Play Mode)

**Goal:** User scrolls through games TikTok-style, plays each one, sees score/streak.

#### User Stories - Frontend Play Mode

| ID | Story | Acceptance Criteria | Points |
|----|-------|---------------------|--------|
| P1 | As a player, I see a full-screen game when I open the app | First game loads, fills viewport | 2 |
| P2 | As a player, I can swipe up to get the next game | Vertical snap-scroll, next game loads | 3 |
| P3 | As a player, I can tap/interact with the game to play | Touch input detected, affects game state | 2 |
| P4 | As a player, I see WIN or LOSE feedback when the game ends | Clear visual + sound feedback | 1 |
| P5 | As a player, I see my current streak between games | Intermission shows streak count | 1 |
| P6 | As a player, I see a timer bar during gameplay | Visual countdown synced to game duration | 1 |

**CSS scroll-snap implementation (no library needed):**

```css
.feed-container {
  height: 100vh;
  overflow-y: scroll;
  scroll-snap-type: y mandatory;
  scroll-behavior: smooth;
}

.game-card {
  height: 100vh;
  scroll-snap-align: start;
}
```

**Sandboxed iframe execution:**

```html
<iframe 
  id="game-sandbox"
  sandbox="allow-scripts"
  srcdoc="<!-- Phaser + game code injected here -->"
></iframe>
```

Communication via postMessage:
```javascript
// Host sends game code
iframe.contentWindow.postMessage({ type: 'LOAD_GAME', code: gameCode }, '*');

// Sandbox reports results
window.addEventListener('message', (e) => {
  if (e.data.type === 'GAME_RESULT') {
    handleResult(e.data.won, e.data.score);
  }
});
```

---

### Epic 3: Audio System (Sound/Music)

**Goal:** Beat-synced background music, instant sound effects on game events.

#### User Stories - Sound/Music

| ID | Story | Acceptance Criteria | Points |
|----|-------|---------------------|--------|
| S1 | As a player, I hear background music at 120 BPM | Music loops, matches game tempo | 2 |
| S2 | As a player, I hear a distinct sound on WIN | Positive sound plays immediately | 1 |
| S3 | As a player, I hear a distinct sound on LOSE | Negative sound plays immediately | 1 |
| S4 | As a player, I hear a "speed up" audio cue on streak | Tempo/pitch increases audibly | 1 |

**Recommended approach (no API needed):**

Use **jsfxr** for procedural 8-bit sounds (runs entirely in browser):
```javascript
import { createSound, Preset } from 'jsfxr';

const winSound = createSound(Preset.POWERUP);
const loseSound = createSound(Preset.HURT);
const tickSound = createSound(Preset.BLIP);

export function playWin() { new Audio(winSound).play(); }
export function playLose() { new Audio(loseSound).play(); }
```

For music: Pre-generate a few 120 BPM loops using **Tone.js** or include royalty-free chiptune tracks.

---

### Epic 4: Integration & Deployment (DevOps)

**Goal:** All pieces connect, app deploys, team doesn't block each other.

#### User Stories - Integration/DevOps

| ID | Story | Acceptance Criteria | Points |
|----|-------|---------------------|--------|
| I1 | As a developer, I can run the full app locally | `npm run dev` works for all team members | 1 |
| I2 | As a developer, I can see my changes deployed within 5 minutes | Vercel auto-deploy from main | 2 
| I3 | As a developer, I have TypeScript interfaces for all shared contracts | `types/` folder with GameManifest, GameAPI | 1 |
| I4 | As a developer, I can test against mock API while backend is built | MSW or JSON mock returns sample games | 2 |
| I5 | As the team, we can demonstrate create→play loop end-to-end | Demo video recordable | 1 |

**Folder structure for parallel work (minimal conflicts):**

```
/src
  /components
    /create/     ← Frontend Create owns exclusively
    /play/       ← Frontend Play owns exclusively
    /shared/     ← Only GameSandbox, UI primitives
  /api/          ← Backend owns
  /lib/
    /audio/      ← Sound dev owns exclusively
    /supabase/   ← Backend owns
  /types/        ← Shared, changes require coordination
```

---

## Sprint timeline for a few-hour hackathon

### Hour 0-0:30 — Setup & Contracts (Everyone)

- [ ] Clone repo, install deps, verify `npm run dev`
- [ ] **Define GameManifest and GameAPI interfaces** (Integration Lead)
- [ ] Create Supabase project, share credentials
- [ ] Each dev creates their folder, makes initial commit

### Hour 0:30-1:30 — Parallel Build (No Integration)

| Role | Task | Deliverable |
|------|------|-------------|
| Frontend Create | Build prompt input + submit UI with mock response | Working form that shows fake preview |
| Frontend Play | Build snap-scroll feed with hardcoded game cards | Scrollable feed with placeholder games |
| Backend | Create Supabase schema + /api/games endpoints | API returns mock GameManifest |
| Sound | Create audio module with win/lose/music | Exportable `playWin()`, `playLose()`, `startMusic()` |
| Integration | Build GameSandbox iframe component | Iframe that executes code via postMessage |

### Hour 1:30-2:30 — First Integration

- [ ] Connect Create UI → Backend API → Supabase
- [ ] Connect Play feed → Backend API → Real game data
- [ ] Integrate GameSandbox into Play mode
- [ ] Add sound hooks to game result events

### Hour 2:30-3:30 — Polish the Demo Flow

- [ ] One AI-generated game works end-to-end
- [ ] Create → Play loop demonstrated
- [ ] Timer bar and instruction text visible
- [ ] Win/lose sounds play
- [ ] Streak counter increments

### Hour 3:30-4:00 — Demo Prep

- [ ] Record backup video of working demo
- [ ] Pre-populate feed with 3-5 working games
- [ ] Test on target presentation device
- [ ] Prepare 2-minute demo script

---

## Key technical specifications

### Game code template (AI fills in the functions)

```javascript
// Template wrapper - fixed
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let gameState = {};

// AI generates these three functions
function init() { /* AI: setup gameState */ }
function update(dt, input) { /* AI: return {won, lost} */ }
function render() { /* AI: draw to ctx */ }

// Template wrapper - fixed
init();
let lastTime = 0;
function loop(time) {
  const dt = (time - lastTime) / 1000;
  lastTime = time;
  const result = update(dt, getInput());
  render();
  if (result.won || result.lost) {
    parent.postMessage({ type: 'GAME_RESULT', won: result.won }, '*');
  } else {
    requestAnimationFrame(loop);
  }
}
requestAnimationFrame(loop);
```

### Intermission screen content

Display between games for **1 second**:
- Current score (games won)
- Current streak (consecutive wins)  
- Lives remaining (4 max, lose 1 per fail)
- "SPEED UP!" if streak hits 5

### Database schema (Supabase)

```sql
CREATE TABLE games (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  instruction TEXT NOT NULL,
  code_url TEXT NOT NULL,  -- R2 URL
  created_at TIMESTAMP DEFAULT NOW()
);

-- Public read for demo
CREATE POLICY "Public read" ON games FOR SELECT USING (true);
CREATE POLICY "Public insert" ON games FOR INSERT WITH CHECK (true);
```

---

## What to cut vs keep

| Keep (MVE) | Cut (Post-hackathon) |
|------------|---------------------|
| Single prompt → single game | Multiple templates |
| Anonymous creation | User auth/profiles |
| Linear feed | Algorithm/personalization |
| Win/lose only | Point scoring |
| 4-second games only | Variable durations |
| One instruction word | Custom instructions |
| Basic timer bar | Animated bomb fuse |
| 3-5 pre-seeded games | Empty state handling |

---

## Risk mitigation

**Risk: AI generates broken code**
- Mitigation: Syntax validation before save, fallback to a known-working game if generation fails 3 times

**Risk: Integration conflicts at merge time**
- Mitigation: Merge to main every 2 hours, each dev owns separate folders

**Risk: Game sandbox doesn't load in time**
- Mitigation: Pre-load next 2 games while current one plays

**Risk: Demo device fails**
- Mitigation: Record backup video during Hour 3:30, have localhost version ready

The research confirms this architecture is achievable in a short hackathon. The combination of sandboxed iframes (no complex security infrastructure), CSS scroll-snap (no custom gesture handling), and AI-constrained templates (structured output) removes the hardest technical challenges. Focus the demo on the magical moment: typing "a game where you dodge falling anvils" and playing it 10 seconds later.
