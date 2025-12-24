import * as BABYLON from '@babylonjs/core';

export const BABYLON_CONFIG = {
  // Canvas size
  CANVAS_SIZE: 640,

  // Camera settings for 2.5D isometric view
  CAMERA: {
    ALPHA: -Math.PI / 4,      // 45 degrees horizontal
    BETA: Math.PI / 4,        // 45 degrees from vertical
    RADIUS: 20,               // Distance from target
    ORTHO_SIZE: 8,            // Orthographic projection size
  },

  // Default lighting
  LIGHTING: {
    AMBIENT_INTENSITY: 0.6,
    DIRECTIONAL_INTENSITY: 0.8,
    DIRECTIONAL_DIRECTION: new BABYLON.Vector3(-1, -2, -1),
  },

  // Performance settings
  PERFORMANCE: {
    MAX_TRIANGLES: 2000,
    MAX_LIGHTS: 3,
    MAX_OBJECTS: 20,
  },

  // Clear color (dark background)
  CLEAR_COLOR: new BABYLON.Color4(0.1, 0.1, 0.15, 1),
};

// Standard color palette for games
export const GAME_COLORS = {
  Red: new BABYLON.Color3(1, 0.42, 0.42),       // #ff6b6b
  Green: new BABYLON.Color3(0.32, 0.81, 0.4),   // #51cf66
  Blue: new BABYLON.Color3(0.3, 0.67, 0.97),    // #4dabf7
  Yellow: new BABYLON.Color3(1, 0.83, 0.23),    // #ffd43b
  Purple: new BABYLON.Color3(0.75, 0.29, 0.86), // #be4bdb
  White: new BABYLON.Color3(1, 1, 1),
  Orange: new BABYLON.Color3(1, 0.6, 0.2),
  Cyan: new BABYLON.Color3(0.2, 0.9, 0.9),
  Pink: new BABYLON.Color3(1, 0.4, 0.7),
  Gold: new BABYLON.Color3(1, 0.84, 0),
};

// Material presets
export function createMaterial(
  name: string,
  color: BABYLON.Color3,
  scene: BABYLON.Scene,
  options?: {
    emissive?: boolean;
    specular?: number;
    alpha?: number;
  }
): BABYLON.StandardMaterial {
  const material = new BABYLON.StandardMaterial(name, scene);
  material.diffuseColor = color;

  if (options?.emissive) {
    material.emissiveColor = color.scale(0.3);
  }

  material.specularColor = new BABYLON.Color3(
    options?.specular ?? 0.2,
    options?.specular ?? 0.2,
    options?.specular ?? 0.2
  );

  if (options?.alpha !== undefined) {
    material.alpha = options.alpha;
  }

  return material;
}
