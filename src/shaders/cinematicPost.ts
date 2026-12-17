import * as THREE from 'three';

/**
 * ADVANCED POST-PROCESSING & CINEMATIC TRANSITIONS 2.0 SHADER.
 * Includes:
 * 1. Label-safe optical Depth-of-Field (razor-sharp central bottle/label zone, creamy 8-tap Poisson bokeh periphery)
 * 2. Subtle directional camera-shutter motion blur outside central focal axis
 * 3. Per-world cinema color-grading (split-toning & filmic contrast)
 * 4. Volumetric fog & color-temperature shader dissolve transitions
 * 5. Analog 35mm monochromatic film grain & natural anamorphic lens vignette
 */
export const CinematicPostShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uGrain: { value: 0.024 },
    uVignette: { value: 0.28 },
    uTransition: { value: 0 },
    uTransitionMode: { value: 0 }, // 0=architectural, 1=ember, 2=water, 3=smoke, 4=morning
    uTransitionTint: { value: new THREE.Color('#120c08') },
    uBlurStrength: { value: 0 },
    uMotionVec: { value: new THREE.Vector2(0, 0) },
    uGradeHighlight: { value: new THREE.Color('#ffffff') },
    uGradeShadow: { value: new THREE.Color('#000000') },
    uGradeStrength: { value: 0.08 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uTransition;
    uniform float uTransitionMode;
    uniform vec3 uTransitionTint;
    uniform float uBlurStrength;
    uniform vec2 uMotionVec;
    uniform vec3 uGradeHighlight;
    uniform vec3 uGradeShadow;
    uniform float uGradeStrength;

    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
        mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 3; i++) {
        v += a * noise(p);
        p = p * 2.04 + vec2(3.1, 1.7);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = vUv;
      float tr = clamp(uTransition, 0.0, 1.0);

      // 1. Shader-driven atmospheric distortion during world transitions
      if (tr > 0.001) {
        float n = fbm(uv * 4.8 + vec2(uTime * 0.4, -uTime * 0.3));
        float wave = sin(uv.y * 15.0 + uTime * 3.2) * 0.5 + 0.5;
        vec2 offset = vec2(0.0);

        if (uTransitionMode > 1.5 && uTransitionMode < 2.5) {
          // Liquid Mediterranean refraction ripple (Sailing Day)
          offset.x = (sin(uv.y * 20.0 + uTime * 4.8) * 0.013 + (n - 0.5) * 0.016) * tr;
          offset.y = (cos(uv.x * 16.0 - uTime * 3.8) * 0.011) * tr;
        } else if (uTransitionMode > 0.5 && uTransitionMode < 1.5) {
          // Rising hearth thermal heat-shimmer (By the Fireplace)
          offset.x = (n - 0.5) * 0.018 * tr;
          offset.y = (-0.014 * wave - (n - 0.5) * 0.012) * tr;
        } else {
          // Velvet smoke / morning silk drift
          offset = vec2(n - 0.5, noise(uv * 3.8 - uTime * 0.28) - 0.5) * 0.018 * tr;
        }
        uv = clamp(uv + offset, 0.001, 0.999);
      }

      vec4 texel = texture2D(tDiffuse, uv);
      vec3 col = texel.rgb;

      // 2. Label-Safe True f/1.4 Optical Depth-of-Field (12-tap Golden-Angle Vogel Spiral Bokeh)
      // Keeps central vertical bottle & REPLICA label corridor 100% razor-sharp while melting background!
      vec2 bottleCorridor = vec2((vUv.x - 0.5) / 0.19, (vUv.y - 0.5) / 0.44);
      float focusMask = smoothstep(0.88, 1.85, length(bottleCorridor));
      float dofRadius = uBlurStrength * focusMask + tr * 0.0055;

      if (dofRadius > 0.00025) {
        vec3 acc = col * 0.16;
        float wSum = 0.16;
        // 12-tap golden-angle spiral disc for creamy non-grid optical lens bokeh
        for (int i = 1; i <= 12; i++) {
          float fi = float(i);
          float r = sqrt(fi / 12.0) * dofRadius;
          float ang = fi * 2.3999632;
          vec2 sampleUv = clamp(uv + vec2(cos(ang), sin(ang) * 1.35) * r, 0.001, 0.999);
          acc += texture2D(tDiffuse, sampleUv).rgb * 0.07;
          wSum += 0.07;
        }
        col = mix(col, acc / wSum, clamp(focusMask * 0.96 + tr * 0.75, 0.0, 1.0));
      }

      // 3. Subtle directional camera-shutter motion softness during fast glides
      float mLen = length(uMotionVec);
      if (mLen > 0.00025) {
        vec2 mv = uMotionVec * (0.35 + focusMask * 0.65);
        vec3 mCol = col * 0.44;
        mCol += texture2D(tDiffuse, clamp(uv + mv, 0.001, 0.999)).rgb * 0.28;
        mCol += texture2D(tDiffuse, clamp(uv - mv, 0.001, 0.999)).rgb * 0.28;
        col = mCol;
      }

      // 4. Subtle per-world cinema color grading (split-toning highlights vs shadows)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 graded = mix(
        col + uGradeShadow * (1.0 - smoothstep(0.0, 0.55, luma)),
        col * uGradeHighlight,
        smoothstep(0.25, 0.92, luma)
      );
      col = mix(col, graded, uGradeStrength);

      // 5. Volumetric fog & organic noise dissolve across world transitions
      if (tr > 0.001) {
        float fogCloud = fbm(vUv * 3.4 + vec2(uTime * 0.18, -uTime * 0.22));
        float dissolve = smoothstep(0.08, 0.92, tr * 0.94 + (fogCloud - 0.35) * 0.28 * tr);
        col = mix(col, uTransitionTint, clamp(dissolve * 0.9, 0.0, 0.94));
      }

      // 6. Anamorphic optical vignette
      float dist = length((vUv - 0.5) * vec2(1.18, 1.0));
      float vig = smoothstep(0.46, 1.16, dist);
      col *= 1.0 - vig * uVignette;

      // 7. Subtle analog 35mm film grain
      float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.37) * 100.0) - 0.5) * uGrain;
      col += grain;

      gl_FragColor = vec4(max(col, 0.0), texel.a);
    }
  `,
};
