import * as THREE from 'three';

/**
 * Custom GLSL Mediterranean Ocean Water Surface Shader for Sailing Day.
 * Multi-directional waves, analytical surface normals, Aegean sapphire-to-aquamarine depth,
 * Fresnel sky reflection, sparkling sunlit wave glints, and plinth waterline foam.
 */
export function createMediterraneanWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.38, 0.52, -0.76).normalize() },
      uDeepColor: { value: new THREE.Color('#082a44') },
      uShallowColor: { value: new THREE.Color('#1d6c8c') },
      uSkyColor: { value: new THREE.Color('#b6d8eb') },
      uSunColor: { value: new THREE.Color('#fff7e4') },
      uFogColor: { value: new THREE.Color('#b8d6e6') },
      uFogDensity: { value: 0.019 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWaveH;

      float wave(vec2 p, float t) {
        float w = 0.0;
        w += sin(p.x * 0.42 + p.y * 0.18 + t * 1.15) * 0.085;
        w += sin(p.x * -0.28 + p.y * 0.55 + t * 0.92) * 0.065;
        w += sin(p.x * 0.85 - p.y * 0.62 + t * 1.65) * 0.028;
        w += cos(p.x * 1.45 + p.y * 1.12 - t * 2.1) * 0.014;
        return w;
      }

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        // Calm ripples slightly closer to the stone plinth so it feels like a serene sea basin
        float dist = length(worldPos.xz);
        float calmFactor = smoothstep(1.2, 6.5, dist) * 0.85 + 0.15;
        float h = wave(worldPos.xz, uTime) * calmFactor;
        worldPos.y += h;
        vWorldPos = worldPos.xyz;
        vWaveH = h;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying float vWaveH;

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

      float waterDetail(vec2 p, float t) {
        float h = 0.0;
        h += sin(p.x * 0.42 + p.y * 0.18 + t * 1.15) * 0.085;
        h += sin(p.x * -0.28 + p.y * 0.55 + t * 0.92) * 0.065;
        h += noise(p * 1.6 + vec2(t * 0.35, -t * 0.25)) * 0.06;
        h += noise(p * 4.5 - vec2(t * 0.55, t * 0.45)) * 0.03;
        h += noise(p * 10.5 + vec2(-t * 0.8, t * 0.65)) * 0.012;
        return h;
      }

      // Shimmering cellular sea caustics visible in clear Mediterranean shallows
      float caustics(vec2 p, float t) {
        vec2 p1 = p * 0.85 + vec2(t * 0.18, -t * 0.12);
        vec2 p2 = p * 1.15 - vec2(t * 0.14, t * 0.19);
        float c1 = abs(sin(p1.x + sin(p1.y + t * 0.4)) * cos(p1.y + cos(p1.x - t * 0.3)));
        float c2 = abs(sin(p2.x - cos(p2.y - t * 0.5)) * cos(p2.y + sin(p2.x + t * 0.35)));
        float net = pow(1.0 - min(c1, c2), 5.0);
        return net;
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float eps = 0.08;
        float hC = waterDetail(xz, uTime);
        float hX = waterDetail(xz + vec2(eps, 0.0), uTime);
        float hZ = waterDetail(xz + vec2(0.0, eps), uTime);
        vec3 N = normalize(vec3(hC - hX, eps * 1.35, hC - hZ));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 3.6);

        // Shallow turquoise near central stone plinth -> deep Aegean sapphire toward horizon
        float plinthDist = length(xz);
        float shallowMask = exp(-plinthDist * 0.16);
        vec3 waterCol = mix(uDeepColor, uShallowColor, clamp(shallowMask * 0.9 + vWaveH * 2.2, 0.0, 1.0));

        // Luminous underwater caustics near the submerged limestone steps
        float caust = caustics(xz, uTime) * smoothstep(14.0, 1.5, plinthDist);
        waterCol += vec3(0.45, 0.84, 0.96) * caust * 0.28;

        // Sky Fresnel reflection
        vec3 col = mix(waterCol, uSkyColor, fresnel * 0.72);

        // Crisp sun sparkle specular glints across sunlit Mediterranean micro-ripples
        vec3 H = normalize(uSunDir + V);
        float specTight = pow(max(dot(N, H), 0.0), 190.0);
        float specSparkle = pow(max(dot(N, H), 0.0), 42.0);
        float specBroad = pow(max(dot(N, H), 0.0), 14.0);
        col += uSunColor * (specTight * 2.4 + specSparkle * 0.32 + specBroad * 0.14);

        // Delicate organic waterline sea-foam lapping around central limestone plinth
        vec2 boxD = abs(xz) - vec2(1.42);
        float sdBox = length(max(boxD, 0.0)) + min(max(boxD.x, boxD.y), 0.0);
        float foamNoise = noise(xz * 3.8 + vec2(uTime * 0.25, -uTime * 0.2));
        float ripple = sin(sdBox * 13.0 - uTime * 2.2 + foamNoise * 3.0) * 0.5 + 0.5;
        float foam = smoothstep(0.45, 0.0, abs(sdBox)) * (0.35 + 0.65 * ripple * foamNoise) * 0.46;
        col = mix(col, vec3(0.94, 0.97, 0.99), foam);

        // Luminous atmospheric sea-horizon mist blend (softens far edge seamlessly into sky)
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 1.95));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Animated light caustic overlay shader applied to the wet stone plinth / submerged steps.
 */
export function createStoneCausticsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#a4e3fa') },
      uOpacity: { value: 0.24 },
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
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 6.5;
        float t = uTime * 0.75;
        float a = sin(p.x + sin(p.y + t)) * cos(p.y + cos(p.x - t * 0.8));
        float b = sin(p.x * 1.4 - cos(p.y * 1.3 - t * 1.1)) * cos(p.y * 1.2 + sin(p.x * 1.1 + t * 0.7));
        float net = pow(1.0 - min(abs(a), abs(b)), 4.5);
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x)
                   * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        float alpha = net * edge * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });
}

/**
 * Luminous Aegean sky dome shader with atmospheric horizon haze and soft high sun disc.
 */
export function createMediterraneanSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(-0.45, 0.42, -0.78).normalize() },
      uZenithColor: { value: new THREE.Color('#19496e') },
      uMidColor: { value: new THREE.Color('#4c85a8') },
      uHorizonColor: { value: new THREE.Color('#b6d4e3') },
      uSunColor: { value: new THREE.Color('#fff6e5') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float y = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, y));
        col = mix(col, uZenithColor, smoothstep(0.22, 0.82, y));

        // Soft Mediterranean afternoon sun glow
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 12.0) * 0.28;
        col += uSunColor * pow(sunDot, 180.0) * 0.85;

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}
