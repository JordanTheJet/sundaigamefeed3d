import * as BABYLON from '@babylonjs/core';
import { Microgame3D, MicrogameConfig, GameMetadata3D } from '../../src/engine/Microgame3D';
import { Howl } from 'howler';

export const metadata: GameMetadata3D = {
  instruction: 'FLAP!',
  duration: 5,
  tags: ['flap', 'dodge', '3d', '2.5d'],
  perspective: '2.5d',
};

interface Pipe {
  top: BABYLON.Mesh;
  bottom: BABYLON.Mesh;
  topCap: BABYLON.Mesh;
  bottomCap: BABYLON.Mesh;
  scored: boolean;
}

export default class Flappy3D extends Microgame3D {
  private bird!: BABYLON.TransformNode;
  private birdBody!: BABYLON.Mesh;
  private pipes: Pipe[] = [];
  private clouds: BABYLON.Mesh[] = [];

  private velocity: number = 0;
  private crashed: boolean = false;
  private pipesPassed: number = 0;
  private requiredPipes: number = 1;  // Just pass 1 pipe to win

  // 2.5D constants (scaled for microgame)
  private readonly GRAVITY = -600;      // Gentler gravity
  private readonly JUMP_FORCE = 250;
  private readonly PIPE_SPEED = 200;    // Faster pipes to reach in time
  private readonly PIPE_GAP = 140;
  private readonly BIRD_X = -180;
  private readonly BIRD_RADIUS = 18;

  private flapSound!: Howl;
  private scoreSound!: Howl;
  private hitSound!: Howl;

  constructor(config: MicrogameConfig) {
    super(config);
    this.setPerspective('2.5d');
  }

  setup(): void {
    // Initialize sounds
    this.flapSound = new Howl({ src: ['/sounds/gameplay/tap1.wav'] });
    this.scoreSound = new Howl({ src: ['/sounds/gameplay/coin_pickup.wav'] });
    this.hitSound = new Howl({ src: ['/sounds/fail/hit_hurt.wav'] });

    // Sky background
    this.scene.clearColor = new BABYLON.Color4(0.53, 0.81, 0.92, 1);

    // Ground
    const ground = this.createFloor('ground', 2000, 400, new BABYLON.Color3(0.4, 0.7, 0.3));
    ground.position.y = -260;

    // Grid lines on ground for depth
    const gridMat = new BABYLON.StandardMaterial('gridMat', this.scene);
    gridMat.diffuseColor = new BABYLON.Color3(0.3, 0.6, 0.2);
    for (let i = -5; i <= 5; i++) {
      const line = BABYLON.MeshBuilder.CreateBox('gridLine' + i, { width: 2000, height: 1, depth: 2 }, this.scene);
      line.position = new BABYLON.Vector3(0, -259, i * 35);
      line.material = gridMat;
    }

    // Background clouds
    this.createClouds();

    // Create bird - start with upward velocity so it's already in motion
    this.createBird();
    this.velocity = this.JUMP_FORCE * 0.5;  // Start with half a jump
    this.bird.position.y = 50;  // Start slightly above center

    // Create initial pipes - closer so they're reachable in 5 seconds
    this.createPipe(280);   // First pipe arrives quickly
    this.createPipe(520);   // Second pipe
  }

  private createClouds(): void {
    for (let i = 0; i < 6; i++) {
      const cloud = BABYLON.MeshBuilder.CreateSphere('cloud' + i, { diameter: 50, segments: 8 }, this.scene);
      cloud.position.x = Math.random() * 800 - 400;
      cloud.position.y = Math.random() * 300 - 50;
      cloud.position.z = -150 - Math.random() * 150;
      cloud.scaling = new BABYLON.Vector3(1.5 + Math.random(), 0.6, 0.8 + Math.random() * 0.4);

      const cloudMat = new BABYLON.StandardMaterial('cloudMat' + i, this.scene);
      cloudMat.diffuseColor = new BABYLON.Color3(1, 1, 1);
      cloudMat.emissiveColor = new BABYLON.Color3(0.3, 0.3, 0.3);
      cloudMat.alpha = 0.7;
      cloud.material = cloudMat;

      this.clouds.push(cloud);
    }
  }

  private createBird(): void {
    // Create bird as a simple group with explicit child positioning
    this.bird = this.createGroup('bird');
    this.bird.position.x = this.BIRD_X;
    this.bird.position.y = 0;
    this.bird.position.z = 0;

    // Body (main sphere) - yellow bird
    this.birdBody = this.createSphere('birdBody', this.BIRD_RADIUS * 2, Microgame3D.Colors.Yellow);
    this.birdBody.position.x = 0;
    this.birdBody.position.y = 0;
    this.birdBody.position.z = 0;
    this.birdBody.parent = this.bird;

    // Beak - orange cone
    const beak = this.createCone('beak', 10, 6, Microgame3D.Colors.Orange);
    beak.position.x = 20;
    beak.position.y = 0;
    beak.position.z = 0;
    beak.rotation.z = Math.PI / 2;
    beak.parent = this.bird;
  }

  private createPipe(xPos: number): void {
    const gapPosition = Math.random() * 200 - 100;

    // Pipe material
    const pipeMat = new BABYLON.StandardMaterial('pipeMat', this.scene);
    pipeMat.diffuseColor = new BABYLON.Color3(0.2, 0.75, 0.2);
    pipeMat.specularColor = new BABYLON.Color3(0.1, 0.4, 0.1);

    const capMat = new BABYLON.StandardMaterial('capMat', this.scene);
    capMat.diffuseColor = new BABYLON.Color3(0.15, 0.6, 0.15);

    // Top pipe
    const topHeight = 280 - gapPosition - this.PIPE_GAP / 2;
    const topPipe = this.createCylinder('topPipe', topHeight, 45, new BABYLON.Color3(0.2, 0.75, 0.2));
    topPipe.position = new BABYLON.Vector3(xPos, gapPosition + this.PIPE_GAP / 2 + topHeight / 2, 0);
    topPipe.material = pipeMat;

    // Bottom pipe
    const bottomHeight = 280 + gapPosition - this.PIPE_GAP / 2;
    const bottomPipe = this.createCylinder('bottomPipe', bottomHeight, 45, new BABYLON.Color3(0.2, 0.75, 0.2));
    bottomPipe.position = new BABYLON.Vector3(xPos, -280 + bottomHeight / 2, 0);
    bottomPipe.material = pipeMat;

    // Pipe caps
    const topCap = this.createCylinder('topCap', 18, 55, new BABYLON.Color3(0.15, 0.6, 0.15));
    topCap.position = new BABYLON.Vector3(xPos, gapPosition + this.PIPE_GAP / 2, 0);
    topCap.material = capMat;

    const bottomCap = this.createCylinder('bottomCap', 18, 55, new BABYLON.Color3(0.15, 0.6, 0.15));
    bottomCap.position = new BABYLON.Vector3(xPos, gapPosition - this.PIPE_GAP / 2, 0);
    bottomCap.material = capMat;

    this.pipes.push({ top: topPipe, bottom: bottomPipe, topCap, bottomCap, scored: false });
  }

  protected onPointerDown(): void {
    if (this.crashed) return;

    this.velocity = this.JUMP_FORCE;
    this.flapSound.play();
  }

  tick(delta: number): void {
    if (this.crashed) return;

    // Update clouds
    this.clouds.forEach(cloud => {
      cloud.position.x -= 10 * delta;
      if (cloud.position.x < -500) {
        cloud.position.x = 500;
        cloud.position.y = Math.random() * 300 - 50;
      }
    });

    // Apply gravity
    this.velocity += this.GRAVITY * delta;
    this.bird.position.y += this.velocity * delta;

    // Bird rotation based on velocity (rotate around Z for 2D tilt effect in side view)
    const targetRotation = Math.max(-Math.PI / 6, Math.min(Math.PI / 3, -this.velocity * 0.002));
    this.bird.rotation.z = BABYLON.Scalar.Lerp(this.bird.rotation.z, targetRotation, 0.15);

    // Move pipes
    const pipeMove = this.PIPE_SPEED * this.speedMultiplier * delta;
    for (let i = this.pipes.length - 1; i >= 0; i--) {
      const pipe = this.pipes[i];
      pipe.top.position.x -= pipeMove;
      pipe.bottom.position.x -= pipeMove;
      pipe.topCap.position.x -= pipeMove;
      pipe.bottomCap.position.x -= pipeMove;

      // Check for scoring
      if (!pipe.scored && pipe.top.position.x < this.BIRD_X) {
        pipe.scored = true;
        this.pipesPassed++;
        this.scoreSound.play();

        if (this.pipesPassed >= this.requiredPipes) {
          this.addScore(1);
          this.setOutcome();
          return;  // Stop immediately on win
        }
      }

      // Remove off-screen pipes
      if (pipe.top.position.x < -500) {
        pipe.top.dispose();
        pipe.bottom.dispose();
        pipe.topCap.dispose();
        pipe.bottomCap.dispose();
        this.pipes.splice(i, 1);
      }
    }

    // Check collisions
    if (this.checkBirdCollision()) {
      this.crashed = true;
      this.hitSound.play();

      // Change bird color to red
      const bodyMat = this.birdBody.material as BABYLON.StandardMaterial;
      bodyMat.diffuseColor = Microgame3D.Colors.Red;

      this.setOutcome();  // No score = FAIL
      return;
    }

    // Survive until time runs out = WIN (if at least 1 pipe passed)
    if (this.timeRemaining <= 0.1 && this.pipesPassed >= this.requiredPipes) {
      this.addScore(1);
      this.setOutcome();
    }
  }

  private checkBirdCollision(): boolean {
    const birdY = this.bird.position.y;

    // Ground/ceiling collision
    if (birdY - this.BIRD_RADIUS < -220 || birdY + this.BIRD_RADIUS > 260) {
      return true;
    }

    // Pipe collision
    for (const pipe of this.pipes) {
      const pipeX = pipe.top.position.x;
      const pipeRadius = 22;

      if (Math.abs(this.BIRD_X - pipeX) < pipeRadius + this.BIRD_RADIUS) {
        const gapCenter = (pipe.topCap.position.y + pipe.bottomCap.position.y) / 2;
        if (Math.abs(birdY - gapCenter) > this.PIPE_GAP / 2 - this.BIRD_RADIUS) {
          return true;
        }
      }
    }

    return false;
  }

  cleanup(): void {
    for (const pipe of this.pipes) {
      pipe.top.dispose();
      pipe.bottom.dispose();
      pipe.topCap.dispose();
      pipe.bottomCap.dispose();
    }
    this.pipes = [];
    for (const cloud of this.clouds) {
      cloud.dispose();
    }
    this.clouds = [];
  }
}
