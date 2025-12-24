import { useState, useCallback, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import '../styles/creator.css';

const DEFAULT_TEMPLATE = `import * as BABYLON from '@babylonjs/core';
import { Microgame3D, MicrogameConfig, GameMetadata3D } from '../engine/Microgame3D';

export const metadata: GameMetadata3D = {
  instruction: 'TAP!',
  duration: 4,
  tags: ['tap', 'simple']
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

    this.targetMaterial.diffuseColor = Microgame3D.Colors.Green;
    this.addScore(100);
    this.setOutcome();
  }

  tick(_delta: number): void {
    if (this.tapped) return;

    // Pulse the target
    const scale = 1 + Math.sin(this.timeElapsed * 10) * 0.1;
    this.target.scaling = new BABYLON.Vector3(scale, scale, scale);
  }
}
`;

export function CreatorView() {
  const { forkId } = useParams();
  const navigate = useNavigate();

  const [code, setCode] = useState(DEFAULT_TEMPLATE);
  const [metadata, setMetadata] = useState({
    instruction: 'TAP!',
    duration: 4 as 4 | 8,
    tags: [] as string[]
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [isPublishing, setIsPublishing] = useState(false);

  useEffect(() => {
    if (forkId) {
      // TODO: Load fork source
      console.log('Loading fork:', forkId);
    }
  }, [forkId]);

  const handleValidate = useCallback(() => {
    const newErrors: string[] = [];

    if (!code.includes('extends Microgame3D')) {
      newErrors.push('Game must extend Microgame3D class');
    }
    if (!code.includes('setup()')) {
      newErrors.push('Game must implement setup() method');
    }
    if (!code.includes('tick(')) {
      newErrors.push('Game must implement tick(delta) method');
    }

    setErrors(newErrors);
    return newErrors.length === 0;
  }, [code]);

  const handlePublish = useCallback(async () => {
    if (!handleValidate()) return;

    setIsPublishing(true);
    try {
      // TODO: Implement publish
      console.log('Publishing game...');
      await new Promise(resolve => setTimeout(resolve, 1000));
      navigate('/');
    } catch (err) {
      setErrors([(err as Error).message]);
    } finally {
      setIsPublishing(false);
    }
  }, [handleValidate, navigate]);

  return (
    <div className="creator-layout">
      <header className="creator-header">
        <button onClick={() => navigate(-1)} className="back-btn">
          ← Back
        </button>
        <h1>Creator Mode</h1>
        <button
          onClick={handlePublish}
          disabled={isPublishing}
          className="publish-btn"
        >
          {isPublishing ? 'Publishing...' : 'Publish'}
        </button>
      </header>

      <main className="creator-main">
        <div className="creator-left">
          <div className="preview-container">
            <div className="preview-placeholder">
              Preview will appear here
            </div>
          </div>

          <div className="code-editor-container">
            <textarea
              className="code-editor"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
            />
            {errors.length > 0 && (
              <div className="error-panel">
                {errors.map((err, i) => (
                  <div key={i} className="error">{err}</div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="creator-right">
          <div className="properties-panel">
            <h3>Properties</h3>

            <label>
              Instruction (shown to player):
              <input
                type="text"
                value={metadata.instruction}
                onChange={(e) => setMetadata({ ...metadata, instruction: e.target.value.toUpperCase() })}
                maxLength={12}
              />
            </label>

            <label>
              Duration:
              <select
                value={metadata.duration}
                onChange={(e) => setMetadata({ ...metadata, duration: Number(e.target.value) as 4 | 8 })}
              >
                <option value={4}>4 seconds (8 beats)</option>
                <option value={8}>8 seconds (16 beats)</option>
              </select>
            </label>

            <label>
              Tags (comma-separated):
              <input
                type="text"
                value={metadata.tags.join(', ')}
                onChange={(e) => setMetadata({
                  ...metadata,
                  tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean)
                })}
              />
            </label>
          </div>
        </div>
      </main>
    </div>
  );
}
