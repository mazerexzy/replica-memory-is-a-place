import * as THREE from 'three';
import gsap from 'gsap';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type {
  FragranceId,
  QualityProfile,
  RevealPresetId,
  SceneWorld,
  WorldId,
} from '../types';
import { FRAGRANCE_MAP } from '../data/fragrances';
import { EnvironmentBank } from '../utils/environments';
import { BottleShowcase } from '../components/product/BottleShowcase';
import { CinematicPostShader } from '../shaders/cinematicPost';
import { TransitionParticleBridge } from '../shaders/particles2';
import {
  CinematicCameraDirector,
  WORLD_POIS,
  type PointOfInterest,
} from './CinematicCameraDirector';
import { DynamicLightingRig } from './DynamicLightingRig';

type WorldFactory = () => SceneWorld | Promise<SceneWorld>;

export interface EngineMotionMetrics {
  camSpeed: number;
  camPanX: number;
  orbitVel: number;
  orbitDragging: boolean;
  orbitAngleDelta: number;
  isReveal: boolean;
}

export interface EnginePerfStats {
  activeWorld: WorldId;
  paused: boolean;
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  revealOccludedClamped: boolean;
  lastTransitionMaxFrameMs: number;
  transitionCount: number;
}

export interface EngineCallbacks {
  onWorldChange?: (worldId: WorldId) => void;
  onBottleClick?: () => void;
  onBottleHover?: (hovered: boolean) => void;
  onRevealChange?: (active: boolean) => void;
  onRevealSequenceStage?: (stage: 'cinema' | 'interactive') => void;
  onTransitionStart?: (fromId: WorldId, toId: WorldId) => void;
  onPoiChange?: (poi: PointOfInterest | null) => void;
  onMotionFrame?: (metrics: EngineMotionMetrics) => void;
  onAfterCameraUpdate?: () => void;
  onRevealZoom?: (dir: 'in' | 'out') => void;
  onRevealDrag?: (dragging: boolean) => void;
}

const REVEAL_PRESETS: Record<
  RevealPresetId,
  { radius: number; phi: number; theta: number; targetY: number; fov: number; spinY: number }
> = {
  silhouette: { radius: 9.25, phi: 1.49, theta: 0.1, targetY: 2.18, fov: 28, spinY: 0.0 },
  label: { radius: 5.45, phi: 1.54, theta: 0.0, targetY: 1.44, fov: 26, spinY: 0.0 },
  neck: { radius: 3.7, phi: 1.38, theta: 0.22, targetY: 3.36, fov: 25, spinY: 0.14 },
  liquid: { radius: 5.15, phi: 1.62, theta: -0.24, targetY: 0.94, fov: 27, spinY: -0.22 },
};

const REVEAL_MAX_THETA = 0.36;

function shortestAngleTarget(current: number, desired: number): number {
  const twoPi = Math.PI * 2;
  let diff = ((desired - current + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  if (diff < -Math.PI) diff += twoPi;
  return current + diff;
}

const WORLD_PARTICLE_SIGNATURE: Record<WorldId, { color: string; buoyancy: number }> = {
  'memory-room': { color: '#f5ead6', buoyancy: 0.1 },
  fireplace: { color: '#ff8e3c', buoyancy: 1.15 },
  'sailing-day': { color: '#7ad7fa', buoyancy: -0.25 },
  'jazz-club': { color: '#f2b35e', buoyancy: 0.45 },
  'lazy-sunday': { color: '#fff8e8', buoyancy: 0.2 },
};

const WORLD_COLOR_GRADE: Record<
  WorldId,
  { highlight: string; shadow: string; strength: number }
> = {
  'memory-room': { highlight: '#fffdf8', shadow: '#040302', strength: 0.05 },
  fireplace: { highlight: '#fff1e0', shadow: '#020710', strength: 0.1 },
  'sailing-day': { highlight: '#f6fcff', shadow: '#020b14', strength: 0.07 },
  'jazz-club': { highlight: '#fff0d8', shadow: '#080301', strength: 0.09 },
  'lazy-sunday': { highlight: '#fffcf5', shadow: '#060504', strength: 0.05 },
};

export class ExperienceEngine {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly bottle: BottleShowcase;
  public readonly quality: QualityProfile;
  public readonly camDirector: CinematicCameraDirector;
  public readonly lightingRig: DynamicLightingRig;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private postPass: ShaderPass | null = null;
  private envBank: EnvironmentBank;
  private transitionBridge: TransitionParticleBridge;
  private transitionAnim = { progress: 0, strength: 0 };

  private factories = new Map<WorldId, WorldFactory>();
  private worlds = new Map<WorldId, SceneWorld>();
  private worldLoads = new Map<WorldId, Promise<SceneWorld | null>>();
  private worldOccluders = new Map<WorldId, THREE.Mesh[]>();
  private activeWorld: SceneWorld | null = null;
  private activeWorldId: WorldId = 'memory-room';

  // Scene-wide dynamic lights (driven by world config + DynamicLightingRig)
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private bgColor = new THREE.Color('#aba69d');

  private pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  private responsiveZoom = 1;
  private isPortraitMobile = false;

  // THE REVEAL interactive & choreographed sequence state
  private revealActive = false;
  private revealFactor = 0;
  private revealTimeline: gsap.core.Timeline | null = null;
  private orbit = {
    theta: 0.14,
    phi: 1.49,
    radius: 9.75,
    targetY: 2.18,
    targetTheta: 0.14,
    targetPhi: 1.49,
    targetRadius: 9.75,
    targetYGoal: 2.18,
    dragging: false,
    lastX: 0,
    lastY: 0,
  };

  // Raycasting, occlusion & projection scratch (zero per-frame allocations)
  private raycaster = new THREE.Raycaster();
  private occlRaycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2(-10, -10);
  private projVec = new THREE.Vector3();
  private readonly zeroVec = new THREE.Vector3();
  private readonly smoothPointer = { x: 0, y: 0 };
  private readonly occlOrigin = new THREE.Vector3();
  private readonly occlDir = new THREE.Vector3();
  private readonly projResult = { x: 0, y: 0, visible: false };
  private bottleHovered = false;
  private pointerDirty = false;
  private lastRaycastAt = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private viewportW = 1440;
  private viewportH = 900;
  private safeRevealRadius = 9.25;
  private revealOccludedClamped = false;

  // Continuous 3D motion telemetry for SoundEngine (zero per-frame allocations)
  private prevCamPos = new THREE.Vector3();
  private hasPrevCamPos = false;
  private camSpeedSmooth = 0;
  private prevOrbitTheta = 0.1;
  private prevOrbitPhi = 1.49;
  private prevBottleSpin = 0;
  private orbitVelSmooth = 0;
  private fpsSmooth = 60;
  private pausedExternal = false;
  private pausedHidden = false;
  private transitionTrackingUntil = 0;
  private curTransitionMaxMs = 0;
  private lastTransitionMaxFrameMs = 0;
  private transitionCount = 0;
  private readonly morphColorScratch = new THREE.Color();
  private readonly motionMetrics: EngineMotionMetrics = {
    camSpeed: 0,
    camPanX: 0,
    orbitVel: 0,
    orbitDragging: false,
    orbitAngleDelta: 0,
    isReveal: false,
  };

  private transitioning = false;
  private lastFrameMs = 0;
  private elapsed = 0;
  private rafId = 0;
  private disposed = false;

  private callbacks: EngineCallbacks;

  constructor(
    private canvas: HTMLCanvasElement,
    quality: QualityProfile,
    callbacks: EngineCallbacks = {}
  ) {
    this.quality = quality;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(quality.pixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Scale glass transmission refraction pass for major GPU fill-rate savings with crisp crystal look
    this.renderer.transmissionResolutionScale = quality.tier === 'high' ? 0.72 : 0.5;

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.fog = new THREE.FogExp2('#b3aea5', 0.02);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(31, 1, 0.1, 140);
    this.camDirector = new CinematicCameraDirector();

    // Core lighting rig
    this.hemiLight = new THREE.HemisphereLight('#dad5cb', '#8d877c', 0.56);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff1d6', 1.75);
    this.keyLight.position.set(-10.5, 11.5, 5.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 42;
    const d = 9.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#e6e0d5', 0.68);
    this.rimLight.position.set(7.8, 5.5, -6.5);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight('#cfc9be', 0.36);
    this.fillLight.position.set(2, 4, 11);
    this.scene.add(this.fillLight);

    // Dynamic sculptural lighting rig (bottle sweep spotlights + living HDRI rotation)
    this.lightingRig = new DynamicLightingRig(this.scene);

    // Cross-world morphing particle stream (Cinematic Transitions 2.0)
    this.transitionBridge = new TransitionParticleBridge(
      Math.round(240 * Math.max(0.5, quality.particleMultiplier))
    );
    this.scene.add(this.transitionBridge.points);

    // Environment HDRI bank
    this.envBank = new EnvironmentBank(this.renderer);
    this.scene.environment = this.envBank.get('memory-room');

    // Preserved & enhanced Replica bottle
    this.bottle = new BottleShowcase(this.renderer);
    this.scene.add(this.bottle.root);

    this.setupPostprocessing();

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private setupPostprocessing(): void {
    if (!this.quality.enablePostprocessing) return;

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    const rt = new THREE.WebGLRenderTarget(
      Math.floor(w * this.quality.pixelRatio),
      Math.floor(h * this.quality.pixelRatio),
      {
        type: THREE.HalfFloatType,
        samples: this.quality.tier === 'high' ? 2 : 0,
      }
    );

    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(this.quality.pixelRatio);
    this.composer.setSize(w, h);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    if (this.quality.enableBloom) {
      // Half-resolution bloom cuts bloom GPU fillrate by 75% with identical silky soft glow
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
        0.06,
        0.45,
        1.45
      );
      this.composer.addPass(this.bloomPass);
    }

    this.postPass = new ShaderPass(CinematicPostShader);
    this.composer.addPass(this.postPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);
  }

  public registerWorld(id: WorldId, factory: WorldFactory): void {
    this.factories.set(id, factory);
  }

  /**
   * Collects tall solid architectural meshes (walls, columns, piers, chimney, arches)
   * once per world so the Reveal camera line-of-sight guard guarantees zero occlusion.
   */
  private collectWorldOccluders(world: SceneWorld): void {
    world.group.updateMatrixWorld(true);
    const list: THREE.Mesh[] = [];
    const box = new THREE.Box3();
    const size = new THREE.Vector3();

    world.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat || (mat as THREE.Material).transparent) return;
      if (obj.geometry instanceof THREE.SphereGeometry && (obj.geometry.parameters?.radius ?? 0) > 30) {
        return; // Ignore sky dome
      }
      box.setFromObject(obj);
      box.getSize(size);
      // Tall vertical architectural structures (> 2.2 units tall) that could block sightline to bottle
      if (size.y > 2.2 && size.x < 40 && size.z < 40) {
        list.push(obj);
      }
    });
    this.worldOccluders.set(world.id, list);
  }

  private async ensureWorld(id: WorldId): Promise<SceneWorld | null> {
    const existing = this.worlds.get(id);
    if (existing) return existing;

    const inflight = this.worldLoads.get(id);
    if (inflight) return inflight;

    const factory = this.factories.get(id);
    if (!factory) return null;

    const loadPromise = Promise.resolve(factory()).then((world) => {
      world.init({ renderer: this.renderer, quality: this.quality });
      world.group.visible = false;
      this.scene.add(world.group);
      this.worlds.set(id, world);
      this.collectWorldOccluders(world);
      this.worldLoads.delete(id);
      return world;
    });
    this.worldLoads.set(id, loadPromise);
    return loadPromise;
  }

  public preloadWorld(id: WorldId): void {
    if (this.worlds.has(id) || this.worldLoads.has(id)) return;
    void this.ensureWorld(id);
  }

  /**
   * Forces EVERY texture on a world's meshes/materials into GPU VRAM with mipmaps upfront.
   */
  private uploadWorldTexturesToGpu(group: THREE.Object3D): void {
    const seen = new Set<THREE.Texture>();
    const uploadTex = (tex: unknown) => {
      if (tex instanceof THREE.Texture && !seen.has(tex)) {
        seen.add(tex);
        this.renderer.initTexture(tex);
      }
    };
    const scanMat = (mat: THREE.Material) => {
      const m = mat as THREE.MeshStandardMaterial & {
        uniforms?: Record<string, { value: unknown }>;
      };
      uploadTex(m.map);
      uploadTex(m.normalMap);
      uploadTex(m.roughnessMap);
      uploadTex(m.bumpMap);
      uploadTex(m.metalnessMap);
      uploadTex(m.alphaMap);
      uploadTex(m.emissiveMap);
      if (m.uniforms) {
        for (const u of Object.values(m.uniforms)) {
          uploadTex(u?.value);
        }
      }
    };
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        if (Array.isArray(obj.material)) obj.material.forEach(scanMat);
        else if (obj.material) scanMat(obj.material);
      }
    });
  }

  /**
   * TRUE FULL-PIPELINE GPU WARMUP during preloader:
   * 1. Loads world module, builds geometry & 512px PBR textures, builds PMREM HDRI.
   * 2. Uploads 100% of world textures & mipmaps to VRAM via `initTexture()`.
   * 3. Temporarily disables `frustumCulled`, activates ONLY this world with its real lighting,
   *    bottle label, and TransitionParticleBridge, and renders 2 real frames through EffectComposer
   *    (ShadowMap + Transmission Refraction + Bloom + CinematicPostShader normal & transition/blur branches!)
   *    so Chrome ANGLE compiles & caches 100% of D3D11/D3D12 PSOs before the site ever opens!
   */
  public async warmWorld(id: WorldId): Promise<void> {
    const world = await this.ensureWorld(id);
    if (!world) return;

    this.uploadWorldTexturesToGpu(world.group);

    // Hide all other worlds so shader light counts & shadows match exact live runtime state
    this.worlds.forEach((w, wid) => {
      w.group.visible = wid === id;
    });

    // Temporarily disable frustum culling on every mesh/points so off-center props also bake PSO/VBO!
    const savedCull: { obj: THREE.Object3D; prev: boolean }[] = [];
    world.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        savedCull.push({ obj, prev: obj.frustumCulled });
        obj.frustumCulled = false;
      }
    });

    this.activeWorld = world;
    this.activeWorldId = id;
    this.applyWorldImmediate(world);

    const pose = world.defaultCamera;
    this.camera.position.set(...pose.position);
    this.camera.lookAt(...pose.target);
    this.camera.fov = pose.fov;
    this.camera.updateProjectionMatrix();

    // Update world uniforms, bottle optics & transition particle bridge
    world.update(0.016, 0.5, this.smoothPointer, 0, 0);
    this.bottle.update(0.016, 0.5, 0, 0);
    this.transitionBridge.points.position.copy(world.bottleAnchor);
    this.transitionBridge.update(0.5, 0.5, 0.85);

    // Frame 1: Full live render pass (ShadowMap + Transmission + Bloom + Post + TransitionBridge)
    this.render();

    // Frame 2: Warm post-processing transition dissolve, shutter motion & Reveal bokeh shader paths
    if (this.postPass) {
      this.postPass.uniforms.uTransition.value = 0.45;
      this.postPass.uniforms.uBlurStrength.value = 0.009;
      this.postPass.uniforms.uMotionVec.value.set(0.002, 0.001);
      this.render();
      this.postPass.uniforms.uTransition.value = 0;
      this.postPass.uniforms.uBlurStrength.value = 0;
      this.postPass.uniforms.uMotionVec.value.set(0, 0);
    }

    // Flush GPU command buffer immediately so ANGLE completes PSO & texture uploads before next preloader step
    this.renderer.getContext().flush();

    // Cleanly restore frustum culling & hide transition bridge
    this.transitionBridge.update(0, 0, 0);
    for (let i = 0; i < savedCull.length; i++) {
      savedCull[i].obj.frustumCulled = savedCull[i].prev;
    }
    world.group.visible = false;
  }

  /**
   * Restores the initial Memory Room world cleanly in its pre-entrance camera pose
   * and executes one clean frame render after all worlds & studio portraits have warmed up.
   */
  public finishWarmupAndRestore(id: WorldId = 'memory-room'): void {
    const world = this.worlds.get(id);
    if (!world) return;

    this.worlds.forEach((w, wid) => {
      w.group.visible = wid === id;
    });
    this.activeWorld = world;
    this.activeWorldId = id;
    this.applyWorldImmediate(world);

    const pose = world.defaultCamera;
    this.camDirector.base.px = pose.position[0] - 0.75;
    this.camDirector.base.py = pose.position[1] + 0.55;
    this.camDirector.base.pz = pose.position[2] + 3.8;
    this.camDirector.base.tx = pose.target[0];
    this.camDirector.base.ty = pose.target[1] - 0.18;
    this.camDirector.base.tz = pose.target[2];
    this.camDirector.base.fov = pose.fov + 2.2;

    this.camera.position.set(
      this.camDirector.base.px,
      this.camDirector.base.py,
      this.camDirector.base.pz
    );
    this.camera.lookAt(
      this.camDirector.base.tx,
      this.camDirector.base.ty,
      this.camDirector.base.tz
    );
    this.camera.fov = this.camDirector.base.fov;
    this.camera.updateProjectionMatrix();

    this.hasPrevCamPos = false;
    this.render();
  }

  public mountInitialWorld(world: SceneWorld): void {
    world.init({ renderer: this.renderer, quality: this.quality });
    world.group.visible = true;
    this.scene.add(world.group);
    this.worlds.set(world.id, world);
    this.collectWorldOccluders(world);

    this.activeWorld = world;
    this.activeWorldId = world.id;

    this.applyWorldImmediate(world);

    const pose = world.defaultCamera;
    this.camDirector.base.px = pose.position[0] - 0.75;
    this.camDirector.base.py = pose.position[1] + 0.55;
    this.camDirector.base.pz = pose.position[2] + 3.8;
    this.camDirector.base.tx = pose.target[0];
    this.camDirector.base.ty = pose.target[1] - 0.18;
    this.camDirector.base.tz = pose.target[2];
    this.camDirector.base.fov = pose.fov + 2.2;

    this.renderer.compile(this.scene, this.camera);
  }

  public playEntranceReveal(): void {
    if (!this.activeWorld) return;
    this.camDirector.playWorldArrival(
      this.activeWorld.id,
      this.activeWorld.defaultCamera,
      this.quality.reducedMotion
    );
  }

  private applyWorldImmediate(world: SceneWorld): void {
    const L = world.lighting;
    this.bgColor.set(L.bgColor);
    this.fog.color.set(L.fogColor);
    this.fog.density = L.fogDensity;

    this.hemiLight.color.set(L.ambientColor);
    this.hemiLight.intensity = L.ambientIntensity;
    this.keyLight.color.set(L.keyColor);
    this.keyLight.intensity = L.keyIntensity;
    this.keyLight.position.set(...L.keyPosition);
    this.rimLight.color.set(L.rimColor);
    this.rimLight.intensity = L.rimIntensity;
    this.rimLight.position.set(...L.rimPosition);
    this.fillLight.color.set(L.fillColor);
    this.fillLight.intensity = L.fillIntensity;

    this.lightingRig.syncBaseWorldConfig(L, world.id, world.bottleAnchor);
    this.renderer.toneMappingExposure = L.exposure;
    this.scene.environment = this.envBank.get(world.id);

    if (this.bloomPass) {
      this.bloomPass.strength = L.bloomStrength;
      this.bloomPass.threshold = L.bloomThreshold;
    }
    if (this.postPass) {
      this.postPass.uniforms.uGrain.value = L.grainAmount;
      const grade = WORLD_COLOR_GRADE[world.id];
      this.postPass.uniforms.uGradeHighlight.value.set(grade.highlight);
      this.postPass.uniforms.uGradeShadow.value.set(grade.shadow);
      this.postPass.uniforms.uGradeStrength.value = grade.strength;
    }

    this.bottle.root.position.copy(world.bottleAnchor);
    this.bottle.setSpinYImmediate(world.bottleRotationY);
    if (world.id === 'memory-room') {
      this.bottle.setMemoryRoomLook();
    } else {
      this.bottle.setFragranceLook(FRAGRANCE_MAP[world.id]);
    }
  }

  public getCurrentWorldId(): WorldId {
    return this.activeWorldId;
  }

  public isTransitioning(): boolean {
    return this.transitioning;
  }

  public setLiteMode(lite: boolean): void {
    const targetDpr = lite ? Math.min(window.devicePixelRatio || 1, 1.15) : this.quality.pixelRatio;
    this.renderer.setPixelRatio(targetDpr);
    if (this.bloomPass) {
      this.bloomPass.enabled = !lite;
    }
    this.handleResize();
  }

  public isRevealActive(): boolean {
    return this.revealActive;
  }

  public pulseInteractionLight(): void {
    this.lightingRig.pulseInteraction();
  }

  /* ---------- Interactive Points of Interest (POIs) ---------- */

  public getWorldPois(worldId: WorldId = this.activeWorldId): PointOfInterest[] {
    return WORLD_POIS[worldId] ?? [];
  }

  public getActivePoi(): PointOfInterest | null {
    return this.camDirector.getActivePoi();
  }

  public focusPoi(poiId: string): void {
    if (this.revealActive || this.transitioning) return;
    const poi = this.getWorldPois().find((p) => p.id === poiId);
    if (!poi) return;
    this.camDirector.focusPoi(poi, this.quality.reducedMotion);
    this.lightingRig.pulseInteraction();
    this.callbacks.onPoiChange?.(poi);
  }

  public clearPoiFocus(): void {
    if (!this.activeWorld || !this.camDirector.getActivePoi()) return;
    this.camDirector.clearPoiFocus(this.activeWorld.defaultCamera, this.quality.reducedMotion);
    this.callbacks.onPoiChange?.(null);
  }

  public projectToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    this.projVec.set(x, y, z).project(this.camera);
    this.projResult.visible =
      this.projVec.z < 1.0 && Math.abs(this.projVec.x) < 1.1 && Math.abs(this.projVec.y) < 1.1;
    this.projResult.x = (this.projVec.x * 0.5 + 0.5) * this.viewportW;
    this.projResult.y = (-this.projVec.y * 0.5 + 0.5) * this.viewportH;
    return this.projResult;
  }

  public setPaused(paused: boolean): void {
    this.pausedExternal = paused;
    if (!paused && !this.pausedHidden) {
      this.lastFrameMs = performance.now();
    }
  }

  public getPerfStats(): EnginePerfStats {
    return {
      activeWorld: this.activeWorldId,
      paused: this.pausedExternal || this.pausedHidden,
      fps: Math.round(this.fpsSmooth),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      programs: this.renderer.info.programs?.length ?? 0,
      revealOccludedClamped: this.revealOccludedClamped,
      lastTransitionMaxFrameMs: Number(this.lastTransitionMaxFrameMs.toFixed(1)),
      transitionCount: this.transitionCount,
    };
  }

  /* ---------- CINEMATIC TRANSITIONS 2.0 ---------- */

  public async transitionToWorld(targetId: WorldId, onMidpoint?: () => void): Promise<void> {
    if (targetId === this.activeWorldId && !this.revealActive) {
      return;
    }
    const nextWorld = await this.ensureWorld(targetId);
    if (!nextWorld) return;

    if (this.revealActive) {
      this.exitRevealMode(true);
    }

    this.camDirector.killActiveSequence();
    this.callbacks.onPoiChange?.(null);

    const fromId = this.activeWorldId;
    this.callbacks.onTransitionStart?.(fromId, targetId);

    this.transitioning = true;
    this.curTransitionMaxMs = 0;
    this.transitionTrackingUntil = performance.now() + 3200;
    this.transitionCount++;
    const prevWorld = this.activeWorld;
    const nextPose = nextWorld.defaultCamera;
    const L = nextWorld.lighting;

    // Configure morphing cross-world particle stream (e.g. orange embers -> blue sea droplets!)
    const fromSig = WORLD_PARTICLE_SIGNATURE[fromId];
    const toSig = WORLD_PARTICLE_SIGNATURE[targetId];
    this.transitionBridge.configure(fromSig.color, toSig.color, fromSig.buoyancy, toSig.buoyancy);
    this.transitionAnim.progress = 0;
    this.transitionAnim.strength = 0;

    const modeMap: Record<WorldId, number> = {
      'memory-room': 0,
      fireplace: 1,
      'sailing-day': 2,
      'jazz-club': 3,
      'lazy-sunday': 4,
    };
    const tintMap: Record<WorldId, string> = {
      'memory-room': '#cbc5bc',
      fireplace: '#1c0f08',
      'sailing-day': '#0e283b',
      'jazz-club': '#120b06',
      'lazy-sunday': '#edeae3',
    };

    if (this.postPass) {
      this.postPass.uniforms.uTransitionMode.value = modeMap[targetId];
      this.postPass.uniforms.uTransitionTint.value.set(tintMap[targetId]);
    }

    const dur = this.quality.reducedMotion ? 0.55 : 2.05;
    const half = dur * 0.46;

    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => {
          this.transitioning = false;
          this.transitionAnim.strength = 0;
          resolve();
        },
      });

      // Morphing particle progress runs continuously 0 -> 1 across the transition seam
      tl.to(this.transitionAnim, { progress: 1, duration: dur, ease: 'sine.inOut' }, 0);
      tl.to(this.transitionAnim, { strength: 1, duration: half * 0.85, ease: 'power2.in' }, 0);
      tl.to(
        this.transitionAnim,
        { strength: 0, duration: dur - half * 0.85, ease: 'power2.out' },
        half * 0.85
      );

      // Phase 1: Camera flies forward toward the flacon through swirling atmospheric particles
      tl.to(
        this.camDirector.base,
        {
          pz: this.camDirector.base.pz - 3.1,
          py: this.camDirector.base.py + 0.22,
          fov: this.camDirector.base.fov - 2.2,
          duration: half,
          ease: 'power2.in',
        },
        0
      );

      if (this.postPass) {
        tl.to(
          this.postPass.uniforms.uTransition,
          { value: 1, duration: half, ease: 'power2.inOut' },
          0
        );
      }

      // Spin bottle smoothly across the transition seam
      const startSpin = this.bottle.baseSpinY;
      tl.to(
        this.bottle,
        {
          baseSpinY:
            startSpin + Math.PI * 2 + (nextWorld.bottleRotationY - (startSpin % (Math.PI * 2))),
          duration: dur * 0.86,
          ease: 'power2.inOut',
        },
        0.06
      );

      // Midpoint swap: switch architecture, HDRI, color grade, and launch arrival cinematography!
      tl.call(
        () => {
          if (prevWorld && prevWorld !== nextWorld) {
            prevWorld.group.visible = false;
          }
          nextWorld.group.visible = true;
          this.activeWorld = nextWorld;
          this.activeWorldId = targetId;

          this.scene.environment = this.envBank.get(targetId);
          this.bottle.root.position.copy(nextWorld.bottleAnchor);
          this.lightingRig.syncBaseWorldConfig(L, targetId, nextWorld.bottleAnchor);

          if (targetId === 'memory-room') {
            this.bottle.setMemoryRoomLook();
          } else {
            this.bottle.setFragranceLook(FRAGRANCE_MAP[targetId]);
          }

          this.morphLighting(L, targetId, dur * 0.58);

          // Launch bespoke director's camera arrival sequence for the incoming world!
          this.camDirector.playWorldArrival(targetId, nextPose, this.quality.reducedMotion);

          this.callbacks.onWorldChange?.(targetId);
          onMidpoint?.();
        },
        undefined,
        half
      );

      if (this.postPass) {
        tl.to(
          this.postPass.uniforms.uTransition,
          { value: 0, duration: dur - half, ease: 'power2.out' },
          half
        );
      }
    });
  }

  private morphLighting(L: SceneWorld['lighting'], worldId: WorldId, duration: number): void {
    const c = this.morphColorScratch;

    c.set(L.bgColor);
    gsap.to(this.bgColor, { r: c.r, g: c.g, b: c.b, duration });
    c.set(L.fogColor);
    gsap.to(this.fog.color, { r: c.r, g: c.g, b: c.b, duration });
    gsap.to(this.fog, { density: L.fogDensity, duration });

    c.set(L.ambientColor);
    gsap.to(this.hemiLight.color, { r: c.r, g: c.g, b: c.b, duration });
    gsap.to(this.hemiLight, { intensity: L.ambientIntensity, duration });

    c.set(L.keyColor);
    gsap.to(this.keyLight.color, { r: c.r, g: c.g, b: c.b, duration });
    gsap.to(this.keyLight, { intensity: L.keyIntensity, duration });
    gsap.to(this.keyLight.position, {
      x: L.keyPosition[0],
      y: L.keyPosition[1],
      z: L.keyPosition[2],
      duration,
    });

    c.set(L.rimColor);
    gsap.to(this.rimLight.color, { r: c.r, g: c.g, b: c.b, duration });
    gsap.to(this.rimLight, { intensity: L.rimIntensity, duration });
    gsap.to(this.rimLight.position, {
      x: L.rimPosition[0],
      y: L.rimPosition[1],
      z: L.rimPosition[2],
      duration,
    });

    c.set(L.fillColor);
    gsap.to(this.fillLight.color, { r: c.r, g: c.g, b: c.b, duration });
    gsap.to(this.fillLight, { intensity: L.fillIntensity, duration });

    gsap.to(this.renderer, { toneMappingExposure: L.exposure, duration });

    if (this.bloomPass) {
      gsap.to(this.bloomPass, {
        strength: L.bloomStrength,
        threshold: L.bloomThreshold,
        duration,
      });
    }
    if (this.postPass) {
      gsap.to(this.postPass.uniforms.uGrain, { value: L.grainAmount, duration });
      const grade = WORLD_COLOR_GRADE[worldId];
      c.set(grade.highlight);
      gsap.to(this.postPass.uniforms.uGradeHighlight.value, {
        r: c.r,
        g: c.g,
        b: c.b,
        duration,
      });
      c.set(grade.shadow);
      gsap.to(this.postPass.uniforms.uGradeShadow.value, {
        r: c.r,
        g: c.g,
        b: c.b,
        duration,
      });
      gsap.to(this.postPass.uniforms.uGradeStrength, { value: grade.strength, duration });
    }
  }

  /* ---------- STAGE 6: THE REVEAL — CHOREOGRAPHED COMMERCIAL PRESENTATION ---------- */

  public enterRevealMode(fragranceId?: FragranceId, playFilm = true): void {
    if (fragranceId && fragranceId !== this.activeWorldId) {
      this.bottle.setFragranceLook(FRAGRANCE_MAP[fragranceId]);
    }
    this.camDirector.killActiveSequence();
    this.callbacks.onPoiChange?.(null);

    this.revealActive = true;
    this.callbacks.onRevealChange?.(true);

    if (!playFilm || this.quality.reducedMotion) {
      this.setRevealPreset('silhouette');
      gsap.to(this, { revealFactor: 1, duration: 1.0, ease: 'power3.out' });
      gsap.to(this.lightingRig.state, {
        worldDim: 0.78,
        revealLightBoost: 0.85,
        duration: 1.0,
      });
      if (this.postPass) {
        gsap.to(this.postPass.uniforms.uBlurStrength, { value: 0.0088, duration: 0.9 });
      }
      this.callbacks.onRevealSequenceStage?.('interactive');
      return;
    }

    this.playRevealCommercialSequence();
  }

  /**
   * 4.8-second luxury perfume commercial presentation:
   * 1. Snap hidden Reveal rig to dramatic three-quarter hero angle framing the sculpted glass shoulder,
   *    cotton neck, brushed chrome actuator, and upper REPLICA label with generous dark top headroom
   * 2. Swoop smoothly across the shoulder & cotton twine while studio highlights glide across the crystal
   * 3. Pull back gracefully into centered hero Silhouette with tack-sharp REPLICA label & f/1.4 bokeh
   */
  public playRevealCommercialSequence(): void {
    this.revealTimeline?.kill();
    this.callbacks.onRevealSequenceStage?.('cinema');

    const startTheta = -0.34;
    const startPhi = 1.48;
    const startRadius = 7.1;
    const startY = 2.32;
    if (this.revealFactor < 0.05) {
      this.orbit.theta = startTheta;
      this.orbit.phi = startPhi;
      this.orbit.radius = startRadius;
      this.orbit.targetY = startY;
      this.safeRevealRadius = startRadius;
    }
    this.orbit.targetTheta = startTheta;
    this.orbit.targetPhi = startPhi;
    this.orbit.targetRadius = startRadius;
    this.orbit.targetYGoal = startY;
    this.lightingRig.state.revealSweepAngle = -1.35;

    // Choreograph sculptural bottle turntable angle alongside the pillar-free studio camera sweep
    const baseZero = shortestAngleTarget(this.bottle.baseSpinY, 0);
    const startSpin = baseZero - 0.48;
    this.bottle.baseSpinY = startSpin;

    const tl = gsap.timeline({
      onComplete: () => {
        this.revealTimeline = null;
        this.callbacks.onRevealSequenceStage?.('interactive');
      },
    });
    this.revealTimeline = tl;

    // 1. Blend camera into unobstructed 3/4 sweep + dim room + engage f/1.4 peripheral optical bokeh
    tl.to(this, { revealFactor: 1, duration: 1.25, ease: 'power3.inOut' }, 0);
    tl.to(
      this.lightingRig.state,
      {
        worldDim: 0.86,
        revealLightBoost: 1.0,
        duration: 1.35,
        ease: 'power2.out',
      },
      0
    );
    if (this.postPass) {
      tl.to(this.postPass.uniforms.uBlurStrength, { value: 0.0105, duration: 1.35 }, 0.15);
    }

    // Smooth studio reflection sweep gliding highlights across glass & chrome
    tl.to(
      this.lightingRig.state,
      {
        revealSweepAngle: 1.15,
        duration: 4.6,
        ease: 'sine.inOut',
      },
      0
    );

    // 2. Sculptural orbital crane + turntable glide across curved shoulder, cotton cord & chrome pump
    tl.to(
      this.orbit,
      {
        targetTheta: 0.28,
        targetPhi: 1.39,
        targetRadius: 6.65,
        targetYGoal: 2.5,
        duration: 2.15,
        ease: 'sine.inOut',
      },
      0.85
    );
    tl.to(this.bottle, { baseSpinY: baseZero + 0.36, duration: 2.2, ease: 'sine.inOut' }, 0.75);
    tl.to(this.camDirector.base, { fov: 26.8, duration: 2.0, ease: 'sine.inOut' }, 0.85);

    // 3. Pull back gracefully into centered hero Silhouette with tack-sharp REPLICA label & reveal HUD
    const hero = REVEAL_PRESETS.silhouette;
    tl.call(() => this.callbacks.onRevealSequenceStage?.('interactive'), undefined, 3.35);
    tl.to(
      this.orbit,
      {
        targetTheta: hero.theta,
        targetPhi: hero.phi,
        targetRadius: hero.radius,
        targetYGoal: hero.targetY,
        duration: 1.75,
        ease: 'power3.out',
      },
      2.95
    );
    tl.to(this.bottle, { baseSpinY: baseZero + hero.spinY, duration: 1.75, ease: 'power3.out' }, 2.95);
    tl.to(this.camDirector.base, { fov: hero.fov, duration: 1.75, ease: 'power3.out' }, 2.95);
    tl.to(
      this.lightingRig.state,
      { revealLightBoost: 0.75, worldDim: 0.76, duration: 1.4, ease: 'power2.out' },
      3.15
    );
    if (this.postPass) {
      tl.to(this.postPass.uniforms.uBlurStrength, { value: 0.0088, duration: 1.4 }, 3.15);
    }
  }

  private interruptRevealSequenceIfRunning(): void {
    if (this.revealTimeline) {
      this.revealTimeline.kill();
      this.revealTimeline = null;
      this.callbacks.onRevealSequenceStage?.('interactive');
    }
  }

  public exitRevealMode(immediate = false): void {
    this.revealTimeline?.kill();
    this.revealTimeline = null;

    const wasActive = this.revealActive;
    this.revealActive = false;
    this.orbit.dragging = false;
    if (wasActive) {
      this.callbacks.onRevealChange?.(false);
    }

    const dur = immediate ? 0.01 : 1.15;
    gsap.to(this, { revealFactor: 0, duration: dur, ease: 'power3.inOut' });
    gsap.to(this.lightingRig.state, {
      worldDim: 0,
      revealLightBoost: 0,
      duration: dur,
      ease: 'power2.inOut',
    });
    if (this.postPass) {
      gsap.to(this.postPass.uniforms.uBlurStrength, { value: 0, duration: dur });
    }
    if (this.activeWorld && !immediate) {
      const p = this.activeWorld.defaultCamera;
      gsap.to(this.camDirector.base, {
        px: p.position[0],
        py: p.position[1],
        pz: p.position[2],
        tx: p.target[0],
        ty: p.target[1],
        tz: p.target[2],
        fov: p.fov,
        duration: dur,
        ease: 'power3.inOut',
      });
    }
  }

  public setRevealPreset(preset: RevealPresetId): void {
    this.interruptRevealSequenceIfRunning();
    const p = REVEAL_PRESETS[preset];
    gsap.to(this.orbit, {
      targetTheta: p.theta,
      targetPhi: p.phi,
      targetRadius: p.radius,
      targetYGoal: p.targetY,
      duration: 1.05,
      ease: 'power3.out',
    });
    gsap.to(this.bottle, {
      baseSpinY: shortestAngleTarget(this.bottle.baseSpinY, p.spinY),
      duration: 1.05,
      ease: 'power3.out',
    });
    gsap.to(this.camDirector.base, { fov: p.fov, duration: 1.0, ease: 'power3.out' });
    this.lightingRig.pulseInteraction();
  }

  /* ---------- Render editorial studio snapshot by reusing hero bottle (zero shared-material disposal!) ---------- */

  public captureBottlePortrait(fragranceId: FragranceId): string {
    const f = FRAGRANCE_MAP[fragranceId];
    const snapScene = new THREE.Scene();
    snapScene.background = new THREE.Color(f.palette.backdropGradient[0]);
    snapScene.environment = this.envBank.get(fragranceId);

    // Match constant 3-PointLight + 3-DirLight + 1-HemiLight signature so hero bottle shaders NEVER recompile!
    const k = new THREE.DirectionalLight(f.palette.keyLight, 2.2);
    k.position.set(-5, 7, 6);
    const r = new THREE.DirectionalLight(f.palette.rimLight, 1.1);
    r.position.set(6, 4, -4);
    const fl = new THREE.DirectionalLight('#ffffff', 0.25);
    fl.position.set(2, 4, 10);
    const a = new THREE.HemisphereLight(f.palette.ambient, '#101010', 0.9);
    snapScene.add(k, r, fl, a);

    // Match 2 SpotLights + 3 PointLights (zero intensity) so BottleShowcase uses its exact cached GPU programs!
    for (let i = 0; i < 2; i++) {
      const sp = new THREE.SpotLight('#ffffff', 0);
      snapScene.add(sp);
    }
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight('#000000', 0, 0.01);
      snapScene.add(pl);
    }

    const bgPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: new THREE.Color(f.palette.backdropGradient[0]) },
          uBottom: { value: new THREE.Color(f.palette.backdropGradient[1]) },
          uAccent: { value: new THREE.Color(f.palette.accent) },
        },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform vec3 uTop, uBottom, uAccent;
          varying vec2 vUv;
          void main() {
            vec3 c = mix(uBottom, uTop, smoothstep(0.1, 0.9, vUv.y));
            float d = length((vUv - vec2(0.5, 0.48)) * vec2(1.2, 1.0));
            c += uAccent * exp(-d * d * 5.2) * 0.22;
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }
        `,
      })
    );
    bgPlane.position.set(0, 2, -5);
    snapScene.add(bgPlane);

    // Temporarily move our already-warmed hero bottle into snapScene (zero recreate, zero shared material dispose!)
    const prevPos = this.bottle.root.position.clone();
    const prevBaseSpin = this.bottle.baseSpinY;
    const prevSpinRot = this.bottle.raw.spin.rotation.y;

    this.bottle.root.position.set(0, 0, 0);
    this.bottle.setFragranceLook(f);
    this.bottle.update(1, 0, 0, 0);
    this.bottle.setSpinYImmediate(-0.12);
    snapScene.add(this.bottle.root);

    const cam = new THREE.PerspectiveCamera(26, 3 / 4, 0.1, 40);
    cam.position.set(0.25, 2.15, 10.6);
    cam.lookAt(0, 1.95, 0);

    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);
    const prevDpr = this.renderer.getPixelRatio();

    const outW = 420;
    const outH = 560;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(outW, outH, false);
    this.renderer.render(snapScene, cam);
    const dataUrl = this.renderer.domElement.toDataURL('image/webp', 0.86);

    // Restore hero bottle & renderer state cleanly
    this.scene.add(this.bottle.root);
    this.bottle.root.position.copy(prevPos);
    this.bottle.baseSpinY = prevBaseSpin;
    this.bottle.raw.spin.rotation.y = prevSpinRot;
    if (this.activeWorldId === 'memory-room') {
      this.bottle.setMemoryRoomLook();
    } else {
      this.bottle.setFragranceLook(FRAGRANCE_MAP[this.activeWorldId]);
    }
    this.bottle.update(1, 0, 0, 0);

    this.renderer.setPixelRatio(prevDpr);
    this.renderer.setSize(prevSize.x, prevSize.y, false);

    bgPlane.geometry.dispose();
    (bgPlane.material as THREE.Material).dispose();
    return dataUrl;
  }

  /* ---------- Frame Loop ---------- */

  public start(): void {
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      if (this.pausedHidden || this.pausedExternal) {
        this.lastFrameMs = now;
        return;
      }
      const rawMs = Math.max(now - this.lastFrameMs, 1);
      const rawDt = rawMs / 1000;
      const dt = Math.min(rawDt, 0.05);
      this.lastFrameMs = now;
      if (this.transitioning || now < this.transitionTrackingUntil) {
        if (rawMs > this.curTransitionMaxMs) {
          this.curTransitionMaxMs = rawMs;
          this.lastTransitionMaxFrameMs = rawMs;
        }
      }
      this.fpsSmooth = this.fpsSmooth * 0.9 + Math.min(144, 1 / rawDt) * 0.1;
      this.elapsed += dt;
      this.update(dt, this.elapsed, now);
      this.render();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number, t: number, perfNow: number): void {
    // Smooth damped pointer inertia
    const damp = Math.min(1, dt * 3.2);
    this.pointer.sx += (this.pointer.x - this.pointer.sx) * damp;
    this.pointer.sy += (this.pointer.y - this.pointer.sy) * damp;
    this.smoothPointer.x = this.pointer.sx;
    this.smoothPointer.y = this.pointer.sy;

    const anchor = this.activeWorld ? this.activeWorld.bottleAnchor : this.zeroVec;

    // 1. Compute Cinematic Camera Director pose (breathing dolly, multi-plane parallax, arrival sequences)
    const dirPose = this.camDirector.computePose(
      dt,
      t,
      this.pointer.sx,
      this.pointer.sy,
      this.responsiveZoom,
      this.isPortraitMobile,
      this.quality.reducedMotion
    );

    // 2. Update active world environment & Particle System 2.0
    if (this.activeWorld) {
      this.activeWorld.update(
        dt,
        t,
        this.smoothPointer,
        this.revealFactor,
        this.camDirector.velocityX * 0.1
      );
    }

    // 3. Update Dynamic Lighting Rig (gliding glass reflections, narrative light breath, Reveal dimming)
    this.lightingRig.update(
      t,
      this.activeWorldId,
      this.pointer.sx,
      this.pointer.sy,
      anchor,
      this.scene,
      this.hemiLight,
      this.keyLight,
      this.rimLight,
      this.fillLight,
      this.transitioning
    );

    // 4. Update Cross-World Morphing Particle Bridge during transitions
    this.transitionBridge.points.position.copy(anchor);
    this.transitionBridge.update(t, this.transitionAnim.progress, this.transitionAnim.strength);

    // 5. Update bottle optical interpolation & subtle organic sway
    const swayWeight = this.revealActive ? 0 : 1 - this.revealFactor;
    this.bottle.update(dt, t, swayWeight, this.pointer.sx);

    // 6. Blend World Director Camera vs Pillar-Free Reveal Orbit Camera (with 3D Line-of-Sight Guard)
    this.revealOccludedClamped = false;
    if (this.revealFactor > 0.001) {
      const oDamp = Math.min(1, dt * 6.5);
      this.orbit.theta += (this.orbit.targetTheta - this.orbit.theta) * oDamp;
      this.orbit.phi += (this.orbit.targetPhi - this.orbit.phi) * oDamp;
      this.orbit.radius += (this.orbit.targetRadius - this.orbit.radius) * oDamp;
      this.orbit.targetY += (this.orbit.targetYGoal - this.orbit.targetY) * oDamp;

      // Subtle idle float even inside Reveal when not dragging
      const revFloatTheta = this.orbit.dragging ? 0 : Math.sin(t * 0.35) * 0.02 + this.pointer.sx * 0.028;
      const revFloatPhi = this.orbit.dragging ? 0 : Math.cos(t * 0.28) * 0.01 - this.pointer.sy * 0.016;

      const finalTheta = THREE.MathUtils.clamp(
        this.orbit.theta + revFloatTheta,
        -REVEAL_MAX_THETA - 0.06,
        REVEAL_MAX_THETA + 0.06
      );
      const finalPhi = this.orbit.phi + revFloatPhi;
      const sinPhi = Math.sin(finalPhi);
      const desiredR = this.orbit.radius * this.responsiveZoom;

      // Real-time 3D architectural occlusion guard: never allow Reveal camera behind any pillar or wall!
      let clampedTargetR = desiredR;
      const occluders = this.worldOccluders.get(this.activeWorldId);
      if (occluders && occluders.length > 0) {
        this.occlOrigin.set(anchor.x, anchor.y + this.orbit.targetY, anchor.z);
        this.occlDir.set(
          sinPhi * Math.sin(finalTheta),
          Math.cos(finalPhi),
          sinPhi * Math.cos(finalTheta)
        ).normalize();
        this.occlRaycaster.set(this.occlOrigin, this.occlDir);
        this.occlRaycaster.near = 0.6;
        this.occlRaycaster.far = desiredR + 0.55;
        const hits = this.occlRaycaster.intersectObjects(occluders, false);
        for (let i = 0; i < hits.length; i++) {
          if (hits[i].object.visible) {
            clampedTargetR = Math.max(2.9, hits[i].distance - 0.65);
            this.revealOccludedClamped = true;
            break;
          }
        }
      }

      this.safeRevealRadius = THREE.MathUtils.lerp(
        this.safeRevealRadius,
        clampedTargetR,
        Math.min(1, dt * (clampedTargetR < this.safeRevealRadius ? 14 : 6))
      );

      const rUse = Math.min(desiredR, this.safeRevealRadius);
      const ox = anchor.x + rUse * sinPhi * Math.sin(finalTheta);
      const oy = anchor.y + this.orbit.targetY + rUse * Math.cos(finalPhi);
      const oz = anchor.z + rUse * sinPhi * Math.cos(finalTheta);

      const k = this.revealFactor;
      this.camera.position.set(
        THREE.MathUtils.lerp(dirPose.position.x, ox, k),
        THREE.MathUtils.lerp(dirPose.position.y, oy, k),
        THREE.MathUtils.lerp(dirPose.position.z, oz, k)
      );
      this.camera.lookAt(
        THREE.MathUtils.lerp(dirPose.target.x, anchor.x, k),
        THREE.MathUtils.lerp(dirPose.target.y, anchor.y + this.orbit.targetY, k),
        THREE.MathUtils.lerp(dirPose.target.z, anchor.z, k)
      );
    } else {
      this.camera.position.copy(dirPose.position);
      this.camera.lookAt(dirPose.target);
    }

    if (Math.abs(this.camera.fov - dirPose.fov) > 0.008) {
      this.camera.fov = dirPose.fov;
      this.camera.updateProjectionMatrix();
    }

    // Unified single-RAF callback for Spatial POIs (zero redundant second RAF loop!)
    this.callbacks.onAfterCameraUpdate?.();

    if (this.postPass) {
      this.postPass.uniforms.uTime.value = t;
      // Subtle shutter motion softness vector proportional to camera pan speed
      const mvx = THREE.MathUtils.clamp(this.camDirector.velocityX * 0.00055, -0.004, 0.004);
      const mvy = THREE.MathUtils.clamp(this.camDirector.velocityY * 0.00045, -0.003, 0.003);
      this.postPass.uniforms.uMotionVec.value.set(
        this.quality.reducedMotion ? 0 : mvx,
        this.quality.reducedMotion ? 0 : mvy
      );
    }

    // Continuous 3D motion telemetry for motion-linked SoundEngine bus (zero allocations)
    const invDt = 1 / Math.max(dt, 0.001);
    if (!this.hasPrevCamPos) {
      this.prevCamPos.copy(this.camera.position);
      this.hasPrevCamPos = true;
    }
    const camStepDist = this.camera.position.distanceTo(this.prevCamPos);
    const camDeltaX = this.camera.position.x - this.prevCamPos.x;
    this.prevCamPos.copy(this.camera.position);
    // Ignore huge single-frame teleport jumps on midpoint world swaps
    const rawCamSpeed = camStepDist > 4.0 ? 0 : Math.min(2.2, (camStepDist * invDt) * 0.18);
    this.camSpeedSmooth = THREE.MathUtils.lerp(this.camSpeedSmooth, rawCamSpeed, Math.min(1, dt * 8));

    const dTheta = this.orbit.theta - this.prevOrbitTheta;
    const dPhi = this.orbit.phi - this.prevOrbitPhi;
    const curSpin = this.bottle.raw.spin.rotation.y;
    const dSpin = curSpin - this.prevBottleSpin;
    this.prevOrbitTheta = this.orbit.theta;
    this.prevOrbitPhi = this.orbit.phi;
    this.prevBottleSpin = curSpin;

    const totalTurnDelta = (Math.abs(dSpin) < 1.2 ? dSpin : 0) - (Math.abs(dTheta) < 1.2 ? dTheta : 0);
    const rawOrbitVel =
      this.revealFactor > 0.05
        ? Math.min(3.5, Math.hypot(totalTurnDelta, dPhi) * invDt)
        : 0;
    this.orbitVelSmooth = THREE.MathUtils.lerp(
      this.orbitVelSmooth,
      rawOrbitVel,
      Math.min(1, dt * 10)
    );

    if (this.callbacks.onMotionFrame) {
      this.motionMetrics.camSpeed = this.camSpeedSmooth;
      this.motionMetrics.camPanX = THREE.MathUtils.clamp(camDeltaX * invDt * 0.25, -1, 1);
      this.motionMetrics.orbitVel = this.orbitVelSmooth;
      this.motionMetrics.orbitDragging = this.revealActive && this.orbit.dragging;
      this.motionMetrics.orbitAngleDelta = totalTurnDelta;
      this.motionMetrics.isReveal = this.revealActive || this.revealFactor > 0.2;
      this.callbacks.onMotionFrame(this.motionMetrics);
    }

    // Throttled bottle hover raycast (only when pointer moved or periodic 90ms refresh; skipped in Reveal/drag!)
    if (!this.transitioning && !this.orbit.dragging && !this.revealActive) {
      if (this.pointerDirty || perfNow - this.lastRaycastAt > 90) {
        this.pointerDirty = false;
        this.lastRaycastAt = perfNow;
        this.raycaster.setFromCamera(this.ndc, this.camera);
        const hits = this.raycaster.intersectObject(this.bottle.hitTarget, false);
        const isHit = hits.length > 0;
        if (isHit !== this.bottleHovered) {
          this.bottleHovered = isHit;
          this.callbacks.onBottleHover?.(isHit);
        }
      }
    } else if (this.bottleHovered) {
      this.bottleHovered = false;
      this.callbacks.onBottleHover?.(false);
    }
  }

  private render(): void {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /* ---------- Input Handlers ---------- */

  private handleVisibilityChange = (): void => {
    this.pausedHidden = document.visibilityState === 'hidden';
    if (!this.pausedHidden) {
      this.lastFrameMs = performance.now();
    }
  };

  private handleResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.viewportW = w;
    this.viewportH = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    }

    const aspect = w / h;
    this.isPortraitMobile = aspect < 0.78;
    this.responsiveZoom = aspect < 1.15 ? Math.min(1.48, (1.15 / aspect) * 0.92) : 1;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.pointer.x = (e.clientX / this.viewportW) * 2 - 1;
    this.pointer.y = -(e.clientY / this.viewportH) * 2 + 1;
    this.ndc.set(this.pointer.x, this.pointer.y);
    this.pointerDirty = true;

    if (this.revealActive && this.orbit.dragging) {
      this.interruptRevealSequenceIfRunning();
      const dx = e.clientX - this.orbit.lastX;
      const dy = e.clientY - this.orbit.lastY;
      this.orbit.lastX = e.clientX;
      this.orbit.lastY = e.clientY;

      // Full 360° bottle turntable inspection + clamped pillar-free studio camera parallax arc!
      this.bottle.baseSpinY += dx * 0.0082;
      this.orbit.targetTheta = THREE.MathUtils.clamp(
        this.orbit.targetTheta - dx * 0.0014,
        -REVEAL_MAX_THETA,
        REVEAL_MAX_THETA
      );
      this.orbit.targetPhi = THREE.MathUtils.clamp(
        this.orbit.targetPhi - dy * 0.0044,
        0.78,
        1.66
      );
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (this.revealActive) {
      this.orbit.dragging = true;
      this.orbit.lastX = e.clientX;
      this.orbit.lastY = e.clientY;
      this.callbacks.onRevealDrag?.(true);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    const wasDragging = this.orbit.dragging;
    this.orbit.dragging = false;
    if (wasDragging) {
      this.callbacks.onRevealDrag?.(false);
    }

    if (!this.revealActive && !this.transitioning && dist < 8) {
      if (this.bottleHovered) {
        this.callbacks.onBottleClick?.();
      } else if (this.camDirector.getActivePoi()) {
        // Clicking open space gently returns from a focused POI back to the room overview
        this.clearPoiFocus();
      }
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (!this.revealActive) return;
    e.preventDefault();
    this.interruptRevealSequenceIfRunning();
    const prev = this.orbit.targetRadius;
    const next = THREE.MathUtils.clamp(prev + e.deltaY * 0.0042, 3.1, 11.0);
    this.orbit.targetRadius = next;
    if (Math.abs(next - prev) > 0.002) {
      this.callbacks.onRevealZoom?.(e.deltaY < 0 ? 'in' : 'out');
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.camDirector.killActiveSequence();
    this.revealTimeline?.kill();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.worlds.forEach((w) => w.dispose());
    this.worlds.clear();
    this.transitionBridge.dispose();
    this.bottle.dispose();
    this.envBank.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
