import * as BABYLON from '@babylonjs/core';
import { Microgame3D, MicrogameConfig, GameMetadata3D } from '../../src/engine/Microgame3D';
import { Howl } from 'howler';

export const metadata: GameMetadata3D = {
  instruction: 'CATCH!',
  duration: 4,
  tags: ['catch', 'collect', '3d'],
};

interface FallingItem {
  mesh: BABYLON.Mesh;
  speed: number;
  rotSpeed: number;
}

export default class CatchFalling3D extends Microgame3D {
  private player!: BABYLON.Mesh;
  private items: FallingItem[] = [];
  private spawnTimer: number = 0;
  private catchCount: number = 0;
  private requiredCatches: number = 3;

  private catchSound!: Howl;
  private missSound!: Howl;
  private winSound!: Howl;

  constructor(config: MicrogameConfig) {
    super(config);
    // 2.5D is default - no setPerspective needed
  }

  setup(): void {
    // Initialize sounds
    this.catchSound = new Howl({ src: ['/sounds/gameplay/coin_pickup.wav'] });
    this.missSound = new Howl({ src: ['/sounds/fail/miss.wav'] });
    this.winSound = new Howl({ src: ['/sounds/success/win_simple.wav'] });

    // No ground - 2.5D uses clean background

    // Create player (paddle at bottom of screen)
    this.player = this.createBox('player', { width: 80, height: 20, depth: 30 }, Microgame3D.Colors.Blue);
    this.player.position = new BABYLON.Vector3(0, -150, 0);

    // Add glow to player
    const playerMat = this.player.material as BABYLON.StandardMaterial;
    playerMat.emissiveColor = Microgame3D.Colors.Blue.scale(0.2);

    // Spawn initial items
    for (let i = 0; i < 2; i++) {
      this.spawnItem();
    }
  }

  tick(delta: number): void {
    // Player follows pointer horizontally (stays at bottom)
    const pointer = this.getPointerPosition();
    if (pointer) {
      const targetX = (pointer.x - 0.5) * 500;
      this.player.position.x += (targetX - this.player.position.x) * 0.2;

      // Clamp to bounds
      this.player.position.x = Math.max(-220, Math.min(220, this.player.position.x));
    }

    // Spawn items
    this.spawnTimer += delta;
    const spawnInterval = 0.5 / this.speedMultiplier;
    if (this.spawnTimer >= spawnInterval && this.items.length < 5) {
      this.spawnTimer = 0;
      this.spawnItem();
    }

    // Update items
    const itemsToRemove: number[] = [];

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      item.mesh.position.y -= item.speed * this.speedMultiplier * delta;

      // Rotate while falling
      item.mesh.rotation.y += item.rotSpeed * delta;
      item.mesh.rotation.x += item.rotSpeed * 0.5 * delta;

      // Check if caught by player
      if (this.checkCollision(item.mesh, this.player)) {
        this.handleCatch();
        itemsToRemove.push(i);
        continue;
      }

      // Missed item (fell below player)
      if (item.mesh.position.y < -200) {
        this.missSound.play();
        itemsToRemove.push(i);
      }
    }

    // Remove caught/missed items
    for (let i = itemsToRemove.length - 1; i >= 0; i--) {
      const item = this.items[itemsToRemove[i]];
      item.mesh.dispose();
      this.items.splice(itemsToRemove[i], 1);
    }
  }

  private spawnItem(): void {
    const x = (Math.random() - 0.5) * 450;

    // Create golden sphere (collectible)
    const item = this.createSphere('item', 25, Microgame3D.Colors.Gold);
    item.position = new BABYLON.Vector3(x, 250 + Math.random() * 50, 0);

    // Add sparkle effect
    const mat = item.material as BABYLON.StandardMaterial;
    mat.emissiveColor = Microgame3D.Colors.Gold.scale(0.4);

    this.items.push({
      mesh: item,
      speed: 180 + Math.random() * 80,
      rotSpeed: 3 + Math.random() * 2
    });
  }

  private handleCatch(): void {
    this.catchSound.play();
    this.catchCount++;

    // Visual feedback - pulse the player
    const scale = this.player.scaling.clone();
    BABYLON.Animation.CreateAndStartAnimation(
      'catchPulse',
      this.player,
      'scaling',
      60,
      10,
      new BABYLON.Vector3(scale.x * 1.2, scale.y * 1.3, scale.z * 1.2),
      scale,
      BABYLON.Animation.ANIMATIONLOOPMODE_CONSTANT
    );

    // Check win condition
    if (this.catchCount >= this.requiredCatches) {
      this.winSound.play();
      this.addScore(1);

      // Change player color to green on win
      const playerMat = this.player.material as BABYLON.StandardMaterial;
      playerMat.diffuseColor = Microgame3D.Colors.Green;
      playerMat.emissiveColor = Microgame3D.Colors.Green.scale(0.3);

      this.setOutcome();
    }
  }

  cleanup(): void {
    for (const item of this.items) {
      item.mesh.dispose();
    }
    this.items = [];
  }
}
