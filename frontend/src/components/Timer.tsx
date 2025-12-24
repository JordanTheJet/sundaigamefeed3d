import { useEffect, useState } from 'react';
import { useSessionStore, BEAT_DURATION_MS } from '../session/SessionManager';

interface Props {
  duration: 4 | 8;
}

export function Timer({ duration }: Props) {
  const [progress, setProgress] = useState(0);
  const [beatPulse, setBeatPulse] = useState(false);
  const { speedMultiplier } = useSessionStore();

  const totalBeats = duration === 4 ? 8 : 16; // 8 or 16 beats
  // Adjust total duration based on speed multiplier
  const totalDuration = (totalBeats * BEAT_DURATION_MS) / speedMultiplier;
  const beatInterval = BEAT_DURATION_MS / speedMultiplier;

  useEffect(() => {
    const startTime = Date.now();

    const updateProgress = () => {
      const elapsed = Date.now() - startTime;
      const newProgress = Math.min(elapsed / totalDuration, 1);
      setProgress(newProgress);

      if (newProgress < 1) {
        requestAnimationFrame(updateProgress);
      }
    };

    const beatIntervalId = setInterval(() => {
      setBeatPulse(true);
      setTimeout(() => setBeatPulse(false), 100);
    }, beatInterval);

    requestAnimationFrame(updateProgress);

    return () => {
      clearInterval(beatIntervalId);
    };
  }, [totalDuration, beatInterval]);

  const remainingBeats = Math.ceil((1 - progress) * totalBeats);

  return (
    <div className={`timer-container ${beatPulse ? 'beat-pulse' : ''}`}>
      {/* Only show beat dots, no timer bar */}
      <div className="timer-beats">
        {Array.from({ length: totalBeats }).map((_, i) => (
          <div
            key={i}
            className={`beat-dot ${i < totalBeats - remainingBeats ? 'passed' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}
