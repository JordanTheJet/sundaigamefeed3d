import { useSessionStore, BEAT_DURATION_MS } from '../session/SessionManager';
import { useEffect, useState } from 'react';
import { toggleLike } from '../lib/likes';
import { useFeedStore, GameEntry } from '../feed/FeedManager';
import '../styles/feed.css';

interface Props {
  result: 'pass' | 'fail' | null;
  game: GameEntry | null;
}

export function IntermissionView({ result, game }: Props) {
  const { streak, maxStreak, speedMultiplier, lastGamePassed, getIntermissionDuration } = useSessionStore();
  const updateGameLike = useFeedStore(state => state.updateGameLike);
  const [beatPulse, setBeatPulse] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(game?.stats.likes ?? 0);
  const [isLiking, setIsLiking] = useState(false);

  // Sync with game prop when it changes
  useEffect(() => {
    setLikeCount(game?.stats.likes ?? 0);
    setIsLiked(false);
  }, [game?.id, game?.stats.likes]);

  const handleLike = async () => {
    if (!game || isLiking) return;
    if (isLiked) return; // only increment once per intermission

    setIsLiking(true);
    // Optimistic update (one-like-per-play)
    setIsLiked(true);
    setLikeCount(prev => prev + 1);

    try {
      const result = await toggleLike(game.id);
      setLikeCount(result.totalLikes);
      updateGameLike(game.id, true, result.totalLikes);
    } catch (err) {
      // Revert on error
      setIsLiked(false);
      setLikeCount(prev => Math.max(0, prev - 1));
      console.error('Failed to like:', err);
    } finally {
      setIsLiking(false);
    }
  };

  const intermissionDuration = getIntermissionDuration();
  // Calculate number of beats for intermission (at 120 BPM)
  const totalBeats = Math.ceil(intermissionDuration / BEAT_DURATION_MS);
  const beatInterval = BEAT_DURATION_MS;

  // Pulse animation on beat
  useEffect(() => {
    const interval = setInterval(() => {
      setBeatPulse(true);
      setTimeout(() => setBeatPulse(false), 100);
    }, beatInterval);

    return () => clearInterval(interval);
  }, [beatInterval]);

  // Track progress through intermission
  useEffect(() => {
    const startTime = Date.now();

    const updateProgress = () => {
      const elapsed = Date.now() - startTime;
      const newProgress = Math.min(elapsed / intermissionDuration, 1);
      setProgress(newProgress);

      if (newProgress < 1) {
        requestAnimationFrame(updateProgress);
      }
    };

    requestAnimationFrame(updateProgress);
  }, [intermissionDuration]);

  const remainingBeats = Math.ceil((1 - progress) * totalBeats);

  return (
    <div className={`intermission-container ${beatPulse ? 'beat-pulse' : ''}`}>
      <div className={`result-display ${result || ''}`}>
        {result === 'pass' && (
          <>
            <div className="result-icon">✓</div>
            <div className="result-text">PASS!</div>
            {streak > 1 && (
              <div className="streak-bonus">🔥 STREAK {streak}</div>
            )}
            <div className="speed-up-indicator">
              SPEED: {speedMultiplier.toFixed(1)}x
            </div>
          </>
        )}
        {result === 'fail' && (
          <>
            <div className="result-icon">✗</div>
            <div className="result-text">FAIL</div>
            <div className="speed-reset-indicator">
              SPEED RESET TO 1.0x
            </div>
            {maxStreak > 0 && (
              <div className="streak-lost">Best streak: {maxStreak}</div>
            )}
          </>
        )}
      </div>

      {lastGamePassed && streak > 0 && (
        <div className="intermission-stats">
          <div className="stat streak">
            <span className="stat-value">{streak}</span>
            <span className="stat-label">STREAK</span>
          </div>
        </div>
      )}

      {/* Like Button */}
      {game && (
        <button
          className={`like-button ${isLiked ? 'liked' : ''} ${isLiking ? 'loading' : ''}`}
          onClick={handleLike}
          disabled={isLiking}
        >
          <span className="like-icon">{isLiked ? '❤️' : '🤍'}</span>
          <span className="like-count">{likeCount}</span>
        </button>
      )}

      {/* Beat dots under result screen */}
      <div className="intermission-timer-beats">
        {Array.from({ length: totalBeats }).map((_, i) => (
          <div
            key={i}
            className={`beat-dot ${i < totalBeats - remainingBeats ? 'passed' : ''}`}
          />
        ))}
      </div>

      <div className="next-game-hint">
        Next game loading...
      </div>
    </div>
  );
}
