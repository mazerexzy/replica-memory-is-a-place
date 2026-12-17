import * as THREE from 'three';
import gsap from 'gsap';
import type { WorldId, WorldLightConfig } from '../types';

/**
 * DYNAMIC LIGHTING SYSTEM.
 * Makes light an active storytelling & sculptural instrument:
 * 1. Gently rotates `scene.environmentRotation` in sync with camera & cursor so
 *    real specular reflections glide fluidly across the curved optical glass & brushed chrome!
 * 2. Drives a dedicated sculptural Bottle Accent Rim/Key SpotLight that caresses the glass
 *    silhouette without ever blowing out the woven cotton label.
 * 3. Orchestrates dramatic theatrical chiaroscuro dimming (`worldDim`) + sweeping
 *    key/rim light choreography during THE REVEAL presentation sequence.
 */
export class DynamicLightingRig {
  public readonly bottleAccentSpot: THREE.SpotLight;
  public readonly bottleRimSpot: THREE.SpotLight;
  private readonly spotTarget = new THREE.Object3D();

  // Theatrical state animated by GSAP during THE REVEAL
  public state = {
    worldDim: 0, // 0 = normal world balance, 1 = dramatic dimmed background around bottle
    revealSweepAngle: -0.8,
    revealLightBoost: 0,
    interactionPulse: 0, // subtle warm light response when user interacts/adds to bag
  };

  private baseKeyIntensity = 1.75;
  private baseAmbientIntensity = 0.56;
  private baseFillIntensity = 0.36;
  private baseRimIntensity = 0.68;
  private baseKeyPos = new THREE.Vector3(-10.5, 11.5, 5.8);

  constructor(scene: THREE.Scene) {
    scene.add(this.spotTarget);
    this.spotTarget.position.set(0, 3.1, 0);

    // Sculptural soft key-graze spotlight dedicated to making glass bevels & liquid glow
    this.bottleAccentSpot = new THREE.SpotLight('#fff3de', 0.0, 22, Math.PI * 0.2, 0.85, 1.4);
    this.bottleAccentSpot.position.set(-4.2, 6.2, 5.4);
    this.bottleAccentSpot.target = this.spotTarget;
    scene.add(this.bottleAccentSpot);

    // Sculptural opposing rim spotlight tracing the curved glass shoulder & cotton twine
    this.bottleRimSpot = new THREE.SpotLight('#ffe5c4', 0.0, 22, Math.PI * 0.22, 0.82, 1.4);
    this.bottleRimSpot.position.set(4.8, 5.4, -4.2);
    this.bottleRimSpot.target = this.spotTarget;
    scene.add(this.bottleRimSpot);
  }

  public syncBaseWorldConfig(L: WorldLightConfig, worldId: WorldId, anchor: THREE.Vector3): void {
    this.baseKeyIntensity = L.keyIntensity;
    this.baseAmbientIntensity = L.ambientIntensity;
    this.baseFillIntensity = L.fillIntensity;
    this.baseRimIntensity = L.rimIntensity;
    this.baseKeyPos.set(...L.keyPosition);
    this.spotTarget.position.set(anchor.x, anchor.y + 1.95, anchor.z);

    // Warm studio rim colors (prevents any cool-blue sheen on oak/slate tables during sweeps)
    const accentColors: Record<WorldId, [string, string]> = {
      'memory-room': ['#fff4df', '#ebe5da'],
      fireplace: ['#ffbe7d', '#f5dfc6'],
      'sailing-day': ['#fff9eb', '#d8eef7'],
      'jazz-club': ['#f7c27c', '#e0b379'],
      'lazy-sunday': ['#fff7e6', '#f0e9dc'],
    };
    const [acc, rim] = accentColors[worldId];
    this.bottleAccentSpot.color.set(acc);
    this.bottleRimSpot.color.set(rim);
  }

  public pulseInteraction(): void {
    gsap.killTweensOf(this.state, 'interactionPulse');
    this.state.interactionPulse = 0;
    gsap.to(this.state, {
      interactionPulse: 1,
      duration: 0.32,
      ease: 'power2.out',
      yoyo: true,
      repeat: 1,
    });
  }

  public update(
    elapsed: number,
    worldId: WorldId,
    pointerSX: number,
    pointerSY: number,
    anchor: THREE.Vector3,
    scene: THREE.Scene,
    hemiLight: THREE.HemisphereLight,
    keyLight: THREE.DirectionalLight,
    rimLight: THREE.DirectionalLight,
    fillLight: THREE.DirectionalLight,
    isTransitioning: boolean
  ): void {
    // 1. Living HDRI Environment Rotation: bounded smooth arc so softboxes glide across glass without rotating cool window cards onto dark wood!
    const idleEnvDrift = Math.sin(elapsed * 0.34) * 0.14;
    const cursorEnvCaress = pointerSX * 0.22;
    const revealEnvSweep = this.state.revealLightBoost * Math.sin(this.state.revealSweepAngle) * 0.36;
    scene.environmentRotation.set(
      pointerSY * 0.04,
      idleEnvDrift + cursorEnvCaress + revealEnvSweep,
      0
    );

    if (isTransitioning) return;

    // 2. World-specific natural narrative light breathing (clouds, hearth swell, sea shimmer)
    let lightBreath = 1.0;
    if (worldId === 'memory-room' || worldId === 'lazy-sunday') {
      // Gentle afternoon cloud-drift sunlight modulation
      lightBreath = 0.94 + 0.08 * Math.sin(elapsed * 0.28) + 0.03 * Math.cos(elapsed * 0.63);
    } else if (worldId === 'sailing-day') {
      // Sunlit Mediterranean water-reflection shimmer
      lightBreath = 0.96 + 0.06 * Math.sin(elapsed * 0.95) + 0.03 * Math.sin(elapsed * 2.1);
    } else if (worldId === 'jazz-club') {
      // Slow moody lounge spotlight swell
      lightBreath = 0.95 + 0.06 * Math.sin(elapsed * 0.42);
    } else if (worldId === 'fireplace') {
      // Warm hearth convective glow breath
      lightBreath = 0.94 + 0.08 * Math.sin(elapsed * 3.4) + 0.04 * Math.cos(elapsed * 7.1);
    }

    // 3. Theatrical dimming during THE REVEAL: room recedes softly while bottle stays luminous
    const dim = this.state.worldDim;
    const roomScale = 1 - dim * 0.52;
    const pulseBoost = 1 + this.state.interactionPulse * 0.14;

    hemiLight.intensity = this.baseAmbientIntensity * roomScale * lightBreath;
    fillLight.intensity = this.baseFillIntensity * (1 - dim * 0.42);
    keyLight.intensity = this.baseKeyIntensity * (1 - dim * 0.22) * lightBreath * pulseBoost;
    rimLight.intensity = this.baseRimIntensity * (1 + dim * 0.35) * pulseBoost;

    // Subtle keyLight position drift so cast shadows across plinths & floors breathe imperceptibly
    keyLight.position.set(
      this.baseKeyPos.x + Math.sin(elapsed * 0.22) * 0.45 + pointerSX * 0.55,
      this.baseKeyPos.y + Math.cos(elapsed * 0.18) * 0.25,
      this.baseKeyPos.z
    );

    // 4. Sculptural moving Bottle Accent & Rim Spotlights
    const sweepAngle =
      this.state.revealLightBoost > 0.01
        ? this.state.revealSweepAngle
        : Math.sin(elapsed * 0.38) * 0.48 + pointerSX * 0.65;

    const r = 6.2;
    this.bottleAccentSpot.position.set(
      anchor.x + Math.sin(sweepAngle - 0.85) * r,
      anchor.y + 4.4 + pointerSY * 0.6,
      anchor.z + Math.cos(sweepAngle - 0.85) * r
    );
    this.bottleRimSpot.position.set(
      anchor.x - Math.sin(sweepAngle - 0.4) * (r * 0.95),
      anchor.y + 3.8,
      anchor.z - Math.cos(sweepAngle - 0.4) * (r * 0.95)
    );

    // Controlled gentle graze intensity (never creates pinpoint bloom orbs or colored table hotspots)
    const isLightTheme = worldId === 'memory-room' || worldId === 'sailing-day' || worldId === 'lazy-sunday';
    const baseIdleSpot = isLightTheme ? 0.9 : 1.5;
    const revealSpotBoost = isLightTheme ? 2.1 : 3.2;

    this.bottleAccentSpot.intensity =
      (baseIdleSpot + this.state.revealLightBoost * revealSpotBoost) * pulseBoost;
    this.bottleRimSpot.intensity =
      (baseIdleSpot * 0.55 + this.state.revealLightBoost * revealSpotBoost * 0.45) * pulseBoost;
  }
}
