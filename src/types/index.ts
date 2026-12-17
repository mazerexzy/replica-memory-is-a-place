import type * as THREE from 'three';

export type WorldId =
  | 'memory-room'
  | 'fireplace'
  | 'sailing-day'
  | 'jazz-club'
  | 'lazy-sunday';

export type FragranceId =
  | 'fireplace'
  | 'sailing-day'
  | 'jazz-club'
  | 'lazy-sunday';

export type AppView = 'experience' | 'collection' | 'about';

export type ThemeTone = 'dark' | 'light';

export type RevealPresetId = 'silhouette' | 'label' | 'neck' | 'liquid';

export interface VolumeOption {
  id: string;
  label: string;
  ml: number;
  priceEur: number;
}

export interface FragranceNotes {
  signature: string[];
  top: string[];
  heart: string[];
  base: string[];
}

export interface FragranceConfig {
  id: FragranceId;
  index: number;
  number: string;
  name: string;
  displayName: string;
  provenance: string;
  year: string;
  labelDescription: string;
  styleDescription: string;
  tagline: string;
  editorialTitle: string;
  storyLead: string;
  storyBody: string;
  memoryLocation: string;
  olfactoryFamily: string;
  mood: string;
  notes: FragranceNotes;
  volumes: VolumeOption[];
  theme: ThemeTone;
  palette: {
    accent: string;
    juice: string;
    attenuationDistance: number;
    caustic: string;
    fog: string;
    ambient: string;
    keyLight: string;
    rimLight: string;
    backdropGradient: [string, string];
  };
  transitionStyle: 'ember' | 'water' | 'smoke' | 'morning';
  conceptNotice: string;
}

export interface CartItem {
  fragranceId: FragranceId;
  volumeId: string;
  quantity: number;
}

export interface QualityProfile {
  tier: 'high' | 'medium' | 'low';
  isMobile: boolean;
  isTablet: boolean;
  pixelRatio: number;
  shadowMapSize: number;
  enablePostprocessing: boolean;
  enableBloom: boolean;
  particleMultiplier: number;
  reducedMotion: boolean;
}

export interface WorldCameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface WorldLightConfig {
  bgColor: string;
  fogColor: string;
  fogDensity: number;
  ambientColor: string;
  ambientIntensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPosition: [number, number, number];
  rimColor: string;
  rimIntensity: number;
  rimPosition: [number, number, number];
  fillColor: string;
  fillIntensity: number;
  exposure: number;
  bloomStrength: number;
  bloomThreshold: number;
  grainAmount: number;
}

export interface SceneWorldContext {
  renderer: THREE.WebGLRenderer;
  quality: QualityProfile;
}

export interface SceneWorld {
  readonly id: WorldId;
  readonly group: THREE.Group;
  readonly bottleAnchor: THREE.Vector3;
  readonly bottleRotationY: number;
  readonly defaultCamera: WorldCameraPose;
  readonly lighting: WorldLightConfig;
  readonly theme: ThemeTone;
  init(ctx: SceneWorldContext): void;
  update(
    dt: number,
    elapsed: number,
    pointer: { x: number; y: number },
    revealFactor: number,
    camVelX?: number
  ): void;
  dispose(): void;
}
