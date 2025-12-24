import * as BABYLON from '@babylonjs/core';
import { Howl } from 'howler';
import { Microgame3D, MicrogameConfig, GameMetadata3D } from './Microgame3D';

// Expose globals for dynamically loaded games
declare global {
  interface Window {
    BABYLON: unknown;
    Howl: unknown;
    __MICROGAME_RUNTIME__: { Microgame3D: typeof Microgame3D };
  }
}

if (typeof window !== 'undefined') {
  (window as Window).BABYLON = BABYLON;
  (window as Window).Howl = Howl;
  (window as Window).__MICROGAME_RUNTIME__ = { Microgame3D };
  console.log('[GameLoader] Globals exposed:', {
    BABYLON: !!window.BABYLON,
    Howl: !!window.Howl,
    Microgame3D: !!window.__MICROGAME_RUNTIME__?.Microgame3D
  });
}

// Import built-in games (all Babylon.js)
import TapTarget3DGame, { metadata as tapMetadata } from '../../games/tap_target_3d/main';
import DodgeSquares3DGame, { metadata as dodgeMetadata } from '../../games/dodge_squares_3d/main';
import CatchFalling3DGame, { metadata as catchMetadata } from '../../games/catch_falling_3d/main';
import Flappy3DGame, { metadata as flappyMetadata } from '../../games/flappy_3d/main';

export interface GameModule {
  default: new (config: MicrogameConfig) => Microgame3D;
  metadata: GameMetadata3D;
  assetUrls?: Map<string, string>;
}

// Built-in games registry
const BUILTIN_GAMES: Record<string, GameModule> = {
  'tap-target': { default: TapTarget3DGame, metadata: tapMetadata },
  'dodge-squares': { default: DodgeSquares3DGame, metadata: dodgeMetadata },
  'catch-falling': { default: CatchFalling3DGame, metadata: catchMetadata },
  'flappy': { default: Flappy3DGame, metadata: flappyMetadata },
};

class GameLoader {
  private cache: Map<string, GameModule> = new Map();
  private preloading: Map<string, Promise<GameModule>> = new Map();

  async load(gameId: string): Promise<GameModule> {
    // Check built-in games first
    if (BUILTIN_GAMES[gameId]) {
      return BUILTIN_GAMES[gameId];
    }

    // Check cache
    if (this.cache.has(gameId)) {
      return this.cache.get(gameId)!;
    }

    // Check if already preloading
    if (this.preloading.has(gameId)) {
      return this.preloading.get(gameId)!;
    }

    // Start loading from remote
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
    try {
      const module = await import(/* @vite-ignore */ url);
      return module as GameModule;
    } catch (err) {
      console.error('Failed to import remote game module', { gameId, url, err });
      throw err;
    }
  }

  clearCache(): void {
    this.cache.clear();
  }

  isCached(gameId: string): boolean {
    return this.cache.has(gameId) || !!BUILTIN_GAMES[gameId];
  }

  getBuiltinGameIds(): string[] {
    return Object.keys(BUILTIN_GAMES);
  }
}

export const gameLoader = new GameLoader();
