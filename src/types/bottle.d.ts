import type * as THREE from 'three';

export const FILL_Y: number;
export const BOTTLE_H: number;

export interface LegacyBottleLabelInput {
  name: string;
  place: string;
  year: string;
  description: string;
  style: string;
}

export interface RawBottleInstance {
  root: THREE.Group;
  spin: THREE.Group;
  vol: THREE.Mesh;
  volMat: THREE.MeshPhysicalMaterial;
  setLabel(tex: THREE.Texture): void;
  setJuice(color: THREE.Color): void;
}

export function makeLabelTexture(
  f: LegacyBottleLabelInput,
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture;

export function createBottle(): RawBottleInstance;
