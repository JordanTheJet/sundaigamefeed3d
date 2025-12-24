# Game Requirements

## Format Constraints

| Property | Requirement |
|----------|-------------|
| **Language** | TypeScript (compiled to ES modules) |
| **Engine** | Phaser 3.80+ |
| **File** | Single `main.ts` file per game |
| **Instruction** | One word, ALL CAPS (e.g., "DODGE!", "CATCH!", "TAP!") |
| **Resolution** | 640×640 pixels (square canvas) |
| **Duration** | 4 seconds (8 beats) or 8 seconds (16 beats) |
| **Outcome** | Binary pass/fail (score > 0 = pass, score = 0 = fail) |
| **Speed Multiplier** | 1.0× to 5.0× (progressive difficulty) |

---

## Beat-Based Timing System

All game timing syncs to **120 BPM** (beats per minute):

| Duration | Beats | Seconds | Usage |
|----------|-------|---------|-------|
| **Normal Game** | 8 beats | 4 seconds | Most microgames (default) |
| **Long Game** | 16 beats | 8 seconds | Complex games |
| **Countdown** | 4 beats | 2 seconds | Final 3-2-1 countdown |

### Timing Constants

```typescript
const BPM = 120;
const BEAT_DURATION = 60 / BPM;  // 0.5 seconds
const NORMAL_DURATION = 4;       // 8 beats
const LONG_DURATION = 8;         // 16 beats
```

---

## File Structure

```
games/
└── [game_name]/
    └── main.ts          # Game logic (extends Microgame)
    
# Assets stored separately in Supabase Storage
assets/
└── [game_id]/
    ├── sprite.png
    └── sound.mp3
```

---

## Microgame Base Class

All games extend the `Microgame` class which handles lifecycle, timing, and scoring.

```typescript
import { Microgame, MicrogameConfig } from '@/engine/Microgame';

export const metadata = {
  instruction: 'TAP!',
  duration: 4 as const,
  tags: ['reflex', 'beginner']
};

export default class MyGame extends Microgame {
  constructor(config: MicrogameConfig) {
    super('my-game', config);
  }
  
  // Required: Initialize game objects
  setup(): void {
    // Create sprites, set up physics, etc.
  }
  
  // Required: Game logic (called every frame until outcome determined)
  tick(delta: number): void {
    // delta is in seconds
    // Move objects, check collisions, etc.
  }
  
  // Optional: Cleanup when game ends
  cleanup(): void {
    // Remove event listeners, etc.
  }
}
```

### Available Properties

```typescript
// Read from config
this.config.instruction      // string - Display instruction
this.config.duration         // 4 | 8 - Game duration in seconds
this.config.speedMultiplier  // number - Current difficulty (1.0-5.0)

// Shortcuts
this.speedMultiplier         // Same as config.speedMultiplier
this.timeRemaining           // Seconds left
this.progress                // 0.0 to 1.0 progress through game

// State (read-only)
this.score                   // Current score
this.outcomeDetermined       // Has win/lose been decided?
this.gameEnded               // Has game finished?
```

### Available Methods

```typescript
// Call when player achieves objective
this.addScore(points: number): void

// Call when outcome is decided (stops tick() from being called)
this.setOutcome(): void

// Emit events to feed UI
this.events.emit('scoreUpdate', score)
this.events.emit('gameOver', { score, passed, timeElapsed })
```

---

## Core Rules

### Speed Multiplier

Games **MUST** scale difficulty with `speedMultiplier` (1.0 to 5.0).

**Apply to:**
- Movement velocities
- Spawn rates / intervals
- Animation speeds

**DO NOT apply to:**
- Collision shapes / hitboxes
- Visual sizes
- Delta time (it's already frame-independent)

```typescript
// ✅ CORRECT
const speed = BASE_SPEED * this.speedMultiplier;
sprite.x += speed * delta;

// ❌ WRONG - Don't multiply delta
sprite.x += BASE_SPEED * delta * this.speedMultiplier;

// ✅ CORRECT - Spawn intervals
const spawnInterval = BASE_INTERVAL / this.speedMultiplier;

// ❌ WRONG - Scaling collision shapes
sprite.setScale(1 / this.speedMultiplier);  // Don't do this
```

### Win/Lose System

Games use a **two-phase** completion system:

1. **Outcome Phase**: Win/lose is determined, `tick()` stops
2. **Animation Phase**: Game visuals continue until timer ends

```typescript
tick(delta: number): void {
  // Check win condition
  if (playerTappedTarget) {
    this.addScore(100);      // Any positive score = win
    this.setOutcome();       // Stops future tick() calls
    this.playWinAnimation(); // Visual feedback continues
    return;
  }
  
  // Check lose condition
  if (playerHitObstacle) {
    this.setOutcome();       // Score stays 0 = lose
    this.playLoseAnimation();
    return;
  }
  
  // Normal gameplay continues...
}
```

**Important:**
- `tick()` is NOT called after `setOutcome()` is set
- The timer continues running for visual consistency
- `cleanup()` is called when the timer actually expires
- Feed determines pass/fail from final score (>0 = pass)

### Instruction Text

- Set via `metadata.instruction`
- Single action verb in ALL CAPS
- Maximum 12 characters
- Examples: `"DODGE!"`, `"CATCH!"`, `"TAP!"`, `"AVOID!"`, `"COLLECT!"`

### Input Handling

Games are **touch-first** but support mouse for desktop.

```typescript
setup(): void {
  // Tap/Click detection
  this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
    this.handleTap(pointer.x, pointer.y);
  });
  
  // Drag detection (optional)
  this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
    if (pointer.isDown) {
      this.handleDrag(pointer.x, pointer.y);
    }
  });
  
  // Release detection (optional)
  this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
    this.handleRelease(pointer.x, pointer.y);
  });
}
```

**Guidelines:**
- Use `pointer` events (work for both touch and mouse)
- Design for single-touch interaction
- Ensure touch targets are at least 44×44 pixels
- Avoid gestures that conflict with feed swipe (up/down)

---

## Complete Example

A simple "tap the target" game demonstrating all patterns:

```typescript
import { Microgame, MicrogameConfig } from '@/engine/Microgame';
import Phaser from 'phaser';

// Metadata for feed display
export const metadata = {
  instruction: 'TAP!',
  duration: 4 as const,
  tags: ['reflex', 'beginner']
};

export default class TapTarget extends Microgame {
  private target!: Phaser.GameObjects.Arc;
  private readonly TARGET_RADIUS = 40;
  private readonly BASE_SPEED = 150;
  private velocity = { x: 1, y: 1 };
  
  constructor(config: MicrogameConfig) {
    super('tap-target', config);
  }
  
  setup(): void {
    // Create target circle
    this.target = this.add.circle(
      Phaser.Math.Between(100, 540),
      Phaser.Math.Between(100, 540),
      this.TARGET_RADIUS,
      0x00ff88
    );
    
    // Random initial direction
    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
    this.velocity = {
      x: Math.cos(angle),
      y: Math.sin(angle)
    };
    
    // Set up tap detection
    this.input.on('pointerdown', this.handleTap, this);
  }
  
  tick(delta: number): void {
    // Move target (scaled by speedMultiplier)
    const speed = this.BASE_SPEED * this.speedMultiplier * delta;
    this.target.x += this.velocity.x * speed;
    this.target.y += this.velocity.y * speed;
    
    // Bounce off walls
    if (this.target.x <= this.TARGET_RADIUS || this.target.x >= 640 - this.TARGET_RADIUS) {
      this.velocity.x *= -1;
      this.target.x = Phaser.Math.Clamp(this.target.x, this.TARGET_RADIUS, 640 - this.TARGET_RADIUS);
    }
    if (this.target.y <= this.TARGET_RADIUS || this.target.y >= 640 - this.TARGET_RADIUS) {
      this.velocity.y *= -1;
      this.target.y = Phaser.Math.Clamp(this.target.y, this.TARGET_RADIUS, 640 - this.TARGET_RADIUS);
    }
  }
  
  private handleTap(pointer: Phaser.Input.Pointer): void {
    // Ignore taps after outcome determined
    if (this.outcomeDetermined) return;
    
    // Check if tap hit the target
    const distance = Phaser.Math.Distance.Between(
      pointer.x, pointer.y,
      this.target.x, this.target.y
    );
    
    if (distance <= this.TARGET_RADIUS) {
      // Win!
      this.addScore(100);
      this.setOutcome();
      
      // Visual feedback
      this.target.setFillStyle(0x00ff00);
      this.tweens.add({
        targets: this.target,
        scale: 1.5,
        alpha: 0,
        duration: 300,
        ease: 'Power2'
      });
    } else {
      // Wrong tap - visual feedback but no fail
      const miss = this.add.circle(pointer.x, pointer.y, 20, 0xff0000, 0.5);
      this.tweens.add({
        targets: miss,
        scale: 2,
        alpha: 0,
        duration: 200,
        onComplete: () => miss.destroy()
      });
    }
  }
  
  cleanup(): void {
    this.input.off('pointerdown', this.handleTap, this);
  }
}
```

---

## Game Templates

### Dodge Game

Player avoids obstacles by moving:

```typescript
export const metadata = {
  instruction: 'DODGE!',
  duration: 4 as const,
  tags: ['reflex', 'movement']
};

export default class DodgeGame extends Microgame {
  private player!: Phaser.GameObjects.Arc;
  private obstacles: Phaser.GameObjects.Arc[] = [];
  private spawnTimer = 0;
  
  private readonly PLAYER_RADIUS = 25;
  private readonly OBSTACLE_RADIUS = 20;
  private readonly BASE_SPAWN_RATE = 0.8;
  private readonly BASE_OBSTACLE_SPEED = 300;
  
  setup(): void {
    // Player follows pointer
    this.player = this.add.circle(320, 500, this.PLAYER_RADIUS, 0x00ff88);
    
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.player.x = Phaser.Math.Clamp(pointer.x, this.PLAYER_RADIUS, 640 - this.PLAYER_RADIUS);
      this.player.y = Phaser.Math.Clamp(pointer.y, this.PLAYER_RADIUS, 640 - this.PLAYER_RADIUS);
    });
    
    // Start with a win - lose if hit
    this.addScore(100);
  }
  
  tick(delta: number): void {
    // Spawn obstacles
    this.spawnTimer -= delta;
    if (this.spawnTimer <= 0) {
      this.spawnObstacle();
      this.spawnTimer = this.BASE_SPAWN_RATE / this.speedMultiplier;
    }
    
    // Move obstacles & check collisions
    const speed = this.BASE_OBSTACLE_SPEED * this.speedMultiplier * delta;
    
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.y += speed;
      
      // Remove if off screen
      if (obs.y > 680) {
        obs.destroy();
        this.obstacles.splice(i, 1);
        continue;
      }
      
      // Check collision
      const dist = Phaser.Math.Distance.Between(
        this.player.x, this.player.y,
        obs.x, obs.y
      );
      
      if (dist < this.PLAYER_RADIUS + this.OBSTACLE_RADIUS) {
        // Hit! Reset score to 0 (fail)
        this.score = 0;
        this.setOutcome();
        this.player.setFillStyle(0xff0000);
        return;
      }
    }
  }
  
  private spawnObstacle(): void {
    const x = Phaser.Math.Between(this.OBSTACLE_RADIUS, 640 - this.OBSTACLE_RADIUS);
    const obs = this.add.circle(x, -this.OBSTACLE_RADIUS, this.OBSTACLE_RADIUS, 0xff4444);
    this.obstacles.push(obs);
  }
}
```

### Catch Game

Player catches falling objects:

```typescript
export const metadata = {
  instruction: 'CATCH!',
  duration: 4 as const,
  tags: ['reflex', 'collection']
};

export default class CatchGame extends Microgame {
  private catcher!: Phaser.GameObjects.Rectangle;
  private target!: Phaser.GameObjects.Arc;
  
  private readonly CATCHER_WIDTH = 80;
  private readonly CATCHER_HEIGHT = 20;
  private readonly TARGET_RADIUS = 15;
  private readonly BASE_FALL_SPEED = 200;
  
  setup(): void {
    // Catcher at bottom
    this.catcher = this.add.rectangle(320, 600, this.CATCHER_WIDTH, this.CATCHER_HEIGHT, 0x00ff88);
    
    // Target at top
    this.target = this.add.circle(
      Phaser.Math.Between(50, 590),
      50,
      this.TARGET_RADIUS,
      0xffff00
    );
    
    // Move catcher with pointer
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.catcher.x = Phaser.Math.Clamp(
        pointer.x,
        this.CATCHER_WIDTH / 2,
        640 - this.CATCHER_WIDTH / 2
      );
    });
  }
  
  tick(delta: number): void {
    // Move target down
    this.target.y += this.BASE_FALL_SPEED * this.speedMultiplier * delta;
    
    // Check catch
    if (this.target.y >= this.catcher.y - this.CATCHER_HEIGHT / 2) {
      const catchLeft = this.catcher.x - this.CATCHER_WIDTH / 2 - this.TARGET_RADIUS;
      const catchRight = this.catcher.x + this.CATCHER_WIDTH / 2 + this.TARGET_RADIUS;
      
      if (this.target.x >= catchLeft && this.target.x <= catchRight) {
        // Caught!
        this.addScore(100);
        this.setOutcome();
        this.target.setFillStyle(0x00ff00);
      } else if (this.target.y > 640 + this.TARGET_RADIUS) {
        // Missed
        this.setOutcome();
      }
    }
  }
}
```

### Memory Game (Long Duration)

Remember the pattern:

```typescript
export const metadata = {
  instruction: 'MATCH!',
  duration: 8 as const,  // Long game - 16 beats
  tags: ['memory', 'puzzle']
};

export default class MemoryGame extends Microgame {
  private tiles: Phaser.GameObjects.Rectangle[] = [];
  private pattern: number[] = [];
  private playerPattern: number[] = [];
  private phase: 'show' | 'input' = 'show';
  private showIndex = 0;
  private showTimer = 0;
  
  private readonly GRID_SIZE = 3;
  private readonly TILE_SIZE = 150;
  private readonly SHOW_DURATION = 0.4;
  
  setup(): void {
    // Create 3x3 grid
    const startX = (640 - this.GRID_SIZE * this.TILE_SIZE) / 2 + this.TILE_SIZE / 2;
    const startY = (640 - this.GRID_SIZE * this.TILE_SIZE) / 2 + this.TILE_SIZE / 2;
    
    for (let i = 0; i < this.GRID_SIZE * this.GRID_SIZE; i++) {
      const x = startX + (i % this.GRID_SIZE) * this.TILE_SIZE;
      const y = startY + Math.floor(i / this.GRID_SIZE) * this.TILE_SIZE;
      
      const tile = this.add.rectangle(x, y, this.TILE_SIZE - 10, this.TILE_SIZE - 10, 0x444466);
      tile.setInteractive();
      tile.setData('index', i);
      this.tiles.push(tile);
    }
    
    // Generate pattern (3-5 tiles based on speed)
    const patternLength = Math.min(3 + Math.floor(this.speedMultiplier), 5);
    for (let i = 0; i < patternLength; i++) {
      this.pattern.push(Phaser.Math.Between(0, 8));
    }
    
    // Set up input
    this.input.on('gameobjectdown', this.handleTileClick, this);
  }
  
  tick(delta: number): void {
    if (this.phase === 'show') {
      // Show pattern phase
      this.showTimer -= delta;
      
      if (this.showTimer <= 0) {
        // Reset previous tile
        if (this.showIndex > 0) {
          this.tiles[this.pattern[this.showIndex - 1]].setFillStyle(0x444466);
        }
        
        // Show next tile
        if (this.showIndex < this.pattern.length) {
          this.tiles[this.pattern[this.showIndex]].setFillStyle(0x00ff88);
          this.showIndex++;
          this.showTimer = this.SHOW_DURATION / this.speedMultiplier;
        } else {
          // Pattern complete, switch to input
          this.tiles[this.pattern[this.pattern.length - 1]].setFillStyle(0x444466);
          this.phase = 'input';
        }
      }
    }
  }
  
  private handleTileClick(_pointer: Phaser.Input.Pointer, tile: Phaser.GameObjects.Rectangle): void {
    if (this.phase !== 'input' || this.outcomeDetermined) return;
    
    const index = tile.getData('index');
    this.playerPattern.push(index);
    
    // Flash tile
    tile.setFillStyle(0x6666ff);
    this.time.delayedCall(150, () => tile.setFillStyle(0x444466));
    
    // Check if correct
    const step = this.playerPattern.length - 1;
    if (this.playerPattern[step] !== this.pattern[step]) {
      // Wrong!
      this.setOutcome();
      tile.setFillStyle(0xff0000);
      return;
    }
    
    // Check if complete
    if (this.playerPattern.length === this.pattern.length) {
      this.addScore(100);
      this.setOutcome();
      this.tiles.forEach(t => t.setFillStyle(0x00ff00));
    }
  }
}
```

---

## Checklist

Before publishing, verify:

- [ ] File is `main.ts` with default export extending `Microgame`
- [ ] `metadata` export with `instruction`, `duration`, and `tags`
- [ ] `setup()` method initializes all game objects
- [ ] `tick(delta)` method handles game logic
- [ ] `speedMultiplier` applied to all movement/timing
- [ ] `addScore()` called for win condition
- [ ] `setOutcome()` called when win/lose is determined
- [ ] Works at 640×640 resolution
- [ ] Touch/click input works properly
- [ ] No forbidden APIs (fetch, eval, localStorage, etc.)
- [ ] Code passes validation (syntax, security checks)

---

## Forbidden Patterns

The following are **not allowed** in game code:

```typescript
// ❌ Network requests
fetch()
XMLHttpRequest
WebSocket

// ❌ Code execution
eval()
new Function()
import()

// ❌ Storage access
localStorage
sessionStorage
document.cookie
indexedDB

// ❌ Navigation/popups
window.open()
window.location
history.pushState()

// ❌ External resources
Loading from external URLs
```

All assets must be uploaded through the creator interface and accessed via the provided asset loader.

---

## Performance Guidelines

| Metric | Target |
|--------|--------|
| Frame Rate | 60 FPS |
| Max Objects | ~100 active sprites |
| Max Particles | ~500 particles |
| Asset Size | < 1MB total per game |
| Code Size | < 50KB |

### Tips

1. **Object pooling** for frequently spawned objects
2. **Destroy** off-screen objects
3. **Avoid** creating objects in `tick()` - pre-create in `setup()`
4. **Use** Phaser's built-in physics sparingly
5. **Batch** similar draw calls (sprite sheets over individual images)

---

**Document Version**: 2.0 (Web/Phaser)  
**Last Updated**: December 2025
