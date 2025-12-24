import { useState } from 'react';
import { generateGame, GeneratedGame } from '../lib/generateGame';
import { useFeedStore } from '../feed/FeedManager';
import { supabase } from '../lib/supabase';
import { GamePreview } from './GamePreview';
import { MicrogameConfig, GameOverResult } from '../engine/Microgame3D';
import '../styles/generate.css';

interface Props {
  onGameGenerated?: (game: GeneratedGame) => void;
  onClose?: () => void;
}

export function GenerateGame({ onGameGenerated, onClose }: Props) {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedGame, setGeneratedGame] = useState<GeneratedGame | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const addGeneratedGame = useFeedStore(state => state.addGeneratedGame);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;

    setIsGenerating(true);
    setError(null);
    setGeneratedGame(null);
    setShowPreview(false);

    try {
      const game = await generateGame(prompt);
      setGeneratedGame(game);
      setShowPreview(true); // Show preview after generation
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePublish = async () => {
    if (!generatedGame) return;

    setIsPublishing(true);
    setError(null);

    try {
      // Insert the freshly generated game at the top of the feed
      const { data: userData } = await supabase.auth.getUser();
      addGeneratedGame({
        id: generatedGame.gameId,
        instruction: generatedGame.instruction,
        duration: generatedGame.duration,
        creator: { id: userData?.user?.id || 'you', username: userData?.user?.email || 'you' },
        stats: { plays: 0, passRate: 0, likes: 0 },
        createdAt: new Date().toISOString()
      });

      onGameGenerated?.(generatedGame);
      onClose?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsPublishing(false);
    }
  };

  const handleRegenerate = () => {
    setShowPreview(false);
    setGeneratedGame(null);
    setError(null);
  };

  const handleGameOver = (result: GameOverResult) => {
    // Just log for preview - don't do anything special
    console.log('Preview game over:', result);
  };

  const suggestions = [
    'A game where you tap falling stars before they disappear',
    'Dodge bouncing balls in a small arena',
    'Click the odd colored circle among many',
    'Catch raindrops in a bucket',
    'Pop all the bubbles before time runs out',
    'Avoid the growing circle',
    'Tap targets in order from smallest to largest',
    'Guide a ball through a gap in moving walls'
  ];

  // Preview mode - show game preview with publish/regenerate options
  if (showPreview && generatedGame) {
    const previewConfig: MicrogameConfig = {
      instruction: generatedGame.instruction,
      duration: generatedGame.duration,
      speedMultiplier: 1.0
    };

    return (
      <div className="generate-overlay">
        <div className="generate-modal preview-modal">
          <button className="close-btn" onClick={onClose}>×</button>

          <h2>Preview Your Game</h2>
          <p className="generate-subtitle">
            <strong>{generatedGame.instruction}</strong> - {generatedGame.duration}s
          </p>

          <div className="preview-wrapper">
            <GamePreview
              codeUrl={generatedGame.codeUrl}
              config={previewConfig}
              onGameOver={handleGameOver}
            />
          </div>

          <div className="preview-actions">
            <button
              className="regenerate-btn"
              onClick={handleRegenerate}
              disabled={isPublishing}
            >
              Regenerate
            </button>
            <button
              className="publish-btn"
              onClick={handlePublish}
              disabled={isPublishing}
            >
              {isPublishing ? 'Publishing...' : 'Publish to Feed'}
            </button>
          </div>

          {error && (
            <div className="generate-error">{error}</div>
          )}
        </div>
      </div>
    );
  }

  // Generate mode - show input form
  return (
    <div className="generate-overlay">
      <div className="generate-modal">
        <button className="close-btn" onClick={onClose}>×</button>

        <h2>Generate a Game</h2>
        <p className="generate-subtitle">Describe your microgame idea and AI will create it</p>

        <textarea
          className="generate-input"
          placeholder="Describe your game idea..."
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={isGenerating}
          rows={3}
        />

        <div className="suggestions">
          <span className="suggestions-label">Try:</span>
          {suggestions.slice(0, 3).map((s, i) => (
            <button
              key={i}
              className="suggestion-chip"
              onClick={() => setPrompt(s)}
              disabled={isGenerating}
            >
              {s.substring(0, 30)}...
            </button>
          ))}
        </div>

        <button
          className="generate-btn"
          onClick={handleGenerate}
          disabled={isGenerating || !prompt.trim()}
        >
          {isGenerating ? 'Generating...' : 'Generate Game'}
        </button>

        {error && (
          <div className="generate-error">{error}</div>
        )}
      </div>
    </div>
  );
}
