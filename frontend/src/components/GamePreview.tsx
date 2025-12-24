import { useEffect, useRef, useState } from 'react';
import { MicrogameConfig, GameOverResult, Microgame3D } from '../engine/Microgame3D';
import '../styles/generate.css';

interface Props {
  codeUrl: string;
  config: MicrogameConfig;
  onGameOver?: (result: GameOverResult) => void;
}

export function GamePreview({ codeUrl, config, onGameOver }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Microgame3D | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function initGame() {
      if (!canvasRef.current) return;

      setIsLoading(true);
      setError(null);

      try {
        // Load game module from URL
        const module = await import(/* @vite-ignore */ codeUrl);

        if (!mounted) return;

        // Destroy previous game
        if (gameRef.current) {
          gameRef.current.dispose();
          gameRef.current = null;
        }

        // Create game instance
        const GameClass = module.default;
        const game = new GameClass(config) as Microgame3D;

        // Set up game over callback
        if (onGameOver) {
          game.onGameOverCallback = onGameOver;
        }

        // Initialize with canvas
        game.initialize(canvasRef.current);
        gameRef.current = game;

        setIsLoading(false);
      } catch (err) {
        console.error('Failed to load preview game:', err);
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
  }, [codeUrl, config, onGameOver]);

  return (
    <div className="game-preview-container">
      {isLoading && (
        <div className="game-preview-loading">
          <div className="loading-spinner" />
          <p>Loading preview...</p>
        </div>
      )}
      {error && (
        <div className="game-preview-error">
          <p>Preview Error: {error}</p>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="game-preview-canvas"
        width={640}
        height={640}
        style={{ width: '100%', height: '100%', touchAction: 'none' }}
      />
    </div>
  );
}
