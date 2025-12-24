export const GAME_TEMPLATES = {
  tap: {
    name: 'Tap Target',
    description: 'Simple tap-to-win game',
    code: `import * as BABYLON from '@babylonjs/core';
import { Microgame3D, MicrogameConfig, GameMetadata3D } from '../engine/Microgame3D';

export const metadata: GameMetadata3D = {
  instruction: 'TAP!',
  duration: 4,
  tags: ['tap', 'simple'],
};

export default class MyGame extends Microgame3D {
  private target!: BABYLON.Mesh;
  private targetMaterial!: BABYLON.StandardMaterial;
  private tapped: boolean = false;

  constructor(config: MicrogameConfig) {
    super(config);
  }

  setup(): void {
    // Create ground
    this.createGround('ground', 20, new BABYLON.Color3(0.15, 0.15, 0.2));

    // Create target at random position
    const x = (Math.random() - 0.5) * 8;
    const z = (Math.random() - 0.5) * 8;

    this.target = this.createSphere('target', 1.5, Microgame3D.Colors.Red);
    this.target.position = new BABYLON.Vector3(x, 0.75, z);
    this.targetMaterial = this.target.material as BABYLON.StandardMaterial;
    this.targetMaterial.emissiveColor = Microgame3D.Colors.Red.scale(0.3);

    // Make target clickable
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

    // Change color to green
    this.targetMaterial.diffuseColor = Microgame3D.Colors.Green;
    this.targetMaterial.emissiveColor = Microgame3D.Colors.Green.scale(0.5);

    this.addScore(100);
    this.setOutcome();
  }

  tick(delta: number): void {
    if (this.tapped) return;

    // Pulse animation
    const scale = 1 + Math.sin(this.timeElapsed * 10) * 0.1;
    this.target.scaling = new BABYLON.Vector3(scale, scale, scale);
  }
}`
  },

  dodge: {
    name: 'Dodge',
    description: 'Avoid falling objects',
    code: `import * as BABYLON from '@babylonjs/core';
import { Microgame3D, MicrogameConfig, GameMetadata3D } from '../engine/Microgame3D';

export const metadata: GameMetadata3D = {
  instruction: 'DODGE!',
  duration: 4,
  tags: ['dodge', 'reflex'],
};

export default class MyGame extends Microgame3D {
  private player!: BABYLON.Mesh;
  private obstacles: BABYLON.Mesh[] = [];
  private spawnTimer: number = 0;
  private hit: boolean = false;

  constructor(config: MicrogameConfig) {
    super(config);
  }

  setup(): void {
    // Create ground
    this.createGround('ground', 20, new BABYLON.Color3(0.1, 0.15, 0.2));

    // Create player
    this.player = this.createSphere('player', 0.8, Microgame3D.Colors.Green);
    this.player.position = new BABYLON.Vector3(0, 0.4, 0);

    // Start with score (lose it if hit)
    this.addScore(100);
  }

  tick(delta: number): void {
    if (this.hit) return;

    // Player follows pointer
    const pointer = this.getPointerPosition();
    if (pointer) {
      const targetX = (pointer.x - 0.5) * 12;
      const targetZ = (pointer.y - 0.5) * 12;
      this.player.position.x += (targetX - this.player.position.x) * 0.15;
      this.player.position.z += (targetZ - this.player.position.z) * 0.15;
    }

    // Spawn obstacles
    this.spawnTimer += delta;
    if (this.spawnTimer > 0.4 / this.speedMultiplier) {
      this.spawnTimer = 0;
      this.spawnObstacle();
    }

    // Move and check obstacles
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.position.y -= 5 * this.speedMultiplier * delta;

      // Check collision
      if (obs.position.y < 1.5 && obs.position.y > -0.5) {
        const dist = BABYLON.Vector3.Distance(obs.position, this.player.position);
        if (dist < 0.9) {
          this.handleHit();
          return;
        }
      }

      // Remove if below ground
      if (obs.position.y < -2) {
        obs.dispose();
        this.obstacles.splice(i, 1);
      }
    }
  }

  private spawnObstacle(): void {
    const x = (Math.random() - 0.5) * 12;
    const z = (Math.random() - 0.5) * 12;
    const obs = this.createBox('obs', 1, Microgame3D.Colors.Red);
    obs.position = new BABYLON.Vector3(x, 12, z);
    this.obstacles.push(obs);
  }

  private handleHit(): void {
    this.hit = true;
    const playerMat = this.player.material as BABYLON.StandardMaterial;
    playerMat.diffuseColor = Microgame3D.Colors.Red;
    this.addScore(-100);
    this.setOutcome();
  }

  cleanup(): void {
    for (const obs of this.obstacles) {
      obs.dispose();
    }
    this.obstacles = [];
  }
}`
  },

  catch: {
    name: 'Catch',
    description: 'Collect falling items',
    code: `import * as BABYLON from '@babylonjs/core';
import { Microgame3D, MicrogameConfig, GameMetadata3D } from '../engine/Microgame3D';

export const metadata: GameMetadata3D = {
  instruction: 'CATCH!',
  duration: 4,
  tags: ['catch', 'collect'],
};

export default class MyGame extends Microgame3D {
  private catcher!: BABYLON.Mesh;
  private items: BABYLON.Mesh[] = [];
  private spawnTimer: number = 0;
  private caught: number = 0;
  private required: number = 3;

  constructor(config: MicrogameConfig) {
    super(config);
  }

  setup(): void {
    // Create ground
    this.createGround('ground', 20, new BABYLON.Color3(0.12, 0.12, 0.18));

    // Create catcher (platform)
    this.catcher = this.createBox('catcher', { width: 1.5, height: 0.3, depth: 1.5 }, Microgame3D.Colors.Blue);
    this.catcher.position = new BABYLON.Vector3(0, 0.15, 0);
  }

  tick(delta: number): void {
    // Catcher follows pointer
    const pointer = this.getPointerPosition();
    if (pointer) {
      const targetX = (pointer.x - 0.5) * 14;
      const targetZ = (pointer.y - 0.5) * 14;
      this.catcher.position.x += (targetX - this.catcher.position.x) * 0.2;
      this.catcher.position.z += (targetZ - this.catcher.position.z) * 0.2;
    }

    // Spawn items
    this.spawnTimer += delta;
    if (this.spawnTimer > 0.5 / this.speedMultiplier && this.items.length < 5) {
      this.spawnTimer = 0;
      this.spawnItem();
    }

    // Move and check items
    const catcherBounds = {
      minX: this.catcher.position.x - 0.75,
      maxX: this.catcher.position.x + 0.75,
      minZ: this.catcher.position.z - 0.75,
      maxZ: this.catcher.position.z + 0.75
    };

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.position.y -= 4 * this.speedMultiplier * delta;

      // Check if caught
      if (item.position.y < 0.8 && item.position.y > 0) {
        if (item.position.x > catcherBounds.minX && item.position.x < catcherBounds.maxX &&
            item.position.z > catcherBounds.minZ && item.position.z < catcherBounds.maxZ) {
          item.dispose();
          this.items.splice(i, 1);
          this.caught++;

          if (this.caught >= this.required) {
            this.addScore(100);
            const catcherMat = this.catcher.material as BABYLON.StandardMaterial;
            catcherMat.diffuseColor = Microgame3D.Colors.Green;
            this.setOutcome();
          }
          continue;
        }
      }

      // Remove if missed
      if (item.position.y < -1) {
        item.dispose();
        this.items.splice(i, 1);
      }
    }
  }

  private spawnItem(): void {
    const x = (Math.random() - 0.5) * 12;
    const z = (Math.random() - 0.5) * 12;
    const item = this.createSphere('item', 0.5, Microgame3D.Colors.Gold);
    item.position = new BABYLON.Vector3(x, 10, z);
    const mat = item.material as BABYLON.StandardMaterial;
    mat.emissiveColor = Microgame3D.Colors.Gold.scale(0.4);
    this.items.push(item);
  }

  cleanup(): void {
    for (const item of this.items) {
      item.dispose();
    }
    this.items = [];
  }
}`
  }
};

export type TemplateKey = keyof typeof GAME_TEMPLATES;
