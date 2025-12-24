import { useEffect, useRef, useState } from 'react';
import { gameLoader } from '../engine/GameLoader';
import { MicrogameConfig, GameOverResult } from '../engine/Microgame3D';
import { Microgame3D } from '../engine/Microgame3D';

interface Props {
  gameId: string;
  config: MicrogameConfig;
  onGameOver: (result: GameOverResult) => void;
  onSkipBroken?: () => void;  // Called when a broken game should be skipped
}

export function GameCanvas3D({ gameId, config, onGameOver, onSkipBroken }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Microgame3D | null>(null);
  const onGameOverRef = useRef(onGameOver);
  const gameOverCalledRef = useRef(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Auto-skip broken games after 2 seconds
  useEffect(() => {
    if (error && onSkipBroken) {
      const timer = setTimeout(() => {
        onSkipBroken();
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [error, onSkipBroken]);

  // Keep the callback ref updated without triggering re-renders
  useEffect(() => {
    onGameOverRef.current = onGameOver;
  }, [onGameOver]);

  useEffect(() => {
    let mounted = true;
    gameOverCalledRef.current = false;

    async function initGame() {
      if (!canvasRef.current) return;

      setIsLoading(true);
      setError(null);

      try {
        // Load game module
        const module = await gameLoader.load(gameId);

        if (!mounted) return;

        // Destroy previous game
        if (gameRef.current) {
          gameRef.current.dispose();
          gameRef.current = null;
        }

        // Create game instance
        const GameClass = module.default;
        const game = new GameClass(config) as Microgame3D;

        // Set game over callback
        game.onGameOverCallback = (result: GameOverResult) => {
          if (!gameOverCalledRef.current && mounted) {
            gameOverCalledRef.current = true;
            onGameOverRef.current(result);
          }
        };

        // Get asset URLs if any (will be generated or cached)
        const assetUrls = module.assetUrls || new Map();

        // Initialize the game with canvas and assets
        game.initialize(canvasRef.current, assetUrls);
        gameRef.current = game;

        setIsLoading(false);
      } catch (err) {
        console.error('Failed to load 3D game:', err);
        const message = err instanceof Error ? err.message : 'Failed to load game';
        setError(message);
        setIsLoading(false);
      }
    }

    initGame();

    return () => {
      mounted = false;
      if (gameRef.current) {
        gameRef.current.dispose();
        gameRef.current = null;
      }
    };
  }, [gameId, config]);

  return (
    <div className="game-canvas-container">
      {isLoading && (
        <div className="game-loading-overlay">
          <div className="loading-spinner" />
        </div>
      )}
      {error && (
        <div className="game-error-overlay">
          <p>⚠️ Game Error</p>
          <p className="error-detail">{error}</p>
          <p className="skip-notice">Skipping in 2s...</p>
          {onSkipBroken && (
            <button className="skip-button" onClick={onSkipBroken}>
              Skip Now
            </button>
          )}
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="game-canvas"
        width={640}
        height={640}
        style={{ width: '100%', height: '100%', touchAction: 'none' }}
      />
    </div>
  );
}
