// Analytics tracking for game events

interface AnalyticsEvent {
  name: string;
  properties?: Record<string, unknown>;
}

class Analytics {
  private enabled: boolean;

  constructor() {
    this.enabled = !!import.meta.env.VITE_ANALYTICS_ID;
  }

  track(event: AnalyticsEvent): void {
    if (!this.enabled) {
      console.log('[Analytics]', event.name, event.properties);
      return;
    }

    // Implement analytics provider integration here
    // e.g., Mixpanel, Amplitude, PostHog, etc.
  }

  // Game events
  trackGameStart(gameId: string, speedMultiplier: number): void {
    this.track({
      name: 'game_start',
      properties: { gameId, speedMultiplier }
    });
  }

  trackGameEnd(gameId: string, passed: boolean, score: number, timeElapsed: number): void {
    this.track({
      name: 'game_end',
      properties: { gameId, passed, score, timeElapsed }
    });
  }

  trackStreakMilestone(streak: number): void {
    this.track({
      name: 'streak_milestone',
      properties: { streak }
    });
  }

  trackStreakEnd(finalStreak: number, maxStreak: number): void {
    this.track({
      name: 'streak_end',
      properties: { finalStreak, maxStreak }
    });
  }

  // Social events
  trackShare(gameId: string, method: string): void {
    this.track({
      name: 'share',
      properties: { gameId, method }
    });
  }

  trackFork(gameId: string): void {
    this.track({
      name: 'fork',
      properties: { gameId }
    });
  }

  trackLike(gameId: string): void {
    this.track({
      name: 'like',
      properties: { gameId }
    });
  }

  // Creator events
  trackPublish(gameId: string, forkedFrom?: string): void {
    this.track({
      name: 'publish',
      properties: { gameId, forkedFrom, isOriginal: !forkedFrom }
    });
  }
}

export const analytics = new Analytics();
