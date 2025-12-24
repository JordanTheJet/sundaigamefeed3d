import { useEffect, useCallback, useState, useRef } from 'react';
import { useSwipeable } from 'react-swipeable';
import { useFeedStore } from '../feed/FeedManager';
import { audioManager } from '../audio/AudioManager';
import { useSessionStore, INTERMISSION_BEATS_NORMAL, INTERMISSION_BEATS_FAIL, BEAT_DURATION_MS } from '../session/SessionManager';
import { GameCanvas3D } from './GameCanvas3D';
import { IntermissionView } from './IntermissionView';
import { FeedUI } from './FeedUI';
import { GenerateGame } from './GenerateGame';
import { GameOverResult } from '../engine/Microgame3D';
import '../styles/feed.css';
import '../styles/generate.css';

export function FeedView() {
  const { games, currentIndex, goToNext, goToPrevious, fetchMore, removeBrokenGame } = useFeedStore();
  const {
    recordResult,
    speedMultiplier,
    isInIntermission,
    setIntermission
  } = useSessionStore();
  const currentGame = games[currentIndex];
  const [showResult, setShowResult] = useState<'pass' | 'fail' | null>(null);
  const [showGenerate, setShowGenerate] = useState(false);

  // Track if we've already handled game over for this game instance
  const gameOverHandledRef = useRef(false);
  const intermissionTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    // Defensive reset in case persisted state left intermission true.
    setIntermission(false);
    fetchMore();
  }, [fetchMore, setIntermission]);

  // Drive background music intensity from the current speed multiplier.
  useEffect(() => {
    audioManager.updateBGM(speedMultiplier);
    return () => {
      audioManager.stopBGM();
    };
  }, [speedMultiplier]);

  // Reset game over flag when game changes
  useEffect(() => {
    gameOverHandledRef.current = false;

    // Clear any pending timeout when game changes
    if (intermissionTimeoutRef.current) {
      clearTimeout(intermissionTimeoutRef.current);
      intermissionTimeoutRef.current = null;
    }
  }, [currentIndex]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (intermissionTimeoutRef.current) {
        clearTimeout(intermissionTimeoutRef.current);
      }
    };
  }, []);

  const handleGameOver = useCallback((result: GameOverResult) => {
    // Prevent multiple calls for the same game
    if (gameOverHandledRef.current) {
      return;
    }
    gameOverHandledRef.current = true;

    // Record result first to update state
    recordResult(result.passed, result.score);
    setShowResult(result.passed ? 'pass' : 'fail');

    // Clear any existing timeout
    if (intermissionTimeoutRef.current) {
      clearTimeout(intermissionTimeoutRef.current);
    }

    // Calculate intermission duration based on pass/fail
    const beats = result.passed ? INTERMISSION_BEATS_NORMAL : INTERMISSION_BEATS_FAIL;
    const intermissionDuration = beats * BEAT_DURATION_MS;

    intermissionTimeoutRef.current = window.setTimeout(() => {
      setShowResult(null);
      setIntermission(false);
      goToNext();
      intermissionTimeoutRef.current = null;
    }, intermissionDuration);
  }, [recordResult, goToNext, setIntermission]);

  const swipeHandlers = useSwipeable({
    onSwipedUp: () => {
      if (!isInIntermission) goToNext();
    },
    onSwipedDown: () => {
      if (!isInIntermission) goToPrevious();
    },
    trackMouse: true
  });

  if (!currentGame) {
    return (
      <div className="feed-loading">
        <div className="loading-spinner" />
        <p>Loading games...</p>
      </div>
    );
  }

  // When in generate mode, show GenerateGame as full screen (not overlay)
  // This stops the background game from playing
  if (showGenerate) {
    return (
      <div className="feed-container">
        <GenerateGame
          onClose={() => setShowGenerate(false)}
          onGameGenerated={() => {
            fetchMore(); // Refresh feed to include new game
          }}
        />
      </div>
    );
  }

  return (
    <div {...swipeHandlers} className="feed-container">
      {isInIntermission ? (
        <IntermissionView result={showResult} game={currentGame} />
      ) : (
        <GameCanvas3D
          key={`${currentGame.id}-${currentIndex}`}
          gameId={currentGame.id}
          config={{
            instruction: currentGame.instruction,
            duration: currentGame.duration,
            speedMultiplier
          }}
          onGameOver={handleGameOver}
          onSkipBroken={() => {
            // Remove the broken game from feed so it doesn't appear again
            removeBrokenGame(currentGame.id);
          }}
        />
      )}

      <FeedUI game={currentGame} />

      {/* Navigation Arrows */}
      {!isInIntermission && (
        <div className="nav-arrows">
          <button
            className="nav-arrow nav-prev"
            onClick={goToPrevious}
            disabled={currentIndex === 0}
          >
            ▲
          </button>
          <span className="nav-indicator">{currentIndex + 1} / {games.length}</span>
          <button
            className="nav-arrow nav-next"
            onClick={goToNext}
          >
            ▼
          </button>
        </div>
      )}

      {/* Generate Game Button */}
      <button className="generate-fab" onClick={() => setShowGenerate(true)}>
        + Generate Game
      </button>
    </div>
  );
}
