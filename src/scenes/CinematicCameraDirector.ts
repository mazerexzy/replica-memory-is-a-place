import * as THREE from 'three';
import gsap from 'gsap';
import type { WorldCameraPose, WorldId } from '../types';

export interface CameraRigState {
  px: number;
  py: number;
  pz: number;
  tx: number;
  ty: number;
  tz: number;
  fov: number;
}

export interface PointOfInterest {
  id: string;
  worldId: WorldId;
  label: string;
  caption: string;
  anchor3D: [number, number, number];
  cameraPose: WorldCameraPose;
}

/**
 * Discoverable Interactive Points of Interest across the 5 spaces.
 * Subtle architectural story details users can inspect at their leisure.
 */
export const WORLD_POIS: Record<WorldId, PointOfInterest[]> = {
  'memory-room': [
    {
      id: 'mr-plinth',
      worldId: 'memory-room',
      label: 'ARCHIVE MONOLITH',
      caption: 'Fluted Roman travertine plinth with recessed patina-bronze specimen inlay.',
      anchor3D: [-0.95, 1.48, 1.15],
      cameraPose: { position: [-2.45, 2.75, 5.55], target: [-0.88, 1.42, 0.65], fov: 28 },
    },
    {
      id: 'mr-light',
      worldId: 'memory-room',
      label: 'PARISIAN CLERESTORY',
      caption: 'Raking morning daylight cast across fair-faced concrete and honed gallery stone.',
      anchor3D: [4.8, 0.72, -9.2],
      cameraPose: { position: [1.25, 2.85, 9.4], target: [3.4, 1.45, -6.2], fov: 30 },
    },
  ],
  fireplace: [
    {
      id: 'fp-hearth',
      worldId: 'fireplace',
      label: 'CHAMONIX HEARTH',
      caption: 'Crackling split birch logs, forged iron andirons, and glowing cedar embers.',
      anchor3D: [-4.4, 1.45, -6.8],
      cameraPose: { position: [-2.35, 2.55, 5.8], target: [-4.35, 1.42, -7.6], fov: 29 },
    },
    {
      id: 'fp-chestnuts',
      worldId: 'fireplace',
      label: 'ROASTED CHESTNUTS',
      caption: 'Toasted alpine chestnuts and antique brass matchbox beside the warm flacon.',
      anchor3D: [-0.92, 1.55, 0.95],
      cameraPose: { position: [-2.55, 2.68, 4.95], target: [-0.92, 1.46, 0.78], fov: 27 },
    },
    {
      id: 'fp-window',
      worldId: 'fireplace',
      label: 'ALPINE BLIZZARD',
      caption: 'Winter snowfall swirling past frosted chalet mullions toward Mont Blanc.',
      anchor3D: [5.95, 4.35, -8.1],
      cameraPose: { position: [1.85, 3.85, 6.8], target: [5.85, 4.6, -8.8], fov: 30 },
    },
  ],
  'sailing-day': [
    {
      id: 'sd-arch',
      worldId: 'sailing-day',
      label: 'CYCLADIC HORIZON',
      caption: 'A white sloop drifting past hand-plastered Paros limestone and open Aegean water.',
      anchor3D: [6.8, 3.2, -15.2],
      cameraPose: { position: [1.55, 3.05, 8.8], target: [6.85, 2.55, -16.5], fov: 29 },
    },
    {
      id: 'sd-pebbles',
      worldId: 'sailing-day',
      label: 'SEA-WORN TRAVERTINE',
      caption: 'Sun-bleached Aegean pebbles and shimmering water caustics across carved limestone.',
      anchor3D: [-0.92, 1.38, 0.96],
      cameraPose: { position: [-2.45, 2.52, 4.95], target: [-0.9, 1.32, 0.78], fov: 27 },
    },
  ],
  'jazz-club': [
    {
      id: 'jc-tumbler',
      worldId: 'jazz-club',
      label: 'AGED RUM & CRYSTAL',
      caption: 'Dark spiced rum over beveled ice in a cut-crystal tumbler on turned champagne brass.',
      anchor3D: [3.25, 1.92, -0.42],
      cameraPose: { position: [2.15, 2.58, 5.15], target: [3.05, 1.78, -0.4], fov: 27 },
    },
    {
      id: 'jc-mic',
      worldId: 'jazz-club',
      label: 'LATE-NIGHT STAGE',
      caption: 'Ribbed Art-Deco brass vocal microphone bathed in velvet smoke and amber pendants.',
      anchor3D: [-2.55, 3.78, -6.5],
      cameraPose: { position: [-1.65, 3.35, 6.6], target: [-2.55, 3.35, -6.4], fov: 29 },
    },
  ],
  'lazy-sunday': [
    {
      id: 'ls-espresso',
      worldId: 'lazy-sunday',
      label: 'MORNING ESPRESSO',
      caption: 'Hand-thrown bisque stoneware cup and linen-bound journal on fluted travertine.',
      anchor3D: [0.95, 1.65, 0.85],
      cameraPose: { position: [2.35, 2.62, 4.95], target: [0.88, 1.52, 0.72], fov: 27 },
    },
    {
      id: 'ls-linen',
      worldId: 'lazy-sunday',
      label: 'FLORENTINE LINEN',
      caption: 'Billowing sheer curtains filtering golden morning sun across tousled flax bedding.',
      anchor3D: [4.2, 2.15, -4.5],
      cameraPose: { position: [1.25, 3.15, 8.2], target: [4.35, 2.45, -5.6], fov: 30 },
    },
  ],
};

/**
 * CINEMATIC CAMERA SYSTEM (Virtual Director of Photography).
 * Handles:
 * 1. Continuous ultra-smooth idle breathing dolly-in/out & micro-orbital drift
 * 2. Multi-plane optical foreground/midground/background parallax
 * 3. Bespoke choreographed arrival camera sequences per world (especially By the Fireplace!)
 * 4. Smooth focus glides to interactive Points of Interest
 * 5. Camera velocity tracking for subtle post-processing motion response & particle parallax
 */
export class CinematicCameraDirector {
  public readonly base: CameraRigState = {
    px: -1.15,
    py: 3.9,
    pz: 15.8,
    tx: -1.35,
    ty: 3.15,
    tz: 0,
    fov: 31,
  };

  private activeTimeline: gsap.core.Timeline | null = null;
  private activePoi: PointOfInterest | null = null;
  private prevCamX = -1.15;
  private prevCamY = 3.9;
  public velocityX = 0;
  public velocityY = 0;
  public speedMagnitude = 0;

  // Scratch vectors (zero GC allocations in update loop)
  private readonly outPos = new THREE.Vector3();
  private readonly outTarget = new THREE.Vector3();

  public killActiveSequence(): void {
    if (this.activeTimeline) {
      this.activeTimeline.kill();
      this.activeTimeline = null;
    }
  }

  public getActivePoi(): PointOfInterest | null {
    return this.activePoi;
  }

  /**
   * Plays a bespoke staged director's camera arrival sequence upon entering a world.
   */
  public playWorldArrival(
    worldId: WorldId,
    defaultPose: WorldCameraPose,
    reducedMotion: boolean
  ): void {
    this.killActiveSequence();
    this.activePoi = null;

    if (reducedMotion) {
      gsap.to(this.base, {
        px: defaultPose.position[0],
        py: defaultPose.position[1],
        pz: defaultPose.position[2],
        tx: defaultPose.target[0],
        ty: defaultPose.target[1],
        tz: defaultPose.target[2],
        fov: defaultPose.fov,
        duration: 0.6,
        ease: 'power2.out',
      });
      return;
    }

    const tl = gsap.timeline();
    this.activeTimeline = tl;

    if (worldId === 'fireplace') {
      // BY THE FIREPLACE — Unmistakable 3-stage commercial operator sequence with clean cap headroom:
      // 1. Opens angled toward crackling Chamonix hearth -> 2. Tracks right across firelight -> 3. Settles onto hero flacon
      this.base.px = -2.85;
      this.base.py = 3.52;
      this.base.pz = 11.55;
      this.base.tx = -3.45;
      this.base.ty = 2.75;
      this.base.tz = -3.6;
      this.base.fov = 32.5;

      tl.to(this.base, {
        px: -2.05,
        py: 3.48,
        pz: 11.45,
        tx: -2.35,
        ty: 2.88,
        tz: -1.8,
        fov: 31.8,
        duration: 1.85,
        ease: 'sine.inOut',
      }).to(this.base, {
        px: defaultPose.position[0],
        py: defaultPose.position[1],
        pz: defaultPose.position[2],
        tx: defaultPose.target[0],
        ty: defaultPose.target[1],
        tz: defaultPose.target[2],
        fov: defaultPose.fov,
        duration: 2.55,
        ease: 'power3.out',
      });
    } else if (worldId === 'sailing-day') {
      // Glide down from sunlit Cycladic arch & Aegean horizon onto the aqua flacon
      this.base.px = 0.65;
      this.base.py = 4.05;
      this.base.pz = 13.4;
      this.base.tx = 1.45;
      this.base.ty = 3.05;
      this.base.tz = -3.2;
      this.base.fov = 32.8;

      tl.to(this.base, {
        px: defaultPose.position[0],
        py: defaultPose.position[1],
        pz: defaultPose.position[2],
        tx: defaultPose.target[0],
        ty: defaultPose.target[1],
        tz: defaultPose.target[2],
        fov: defaultPose.fov,
        duration: 3.1,
        ease: 'power3.out',
      });
    } else if (worldId === 'jazz-club') {
      // Low intimate tracking glide along the mahogany & brass bar counter past the votive candle
      this.base.px = -2.35;
      this.base.py = 3.08;
      this.base.pz = 12.85;
      this.base.tx = -1.95;
      this.base.ty = 2.65;
      this.base.tz = -1.2;
      this.base.fov = 32.4;

      tl.to(this.base, {
        px: defaultPose.position[0],
        py: defaultPose.position[1],
        pz: defaultPose.position[2],
        tx: defaultPose.target[0],
        ty: defaultPose.target[1],
        tz: defaultPose.target[2],
        fov: defaultPose.fov,
        duration: 3.0,
        ease: 'power3.out',
      });
    } else if (worldId === 'lazy-sunday') {
      // Serene morning drift from the billowing sheer linen curtains onto the bedside flacon
      this.base.px = 0.45;
      this.base.py = 3.75;
      this.base.pz = 13.3;
      this.base.tx = 0.85;
      this.base.ty = 3.25;
      this.base.tz = -2.2;
      this.base.fov = 32.5;

      tl.to(this.base, {
        px: defaultPose.position[0],
        py: defaultPose.position[1],
        pz: defaultPose.position[2],
        tx: defaultPose.target[0],
        ty: defaultPose.target[1],
        tz: defaultPose.target[2],
        fov: defaultPose.fov,
        duration: 3.1,
        ease: 'power3.out',
      });
    } else {
      // Memory Room monumental architectural push-in
      tl.to(this.base, {
        px: defaultPose.position[0],
        py: defaultPose.position[1],
        pz: defaultPose.position[2],
        tx: defaultPose.target[0],
        ty: defaultPose.target[1],
        tz: defaultPose.target[2],
        fov: defaultPose.fov,
        duration: 2.8,
        ease: 'power3.out',
      });
    }
  }

  public focusPoi(poi: PointOfInterest, reducedMotion: boolean): void {
    this.killActiveSequence();
    this.activePoi = poi;
    const p = poi.cameraPose;
    this.activeTimeline = gsap.timeline().to(this.base, {
      px: p.position[0],
      py: p.position[1],
      pz: p.position[2],
      tx: p.target[0],
      ty: p.target[1],
      tz: p.target[2],
      fov: p.fov,
      duration: reducedMotion ? 0.5 : 1.65,
      ease: 'power3.inOut',
    });
  }

  public clearPoiFocus(defaultPose: WorldCameraPose, reducedMotion: boolean): void {
    if (!this.activePoi) return;
    this.killActiveSequence();
    this.activePoi = null;
    this.activeTimeline = gsap.timeline().to(this.base, {
      px: defaultPose.position[0],
      py: defaultPose.position[1],
      pz: defaultPose.position[2],
      tx: defaultPose.target[0],
      ty: defaultPose.target[1],
      tz: defaultPose.target[2],
      fov: defaultPose.fov,
      duration: reducedMotion ? 0.45 : 1.5,
      ease: 'power3.inOut',
    });
  }

  /**
   * Computes final camera position, target, and FOV combining:
   * - Scripted sequence pose
   * - Ultra-slow idle commercial operator breathing dolly & micro-orbital sway
   * - Multi-plane cursor parallax (differential foreground vs background shift)
   */
  public computePose(
    dt: number,
    elapsed: number,
    pointerSX: number,
    pointerSY: number,
    responsiveZoom: number,
    isPortraitMobile: boolean,
    reducedMotion: boolean
  ): { position: THREE.Vector3; target: THREE.Vector3; fov: number } {
    const mobileWeight = isPortraitMobile && !this.activePoi ? 1 : 0;
    const bx = THREE.MathUtils.lerp(this.base.px, 0.0, mobileWeight);
    const txBase = THREE.MathUtils.lerp(this.base.tx, 0.0, mobileWeight);
    const tyBase = this.base.ty - mobileWeight * 0.65;

    // Imperceptible organic idle breathing (14s dolly cycle + 19s lateral micro-orbit)
    let idleX = 0;
    let idleY = 0;
    let idleZ = 0;
    let idleFov = 0;
    if (!reducedMotion) {
      const poiDampen = this.activePoi ? 0.45 : 1.0;
      idleX = (Math.sin(elapsed * 0.31) * 0.22 + Math.cos(elapsed * 0.17) * 0.09) * poiDampen;
      idleY = Math.sin(elapsed * 0.24 + 1.1) * 0.075 * poiDampen;
      idleZ = Math.cos(elapsed * 0.21) * 0.34 * poiDampen;
      idleFov = Math.sin(elapsed * 0.19) * 0.35 * poiDampen;
    }

    // Multi-plane parallax: camera translates more than lookAt target -> genuine depth separation!
    const pxAmt = reducedMotion ? 0.1 : 0.56;
    const pyAmt = reducedMotion ? 0.05 : 0.24;
    const txAmt = reducedMotion ? 0.02 : -0.11; // subtle counter-target shift amplifies 3-plane parallax!
    const tyAmt = reducedMotion ? 0.02 : 0.05;

    this.outPos.set(
      bx + idleX + pointerSX * pxAmt,
      this.base.py + idleY + pointerSY * pyAmt,
      (this.base.pz + idleZ) * responsiveZoom
    );

    this.outTarget.set(
      txBase + idleX * 0.22 + pointerSX * txAmt,
      tyBase + idleY * 0.25 + pointerSY * tyAmt,
      this.base.tz
    );

    // Track instantaneous camera velocity for subtle post-processing & foreground dust response
    const invDt = 1 / Math.max(dt, 0.001);
    const vx = (this.outPos.x - this.prevCamX) * invDt;
    const vy = (this.outPos.y - this.prevCamY) * invDt;
    this.prevCamX = this.outPos.x;
    this.prevCamY = this.outPos.y;
    this.velocityX = THREE.MathUtils.lerp(this.velocityX, vx, Math.min(1, dt * 8));
    this.velocityY = THREE.MathUtils.lerp(this.velocityY, vy, Math.min(1, dt * 8));
    this.speedMagnitude = Math.min(1.5, Math.hypot(this.velocityX, this.velocityY) * 0.12);

    return {
      position: this.outPos,
      target: this.outTarget,
      fov: this.base.fov + idleFov,
    };
  }
}
