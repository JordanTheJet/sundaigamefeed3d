# Microgame Feed Platform: Technical Architecture

## Executive Summary

A TikTok-style vertical feed of 4-8 second pass/fail microgames, designed for mobile-first web deployment. Users swipe through games, play instantly, and can fork/create their own.
/Users/jordantian/Downloads/ARCHITECTURE.md
**Technology Stack**:
- **Frontend**: React 18 + TypeScript
- **Game Engine**: Phaser 3.80 (Canvas/WebGL)
- **State Management**: Zustand
- **Backend**: Supabase (PostgreSQL + Auth + Storage + Realtime)
- **Hosting**: Vercel (frontend) + Supabase Storage (game code & assets)

**Why Phaser.js over Godot Web Export**:

| Factor | Godot WASM | Phaser.js |
|--------|------------|-----------|
| Initial Load | 15-30MB | ~500KB |
| Time to Interactive | 5-10s | <1s |
| Mobile Battery | Heavy | Light |
| Dynamic Game Loading | Rebuild required | Runtime JS import |
| Creator Mode Integration | Difficult | Native |
| React Integration | Iframe only | Direct embedding |

---

## System Architecture

### High-Level Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        BROWSER CLIENT                           │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  React Shell (Layout, Navigation, Auth)                 │   │
│  │                                                         │   │
│  │  ┌─────────────────────┐  ┌─────────────────────────┐  │   │
│  │  │   VIEW MODE         │  │   CREATOR MODE          │  │   │
│  │  │                     │  │                         │  │   │
│  │  │  ┌───────────────┐  │  │  ┌─────────────────┐   │  │   │
│  │  │  │ Phaser Canvas │  │  │  │ Monaco Editor   │   │  │   │
│  │  │  │   640x640     │  │  │  │                 │   │  │   │
│  │  │  └───────────────┘  │  │  └─────────────────┘   │  │   │
│  │  │                     │  │  ┌─────────────────┐   │  │   │
│  │  │  Feed Controls      │  │  │ Phaser Preview  │   │  │   │
│  │  │  Timer | Score      │  │  │                 │   │  │   │
│  │  │  Share | Fork       │  │  │                 │   │  │   │
│  │  └─────────────────────┘  │  └─────────────────┘   │  │   │
│  │                           │                         │  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  Zustand Store                                          │   │
│  │  - feedState (games[], currentIndex, preloaded[])       │   │
│  │  - sessionState (score, streak, speed)                  │   │
│  │  - userState (auth, preferences)                        │   │
│  │  - creatorState (code, assets, metadata)                │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ HTTPS
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                         SUPABASE                                │
│                                                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │  PostgreSQL  │  │  Auth        │  │  Supabase Storage    │  │
│  │              │  │              │  │                      │  │
│  │  - games     │  │  - OAuth     │  │  - game_code/*.ts    │  │
│  │  - users     │  │  - Anonymous │  │  - assets/*          │  │
│  │  - sessions  │  │  - JWT       │  │  - thumbnails/*      │  │
│  │  - likes     │  │              │  │                      │  │
│  │  - follows   │  │              │  │                      │  │
│  └──────────────┘  └──────────────┘  └──────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Edge Functions (Deno)                                   │  │
│  │  - /api/feed (personalized game selection)               │  │
│  │  - /api/games/validate (code safety check)               │  │
│  │  - /api/games/publish (save + process)                   │  │
│  │  - /api/share (generate share links/images)              │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Core Components

### 1. Microgame Base Class

All games extend this TypeScript class, which defines the contract between individual games and the feed system.

**File**: `src/engine/Microgame.ts`

```typescript
import Phaser from 'phaser';

export interface MicrogameConfig {
  instruction: string;      // One word, ALL CAPS (e.g., "DODGE!")
  duration: 4 | 8;          // Seconds (8 or 16 beats at 120 BPM)
  speedMultiplier: number;  // 1.0 to 5.0
}

export abstract class Microgame extends Phaser.Scene {
  // Configuration (set by feed)
  protected config: MicrogameConfig;
  
  // State
  protected score: number = 0;
  protected timeElapsed: number = 0;
  protected outcomeDetermined: boolean = false;
  protected gameEnded: boolean = false;
  
  // Constants
  static readonly CANVAS_SIZE = 640;
  static readonly BPM = 120;
  static readonly BEAT_DURATION = 60 / 120; // 0.5 seconds
  
  constructor(key: string, config: MicrogameConfig) {
    super({ key });
    this.config = config;
  }
  
  // Required: Game-specific setup
  abstract setup(): void;
  
  // Required: Game-specific update logic
  abstract tick(delta: number): void;
  
  // Optional: Cleanup
  cleanup(): void {}
  
  // Framework methods (do not override)
  create(): void {
    this.score = 0;
    this.timeElapsed = 0;
    this.outcomeDetermined = false;
    this.gameEnded = false;
    this.setup();
  }
  
  update(_time: number, delta: number): void {
    if (this.gameEnded) return;
    
    this.timeElapsed += delta / 1000;
    
    if (this.timeElapsed >= this.config.duration) {
      this.endGame();
      return;
    }
    
    if (!this.outcomeDetermined) {
      this.tick(delta / 1000);
    }
  }
  
  // Call when player wins
  protected addScore(points: number): void {
    this.score += points;
    this.events.emit('scoreUpdate', this.score);
  }
  
  // Call when outcome is decided (win or lose)
  protected setOutcome(): void {
    this.outcomeDetermined = true;
  }
  
  // Called automatically at time limit, or manually for early end
  protected endGame(): void {
    if (this.gameEnded) return;
    this.gameEnded = true;
    this.cleanup();
    this.events.emit('gameOver', {
      score: this.score,
      passed: this.score > 0,
      timeElapsed: this.timeElapsed
    });
  }
  
  // Helpers
  get speedMultiplier(): number {
    return this.config.speedMultiplier;
  }
  
  get timeRemaining(): number {
    return Math.max(0, this.config.duration - this.timeElapsed);
  }
  
  get progress(): number {
    return this.timeElapsed / this.config.duration;
  }
}
```

### 2. Game Loader

Dynamically loads game code from storage at runtime.

**File**: `src/engine/GameLoader.ts`

```typescript
import { Microgame, MicrogameConfig } from './Microgame';

interface GameModule {
  default: new (config: MicrogameConfig) => Microgame;
  metadata: {
    instruction: string;
    duration: 4 | 8;
    tags: string[];
  };
}

class GameLoader {
  private cache: Map<string, GameModule> = new Map();
  private preloading: Map<string, Promise<GameModule>> = new Map();
  
  async load(gameId: string): Promise<GameModule> {
    // Check cache
    if (this.cache.has(gameId)) {
      return this.cache.get(gameId)!;
    }
    
    // Check if already preloading
    if (this.preloading.has(gameId)) {
      return this.preloading.get(gameId)!;
    }
    
    // Start loading
    const loadPromise = this.fetchGame(gameId);
    this.preloading.set(gameId, loadPromise);
    
    const module = await loadPromise;
    this.cache.set(gameId, module);
    this.preloading.delete(gameId);
    
    return module;
  }
  
  async preload(gameIds: string[]): Promise<void> {
    await Promise.all(gameIds.map(id => this.load(id)));
  }
  
  private async fetchGame(gameId: string): Promise<GameModule> {
    const url = `${import.meta.env.VITE_STORAGE_URL}/games/${gameId}/main.js`;
    const module = await import(/* @vite-ignore */ url);
    return module as GameModule;
  }
  
  clearCache(): void {
    this.cache.clear();
  }
}

export const gameLoader = new GameLoader();
```

### 3. Feed Manager

Manages the infinite scroll feed with preloading.

**File**: `src/feed/FeedManager.ts`

```typescript
import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { gameLoader } from '../engine/GameLoader';

interface GameEntry {
  id: string;
  instruction: string;
  duration: 4 | 8;
  creator: {
    id: string;
    username: string;
  };
  stats: {
    plays: number;
    passRate: number;
    likes: number;
  };
  createdAt: string;
}

interface FeedState {
  games: GameEntry[];
  currentIndex: number;
  isLoading: boolean;
  
  // Actions
  fetchMore: () => Promise<void>;
  goToNext: () => void;
  goToPrevious: () => void;
  setCurrentIndex: (index: number) => void;
}

export const useFeedStore = create<FeedState>((set, get) => ({
  games: [],
  currentIndex: 0,
  isLoading: false,
  
  fetchMore: async () => {
    if (get().isLoading) return;
    set({ isLoading: true });
    
    const { data, error } = await supabase
      .rpc('get_feed', {
        user_id: supabase.auth.getUser()?.data?.user?.id,
        limit: 10,
        offset: get().games.length
      });
    
    if (!error && data) {
      set(state => ({ 
        games: [...state.games, ...data],
        isLoading: false 
      }));
      
      // Preload next 3 games
      const nextGames = data.slice(0, 3);
      gameLoader.preload(nextGames.map(g => g.id));
    }
  },
  
  goToNext: () => {
    const { currentIndex, games, fetchMore } = get();
    const newIndex = currentIndex + 1;
    
    if (newIndex >= games.length - 3) {
      fetchMore();
    }
    
    if (newIndex < games.length) {
      set({ currentIndex: newIndex });
      // Preload ahead
      const preloadIndex = newIndex + 2;
      if (games[preloadIndex]) {
        gameLoader.preload([games[preloadIndex].id]);
      }
    }
  },
  
  goToPrevious: () => {
    const { currentIndex } = get();
    if (currentIndex > 0) {
      set({ currentIndex: currentIndex - 1 });
    }
  },
  
  setCurrentIndex: (index) => set({ currentIndex: index })
}));
```

### 4. Session Manager

Tracks player progress across games.

**File**: `src/session/SessionManager.ts`

```typescript
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SessionState {
  score: number;
  streak: number;
  maxStreak: number;
  gamesPlayed: number;
  gamesPassed: number;
  speedMultiplier: number;
  
  // Actions
  recordResult: (passed: boolean, points: number) => void;
  reset: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set, get) => ({
      score: 0,
      streak: 0,
      maxStreak: 0,
      gamesPlayed: 0,
      gamesPassed: 0,
      speedMultiplier: 1.0,
      
      recordResult: (passed, points) => {
        const state = get();
        
        if (passed) {
          const newStreak = state.streak + 1;
          const streakBonus = Math.floor(newStreak / 5) * 50;
          
          set({
            score: state.score + points + streakBonus,
            streak: newStreak,
            maxStreak: Math.max(state.maxStreak, newStreak),
            gamesPlayed: state.gamesPlayed + 1,
            gamesPassed: state.gamesPassed + 1,
            speedMultiplier: Math.min(5.0, state.speedMultiplier + 0.1)
          });
        } else {
          set({
            streak: 0,
            gamesPlayed: state.gamesPlayed + 1,
            speedMultiplier: Math.max(1.0, state.speedMultiplier - 0.3)
          });
        }
      },
      
      reset: () => set({
        score: 0,
        streak: 0,
        gamesPlayed: 0,
        gamesPassed: 0,
        speedMultiplier: 1.0
      })
    }),
    { name: 'microgame-session' }
  )
);
```

---

## View Mode Components

### Feed View

**File**: `src/components/FeedView.tsx`

```tsx
import { useEffect, useRef, useCallback } from 'react';
import { useSwipeable } from 'react-swipeable';
import { useFeedStore } from '../feed/FeedManager';
import { useSessionStore } from '../session/SessionManager';
import { GameCanvas } from './GameCanvas';
import { FeedUI } from './FeedUI';

export function FeedView() {
  const { games, currentIndex, goToNext, goToPrevious, fetchMore } = useFeedStore();
  const { recordResult, speedMultiplier } = useSessionStore();
  const currentGame = games[currentIndex];
  
  useEffect(() => {
    fetchMore();
  }, []);
  
  const handleGameOver = useCallback((result: { passed: boolean; score: number }) => {
    recordResult(result.passed, result.score);
    // Auto-advance after delay
    setTimeout(goToNext, 1500);
  }, [recordResult, goToNext]);
  
  const swipeHandlers = useSwipeable({
    onSwipedUp: goToNext,
    onSwipedDown: goToPrevious,
    trackMouse: true
  });
  
  if (!currentGame) {
    return <LoadingSpinner />;
  }
  
  return (
    <div {...swipeHandlers} className="feed-container">
      <GameCanvas
        gameId={currentGame.id}
        config={{
          instruction: currentGame.instruction,
          duration: currentGame.duration,
          speedMultiplier
        }}
        onGameOver={handleGameOver}
      />
      <FeedUI game={currentGame} />
    </div>
  );
}
```

### Game Canvas

**File**: `src/components/GameCanvas.tsx`

```tsx
import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { gameLoader } from '../engine/GameLoader';
import { MicrogameConfig } from '../engine/Microgame';

interface Props {
  gameId: string;
  config: MicrogameConfig;
  onGameOver: (result: { passed: boolean; score: number }) => void;
}

export function GameCanvas({ gameId, config, onGameOver }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  
  useEffect(() => {
    let mounted = true;
    
    async function initGame() {
      setIsLoading(true);
      
      // Load game module
      const module = await gameLoader.load(gameId);
      
      if (!mounted) return;
      
      // Destroy previous game
      if (gameRef.current) {
        gameRef.current.destroy(true);
      }
      
      // Create game instance
      const GameClass = module.default;
      const scene = new GameClass(config);
      
      scene.events.on('gameOver', onGameOver);
      
      gameRef.current = new Phaser.Game({
        type: Phaser.AUTO,
        parent: containerRef.current!,
        width: 640,
        height: 640,
        scene: scene,
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_BOTH
        },
        backgroundColor: '#1a1a2e'
      });
      
      setIsLoading(false);
    }
    
    initGame();
    
    return () => {
      mounted = false;
      if (gameRef.current) {
        gameRef.current.destroy(true);
      }
    };
  }, [gameId, config, onGameOver]);
  
  return (
    <div className="game-canvas-container">
      {isLoading && <LoadingOverlay />}
      <div ref={containerRef} className="game-canvas" />
    </div>
  );
}
```

### Feed UI Overlay

**File**: `src/components/FeedUI.tsx`

```tsx
import { useSessionStore } from '../session/SessionManager';
import { Timer } from './Timer';
import { ShareButton } from './ShareButton';
import { ForkButton } from './ForkButton';
import { LikeButton } from './LikeButton';

interface Props {
  game: GameEntry;
}

export function FeedUI({ game }: Props) {
  const { score, streak } = useSessionStore();
  
  return (
    <div className="feed-ui">
      {/* Instruction Banner */}
      <div className="instruction-banner">
        <span className="instruction-text">{game.instruction}</span>
      </div>
      
      {/* Timer */}
      <Timer duration={game.duration} />
      
      {/* Score Display */}
      <div className="score-display">
        <span className="score">{score.toLocaleString()}</span>
        {streak >= 5 && (
          <span className="streak">🔥 {streak}</span>
        )}
      </div>
      
      {/* Action Buttons */}
      <div className="action-buttons">
        <ShareButton gameId={game.id} />
        <ForkButton gameId={game.id} />
        <LikeButton gameId={game.id} />
      </div>
      
      {/* Creator Info */}
      <div className="creator-info">
        <span className="username">@{game.creator.username}</span>
        <span className="stats">
          {(game.stats.passRate * 100).toFixed(0)}% pass rate
        </span>
      </div>
    </div>
  );
}
```

---

## Creator Mode Components

### Creator View

**File**: `src/components/CreatorView.tsx`

```tsx
import { useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { CodeEditor } from './CodeEditor';
import { GamePreview } from './GamePreview';
import { PropertiesPanel } from './PropertiesPanel';
import { AssetManager } from './AssetManager';
import { validateGameCode } from '../creator/validator';
import { publishGame } from '../creator/publisher';

export function CreatorView() {
  const { forkId } = useParams();
  const navigate = useNavigate();
  
  const [code, setCode] = useState(DEFAULT_TEMPLATE);
  const [metadata, setMetadata] = useState({
    instruction: 'TAP!',
    duration: 4 as 4 | 8,
    tags: [] as string[]
  });
  const [assets, setAssets] = useState<Asset[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [isPublishing, setIsPublishing] = useState(false);
  
  // Load fork source if forking
  useEffect(() => {
    if (forkId) {
      loadForkSource(forkId);
    }
  }, [forkId]);
  
  const handleValidate = useCallback(() => {
    const result = validateGameCode(code);
    setErrors(result.errors);
    return result.isValid;
  }, [code]);
  
  const handlePublish = useCallback(async () => {
    if (!handleValidate()) return;
    
    setIsPublishing(true);
    try {
      const gameId = await publishGame({
        code,
        metadata,
        assets,
        forkedFrom: forkId
      });
      navigate(`/game/${gameId}`);
    } catch (err) {
      setErrors([err.message]);
    } finally {
      setIsPublishing(false);
    }
  }, [code, metadata, assets, forkId]);
  
  return (
    <div className="creator-layout">
      <header className="creator-header">
        <button onClick={() => navigate(-1)}>← Back</button>
        <h1>Creator Mode</h1>
        <button 
          onClick={handlePublish} 
          disabled={isPublishing}
          className="publish-btn"
        >
          {isPublishing ? 'Publishing...' : 'Publish'}
        </button>
      </header>
      
      <main className="creator-main">
        <div className="creator-left">
          <GamePreview code={code} metadata={metadata} />
          <CodeEditor 
            value={code} 
            onChange={setCode}
            errors={errors}
          />
        </div>
        
        <div className="creator-right">
          <PropertiesPanel 
            metadata={metadata} 
            onChange={setMetadata} 
          />
          <AssetManager 
            assets={assets} 
            onChange={setAssets} 
          />
        </div>
      </main>
    </div>
  );
}
```

### Code Editor

**File**: `src/components/CodeEditor.tsx`

```tsx
import Editor from '@monaco-editor/react';
import { useRef } from 'react';

interface Props {
  value: string;
  onChange: (value: string) => void;
  errors: string[];
}

export function CodeEditor({ value, onChange, errors }: Props) {
  const editorRef = useRef(null);
  
  const handleMount = (editor: any) => {
    editorRef.current = editor;
    
    // Add custom autocomplete for Microgame API
    monaco.languages.registerCompletionItemProvider('typescript', {
      provideCompletionItems: () => ({
        suggestions: [
          {
            label: 'addScore',
            kind: monaco.languages.CompletionItemKind.Method,
            insertText: 'this.addScore(${1:100});',
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            documentation: 'Add points to score (any positive value = win)'
          },
          {
            label: 'speedMultiplier',
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: 'this.speedMultiplier',
            documentation: 'Current speed multiplier (1.0 - 5.0)'
          },
          // ... more completions
        ]
      })
    });
  };
  
  return (
    <div className="code-editor">
      <Editor
        height="400px"
        defaultLanguage="typescript"
        value={value}
        onChange={(v) => onChange(v || '')}
        onMount={handleMount}
        theme="vs-dark"
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          lineNumbers: 'on',
          automaticLayout: true
        }}
      />
      {errors.length > 0 && (
        <div className="error-panel">
          {errors.map((err, i) => (
            <div key={i} className="error">{err}</div>
          ))}
        </div>
      )}
    </div>
  );
}
```

---

## Database Schema

### PostgreSQL Tables (Supabase)

```sql
-- Users (extends Supabase auth.users)
CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Games
CREATE TABLE public.games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID REFERENCES public.profiles NOT NULL,
  
  -- Metadata
  instruction TEXT NOT NULL CHECK (length(instruction) <= 12),
  duration SMALLINT NOT NULL CHECK (duration IN (4, 8)),
  tags TEXT[] DEFAULT '{}',
  
  -- Code (stored in Supabase Storage, reference here)
  code_path TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  
  -- Lineage
  forked_from UUID REFERENCES public.games,
  
  -- Status
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'removed')),
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  published_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Game Stats (materialized for performance)
CREATE TABLE public.game_stats (
  game_id UUID REFERENCES public.games PRIMARY KEY,
  plays INTEGER DEFAULT 0,
  passes INTEGER DEFAULT 0,
  pass_rate NUMERIC(5,4) GENERATED ALWAYS AS (
    CASE WHEN plays > 0 THEN passes::numeric / plays ELSE 0 END
  ) STORED,
  likes INTEGER DEFAULT 0,
  forks INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Play Sessions
CREATE TABLE public.play_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles,
  game_id UUID REFERENCES public.games NOT NULL,
  
  passed BOOLEAN NOT NULL,
  score INTEGER NOT NULL,
  speed_multiplier NUMERIC(3,2) NOT NULL,
  time_elapsed NUMERIC(5,2) NOT NULL,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Likes
CREATE TABLE public.likes (
  user_id UUID REFERENCES public.profiles,
  game_id UUID REFERENCES public.games,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, game_id)
);

-- Follows
CREATE TABLE public.follows (
  follower_id UUID REFERENCES public.profiles,
  following_id UUID REFERENCES public.profiles,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id)
);

-- Indexes
CREATE INDEX idx_games_creator ON public.games(creator_id);
CREATE INDEX idx_games_published ON public.games(published_at DESC) WHERE status = 'published';
CREATE INDEX idx_game_stats_trending ON public.game_stats(plays DESC, pass_rate DESC);
CREATE INDEX idx_play_sessions_game ON public.play_sessions(game_id, created_at DESC);
CREATE INDEX idx_play_sessions_user ON public.play_sessions(user_id, created_at DESC);

-- Feed function
CREATE OR REPLACE FUNCTION get_feed(
  p_user_id UUID,
  p_limit INTEGER DEFAULT 10,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  instruction TEXT,
  duration SMALLINT,
  creator JSONB,
  stats JSONB,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    g.id,
    g.instruction,
    g.duration,
    jsonb_build_object(
      'id', p.id,
      'username', p.username
    ) as creator,
    jsonb_build_object(
      'plays', gs.plays,
      'passRate', gs.pass_rate,
      'likes', gs.likes
    ) as stats,
    g.created_at
  FROM public.games g
  JOIN public.profiles p ON g.creator_id = p.id
  JOIN public.game_stats gs ON g.id = gs.game_id
  WHERE g.status = 'published'
  ORDER BY 
    -- Mix trending + new + followed creators
    CASE 
      WHEN g.published_at > NOW() - INTERVAL '24 hours' THEN gs.plays * 2
      ELSE gs.plays
    END DESC,
    g.published_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql;
```

---

## Security & Validation

### Code Validation Pipeline

All user-submitted game code passes through validation before publishing:

```typescript
// src/creator/validator.ts

interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateGameCode(code: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  
  // 1. Syntax check
  try {
    new Function(code);
  } catch (e) {
    errors.push(`Syntax error: ${e.message}`);
  }
  
  // 2. Required patterns
  if (!code.includes('extends Microgame')) {
    errors.push('Game must extend Microgame class');
  }
  if (!code.includes('setup()')) {
    errors.push('Game must implement setup() method');
  }
  if (!code.includes('tick(')) {
    errors.push('Game must implement tick(delta) method');
  }
  
  // 3. Forbidden patterns (security)
  const forbidden = [
    { pattern: /eval\s*\(/, message: 'eval() is not allowed' },
    { pattern: /Function\s*\(/, message: 'Function constructor is not allowed' },
    { pattern: /import\s*\(/, message: 'Dynamic imports are not allowed' },
    { pattern: /fetch\s*\(/, message: 'fetch() is not allowed' },
    { pattern: /XMLHttpRequest/, message: 'XMLHttpRequest is not allowed' },
    { pattern: /localStorage/, message: 'localStorage is not allowed' },
    { pattern: /sessionStorage/, message: 'sessionStorage is not allowed' },
    { pattern: /document\.cookie/, message: 'Cookie access is not allowed' },
    { pattern: /window\.open/, message: 'window.open is not allowed' },
  ];
  
  for (const { pattern, message } of forbidden) {
    if (pattern.test(code)) {
      errors.push(message);
    }
  }
  
  // 4. Performance warnings
  if (code.length > 50000) {
    warnings.push('Code exceeds 50KB, consider optimizing');
  }
  
  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}
```

### Sandboxed Execution

Games run in a sandboxed iframe with restricted capabilities:

```html
<iframe
  sandbox="allow-scripts"
  allow=""
  src="about:blank"
  id="game-sandbox"
></iframe>
```

The game code is injected with a restricted global scope:

```typescript
// Only these APIs are available to game code
const allowedGlobals = {
  Phaser,
  Microgame,
  Math,
  console: { log: console.log, warn: console.warn },
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  requestAnimationFrame,
  cancelAnimationFrame
};
```

---

## File Structure

```
microgame-feed/
├── src/
│   ├── main.tsx                    # Entry point
│   ├── App.tsx                     # Root component with routing
│   │
│   ├── engine/
│   │   ├── Microgame.ts            # Base class for all games
│   │   ├── GameLoader.ts           # Dynamic game loading
│   │   └── PhaserConfig.ts         # Shared Phaser configuration
│   │
│   ├── feed/
│   │   ├── FeedManager.ts          # Feed state (Zustand)
│   │   └── FeedAlgorithm.ts        # Game selection logic
│   │
│   ├── session/
│   │   ├── SessionManager.ts       # Score/streak state
│   │   └── ProgressionSystem.ts    # Speed multiplier logic
│   │
│   ├── creator/
│   │   ├── validator.ts            # Code validation
│   │   ├── publisher.ts            # Publish flow
│   │   └── templates.ts            # Starter templates
│   │
│   ├── components/
│   │   ├── FeedView.tsx            # Main feed screen
│   │   ├── CreatorView.tsx         # Creator mode screen
│   │   ├── GameCanvas.tsx          # Phaser container
│   │   ├── FeedUI.tsx              # Overlay UI
│   │   ├── CodeEditor.tsx          # Monaco editor wrapper
│   │   ├── Timer.tsx               # Beat-synced timer
│   │   ├── ShareButton.tsx
│   │   ├── ForkButton.tsx
│   │   └── LikeButton.tsx
│   │
│   ├── lib/
│   │   ├── supabase.ts             # Supabase client
│   │   └── analytics.ts            # Usage tracking
│   │
│   └── styles/
│       ├── global.css
│       ├── feed.css
│       └── creator.css
│
├── public/
│   ├── index.html
│   └── manifest.json
│
├── games/                          # Built-in starter games
│   ├── tap_target/
│   │   └── main.ts
│   ├── dodge_squares/
│   │   └── main.ts
│   └── catch_falling/
│       └── main.ts
│
├── supabase/
│   ├── migrations/
│   │   └── 001_initial_schema.sql
│   └── functions/
│       ├── feed/
│       ├── validate/
│       └── publish/
│
├── package.json
├── tsconfig.json
├── vite.config.ts
├── ARCHITECTURE.md                  # This document
├── GAME_REQUIREMENTS.md             # Game creation spec
└── README.md
```

---

## Deployment

### Vercel Configuration

```json
// vercel.json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite",
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ],
  "headers": [
    {
      "source": "/games/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    }
  ]
}
```

### Environment Variables

```bash
# .env.production
VITE_SUPABASE_URL=https://xxx.supabase.co
VITE_SUPABASE_ANON_KEY=xxx
VITE_STORAGE_URL=https://storage.example.com
VITE_ANALYTICS_ID=xxx
```

---

## Performance Targets

| Metric | Target | Measurement |
|--------|--------|-------------|
| Initial Load | < 1.5s | Lighthouse FCP |
| Time to Interactive | < 2s | Lighthouse TTI |
| Game Switch Latency | < 100ms | Custom metric |
| Frame Rate | 60 FPS | Phaser stats |
| Bundle Size | < 500KB | Vite build |
| Memory Usage | < 100MB | Chrome DevTools |

### Optimization Strategies

1. **Code Splitting**: Each game loads independently
2. **Preloading**: Next 2 games preloaded during play
3. **Asset Caching**: Game assets cached with immutable headers
4. **Canvas Pooling**: Reuse Phaser instance when possible
5. **Tree Shaking**: Only import needed Phaser modules

---

## Roadmap

### v1.0 - MVP (Current Focus)
- [ ] Core feed with swipe navigation
- [ ] 5 built-in games
- [ ] Basic creator mode
- [ ] Anonymous play
- [ ] Share links

### v2.0 - Social
- [ ] User accounts
- [ ] Likes & follows
- [ ] Creator profiles
- [ ] Leaderboards

### v3.0 - Creator Tools
- [ ] Asset upload
- [ ] AI code assistance
- [ ] Templates library
- [ ] Analytics dashboard

### v4.0 - Monetization
- [ ] Premium games
- [ ] Creator tips
- [ ] Ad-supported tier

---

**Document Version**: 1.0  
**Last Updated**: December 2025  
**Tech Stack**: React + Phaser.js + Supabase
