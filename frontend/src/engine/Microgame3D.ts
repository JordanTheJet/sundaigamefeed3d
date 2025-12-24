import * as BABYLON from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

export interface MicrogameConfig {
  instruction: string;      // One word, ALL CAPS (e.g., "DODGE!")
  duration: 4 | 8;          // Seconds (8 or 16 beats at 120 BPM)
  speedMultiplier: number;  // 1.0 to 5.0
}

export interface GameOverResult {
  score: number;
  passed: boolean;
  timeElapsed: number;
}

export interface Asset3DSpec {
  type: 'character' | 'item' | 'obstacle' | 'effect';
  desc: string;
  style?: 'low-poly' | 'voxel' | 'stylized';
}

export interface GameMetadata3D {
  instruction: string;
  duration: 4 | 8;
  tags: string[];
  assets?: Record<string, Asset3DSpec>;
  perspective?: '2.5d' | 'isometric';  // Default: '2.5d'
}

export abstract class Microgame3D {
  // Babylon.js scene and engine
  protected scene!: BABYLON.Scene;
  protected camera!: BABYLON.ArcRotateCamera;
  protected engine!: BABYLON.Engine;

  // Shadow support
  protected shadowGenerator!: BABYLON.ShadowGenerator;
  protected sunLight!: BABYLON.DirectionalLight;

  // Configuration (set by feed)
  protected config: MicrogameConfig;

  // Perspective mode: '2.5d' (side-scrolling, DEFAULT) or 'isometric' (top-down 45°)
  protected perspective: '2.5d' | 'isometric' = '2.5d';

  // Callback set by GameCanvas3D
  public onGameOverCallback?: (result: GameOverResult) => void;

  // Loaded assets
  protected loadedAssets: Map<string, BABYLON.AbstractMesh> = new Map();
  private assetUrls: Map<string, string> = new Map();

  // State
  protected score: number = 0;
  protected timeElapsed: number = 0;
  protected outcomeDetermined: boolean = false;
  protected gameEnded: boolean = false;
  private callbackFired: boolean = false;
  private animationFrameId: number | null = null;
  private lastTime: number = 0;

  // Constants
  static readonly CANVAS_SIZE = 640;
  static readonly BPM = 120;
  static readonly BEAT_DURATION = 60 / 120; // 0.5 seconds

  // Input state
  protected pointerX: number = 0;
  protected pointerY: number = 0;
  protected isPointerDown: boolean = false;

  constructor(config: MicrogameConfig) {
    this.config = config;
  }

  // Set perspective before initialize() is called
  setPerspective(mode: '2.5d' | 'isometric'): void {
    this.perspective = mode;
  }

  // Initialize with canvas
  initialize(canvas: HTMLCanvasElement, assetUrls?: Map<string, string>): void {
    if (assetUrls) {
      this.assetUrls = assetUrls;
    }

    // Create Babylon engine
    this.engine = new BABYLON.Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true
    });

    // Create scene
    this.scene = new BABYLON.Scene(this.engine);

    // Setup camera (reads this.perspective)
    this.setupCamera();

    // Set background color based on perspective
    if (this.perspective === '2.5d') {
      // Nice sky blue gradient for 2.5D - cleaner look without floor
      this.scene.clearColor = new BABYLON.Color4(0.15, 0.18, 0.25, 1);
    } else {
      // Darker for isometric with ground
      this.scene.clearColor = new BABYLON.Color4(0.1, 0.1, 0.15, 1);
    }

    // Setup default lighting
    this.setupLighting();

    // Setup input handling
    this.setupInput(canvas);

    // Reset state
    this.score = 0;
    this.timeElapsed = 0;
    this.outcomeDetermined = false;
    this.gameEnded = false;
    this.callbackFired = false;

    // Call game-specific setup
    this.setup();

    // Start game loop
    this.lastTime = performance.now();
    this.startGameLoop();
  }

  private setupCamera(): void {
    if (this.perspective === '2.5d') {
      // 2.5D Side-scrolling view (like Flappy Bird)
      // Camera looks straight at X-Y plane from +Z
      this.camera = new BABYLON.ArcRotateCamera(
        'camera',
        -Math.PI / 2,      // alpha: side view
        Math.PI / 2,       // beta: look straight at X-Y plane (90 degrees)
        500,               // radius: distance from origin
        BABYLON.Vector3.Zero(),
        this.scene
      );

      // Use orthographic projection for consistent 2.5D sizing
      // Visible area: X: -320 to 320, Y: -320 to 320 (matches 640x640 canvas)
      this.camera.mode = BABYLON.Camera.ORTHOGRAPHIC_CAMERA;
      const size = 320;
      this.camera.orthoLeft = -size;
      this.camera.orthoRight = size;
      this.camera.orthoTop = size;
      this.camera.orthoBottom = -size;
      this.camera.minZ = 1;
      this.camera.maxZ = 1000;
    } else {
      // Isometric top-down view (classic isometric)
      this.camera = new BABYLON.ArcRotateCamera(
        'camera',
        -Math.PI / 4,      // alpha: horizontal rotation (45 degrees)
        Math.PI / 4,       // beta: vertical angle (45 degrees from top)
        20,                // radius: distance from target
        BABYLON.Vector3.Zero(),
        this.scene
      );

      // Use orthographic projection for true isometric look
      this.camera.mode = BABYLON.Camera.ORTHOGRAPHIC_CAMERA;
      const size = 8;
      this.camera.orthoLeft = -size;
      this.camera.orthoRight = size;
      this.camera.orthoTop = size;
      this.camera.orthoBottom = -size;
    }

    // Camera controls are NOT attached - games have fixed camera views
    // Do NOT call attachControl() as it enables user camera manipulation
  }

  private setupLighting(): void {
    // Ambient light for base illumination
    const ambient = new BABYLON.HemisphericLight(
      'ambient',
      new BABYLON.Vector3(0, 1, 0),
      this.scene
    );
    ambient.intensity = 0.7;
    ambient.diffuse = new BABYLON.Color3(1, 1, 1);
    ambient.groundColor = new BABYLON.Color3(0.2, 0.2, 0.3);

    // Directional light for shadows
    this.sunLight = new BABYLON.DirectionalLight(
      'sunLight',
      new BABYLON.Vector3(-1, -2, -1),
      this.scene
    );
    this.sunLight.position = new BABYLON.Vector3(200, 400, 200);
    this.sunLight.intensity = 0.8;
    this.sunLight.diffuse = new BABYLON.Color3(1, 0.95, 0.9);

    // Shadow generator
    this.shadowGenerator = new BABYLON.ShadowGenerator(1024, this.sunLight);
    this.shadowGenerator.useBlurExponentialShadowMap = true;
    this.shadowGenerator.blurKernel = 32;
  }

  private setupInput(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      // Normalize to -1 to 1 range
      this.pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    });

    canvas.addEventListener('pointerdown', () => {
      // Block clicks when game is ending to prevent skip issues
      if (this.outcomeDetermined || this.gameEnded) return;
      this.isPointerDown = true;
      this.onPointerDown();
    });

    canvas.addEventListener('pointerup', () => {
      if (this.outcomeDetermined || this.gameEnded) return;
      this.isPointerDown = false;
      this.onPointerUp();
    });
  }

  private loopCount = 0;

  private startGameLoop(): void {
    const gameLoop = () => {
      this.loopCount++;

      if (this.gameEnded) {
        console.log('[Microgame3D] gameLoop stopped: gameEnded=true at loop', this.loopCount);
        return;
      }

      const currentTime = performance.now();
      const delta = (currentTime - this.lastTime) / 1000; // Convert to seconds
      this.lastTime = currentTime;

      // Apply speed multiplier to time progression
      const adjustedDelta = delta * this.config.speedMultiplier;
      this.timeElapsed += adjustedDelta;

      if (this.timeElapsed >= this.config.duration) {
        console.log('[Microgame3D] gameLoop ending: time expired at loop', this.loopCount);
        this.endGame();
        return;
      }

      if (!this.outcomeDetermined) {
        try {
          this.tick(adjustedDelta);
        } catch (e) {
          console.error('[Microgame3D] tick() threw error:', e);
        }
      } else if (this.loopCount <= 5) {
        console.log('[Microgame3D] tick skipped: outcomeDetermined=true at loop', this.loopCount);
      }

      this.scene.render();
      this.animationFrameId = requestAnimationFrame(gameLoop);
    };

    console.log('[Microgame3D] startGameLoop called');
    this.animationFrameId = requestAnimationFrame(gameLoop);
  }

  // Required: Game-specific setup
  abstract setup(): void;

  // Required: Game-specific update logic
  // Note: delta is already adjusted for speedMultiplier
  abstract tick(delta: number): void;

  // Optional: Override for pointer events
  protected onPointerDown(): void {}
  protected onPointerUp(): void {}

  // Optional: Cleanup
  cleanup(): void {}

  // Call when player wins
  protected addScore(points: number): void {
    if (this.gameEnded) return;
    this.score += points;
  }

  // Call when outcome is decided (win or lose)
  protected setOutcome(): void {
    if (this.outcomeDetermined) return;  // Prevent double-calling
    this.outcomeDetermined = true;

    // Play win animation if player won
    if (this.score > 0) {
      this.playWinAnimation();
    }
  }

  // Celebratory animation on win
  private playWinAnimation(): void {
    // Create particle burst effect
    const particleCount = 12;
    const particles: BABYLON.Mesh[] = [];

    for (let i = 0; i < particleCount; i++) {
      const particle = BABYLON.MeshBuilder.CreateSphere(
        `winParticle${i}`,
        { diameter: 15, segments: 8 },
        this.scene
      );

      // Start at center
      particle.position.x = 0;
      particle.position.y = 0;
      particle.position.z = 0;

      // Random color (gold/yellow/green)
      const mat = new BABYLON.StandardMaterial(`winParticleMat${i}`, this.scene);
      const colors = [Microgame3D.Colors.Gold, Microgame3D.Colors.Yellow, Microgame3D.Colors.Green];
      mat.diffuseColor = colors[i % colors.length];
      mat.emissiveColor = mat.diffuseColor.scale(0.5);
      particle.material = mat;

      particles.push(particle);

      // Animate outward in a burst pattern
      const angle = (i / particleCount) * Math.PI * 2;
      const speed = 400 + Math.random() * 200;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;

      // Store velocity in metadata
      particle.metadata = { vx, vy, life: 0 };
    }

    // Animate particles
    const animateParticles = () => {
      if (this.gameEnded) {
        particles.forEach(p => p.dispose());
        return;
      }

      let allDead = true;
      for (const particle of particles) {
        const meta = particle.metadata;
        meta.life += 0.03;

        if (meta.life < 1) {
          allDead = false;
          particle.position.x += meta.vx * 0.016;
          particle.position.y += meta.vy * 0.016;
          particle.scaling.setAll(1 - meta.life);  // Shrink over time

          // Add some gravity
          meta.vy -= 300 * 0.016;
        } else {
          particle.isVisible = false;
        }
      }

      if (!allDead) {
        requestAnimationFrame(animateParticles);
      } else {
        particles.forEach(p => p.dispose());
      }
    };

    requestAnimationFrame(animateParticles);

    // Flash the background briefly
    const originalColor = this.scene.clearColor.clone();
    this.scene.clearColor = new BABYLON.Color4(0.8, 1, 0.8, 1);  // Light green flash
    setTimeout(() => {
      if (this.scene) {
        this.scene.clearColor = originalColor;
      }
    }, 150);
  }

  // Called automatically at time limit, or manually for early end
  protected endGame(): void {
    if (this.gameEnded) return;
    this.gameEnded = true;

    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }

    this.cleanup();

    const result: GameOverResult = {
      score: this.score,
      passed: this.score > 0,
      timeElapsed: this.timeElapsed
    };

    if (!this.callbackFired && this.onGameOverCallback) {
      this.callbackFired = true;
      this.onGameOverCallback(result);
    }
  }

  // Dispose of Babylon resources
  dispose(): void {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }
    this.loadedAssets.clear();
    this.scene?.dispose();
    this.engine?.dispose();
  }

  // ==================
  // Helper Methods
  // ==================

  get speedMultiplier(): number {
    return this.config.speedMultiplier;
  }

  get timeRemaining(): number {
    return Math.max(0, this.config.duration - this.timeElapsed);
  }

  get progress(): number {
    return this.timeElapsed / this.config.duration;
  }

  get currentBeat(): number {
    return Math.floor(this.timeElapsed / Microgame3D.BEAT_DURATION);
  }

  isOnBeat(tolerance: number = 0.1): boolean {
    const beatProgress = (this.timeElapsed % Microgame3D.BEAT_DURATION) / Microgame3D.BEAT_DURATION;
    return beatProgress < tolerance || beatProgress > (1 - tolerance);
  }

  // ==================
  // 3D Object Creation Helpers
  // ==================

  // Create basic shapes with shadow support
  protected createSphere(name: string, diameter: number, color: BABYLON.Color3, castShadow = true): BABYLON.Mesh {
    const sphere = BABYLON.MeshBuilder.CreateSphere(name, { diameter, segments: 16 }, this.scene);
    const material = new BABYLON.StandardMaterial(name + '_mat', this.scene);
    material.diffuseColor = color;
    material.specularColor = new BABYLON.Color3(0.3, 0.3, 0.3);
    sphere.material = material;
    if (castShadow) {
      this.shadowGenerator.addShadowCaster(sphere);
    }
    return sphere;
  }

  protected createBox(name: string, size: number | { width: number; height: number; depth: number }, color: BABYLON.Color3, castShadow = true): BABYLON.Mesh {
    const options = typeof size === 'number' ? { size } : size;
    const box = BABYLON.MeshBuilder.CreateBox(name, options, this.scene);
    const material = new BABYLON.StandardMaterial(name + '_mat', this.scene);
    material.diffuseColor = color;
    material.specularColor = new BABYLON.Color3(0.2, 0.2, 0.2);
    box.material = material;
    if (castShadow) {
      this.shadowGenerator.addShadowCaster(box);
    }
    return box;
  }

  protected createCylinder(name: string, height: number, diameter: number, color: BABYLON.Color3, castShadow = true): BABYLON.Mesh {
    const cylinder = BABYLON.MeshBuilder.CreateCylinder(name, { height, diameter, tessellation: 24 }, this.scene);
    const material = new BABYLON.StandardMaterial(name + '_mat', this.scene);
    material.diffuseColor = color;
    cylinder.material = material;
    if (castShadow) {
      this.shadowGenerator.addShadowCaster(cylinder);
    }
    return cylinder;
  }

  protected createGround(name: string, size: number, color: BABYLON.Color3): BABYLON.Mesh {
    const ground = BABYLON.MeshBuilder.CreateGround(name, { width: size, height: size }, this.scene);
    const material = new BABYLON.StandardMaterial(name + '_mat', this.scene);
    material.diffuseColor = color;
    material.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
    ground.material = material;
    ground.receiveShadows = true;
    return ground;
  }

  // Create a ground for 2.5D (vertical plane facing camera)
  protected createFloor(name: string, width: number, depth: number, color: BABYLON.Color3): BABYLON.Mesh {
    const floor = BABYLON.MeshBuilder.CreateGround(name, { width, height: depth }, this.scene);
    const material = new BABYLON.StandardMaterial(name + '_mat', this.scene);
    material.diffuseColor = color;
    material.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
    floor.material = material;
    floor.receiveShadows = true;
    return floor;
  }

  // Create a cone (for beaks, spikes, etc.)
  protected createCone(name: string, height: number, diameter: number, color: BABYLON.Color3, castShadow = true): BABYLON.Mesh {
    const cone = BABYLON.MeshBuilder.CreateCylinder(name, {
      height,
      diameterTop: 0,
      diameterBottom: diameter,
      tessellation: 12
    }, this.scene);
    const material = new BABYLON.StandardMaterial(name + '_mat', this.scene);
    material.diffuseColor = color;
    cone.material = material;
    if (castShadow) {
      this.shadowGenerator.addShadowCaster(cone);
    }
    return cone;
  }

  // Create a transform node for grouping meshes (like bird = body + wings + eyes)
  protected createGroup(name: string): BABYLON.TransformNode {
    return new BABYLON.TransformNode(name, this.scene);
  }

  // Add shadow caster to a mesh
  protected addShadowCaster(mesh: BABYLON.AbstractMesh): void {
    this.shadowGenerator.addShadowCaster(mesh);
  }

  // Load 3D asset from URL
  protected async loadAsset(name: string): Promise<BABYLON.AbstractMesh | null> {
    const url = this.assetUrls.get(name);
    if (!url) {
      console.warn(`No URL found for asset: ${name}`);
      return null;
    }

    try {
      const result = await BABYLON.SceneLoader.ImportMeshAsync('', url, '', this.scene);
      if (result.meshes.length > 0) {
        const mesh = result.meshes[0];
        this.loadedAssets.set(name, mesh);
        return mesh;
      }
    } catch (err) {
      console.error(`Failed to load asset: ${name}`, err);
    }
    return null;
  }

  // Check collision between two meshes using distance (more reliable than bounding boxes)
  protected checkCollision(mesh1: BABYLON.AbstractMesh, mesh2: BABYLON.AbstractMesh, threshold?: number): boolean {
    // Force world matrix computation
    mesh1.computeWorldMatrix(true);
    mesh2.computeWorldMatrix(true);

    // Get positions
    const pos1 = mesh1.getAbsolutePosition();
    const pos2 = mesh2.getAbsolutePosition();

    // Calculate distance
    const dx = pos1.x - pos2.x;
    const dy = pos1.y - pos2.y;
    const dz = pos1.z - pos2.z;
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

    // Use threshold if provided, otherwise estimate from bounding info
    if (threshold !== undefined) {
      return distance < threshold;
    }

    // Estimate collision radius from bounding info
    const bounds1 = mesh1.getBoundingInfo().boundingSphere.radiusWorld;
    const bounds2 = mesh2.getBoundingInfo().boundingSphere.radiusWorld;
    const collisionDist = bounds1 + bounds2;

    return distance < collisionDist;
  }

  // Screen shake effect
  protected shakeCamera(intensity: number = 0.3, duration: number = 0.2): void {
    const originalTarget = this.camera.target.clone();
    const startTime = this.timeElapsed;

    const shakeUpdate = () => {
      const elapsed = this.timeElapsed - startTime;
      if (elapsed >= duration) {
        this.camera.target = originalTarget;
        return;
      }

      const decay = 1 - elapsed / duration;
      this.camera.target = originalTarget.add(new BABYLON.Vector3(
        (Math.random() - 0.5) * intensity * decay,
        (Math.random() - 0.5) * intensity * decay,
        (Math.random() - 0.5) * intensity * decay
      ));

      requestAnimationFrame(shakeUpdate);
    };

    shakeUpdate();
  }

  // Get normalized pointer position (0-1 range)
  protected getPointerPosition(): { x: number; y: number } | null {
    // Convert from -1 to 1 range to 0 to 1 range
    return {
      x: (this.pointerX + 1) / 2,
      y: (this.pointerY + 1) / 2
    };
  }

  // Color constants for consistency
  static readonly Colors = {
    Red: new BABYLON.Color3(1, 0.42, 0.42),       // #ff6b6b
    Green: new BABYLON.Color3(0.32, 0.81, 0.4),   // #51cf66
    Blue: new BABYLON.Color3(0.3, 0.67, 0.97),    // #4dabf7
    Yellow: new BABYLON.Color3(1, 0.83, 0.23),    // #ffd43b
    Purple: new BABYLON.Color3(0.75, 0.29, 0.86), // #be4bdb
    White: new BABYLON.Color3(1, 1, 1),
    Orange: new BABYLON.Color3(1, 0.6, 0.2),
    Cyan: new BABYLON.Color3(0.2, 0.9, 0.9),
    Gold: new BABYLON.Color3(1, 0.84, 0),         // #ffd700
    Pink: new BABYLON.Color3(1, 0.41, 0.71),      // #ff69b4
  };
}
