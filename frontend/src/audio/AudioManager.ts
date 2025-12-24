import { Howl, Howler } from 'howler';

export class AudioManager {
  private static instance: AudioManager;
  private currentBGM: Howl | null = null;

  private constructor() {
    Howler.volume(1.0);
  }

  public static getInstance(): AudioManager {
    if (!AudioManager.instance) {
      AudioManager.instance = new AudioManager();
    }
    return AudioManager.instance;
  }

  public async preloadEssential(): Promise<void> {
    // Preload key sounds
  }

  public updateBGM(speedMultiplier: number): void {
    const level = Math.min(9, Math.max(1, Math.ceil(speedMultiplier / 0.5)));
    const file = `/sounds/background/bgm_level${level}_${['chill','groove','energetic','intense','hyper','chaos','extreme','insane','godmode'][level-1]}.wav`;
    
    if (this.currentBGM) {
      this.currentBGM.stop();
    }
    
    this.currentBGM = new Howl({ src: [file], loop: true, volume: 0.4 });
    this.currentBGM.play();
  }

  public playSFX(category: string, sound: string): void {
    const file = `/sounds/${category}/${sound}.wav`;
    const howl = new Howl({ src: [file], volume: 0.7 });
    howl.play();
  }

  public playRandomTap(): void {
    const num = Math.floor(Math.random() * 10) + 1;
    const taps = ['soft1','soft2','firm1','firm2','bubble1','bubble2','digital1','digital2','wood1','metal1'];
    this.playSFX('gameplay', `tap_${taps[num-1]}`);
  }

  public playWinSound(streak: number): void {
    if (streak >= 20) this.playSFX('success', 'win_streak20');
    else if (streak >= 10) this.playSFX('success', 'win_streak10');
    else if (streak >= 5) this.playSFX('success', 'win_streak5');
    else this.playSFX('success', 'win_simple');
  }

  public playFailSound(hadStreak: boolean): void {
    this.playSFX('fail', hadStreak ? 'fail_streak_lost' : 'fail_simple');
  }

  public stopBGM(): void {
    this.currentBGM?.stop();
  }

  public setMuted(muted: boolean): void {
    Howler.mute(muted);
  }
}

export const audioManager = AudioManager.getInstance();
