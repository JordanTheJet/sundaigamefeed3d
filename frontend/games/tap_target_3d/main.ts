import * as BABYLON from '@babylonjs/core';
import { Microgame3D, MicrogameConfig, GameMetadata3D } from '../../src/engine/Microgame3D';
import { Howl } from 'howler';

export const metadata: GameMetadata3D = {
  instruction: 'TAP!',
  duration: 4,
  tags: ['tap', 'simple', '3d'],
};

export default class TapTarget3D extends Microgame3D {
  private target!: BABYLON.Mesh;
  private targetMaterial!: BABYLON.StandardMaterial;
  private pulseTime: number = 0;
  private tapped: boolean = false;
  private baseY: number = 0;

  private tapSound!: Howl;
  private winSound!: Howl;

  constructor(config: MicrogameConfig) {
    super(config);
    // 2.5D is default - no setPerspective needed
  }

  setup(): void {
    // Initialize sounds
    this.tapSound = new Howl({ src: ['/sounds/gameplay/tap1.wav'] });
    this.winSound = new Howl({ src: ['/sounds/success/win_simple.wav'] });

    // No ground - 2.5D uses clean background

    // Create target sphere at random position (2.5D coordinates)
    const x = (Math.random() - 0.5) * 400; // X: -200 to 200
    const y = (Math.random() - 0.5) * 250; // Y: -125 to 125

    this.target = this.createSphere('target', 60, Microgame3D.Colors.Red);
    this.target.position = new BABYLON.Vector3(x, y, 0);
    this.baseY = y; // Store for hover animation

    // Store material for color changes
    this.targetMaterial = this.target.material as BABYLON.StandardMaterial;

    // Add glow effect
    this.targetMaterial.emissiveColor = Microgame3D.Colors.Red.scale(0.3);

    // Make target interactive using pointer picking
    this.target.actionManager = new BABYLON.ActionManager(this.scene);
    this.target.actionManager.registerAction(
      new BABYLON.ExecuteCodeAction(
        BABYLON.ActionManager.OnPickDownTrigger,
        () => this.handleTap()
      )
    );
  }

  private handleTap(): void {
    if (this.tapped) return;
    this.tapped = true;

    // Play sounds
    this.tapSound.play();
    this.winSound.play();

    // Change color to green
    this.targetMaterial.diffuseColor = Microgame3D.Colors.Green;
    this.targetMaterial.emissiveColor = Microgame3D.Colors.Green.scale(0.5);

    // Scale up animation
    BABYLON.Animation.CreateAndStartAnimation(
      'scaleUp',
      this.target,
      'scaling',
      60,
      15,
      this.target.scaling.clone(),
      new BABYLON.Vector3(1.5, 1.5, 1.5),
      BABYLON.Animation.ANIMATIONLOOPMODE_CONSTANT
    );

    // Add score and end
    this.addScore(1);
    this.setOutcome();
  }

  tick(delta: number): void {
    if (this.tapped) return;

    // Pulse animation
    this.pulseTime += delta * 10;
    const scale = 1 + Math.sin(this.pulseTime) * 0.1;
    this.target.scaling = new BABYLON.Vector3(scale, scale, scale);

    // Hover animation (subtle Y movement from base position)
    this.target.position.y = this.baseY + Math.sin(this.pulseTime * 0.5) * 8;

    // Urgency feedback as time runs out
    if (this.timeRemaining < 1) {
      const urgency = 1 - this.timeRemaining;
      this.targetMaterial.emissiveColor = Microgame3D.Colors.Red.scale(0.3 + urgency * 0.4);
    }
  }

  cleanup(): void {
    // Sounds will be garbage collected
  }
}
