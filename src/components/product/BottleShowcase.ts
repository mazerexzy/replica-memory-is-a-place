import * as THREE from 'three';
import { createBottle, FILL_Y } from '../../bottle.js';
import type { RawBottleInstance } from '../../types/bottle';
import type { FragranceConfig, ThemeTone } from '../../types';
import { MEMORY_ROOM_LABEL } from '../../data/fragrances';
import {
  makeBottleCausticTexture,
  makeBottleShadowTexture,
  makeBrushedMetalRoughness,
  makeCottonCordBump,
  makeCottonPaperBump,
} from '../../utils/textures';

export interface LabelSpec {
  name: string;
  place: string;
  year: string;
  description: string;
  style: string;
}

/**
 * High-resolution woven cotton-paper garment label renderer matching the iconic
 * Maison Margiela Replica label with realistic warm paper stock and crisp typography.
 */
export function makeEditorialLabelTexture(
  spec: LabelSpec,
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const W = 1200;
  const H = 1500;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  // Warm museum cotton stock (#EFECE3) — rich paper tone that never blows out under key lights
  g.fillStyle = '#efece3';
  g.fillRect(0, 0, W, H);

  // Subtle cotton linen weave & organic warmth
  for (let y = 0; y < H; y += 4) {
    g.fillStyle = y % 8 === 0 ? 'rgba(115, 105, 92, 0.032)' : 'rgba(255, 255, 255, 0.04)';
    g.fillRect(0, y, W, 2);
  }
  for (let x = 0; x < W; x += 4) {
    g.fillStyle = x % 8 === 0 ? 'rgba(115, 105, 92, 0.025)' : 'rgba(255, 255, 255, 0.03)';
    g.fillRect(x, 0, 2, H);
  }

  // Soft perimeter edge warmth (mimics thick cut cotton paper)
  const edgeGrad = g.createRadialGradient(W / 2, H / 2, W * 0.35, W / 2, H / 2, W * 0.85);
  edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(1, 'rgba(62, 54, 44, 0.085)');
  g.fillStyle = edgeGrad;
  g.fillRect(0, 0, W, H);

  const ink = '#100f0e';
  const mutedInk = '#302d29';
  const sans = (w: number, s: number) =>
    `${w} ${s}px "Inter Variable", "Helvetica Neue", Arial, sans-serif`;
  const type = (s: number) => `400 ${s}px "Courier Prime", "Courier New", monospace`;
  const serif = (s: number) => `400 ${s}px "Libre Caslon Text", "Times New Roman", serif`;
  const setSpacing = (px: string) => {
    try {
      (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = px;
    } catch {
      /* browser fallback */
    }
  };

  // Authentic single hairline outer frame
  g.strokeStyle = ink;
  g.lineWidth = 6.5;
  g.strokeRect(54, 54, W - 108, H - 108);

  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';

  g.font = sans(800, 162);
  setSpacing('-2px');
  g.fillText('REPLICA', W / 2, 266);
  setSpacing('0px');

  g.font = sans(700, 42);
  ['REPRODUCTION OF FAMILIAR', 'SCENTS AND MOMENTS OF VARYING', 'LOCATIONS AND PERIODS'].forEach(
    (line, i) => g.fillText(line, W / 2, 348 + i * 52)
  );

  const rows: [string, string][] = [
    ['Originally:', spec.name],
    ['Provenance and Period:', `${spec.place}, ${spec.year}`],
    ['Fragrance Description:', spec.description],
    ['Style Description:', spec.style],
  ];

  let y = 586;
  const left = 118;
  const right = W - 118;

  for (const [label, value] of rows) {
    g.textAlign = 'left';
    g.font = sans(700, 52);
    g.fillStyle = ink;
    g.fillText(label, left, y);
    y += 68;

    g.textAlign = 'center';
    g.fillStyle = mutedInk;
    let size = 48;
    g.font = type(size);
    while (g.measureText(value).width > right - left - 44 && size > 28) {
      size -= 2;
      g.font = type(size);
    }
    g.fillText(value, W / 2, y);

    // Authentic typewriter dotted underline
    g.fillStyle = '#6f6b64';
    for (let x = left + 36; x < right - 36; x += 11) {
      g.fillRect(x, y + 14, 4.5, 2.2);
    }
    y += 84;
  }

  g.fillStyle = ink;
  g.textAlign = 'center';
  g.font = serif(110);
  g.fillText('Maison Margiela', W / 2, H - 188);
  g.font = sans(600, 32);
  setSpacing('9px');
  g.fillText('PARIS', W / 2 + 4, H - 126);
  setSpacing('0px');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/**
 * Non-destructive luxury presentation wrapper around the existing 3D Replica bottle (`src/bottle.js`).
 * Preserves the original bottle geometry & structure while elevating glass optics,
 * cotton twine tactility, woven paper label shading, brushed chrome pump,
 * internal atomizer dip tube, contact AO shadow, and refractive base caustic light.
 */
export class BottleShowcase {
  public readonly root: THREE.Group;
  public readonly raw: RawBottleInstance;
  public readonly hitTarget: THREE.Mesh;

  private shellMat: THREE.MeshPhysicalMaterial | null = null;
  private labelMat: THREE.MeshStandardMaterial | null = null;
  private airMat: THREE.MeshPhysicalMaterial | null = null;
  private chromeMat: THREE.MeshStandardMaterial | null = null;
  private innerRimMat: THREE.ShaderMaterial | null = null;

  private shadowDisc: THREE.Mesh;
  private causticDisc: THREE.Mesh;
  private causticMat: THREE.MeshBasicMaterial;
  private dipTube: THREE.Mesh;
  private puntGlow: THREE.Mesh;
  private puntMat: THREE.MeshPhysicalMaterial;

  // Shared singleton tactile textures reused across hero bottle & portrait snapshots (zero rebuild cost!)
  private static sharedMaps: {
    paperBump: THREE.CanvasTexture;
    cottonBump: THREE.CanvasTexture;
    brushedRough: THREE.CanvasTexture;
    shadowTex: THREE.CanvasTexture;
    causticTex: THREE.CanvasTexture;
  } | null = null;

  private static getSharedMaps() {
    if (!BottleShowcase.sharedMaps) {
      BottleShowcase.sharedMaps = {
        paperBump: makeCottonPaperBump(),
        cottonBump: makeCottonCordBump(),
        brushedRough: makeBrushedMetalRoughness(),
        shadowTex: makeBottleShadowTexture(),
        causticTex: makeBottleCausticTexture(),
      };
    }
    return BottleShowcase.sharedMaps;
  }

  private labelCache = new Map<string, THREE.CanvasTexture>();

  private targetJuice = new THREE.Color(MEMORY_ROOM_LABEL.juice);
  private currentJuice = new THREE.Color(MEMORY_ROOM_LABEL.juice);
  private targetCaustic = new THREE.Color('#fff6e8');
  private currentCaustic = new THREE.Color('#fff6e8');
  private targetAttenDist = 7.5;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.root = new THREE.Group();
    this.root.name = 'ReplicaBottleShowcase';

    // Instantiate the preserved existing 3D model from src/bottle.js
    this.raw = createBottle();
    this.hitTarget = this.raw.vol;

    // Subtle apothecary proportion refinement (sleeker, authentic 100ml silhouette)
    this.raw.spin.scale.set(0.92, 1.03, 0.92);
    this.root.add(this.raw.root);

    // Reuse shared procedural tactile maps (instant creation for both hero bottle & snapshots)
    const { paperBump, cottonBump, brushedRough, shadowTex, causticTex } =
      BottleShowcase.getSharedMaps();

    // Non-destructively upgrade materials on the existing bottle meshes
    this.enhanceExistingMaterials(paperBump, cottonBump, brushedRough);

    // Add fine internal dip tube (translucent capillary curving toward bottom corner)
    const dipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 3.2, 0),
      new THREE.Vector3(0.015, 2.4, -0.01),
      new THREE.Vector3(0.11, 1.35, -0.06),
      new THREE.Vector3(0.34, 0.34, -0.14),
    ]);
    const dipGeo = new THREE.TubeGeometry(dipCurve, 40, 0.024, 10, false);
    const dipMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8d0c4,
      roughness: 0.16,
      metalness: 0,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      envMapIntensity: 0.75,
    });
    this.dipTube = new THREE.Mesh(dipGeo, dipMat);
    this.dipTube.renderOrder = 0;
    this.raw.spin.add(this.dipTube);

    // Thick apothecary optical glass base / punt separation rim (reads clearly as heavy solid crystal base)
    const puntGeo = new THREE.TorusGeometry(0.84, 0.028, 12, 96);
    this.puntMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b352d,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      envMapIntensity: 0.9,
    });
    this.puntGlow = new THREE.Mesh(puntGeo, this.puntMat);
    this.puntGlow.rotation.x = Math.PI / 2;
    this.puntGlow.position.y = 0.24;
    this.puntGlow.renderOrder = 1;
    this.raw.spin.add(this.puntGlow);

    // Delicate recessed metallic nozzle bezel around spray orifice (macro close-up craft)
    const nozzleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.044, 0.008, 10, 32),
      new THREE.MeshStandardMaterial({ color: 0xbcb8b0, metalness: 0.92, roughness: 0.28 })
    );
    nozzleRing.position.set(0, 3.36 + 0.36, 0.318);
    this.raw.spin.add(nozzleRing);

    // Grounding soft ambient occlusion contact shadow (tight dark ring + soft spread)
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 2.65), shadowMat);
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.004;
    this.shadowDisc.renderOrder = 0;
    this.root.add(this.shadowDisc);

    // Refractive jewel caustic signature resting beside/beneath the thick glass base
    this.causticMat = new THREE.MeshBasicMaterial({
      map: causticTex,
      color: new THREE.Color('#ffdfb3'),
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.causticDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), this.causticMat);
    this.causticDisc.rotation.x = -Math.PI / 2;
    this.causticDisc.position.set(0.36, 0.007, 0.14);
    this.causticDisc.renderOrder = 1;
    this.root.add(this.causticDisc);

    // Apply Memory Room archive label initially
    this.setMemoryRoomLook();
  }

  private enhanceExistingMaterials(
    paperBump: THREE.CanvasTexture,
    cottonBump: THREE.CanvasTexture,
    brushedRough: THREE.CanvasTexture
  ): void {
    // Raw unbleached matte cotton twine (clamped albedo + deep fiber shading so it never blooms white)
    const cottonMat = new THREE.MeshPhysicalMaterial({
      color: 0xd0c9bc,
      roughness: 0.98,
      metalness: 0,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xf2ede4),
      sheenRoughness: 0.95,
      bumpMap: cottonBump,
      bumpScale: 0.026,
      envMapIntensity: 0.26,
    });

    const brushedChrome = new THREE.MeshStandardMaterial({
      color: 0xd9d6cf,
      metalness: 0.93,
      roughness: 0.23,
      roughnessMap: brushedRough,
      envMapIntensity: 1.15,
    });
    this.chromeMat = brushedChrome;

    this.raw.spin.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;

      const mat = obj.material;

      if (obj === this.raw.vol) {
        const volMat = this.raw.volMat;
        volMat.ior = 1.5;
        volMat.thickness = 1.85;
        volMat.dispersion = 0.3;
        volMat.roughness = 0.01;
        volMat.specularIntensity = 0.72;
        volMat.envMapIntensity = 1.1;
        volMat.attenuationDistance = 3.8;
        volMat.needsUpdate = true;
        return;
      }

      if (mat instanceof THREE.MeshPhysicalMaterial) {
        if (mat.blending === THREE.AdditiveBlending) {
          this.shellMat = mat;
          mat.roughness = 0.028;
          mat.clearcoat = 1.0;
          mat.clearcoatRoughness = 0.022;
          mat.envMapIntensity = 0.48;
          mat.needsUpdate = true;
        } else if (mat.transmission > 0.5) {
          this.airMat = mat;
          mat.roughness = 0.012;
          mat.thickness = 0.45;
          mat.ior = 1.52;
          mat.specularIntensity = 0.65;
          mat.envMapIntensity = 0.9;
          mat.needsUpdate = true;
        }
        return;
      }

      if (mat instanceof THREE.ShaderMaterial && mat.blending === THREE.AdditiveBlending) {
        this.innerRimMat = mat;
        return;
      }

      // Meniscus ring (MeshBasicMaterial) — make liquid surface line crisply legible
      if (mat instanceof THREE.MeshBasicMaterial && mat.blending === THREE.AdditiveBlending) {
        mat.opacity = 0.28;
        mat.needsUpdate = true;
        return;
      }

      if (mat instanceof THREE.MeshStandardMaterial) {
        // Dark nozzle / top dimple detail: recess top dimple flush inside actuator rim
        if (mat.color.getHex() < 0x202020) {
          if (obj.position.y > 3.8) {
            obj.position.y -= 0.013;
          }
          mat.color = new THREE.Color(0x1b1a18);
          mat.roughness = 0.42;
          mat.metalness = 0.5;
          return;
        }
        // Chrome pump collar / actuator (no disconnected floating floor shadow dot)
        if (mat.metalness > 0.8) {
          obj.material = brushedChrome;
          obj.castShadow = false;
          obj.receiveShadow = true;
          return;
        }
        // Cotton twine cord & core (tuck smooth core cylinder slightly below top braid for macro cleanliness)
        if (mat.roughness > 0.88 && mat.side === THREE.FrontSide && !mat.transparent) {
          obj.material = cottonMat;
          obj.castShadow = false;
          obj.receiveShadow = true;
          if (obj.geometry instanceof THREE.CylinderGeometry) {
            obj.scale.set(0.97, 0.92, 0.97);
            obj.position.y -= 0.015;
          }
          return;
        }
        // Front woven cotton paper label
        if (mat.transparent && mat.side === THREE.FrontSide) {
          this.labelMat = mat;
          mat.color = new THREE.Color(0xe5e1d7);
          mat.roughness = 0.97;
          mat.metalness = 0;
          mat.bumpMap = paperBump;
          mat.bumpScale = 0.016;
          mat.envMapIntensity = 0.14;
          mat.needsUpdate = true;
          obj.receiveShadow = true;
          return;
        }
        // Back side of label seen through glass
        if (mat.side === THREE.BackSide) {
          mat.color = new THREE.Color(0xc7c0b3);
          mat.roughness = 0.96;
          mat.envMapIntensity = 0.18;
          mat.needsUpdate = true;
          return;
        }
      }
    });
  }

  private getOrCreateLabel(key: string, spec: LabelSpec): THREE.CanvasTexture {
    let tex = this.labelCache.get(key);
    if (!tex) {
      tex = makeEditorialLabelTexture(spec, this.renderer);
      this.labelCache.set(key, tex);
    }
    return tex;
  }

  private applyLabelTexture(tex: THREE.CanvasTexture): void {
    // Avoid src/bottle.js's `labelMat.needsUpdate = true` shader recompilation on every world switch!
    // Once USE_MAP is bound on first call, swapping `.map` is a zero-cost texture binding.
    if (this.labelMat && this.labelMat.map) {
      if (this.labelMat.map !== tex) {
        this.labelMat.map = tex;
      }
      return;
    }
    this.raw.setLabel(tex);
  }

  public warmAllLabels(fragrances: FragranceConfig[]): void {
    const maps = BottleShowcase.getSharedMaps();
    this.renderer.initTexture(maps.paperBump);
    this.renderer.initTexture(maps.cottonBump);
    this.renderer.initTexture(maps.brushedRough);
    this.renderer.initTexture(maps.shadowTex);
    this.renderer.initTexture(maps.causticTex);

    const mrTex = this.getOrCreateLabel('memory-room', MEMORY_ROOM_LABEL);
    this.renderer.initTexture(mrTex);
    for (const f of fragrances) {
      const tex = this.getOrCreateLabel(f.id, {
        name: f.name,
        place: f.provenance,
        year: f.year,
        description: f.labelDescription,
        style: f.styleDescription,
      });
      this.renderer.initTexture(tex);
    }
  }

  public setMemoryRoomLook(): void {
    const tex = this.getOrCreateLabel('memory-room', MEMORY_ROOM_LABEL);
    this.applyLabelTexture(tex);
    this.targetJuice.set(MEMORY_ROOM_LABEL.juice);
    this.targetCaustic.set('#f4cf99');
    this.targetAttenDist = 3.5;
    this.applyThemeTuning('light', 0.14, 0.82);
  }

  public setFragranceLook(fragrance: FragranceConfig): void {
    const tex = this.getOrCreateLabel(fragrance.id, {
      name: fragrance.name,
      place: fragrance.provenance,
      year: fragrance.year,
      description: fragrance.labelDescription,
      style: fragrance.styleDescription,
    });
    this.applyLabelTexture(tex);
    this.targetJuice.set(fragrance.palette.juice);
    this.targetCaustic.set(fragrance.palette.caustic);
    this.targetAttenDist = fragrance.palette.attenuationDistance;
    this.applyThemeTuning(
      fragrance.theme,
      fragrance.theme === 'light' ? 0.15 : 0.28,
      fragrance.theme === 'light' ? 0.78 : 0.84
    );
  }

  private applyThemeTuning(theme: ThemeTone, causticOpacity: number, shadowOpacity: number): void {
    const isLight = theme === 'light';
    if (this.shellMat) {
      this.shellMat.envMapIntensity = isLight ? 0.28 : 0.72;
    }
    if (this.airMat) {
      this.airMat.envMapIntensity = isLight ? 0.82 : 1.0;
    }
    if (this.chromeMat) {
      this.chromeMat.envMapIntensity = isLight ? 1.08 : 1.32;
    }
    if (this.labelMat) {
      this.labelMat.envMapIntensity = isLight ? 0.12 : 0.32;
      this.labelMat.color.set(isLight ? 0xe4e0d5 : 0xf4f0e7);
    }
    this.puntMat.opacity = isLight ? 0.26 : 0.16;
    this.causticMat.opacity = causticOpacity;
    (this.shadowDisc.material as THREE.MeshBasicMaterial).opacity = shadowOpacity;
  }

  public update(dt: number, elapsed: number, autoSway = 1, pointerX = 0): void {
    const lerpSpeed = Math.min(1, dt * 3.5);
    this.currentJuice.lerp(this.targetJuice, lerpSpeed);
    this.currentCaustic.lerp(this.targetCaustic, lerpSpeed);

    this.raw.setJuice(this.currentJuice);
    this.raw.volMat.attenuationDistance = THREE.MathUtils.lerp(
      this.raw.volMat.attenuationDistance,
      this.targetAttenDist,
      lerpSpeed
    );
    this.causticMat.color.copy(this.currentCaustic);

    // Smooth organic sway in room mode; crisp responsive 360° turntable rotation in Reveal mode!
    const targetSway =
      autoSway > 0.001
        ? Math.sin(elapsed * 0.42) * 0.14 * autoSway + pointerX * 0.12 * autoSway
        : 0;
    const spinDamp = autoSway > 0.001 ? 4.0 : 8.5;
    this.raw.spin.rotation.y = THREE.MathUtils.lerp(
      this.raw.spin.rotation.y,
      this.baseSpinY + targetSway,
      Math.min(1, dt * spinDamp)
    );

    // Subtle caustic shimmer aligned with glass thickness
    const shimmer = 1 + Math.sin(elapsed * 1.4) * 0.04;
    this.causticDisc.scale.setScalar(shimmer);
  }

  public baseSpinY = 0;

  public setSpinYImmediate(angle: number): void {
    this.baseSpinY = angle;
    this.raw.spin.rotation.y = angle;
  }

  public getFillHeight(): number {
    return FILL_Y;
  }

  public dispose(): void {
    this.labelCache.forEach((t) => t.dispose());
    this.labelCache.clear();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
