import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { gameLoader } from '../engine/GameLoader';

// Built-in games (all Babylon.js 3D)
const BUILTIN_GAMES: GameEntry[] = [
  {
    id: 'tap-target',
    instruction: 'TAP!',
    duration: 4,
    creator: { id: 'builtin', username: 'sundai' },
    stats: { plays: 142, passRate: 0.78, likes: 23 },
    createdAt: new Date().toISOString()
  },
  {
    id: 'dodge-squares',
    instruction: 'DODGE!',
    duration: 4,
    creator: { id: 'builtin', username: 'sundai' },
    stats: { plays: 89, passRate: 0.65, likes: 15 },
    createdAt: new Date().toISOString()
  },
  {
    id: 'catch-falling',
    instruction: 'CATCH!',
    duration: 4,
    creator: { id: 'builtin', username: 'sundai' },
    stats: { plays: 201, passRate: 0.72, likes: 31 },
    createdAt: new Date().toISOString()
  },
  {
    id: 'flappy',
    instruction: 'FLAP!',
    duration: 4,
    creator: { id: 'builtin', username: 'sundai' },
    stats: { plays: 75, passRate: 0.55, likes: 18 },
    createdAt: new Date().toISOString()
  }
];

export interface GameEntry {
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
    likeRatio?: number;
  };
  createdAt: string;
  userLiked?: boolean;
}

interface FeedState {
  games: GameEntry[];
  currentIndex: number;
  isLoading: boolean;
  round: number; // Track how many times we've looped through all games

  // Actions
  fetchMore: () => Promise<void>;
  goToNext: () => void;
  goToPrevious: () => void;
  setCurrentIndex: (index: number) => void;
  getCurrentGame: () => GameEntry | null;
  addGeneratedGame: (game: GameEntry) => void;
  resetFeed: () => void;
  shuffleGames: () => void;
  updateGameLike: (gameId: string, liked: boolean, totalLikes: number) => void;
  removeBrokenGame: (gameId: string) => void;
}

// Fisher-Yates shuffle
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export const useFeedStore = create<FeedState>((set, get) => ({
  games: [],
  currentIndex: 0,
  isLoading: false,
  round: 1,

  fetchMore: async () => {
    if (get().isLoading) return;
    set({ isLoading: true });

    try {
      const { data: userData } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .rpc('get_feed', {
          p_user_id: userData?.user?.id || null,
          p_limit: 10,
          p_offset: get().games.length
        });

      if (!error && data && data.length > 0) {
        set(state => ({
          games: [...state.games, ...data],
          isLoading: false
        }));

        // Preload next 3 games
        const nextGames = data.slice(0, 3);
        gameLoader.preload(nextGames.map((g: GameEntry) => g.id));
      } else {
        // Fallback to built-in games if no backend data
        if (get().games.length === 0) {
          set({ games: shuffleArray(BUILTIN_GAMES), isLoading: false });
        } else {
          set({ isLoading: false });
        }
      }
    } catch (err) {
      console.error('Error fetching feed:', err);
      // Fallback to built-in games on error
      if (get().games.length === 0) {
        set({ games: shuffleArray(BUILTIN_GAMES), isLoading: false });
      } else {
        set({ isLoading: false });
      }
    }
  },

  goToNext: () => {
    const { currentIndex, games } = get();
    const newIndex = currentIndex + 1;

    if (newIndex >= games.length) {
      // Loop back to start with shuffled order for variety
      const shuffledGames = shuffleArray(games);
      set(state => ({ 
        games: shuffledGames,
        currentIndex: 0,
        round: state.round + 1
      }));
    } else {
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

  setCurrentIndex: (index) => set({ currentIndex: index }),

  getCurrentGame: () => {
    const { games, currentIndex } = get();
    return games[currentIndex] || null;
  },

  addGeneratedGame: (game) => {
    set(state => ({
      games: [game, ...state.games],
      currentIndex: 0
    }));
  },

  resetFeed: () => {
    const { games } = get();
    set({
      currentIndex: 0,
      round: 1,
      games: shuffleArray(games.length > 0 ? games : BUILTIN_GAMES)
    });
  },

  shuffleGames: () => {
    set(state => ({
      games: shuffleArray(state.games)
    }));
  },

  updateGameLike: (gameId, liked, totalLikes) => {
    set(state => ({
      games: state.games.map(game =>
        game.id === gameId
          ? {
              ...game,
              userLiked: liked,
              stats: { ...game.stats, likes: totalLikes }
            }
          : game
      )
    }));
  },

  removeBrokenGame: (gameId) => {
    set(state => {
      const filteredGames = state.games.filter(g => g.id !== gameId);
      // If we removed the current game, make sure index is valid
      const newIndex = Math.min(state.currentIndex, filteredGames.length - 1);
      return {
        games: filteredGames,
        currentIndex: Math.max(0, newIndex)
      };
    });
  }
}));
