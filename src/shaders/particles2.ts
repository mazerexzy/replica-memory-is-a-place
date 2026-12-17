import * as THREE from 'three';

export type ParticleSpecies = 'sun-dust' | 'hearth-sparks' | 'sea-mist' | 'velvet-haze' | 'morning-pollen';

export interface AtmosphereFieldOptions {
  species: ParticleSpecies;
  count: number;
  bounds: [number, number, number];
  center: [number, number, number];
  color: string;
  secondaryColor?: string;
  size?: number;
  opacity?: number;
  speed?: number;
  lightFocus?: [number, number, number];
  lightRadius?: number;
}

export interface AtmosphereFieldHandle {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  update: (elapsed: number, pointerX: number, pointerY: number, camVelX: number, fade?: number) => void;
}

/**
 * PARTICLE SYSTEM 2.0 — Multi-Species Depth-Layered Atmospheric Particles.
 * Features per-particle velocity vectors, foreground bokeh size expansion,
 * light-beam scattering ignition, and subtle cursor/camera air-current reaction.
 */
export function createAtmosphereField2(opts: AtmosphereFieldOptions): AtmosphereFieldHandle {
  const {
    species,
    count,
    bounds,
    center,
    color,
    secondaryColor = color,
    size = 15,
    opacity = 0.38,
    speed = 0.16,
    lightFocus = center,
    lightRadius = 7.5,
  } = opts;

  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const phases = new Float32Array(count);
  const velocities = new Float32Array(count * 3);
  const colorMix = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // Distribute across foreground, midground, and background depth layers
    const layerRoll = Math.random();
    const zSpread = layerRoll > 0.86 ? bounds[2] * 1.35 : bounds[2];

    positions[i * 3 + 0] = (Math.random() - 0.5) * bounds[0];
    positions[i * 3 + 1] = (Math.random() - 0.5) * bounds[1];
    positions[i * 3 + 2] = (Math.random() - 0.5) * zSpread;

    // Power-law scale distribution: mostly ultra-fine micro-specks + occasional soft bokeh motes
    const r = Math.random();
    scales[i] = 0.32 + Math.pow(r, 2.4) * 1.85;
    phases[i] = Math.random() * Math.PI * 2;
    colorMix[i] = Math.random();

    if (species === 'hearth-sparks') {
      // Rising thermal convection + gentle lateral curl
      velocities[i * 3 + 0] = 0.18 + Math.random() * 0.24;
      velocities[i * 3 + 1] = 0.55 + Math.random() * 0.75;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
    } else if (species === 'sea-mist') {
      // Buoyant horizontal Mediterranean coastal breeze
      velocities[i * 3 + 0] = 0.35 + Math.random() * 0.3;
      velocities[i * 3 + 1] = 0.08 + Math.random() * 0.14;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.22;
    } else if (species === 'velvet-haze') {
      // Lazy nocturnal lounge drift
      velocities[i * 3 + 0] = (Math.random() - 0.5) * 0.22;
      velocities[i * 3 + 1] = 0.12 + Math.random() * 0.16;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.16;
    } else {
      // Sun-dust & morning-pollen: slow weightless Brownian suspension
      velocities[i * 3 + 0] = (Math.random() - 0.5) * 0.16;
      velocities[i * 3 + 1] = -0.06 + Math.random() * 0.16;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.16;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aVel', new THREE.BufferAttribute(velocities, 3));
  geometry.setAttribute('aMix', new THREE.BufferAttribute(colorMix, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uSize: { value: size },
      uColorA: { value: new THREE.Color(color) },
      uColorB: { value: new THREE.Color(secondaryColor) },
      uOpacity: { value: opacity },
      uBaseOpacity: { value: opacity },
      uSpeed: { value: speed },
      uBounds: { value: new THREE.Vector3(...bounds) },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uCamVelX: { value: 0 },
      uLightFocus: { value: new THREE.Vector3(...lightFocus) },
      uLightRadius: { value: lightRadius },
    },
    vertexShader: /* glsl */ `
      attribute float aScale;
      attribute float aPhase;
      attribute vec3 aVel;
      attribute float aMix;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uSize;
      uniform float uSpeed;
      uniform vec3 uBounds;
      uniform vec2 uPointer;
      uniform float uCamVelX;
      uniform vec3 uLightFocus;
      uniform float uLightRadius;

      varying float vAlpha;
      varying float vMix;
      varying float vBokeh;

      void main() {
        float t = uTime * uSpeed;
        vec3 halfB = uBounds * 0.5;

        // Continuous wrapping advection inside local volume box + organic turbulence
        vec3 p = position + aVel * (t * 2.2);
        p.x = mod(p.x + halfB.x, uBounds.x) - halfB.x;
        p.y = mod(p.y + halfB.y, uBounds.y) - halfB.y;
        p.z = mod(p.z + halfB.z, uBounds.z) - halfB.z;

        // Multi-harmonic air current curl
        p.x += sin(t * 1.2 + aPhase) * 0.32 + uPointer.x * 0.24 * aScale - uCamVelX * 0.18 * aScale;
        p.y += cos(t * 0.9 + aPhase * 1.3) * 0.24 + uPointer.y * 0.16 * aScale;
        p.z += sin(t * 0.7 - aPhase * 0.8) * 0.26;

        // Smooth boundary fade so wrapping particles never pop in/out
        vec3 normPos = abs(p) / halfB;
        float boxFade = (1.0 - smoothstep(0.72, 1.0, normPos.x))
                      * (1.0 - smoothstep(0.72, 1.0, normPos.y))
                      * (1.0 - smoothstep(0.72, 1.0, normPos.z));

        vec4 worldPos = modelMatrix * vec4(p, 1.0);
        vec4 mvPosition = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPosition;

        float dist = max(-mvPosition.z, 0.8);
        // Near-camera particles expand softly into out-of-focus optical bokeh circles
        float nearFactor = smoothstep(7.5, 2.5, dist);
        vBokeh = nearFactor;

        gl_PointSize = uSize * aScale * (1.0 + nearFactor * 1.15) * uPixelRatio * (1.0 / dist);

        // Light-beam scattering: particles glow brighter when crossing sunlit/firelit zones
        float dLight = length(worldPos.xyz - uLightFocus);
        float scatter = 0.38 + 0.62 * exp(-(dLight * dLight) / max(uLightRadius * uLightRadius, 1.0));
        float twinkle = 0.55 + 0.45 * sin(uTime * 1.15 + aPhase * 3.7);

        vAlpha = boxFade * scatter * twinkle * (1.0 - nearFactor * 0.45);
        vMix = aMix;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vMix;
      varying float vBokeh;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;

        // Crisp core for focal-plane dust, soft airy aperture disc for near-lens bokeh motes
        float core = smoothstep(0.5, 0.06, d);
        float bokehDisc = smoothstep(0.5, 0.34, d) * (0.72 + 0.28 * smoothstep(0.2, 0.44, d));
        float profile = mix(core * core, bokehDisc, vBokeh * 0.75);

        vec3 col = mix(uColorA, uColorB, vMix);
        float a = profile * uOpacity * vAlpha;
        gl_FragColor = vec4(col, a);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.position.set(...center);
  points.frustumCulled = false;

  return {
    points,
    material,
    update(elapsed, pointerX, pointerY, camVelX, fade = 1) {
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uPointer.value.set(pointerX, pointerY);
      material.uniforms.uCamVelX.value = camVelX;
      material.uniforms.uOpacity.value = material.uniforms.uBaseOpacity.value * fade;
    },
  };
}

/**
 * Multi-layered Alpine Snowstorm System for BY THE FIREPLACE.
 * Combines 3 depth bands (near large flakes, mid swirling gusts, far fine blizzard powder)
 * in a single efficient GPU BufferGeometry draw call with dynamic wind gusts.
 */
export function createAlpineBlizzard(options: {
  count: number;
  bounds: [number, number, number];
  center: [number, number, number];
}): { points: THREE.Points; update: (elapsed: number) => void } {
  const { count, bounds, center } = options;
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const phases = new Float32Array(count);
  const layers = new Float32Array(count); // 0 = far powder, 0.5 = mid swirl, 1.0 = near large flakes

  for (let i = 0; i < count; i++) {
    const roll = Math.random();
    const layer = roll < 0.5 ? 0.0 : roll < 0.85 ? 0.5 : 1.0;
    layers[i] = layer;

    positions[i * 3 + 0] = (Math.random() - 0.5) * bounds[0];
    positions[i * 3 + 1] = Math.random() * bounds[1];
    // Stratify Z depth by layer outside the window
    const zBase = layer < 0.25 ? -2.2 : layer < 0.75 ? 0.0 : 1.75;
    positions[i * 3 + 2] = zBase + (Math.random() - 0.5) * (bounds[2] * 0.45);

    scales[i] =
      layer < 0.25
        ? 0.38 + Math.random() * 0.45
        : layer < 0.75
          ? 0.72 + Math.random() * 0.75
          : 1.35 + Math.random() * 1.1;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBounds: { value: new THREE.Vector3(...bounds) },
      uWindGust: { value: 0.4 },
      uLightSwell: { value: 1.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aScale;
      attribute float aPhase;
      attribute float aLayer;

      uniform float uTime;
      uniform vec3 uBounds;
      uniform float uWindGust;
      uniform float uPixelRatio;

      varying float vFade;
      varying float vLayer;

      void main() {
        vec3 p = position;
        float speedY = mix(0.55, 1.35, aLayer) * (0.78 + aScale * 0.22);
        float windX = (0.35 + uWindGust * 0.85) * mix(0.6, 1.35, aLayer);

        p.y = mod(p.y - uTime * speedY, uBounds.y) - uBounds.y * 0.5;
        float swirl = sin(uTime * (0.8 + aLayer * 0.7) + aPhase + p.y * 0.45) * (0.35 + aLayer * 0.42);
        p.x = mod(p.x + uTime * windX + swirl + uBounds.x * 0.5, uBounds.x) - uBounds.x * 0.5;
        p.z += cos(uTime * 0.65 + aPhase) * 0.22;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = 19.5 * aScale * uPixelRatio * (1.0 / max(-mv.z, 1.0));

        float fy = smoothstep(-uBounds.y * 0.5, -uBounds.y * 0.3, p.y)
                 * smoothstep(uBounds.y * 0.5, uBounds.y * 0.3, p.y);
        float fx = smoothstep(-uBounds.x * 0.5, -uBounds.x * 0.34, p.x)
                 * smoothstep(uBounds.x * 0.5, uBounds.x * 0.34, p.x);
        vFade = fy * fx;
        vLayer = aLayer;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLightSwell;
      varying float vFade;
      varying float vLayer;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        // Near flakes look softly defocused; mid/far flakes are crisper
        float edge = mix(0.06, 0.22, vLayer);
        float soft = smoothstep(0.5, edge, d);
        float layerAlpha = mix(0.42, 0.72, vLayer);
        vec3 snowCol = vec3(0.82, 0.90, 0.99) * uLightSwell;
        gl_FragColor = vec4(snowCol, soft * layerAlpha * vFade);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.position.set(...center);

  return {
    points,
    update(elapsed: number) {
      material.uniforms.uTime.value = elapsed;
      // Organic Chamonix alpine wind gusts surging gently every ~9 seconds
      const gust = 0.45 + 0.38 * Math.sin(elapsed * 0.55) + 0.17 * Math.cos(elapsed * 1.35);
      material.uniforms.uWindGust.value = gust;
      // Subtle moonlit cloud-break swell across the snowstorm
      material.uniforms.uLightSwell.value = 0.92 + 0.14 * Math.sin(elapsed * 0.32 + 0.8);
    },
  };
}

/**
 * CINEMATIC TRANSITIONS 2.0 — Cross-World Morphing Particle Stream.
 * Bridges worlds during transitions: e.g. fiery rising orange embers decelerate and cool
 * into buoyant blue aquatic sea-droplets (Fireplace -> Sailing Day), or golden haze lifts
 * into bright morning sunlit pollen (Jazz Club -> Lazy Sunday).
 */
export class TransitionParticleBridge {
  public readonly points: THREE.Points;
  public readonly material: THREE.ShaderMaterial;

  constructor(count = 240) {
    const seeds = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Cylindrical vortex envelope surrounding the central bottle & camera corridor
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.85 + Math.random() * 5.8;
      seeds[i * 3 + 0] = Math.cos(angle) * radius;
      seeds[i * 3 + 1] = 0.4 + Math.random() * 6.2;
      seeds[i * 3 + 2] = Math.sin(angle) * radius + 1.2;
      scales[i] = 0.45 + Math.pow(Math.random(), 1.8) * 1.75;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 }, // 0 -> 1 across entire transition
        uStrength: { value: 0 }, // bell-curve visibility envelope
        uFromColor: { value: new THREE.Color('#ff9442') },
        uToColor: { value: new THREE.Color('#7ed8fa') },
        uFromBuoyancy: { value: 1.0 }, // +1 rising embers, -0.3 drifting snow/dust, 0.2 water
        uToBuoyancy: { value: 0.2 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aScale;
        attribute float aPhase;

        uniform float uTime;
        uniform float uProgress;
        uniform float uStrength;
        uniform float uFromBuoyancy;
        uniform float uToBuoyancy;
        uniform float uPixelRatio;

        varying float vAlpha;
        varying float vMorph;

        void main() {
          // Stagger each particle's morph threshold slightly by phase for organic wave transformation
          float localMorph = smoothstep(0.15, 0.85, uProgress + (sin(aPhase) * 0.14));
          vMorph = localMorph;

          // Gentle vortex swirl around bottle axis during transition peak
          float swirlAngle = uProgress * 2.1 + aPhase * 0.25;
          float c = cos(swirlAngle * 0.45);
          float s = sin(swirlAngle * 0.45);
          vec3 p = position;
          p.xz = mat2(c, -s, s, c) * p.xz;

          // Morph vertical buoyancy from outgoing world physics to incoming world physics
          float buoyancy = mix(uFromBuoyancy, uToBuoyancy, localMorph);
          p.y += buoyancy * (uProgress - 0.35) * 2.2 + sin(uTime * 1.6 + aPhase) * 0.25;

          // Pull slightly inward at midpoint, expand softly as new world opens
          float pinch = 1.0 - sin(uProgress * 3.14159265) * 0.22;
          p.xz *= pinch;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float dist = max(-mv.z, 1.0);
          gl_PointSize = 24.0 * aScale * (0.75 + uStrength * 0.55) * uPixelRatio * (1.0 / dist);

          vAlpha = uStrength * (0.55 + 0.45 * sin(uTime * 2.5 + aPhase * 2.0));
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uFromColor;
        uniform vec3 uToColor;
        varying float vAlpha;
        varying float vMorph;

        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = smoothstep(0.5, 0.08, d);
          vec3 col = mix(uFromColor, uToColor, vMorph);
          gl_FragColor = vec4(col, soft * soft * vAlpha * 0.68);
        }
      `,
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.visible = false;
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
  }

  public configure(fromColor: string, toColor: string, fromBuoyancy: number, toBuoyancy: number): void {
    this.material.uniforms.uFromColor.value.set(fromColor);
    this.material.uniforms.uToColor.value.set(toColor);
    this.material.uniforms.uFromBuoyancy.value = fromBuoyancy;
    this.material.uniforms.uToBuoyancy.value = toBuoyancy;
  }

  public update(elapsed: number, progress: number, strength: number): void {
    this.points.visible = strength > 0.005;
    if (!this.points.visible) return;
    this.material.uniforms.uTime.value = elapsed;
    this.material.uniforms.uProgress.value = progress;
    this.material.uniforms.uStrength.value = strength;
  }

  public dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
