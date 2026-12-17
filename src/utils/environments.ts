import * as THREE from 'three';
import type { WorldId } from '../types';
import { makeSoftboxTexture } from './textures';

interface SoftLightDef {
  w: number;
  h: number;
  color: string;
  intensity: number;
  pos: [number, number, number];
  look: [number, number, number];
}

interface DarkFlagDef {
  w: number;
  h: number;
  color: string;
  pos: [number, number, number];
  look: [number, number, number];
}

interface EnvPreset {
  bg: string;
  floorColor: string;
  ceilingColor: string;
  blur: number;
  lights: SoftLightDef[];
  darkFlags?: DarkFlagDef[];
}

const ENV_PRESETS: Record<WorldId, EnvPreset> = {
  'memory-room': {
    bg: '#4d4a44',
    floorColor: '#3a3732',
    ceilingColor: '#8d887e',
    blur: 0.032,
    lights: [
      // Crisp vertical studio strip on left-front shoulder (classic bottle photography highlight)
      { w: 1.6, h: 11, color: '#fff8ec', intensity: 4.0, pos: [-5.8, 3.2, 4.2], look: [0, 1.8, 0] },
      // Secondary softer vertical specular accent on right flank
      { w: 1.2, h: 9.5, color: '#f3efe6', intensity: 2.3, pos: [6.4, 2.8, 3.8], look: [0, 1.8, 0] },
      // Soft skylight overhead for smooth shoulder arc highlight
      { w: 7.5, h: 4.2, color: '#f7f4ec', intensity: 1.9, pos: [-0.8, 9.5, 1.2], look: [0, 0, 0] },
      // Gentle front fill so brushed chrome cap & cotton cord read cleanly
      { w: 8.5, h: 4.5, color: '#ded9cf', intensity: 0.95, pos: [0, 3.2, 10.5], look: [0, 2, 0] },
      // Warm architectural concrete bounce behind
      { w: 10, h: 8, color: '#9c968b', intensity: 0.7, pos: [0, 2.5, -10], look: [0, 2, 0] },
    ],
    // Studio black negative-fill flags: create realistic dark crystal refractive contours along glass walls!
    darkFlags: [
      { w: 4.5, h: 14, color: '#090908', pos: [-7.5, 2.2, -1.8], look: [0, 2, 0] },
      { w: 4.5, h: 14, color: '#090908', pos: [7.5, 2.2, -1.8], look: [0, 2, 0] },
      { w: 3.8, h: 12, color: '#11100e', pos: [-4.2, 2.0, -5.8], look: [0, 2, 0] },
      { w: 3.8, h: 12, color: '#11100e', pos: [4.2, 2.0, -5.8], look: [0, 2, 0] },
    ],
  },
  fireplace: {
    bg: '#160d08',
    floorColor: '#1f120a',
    ceilingColor: '#100805',
    blur: 0.042,
    lights: [
      // Warm roaring fireplace glow (left-low)
      { w: 3.4, h: 7.5, color: '#ff903a', intensity: 4.5, pos: [-6.5, 2.0, 2.8], look: [0, 1.8, 0] },
      // Cool winter snow alpine window rim (right)
      { w: 2.8, h: 10, color: '#7eaed4', intensity: 2.3, pos: [6.8, 3.4, 2.4], look: [0, 1.8, 0] },
      // Soft warm ceiling timber bounce
      { w: 7, h: 4.5, color: '#5c331a', intensity: 1.0, pos: [-1, 8.5, 2], look: [0, 1, 0] },
      // Gentle warm front key for label legibility
      { w: 7.5, h: 4.2, color: '#ffe0c0', intensity: 1.15, pos: [1.2, 3.2, 9.5], look: [0, 1.8, 0] },
    ],
    darkFlags: [
      { w: 4.2, h: 13, color: '#050302', pos: [-8.0, 2.0, -2.5], look: [0, 2, 0] },
      { w: 4.2, h: 13, color: '#050302', pos: [8.0, 2.0, -2.5], look: [0, 2, 0] },
    ],
  },
  'sailing-day': {
    bg: '#1b4764',
    floorColor: '#0e324a',
    ceilingColor: '#8dc1de',
    blur: 0.036,
    lights: [
      // Crisp sunlit Mediterranean left-front vertical strip
      { w: 1.8, h: 11, color: '#fffaf0', intensity: 4.4, pos: [-5.8, 4.5, 4.2], look: [0, 1.8, 0] },
      // Shimmering Aegean water bounce from below-right
      { w: 5.5, h: 4.5, color: '#64c2de', intensity: 2.1, pos: [6.2, 0.4, 4.5], look: [0, 1.8, 0] },
      // Clear blue zenith overhead
      { w: 8, h: 5, color: '#b4daf0', intensity: 1.7, pos: [0, 9.5, 1], look: [0, 0, 0] },
      // Balanced soft front fill so white label & chrome cap stay crisp
      { w: 8, h: 4.5, color: '#e6f0f5', intensity: 1.05, pos: [0.5, 3.2, 10], look: [0, 1.8, 0] },
    ],
    darkFlags: [
      { w: 4.2, h: 14, color: '#061724', pos: [-7.5, 2.2, -1.8], look: [0, 2, 0] },
      { w: 4.2, h: 14, color: '#061724', pos: [7.5, 2.2, -1.8], look: [0, 2, 0] },
    ],
  },
  'jazz-club': {
    bg: '#0c0806',
    floorColor: '#160e08',
    ceilingColor: '#0e0906',
    blur: 0.042,
    lights: [
      // Warm amber brass pendant right-high
      { w: 2.8, h: 9.5, color: '#f5b056', intensity: 4.4, pos: [5.8, 4.8, 3.6], look: [0, 1.8, 0] },
      // Moody mahogany bar strip left
      { w: 2.4, h: 9.5, color: '#c4752e', intensity: 2.9, pos: [-6.4, 2.6, 2.8], look: [0, 1.8, 0] },
      // Soft backlit bar amber halo behind
      { w: 7, h: 4.5, color: '#8f5220', intensity: 1.5, pos: [0, 2.5, -8], look: [0, 2, 0] },
      // Gentle warm front key for label & chrome
      { w: 8, h: 4.2, color: '#f2dcc0', intensity: 1.15, pos: [-0.8, 3.3, 9.5], look: [0, 1.8, 0] },
    ],
    darkFlags: [
      { w: 4.5, h: 14, color: '#050302', pos: [-8.0, 2.0, -2.2], look: [0, 2, 0] },
      { w: 4.5, h: 14, color: '#050302', pos: [8.0, 2.0, -2.2], look: [0, 2, 0] },
    ],
  },
  'lazy-sunday': {
    bg: '#55514b',
    floorColor: '#423e38',
    ceilingColor: '#9e9990',
    blur: 0.036,
    lights: [
      // Tall sunlit morning bedroom window strip (left-front)
      { w: 1.8, h: 11.5, color: '#fffbf0', intensity: 3.9, pos: [-6.0, 3.8, 4.2], look: [0, 1.8, 0] },
      // Soft luminous linen bounce (right)
      { w: 1.4, h: 10.0, color: '#f5f1e8', intensity: 2.2, pos: [6.4, 2.8, 4.0], look: [0, 1.8, 0] },
      // Bright airy plaster skylight overhead
      { w: 8.5, h: 5.0, color: '#f8f5ef', intensity: 1.85, pos: [0, 9.5, 1.2], look: [0, 0, 0] },
      // Gentle front fill
      { w: 9.0, h: 4.5, color: '#e6e1d7', intensity: 0.98, pos: [0, 3.2, 10.5], look: [0, 1.8, 0] },
    ],
    // Negative-fill flags so crystal clear glass & pearl liquid read crisply against bright Florentine bedroom!
    darkFlags: [
      { w: 4.6, h: 14, color: '#0b0a09', pos: [-7.5, 2.2, -1.8], look: [0, 2, 0] },
      { w: 4.6, h: 14, color: '#0b0a09', pos: [7.5, 2.2, -1.8], look: [0, 2, 0] },
      { w: 3.8, h: 12, color: '#151311', pos: [-4.2, 2.0, -5.8], look: [0, 2, 0] },
      { w: 3.8, h: 12, color: '#151311', pos: [4.2, 2.0, -5.8], look: [0, 2, 0] },
    ],
  },
};

export class EnvironmentBank {
  private pmrem: THREE.PMREMGenerator;
  private softboxTex: THREE.CanvasTexture;
  private cache = new Map<WorldId, THREE.Texture>();

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.softboxTex = makeSoftboxTexture('#ffffff', 0.85);
  }

  get(id: WorldId): THREE.Texture {
    const cached = this.cache.get(id);
    if (cached) return cached;

    const preset = ENV_PRESETS[id];
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(preset.bg);

    // Subtle floor & ceiling hemispheres so curved glass gets continuous vertical gradients
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshBasicMaterial({ color: preset.floorColor, side: THREE.DoubleSide })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -4;
    envScene.add(floor);

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshBasicMaterial({ color: preset.ceilingColor, side: THREE.DoubleSide })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 11;
    envScene.add(ceil);

    for (const l of preset.lights) {
      const col = new THREE.Color(l.color).multiplyScalar(l.intensity);
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        map: this.softboxTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(l.w, l.h), mat);
      mesh.position.set(...l.pos);
      mesh.lookAt(...l.look);
      envScene.add(mesh);
    }

    if (preset.darkFlags) {
      for (const df of preset.darkFlags) {
        const mat = new THREE.MeshBasicMaterial({
          color: df.color,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(df.w, df.h), mat);
        mesh.position.set(...df.pos);
        mesh.lookAt(...df.look);
        envScene.add(mesh);
      }
    }

    const rt = this.pmrem.fromScene(envScene, preset.blur);
    // Clean up temporary geometries/materials inside envScene
    envScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });

    this.cache.set(id, rt.texture);
    return rt.texture;
  }

  dispose(): void {
    this.cache.forEach((tex) => tex.dispose());
    this.cache.clear();
    this.softboxTex.dispose();
    this.pmrem.dispose();
  }
}
