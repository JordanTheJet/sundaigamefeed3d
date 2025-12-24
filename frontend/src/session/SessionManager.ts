import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Timing constants at 120 BPM
export const BPM = 120;
export const BEAT_DURATION_MS = (60 / BPM) * 1000; // 500ms per beat
export const INTERMISSION_BEATS_NORMAL = 4; // 2 seconds
export const INTERMISSION_BEATS_FAIL = 8; // 4 seconds on fail (show reset message)
export const GAME_BEATS_SHORT = 8; // 4 seconds
export const GAME_BEATS_LONG = 16; // 8 seconds

interface SessionState {
  score: number;
  streak: number;
  maxStreak: number;
  gamesPlayed: number;
  gamesPassed: number;
  speedMultiplier: number;
  isInIntermission: boolean;
  lastGamePassed: boolean;

  // Actions
  recordResult: (passed: boolean, points: number) => void;
  reset: () => void;
  setIntermission: (value: boolean) => void;

  // Computed
  getIntermissionDuration: () => number;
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
      isInIntermission: false,
      lastGamePassed: true,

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
            // Increase speed by 0.2 on each win (1.0 → 1.2 → 1.4 → 1.6...)
            speedMultiplier: Math.min(5.0, state.speedMultiplier + 0.2),
            lastGamePassed: true,
            isInIntermission: true
          });
        } else {
          // Player failed - reset speed to 1.0 but continue playing
          set({
            streak: 0,
            gamesPlayed: state.gamesPlayed + 1,
            // Reset speed to 1.0 on fail
            speedMultiplier: 1.0,
            lastGamePassed: false,
            isInIntermission: true
          });
        }
      },

      reset: () => set({
        score: 0,
        streak: 0,
        gamesPlayed: 0,
        gamesPassed: 0,
        speedMultiplier: 1.0,
        isInIntermission: false,
        lastGamePassed: true
      }),

      setIntermission: (value) => set({ isInIntermission: value }),

      getIntermissionDuration: () => {
        const state = get();
        // Slightly longer intermission on fail to show speed reset message
        const beats = state.lastGamePassed
          ? INTERMISSION_BEATS_NORMAL
          : INTERMISSION_BEATS_FAIL;
        return beats * BEAT_DURATION_MS;
      }
    }),
    { name: 'microgame-session' }
  )
);
