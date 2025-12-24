import { useSessionStore } from '../session/SessionManager';
import { GameEntry } from '../feed/FeedManager';
import { Timer } from './Timer';

interface Props {
  game: GameEntry;
}

export function FeedUI({ game }: Props) {
  const { streak, speedMultiplier, isInIntermission } = useSessionStore();

  return (
    <div className="feed-ui">
      {/* Instruction Banner */}
      <div className="instruction-banner">
        <span className="instruction-text">{game.instruction}</span>
      </div>

      {/* Timer */}
      {!isInIntermission && <Timer duration={game.duration} />}

      {/* Streak Display */}
      {streak > 0 && (
        <div className="streak-display">
          <span className="streak-count">{streak}</span>
          <span className="streak-label">STREAK</span>
        </div>
      )}

      {/* Speed Indicator */}
      {speedMultiplier > 1.0 && (
        <div className="speed-indicator">
          {speedMultiplier.toFixed(1)}x
        </div>
      )}

      {/* Action Buttons */}
      <div className="action-buttons">
        <button className="action-btn share-btn" title="Share">
          <span>↗</span>
        </button>
        <button className="action-btn fork-btn" title="Fork">
          <span>⎇</span>
        </button>
        <button className="action-btn like-btn" title="Like">
          <span>♡</span>
        </button>
      </div>
    </div>
  );
}
