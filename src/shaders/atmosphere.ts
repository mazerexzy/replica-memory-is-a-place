import * as THREE from 'three';

/**
 * Custom GLSL sculptural glowing hearth coal & ash bed shader.
 * Dark irregular charred embers with organic pulsing molten crevices (no flat glowing boxes).
 */
export function createEmberBedMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vPos;
      void main() {
        vUv = uv;
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      varying vec2 vUv;
      varying vec3 vPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.1;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = vPos.xz * 4.2;
        float n = fbm(p);
        float cracks = fbm(p * 2.3 + vec2(uTime * 0.08, -uTime * 0.06));

        // Radial heat concentration under center logs, dark cooled ash at perimeter
        float radial = 1.0 - smoothstep(0.18, 0.95, length(vPos.xz * vec2(0.85, 1.8)));
        float breath = 0.78 + 0.22 * sin(uTime * 2.4 + n * 6.0);
        float glow = smoothstep(0.46, 0.78, cracks * 0.7 + n * 0.45) * radial * breath * uPulse;

        vec3 ash = vec3(0.045, 0.032, 0.028);
        vec3 deepRed = vec3(0.82, 0.14, 0.01);
        vec3 moltenOrange = vec3(1.45, 0.48, 0.04);
        vec3 hotGold = vec3(1.85, 1.15, 0.32);

        vec3 col = mix(ash, deepRed, smoothstep(0.04, 0.35, glow));
        col = mix(col, moltenOrange, smoothstep(0.32, 0.68, glow));
        col = mix(col, hotGold, smoothstep(0.72, 0.96, glow));

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Custom GLSL volumetric flickering fireplace flame shader.
 * Soft multi-layered FBM turbulent fire wisps with feathered organic tips.
 */
export function createFlameMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uSeed: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uSeed;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.07 + vec2(1.3, 4.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime * 1.65 + uSeed * 7.3;

        // Curl-like rising turbulence
        float q = fbm(vec2(uv.x * 3.5 + uSeed, uv.y * 2.8 - t));
        float turb = fbm(vec2(uv.x * 6.2 + q * 1.45, uv.y * 4.4 - t * 1.45));

        // Soft organic flickering flame envelope (zero sharp geometric edges)
        float cx = (uv.x - 0.5) * 2.0;
        float sway = (q - 0.5) * 0.68 * pow(uv.y, 0.85);
        float halfW = mix(0.68, 0.06, pow(uv.y, 0.72));
        float distX = abs(cx + sway);
        float horiz = 1.0 - smoothstep(halfW * 0.12, halfW + 0.22, distX);

        float vert = smoothstep(0.0, 0.22, uv.y) * smoothstep(1.0, 0.15, uv.y + (0.52 - turb) * 0.75);
        float density = horiz * vert * smoothstep(0.24, 0.85, turb + (1.0 - uv.y) * 0.25);

        // Authentic hearth blackbody gradient: deep crimson-ember -> amber orange -> soft pale gold core
        vec3 cDeep = vec3(0.75, 0.14, 0.01);
        vec3 cMid = vec3(1.18, 0.44, 0.06);
        vec3 cCore = vec3(1.35, 0.92, 0.44);

        vec3 col = mix(cDeep, cMid, smoothstep(0.08, 0.45, density));
        col = mix(col, cCore, smoothstep(0.5, 0.92, density * (1.0 - uv.y * 0.45)));

        float alpha = smoothstep(0.04, 0.58, density) * 0.68 * uIntensity;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });
}

/**
 * Custom GLSL drifting atmospheric smoke / velvet haze ribbon material.
 */
export function createSmokeRibbonMaterial(
  colorHex = '#c8b29b',
  opacity = 0.12,
  speed = 0.18
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uSpeed;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.02 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        float drift = uTime * uSpeed;
        float q = fbm(vec2(uv.x * 2.6 + drift * 0.35, uv.y * 2.2 - drift));
        float wisp = fbm(vec2(uv.x * 3.4 + q * 1.4, uv.y * 3.0 - drift * 0.8 + q));

        float edgeX = smoothstep(0.0, 0.28, uv.x) * smoothstep(1.0, 0.72, uv.x);
        float edgeY = smoothstep(0.0, 0.24, uv.y) * smoothstep(1.0, 0.65, uv.y);

        float alpha = smoothstep(0.32, 0.82, wisp) * edgeX * edgeY * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Custom GLSL falling snow field (rendered outside the alpine chalet window in By the Fireplace).
 */
export function createSnowField(options: {
  count: number;
  bounds: [number, number, number];
  center: [number, number, number];
}): { points: THREE.Points; material: THREE.ShaderMaterial } {
  const { count, bounds, center } = options;
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3 + 0] = (Math.random() - 0.5) * bounds[0];
    positions[i * 3 + 1] = Math.random() * bounds[1];
    positions[i * 3 + 2] = (Math.random() - 0.5) * bounds[2];
    scales[i] = 0.5 + Math.random() * 1.3;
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
      uHeight: { value: bounds[1] },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aScale;
      attribute float aPhase;
      uniform float uTime;
      uniform float uHeight;
      uniform float uPixelRatio;
      varying float vFade;

      void main() {
        vec3 p = position;
        float fallSpeed = 0.68 + aScale * 0.28;
        p.y = mod(p.y - uTime * fallSpeed, uHeight) - uHeight * 0.5;
        p.x += sin(uTime * 0.6 + aPhase) * 0.42 + uTime * 0.14;
        p.x = mod(p.x + 6.0, 12.0) - 6.0;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = 18.0 * aScale * uPixelRatio * (1.0 / max(-mv.z, 1.0));
        vFade = smoothstep(-uHeight * 0.5, -uHeight * 0.3, p.y) * smoothstep(uHeight * 0.5, uHeight * 0.3, p.y);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vFade;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, d);
        gl_FragColor = vec4(0.86, 0.92, 0.98, soft * 0.68 * vFade);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.position.set(...center);
  return { points, material };
}
