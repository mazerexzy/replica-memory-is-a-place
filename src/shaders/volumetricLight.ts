import * as THREE from 'three';

/**
 * Custom GLSL volumetric light shaft (god-ray) material with smooth Fresnel edge falloff,
 * vertical beam attenuation, and subtle animated atmospheric dust turbulence.
 */
export function createVolumetricRayMaterial(
  colorHex = '#fff6e6',
  opacity = 0.14
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // Soft edge fade across cylinder/plane width and view-angle grazing
        float edgeX = sin(vUv.x * 3.14159265);
        edgeX = pow(max(edgeX, 0.0), 1.6);

        // Longitudinal attenuation: bright near window aperture (vUv.y = 1), fades softly near floor (vUv.y = 0)
        float lengthFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.72, vUv.y);

        // Soft grazing angle falloff so sheet edges never look geometric
        float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float fresnelSoft = smoothstep(0.05, 0.65, ndotv);

        // Animated fine sunlit shafts & atmospheric drift
        float n1 = noise(vec2(vUv.x * 5.5, vUv.y * 2.2 - uTime * 0.06));
        float n2 = noise(vec2(vUv.x * 11.0 + 3.1, vUv.y * 4.5 + uTime * 0.03));
        float streaks = 0.68 + 0.32 * (n1 * 0.65 + n2 * 0.35);

        float alpha = edgeX * lengthFade * fresnelSoft * streaks * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });
}

/**
 * Custom GLSL atmospheric dust motes catching light with soft bokeh falloff and gentle Brownian drift.
 */
export function createDustField(options: {
  count: number;
  bounds: [number, number, number];
  center?: [number, number, number];
  color?: string;
  size?: number;
  opacity?: number;
  speed?: number;
}): { points: THREE.Points; material: THREE.ShaderMaterial } {
  const {
    count,
    bounds,
    center = [0, 3.5, 0],
    color = '#fff8eb',
    size = 18,
    opacity = 0.42,
    speed = 0.16,
  } = options;

  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3 + 0] = center[0] + (Math.random() - 0.5) * bounds[0];
    positions[i * 3 + 1] = center[1] + (Math.random() - 0.5) * bounds[1];
    positions[i * 3 + 2] = center[2] + (Math.random() - 0.5) * bounds[2];
    scales[i] = 0.45 + Math.random() * 1.15;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uSize: { value: size },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
    },
    vertexShader: /* glsl */ `
      attribute float aScale;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uSize;
      uniform float uSpeed;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        float t = uTime * uSpeed + aPhase;
        p.x += sin(t * 0.9 + aPhase) * 0.28;
        p.y += cos(t * 0.7 + aPhase * 1.3) * 0.22;
        p.z += sin(t * 0.6 - aPhase * 0.7) * 0.24;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = uSize * aScale * uPixelRatio * (1.0 / max(-mvPosition.z, 1.0));

        // Subtle twinkle as dust crosses light rays
        vAlpha = 0.45 + 0.55 * sin(uTime * 0.85 + aPhase * 3.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, d);
        float a = soft * soft * uOpacity * vAlpha;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, material };
}
