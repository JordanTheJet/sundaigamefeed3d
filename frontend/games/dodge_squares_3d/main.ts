import * as BABYLON from '@babylonjs/core';
import { Microgame3D, MicrogameConfig, GameMetadata3D } from '../../src/engine/Microgame3D';
import { Howl } from 'howler';

export const metadata: GameMetadata3D = {
  instruction: 'DODGE!',
  duration: 4,
  tags: ['dodge', 'avoid', '3d'],
};

interface FallingCube {
  mesh: BABYLON.Mesh;
  vx: number;
  vy: number;
}

export default class DodgeSquares3D extends Microgame3D {
  private player!: BABYLON.Mesh;
  private cubes: FallingCube[] = [];
  private survived: boolean = true;
  private tickCount: number = 0;

  private hitSound!: Howl;

  constructor(config: MicrogameConfig) {
    super(config);
    // 2.5D is default - no setPerspective needed
  }

  setup(): void {
    console.log('[Dodge] setup() called, speedMultiplier:', this.speedMultiplier);

    // Initialize sounds
    this.hitSound = new Howl({ src: ['/sounds/fail/hit_hurt.wav'] });

    // No ground - 2.5D uses clean background

    // Create player sphere in center
    this.player = this.createSphere('player', 35, Microgame3D.Colors.Green);
    this.player.position = new BABYLON.Vector3(0, 0, 0);
    console.log('[Dodge] player created at:', this.player.position.toString());

    // Add glow to player
    const playerMat = this.player.material as BABYLON.StandardMaterial;
    playerMat.emissiveColor = Microgame3D.Colors.Green.scale(0.3);

    // Spawn cubes at corners, moving toward center
    const ballCount = 3 + Math.floor(this.speedMultiplier);
    console.log('[Dodge] spawning', ballCount, 'cubes');
    for (let i = 0; i < ballCount; i++) {
      this.spawnCube();
    }

    // Log cube positions and velocities
    this.cubes.forEach((cube, i) => {
      console.log(`[Dodge] cube ${i}: pos=(${cube.mesh.position.x.toFixed(0)}, ${cube.mesh.position.y.toFixed(0)}), vel=(${cube.vx.toFixed(0)}, ${cube.vy.toFixed(0)})`);
    });

    // Mark game as passed initially (survive to win)
    this.addScore(1);
  }

  tick(delta: number): void {
    this.tickCount++;
    // Log first 5 ticks and then every 60th
    if (this.tickCount <= 5 || this.tickCount % 60 === 0) {
      console.log(`[Dodge] tick #${this.tickCount}, delta:${delta.toFixed(4)}, cubes:${this.cubes.length}`);
      if (this.cubes.length > 0) {
        const c = this.cubes[0];
        console.log(`[Dodge]   cube0 pos=(${c.mesh.position.x.toFixed(1)}, ${c.mesh.position.y.toFixed(1)}) vel=(${c.vx.toFixed(0)}, ${c.vy.toFixed(0)})`);
      }
    }

    if (!this.survived) return;

    // Player follows pointer (2.5D: X-Y plane)
    const pointer = this.getPointerPosition();
    if (pointer) {
      const targetX = (pointer.x - 0.5) * 500;
      const targetY = (pointer.y - 0.5) * 350; // Y is already inverted in getPointerPosition
      this.player.position.x += (targetX - this.player.position.x) * 8 * delta;
      this.player.position.y += (targetY - this.player.position.y) * 8 * delta;

      // Clamp to bounds
      this.player.position.x = Math.max(-250, Math.min(250, this.player.position.x));
      this.player.position.y = Math.max(-150, Math.min(150, this.player.position.y));
    }

    // Update cubes
    for (const cube of this.cubes) {
      cube.mesh.position.x += cube.vx * delta;
      cube.mesh.position.y += cube.vy * delta;

      // Rotate while moving
      cube.mesh.rotation.x += delta * 2;
      cube.mesh.rotation.z += delta * 1.5;

      // Bounce off screen edges
      if (cube.mesh.position.x > 280 || cube.mesh.position.x < -280) {
        cube.vx *= -1;
        cube.mesh.position.x = Math.max(-280, Math.min(280, cube.mesh.position.x));
      }
      if (cube.mesh.position.y > 180 || cube.mesh.position.y < -180) {
        cube.vy *= -1;
        cube.mesh.position.y = Math.max(-180, Math.min(180, cube.mesh.position.y));
      }

      // Check collision with player (threshold: player radius 17.5 + cube half-size 28 ≈ 45)
      const collision = this.checkCollision(this.player, cube.mesh, 45);
      if (this.tickCount <= 3) {
        const dx = this.player.position.x - cube.mesh.position.x;
        const dy = this.player.position.y - cube.mesh.position.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        console.log(`[Dodge] collision: dist=${dist.toFixed(0)}, threshold=45, hit=${collision}`);
      }
      if (collision) {
        console.log('[Dodge] HIT DETECTED - calling handleHit');
        this.handleHit();
        return;
      }
    }
  }

  private spawnCube(): void {
    const cube = this.createBox('cube', { width: 40, height: 40, depth: 40 }, Microgame3D.Colors.Red);

    // Spawn at corners of visible area, moving toward center
    const corner = Math.floor(Math.random() * 4);
    let x = 0, y = 0, vx = 0, vy = 0;
    const baseSpeed = 200; // Fixed speed for predictability

    if (corner === 0) { // top-left
      x = -200; y = 150;
      vx = baseSpeed; vy = -baseSpeed * 0.5;
    } else if (corner === 1) { // top-right
      x = 200; y = 150;
      vx = -baseSpeed; vy = -baseSpeed * 0.5;
    } else if (corner === 2) { // bottom-left
      x = -200; y = -150;
      vx = baseSpeed; vy = baseSpeed * 0.5;
    } else { // bottom-right
      x = 200; y = -150;
      vx = -baseSpeed; vy = baseSpeed * 0.5;
    }

    cube.position = new BABYLON.Vector3(x, y, 0);
    console.log(`[Dodge] spawnCube: corner=${corner}, pos=(${x}, ${y}), vel=(${vx}, ${vy})`);

    // Add glow
    const mat = cube.material as BABYLON.StandardMaterial;
    mat.emissiveColor = Microgame3D.Colors.Red.scale(0.2);

    this.cubes.push({
      mesh: cube,
      vx: vx,  // Don't multiply by speedMultiplier here - delta is already adjusted
      vy: vy
    });
  }

  private handleHit(): void {
    this.survived = false;
    this.hitSound.play();

    // Change player color to red
    const playerMat = this.player.material as BABYLON.StandardMaterial;
    playerMat.diffuseColor = Microgame3D.Colors.Red;
    playerMat.emissiveColor = Microgame3D.Colors.Red.scale(0.5);

    // Remove score (fail)
    this.addScore(-100);
    this.setOutcome();
  }

  cleanup(): void {
    for (const cube of this.cubes) {
      cube.mesh.dispose();
    }
    this.cubes = [];
  }
}
