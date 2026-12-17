import * as THREE from 'three';

/**
 * Custom GLSL billowing sheer linen curtain shader for Lazy Sunday Morning.
 * Anchored firmly at the top rod (uv.y = 1) with natural hanging vertical pleats,
 * gentle sunlit morning breeze displacement, woven linen micro-texture, and backlit translucency.
 */
export function createSheerCurtainMaterial(phaseOffset = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: phaseOffset },
      uBaseColor: { value: new THREE.Color('#eae5dc') },
      uSunColor: { value: new THREE.Color('#fff9ee') },
      uShadowColor: { value: new THREE.Color('#c2bbb0') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;
      varying float vFold;
      varying float vBreeze;

      void main() {
        vUv = uv;
        vec3 p = position;

        // Hang factor: 0 at curtain rod (top), 1 at loose bottom hem
        float hang = pow(1.0 - uv.y, 1.25);

        // Permanent tailored vertical linen pleats
        float pleats = sin(uv.x * 24.0 + uPhase) * 0.16 + sin(uv.x * 46.0) * 0.05;

        // Slow organic morning breeze billowing inward into the bedroom
        float t = uTime * 0.65 + uPhase;
        float billow = (
          sin(uv.y * 2.8 - t * 1.1 + uv.x * 2.2) * 0.42 +
          cos(uv.y * 4.5 - t * 0.75 - uv.x * 3.1) * 0.18 +
          0.25
        ) * hang;

        float swayX = sin(uv.y * 2.2 - t * 0.85) * 0.22 * hang;

        p.x += swayX;
        p.z += pleats + billow;

        vFold = pleats;
        vBreeze = billow;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uSunColor;
      uniform vec3 uShadowColor;
      varying vec2 vUv;
      varying float vFold;
      varying float vBreeze;

      void main() {
        // Subtle woven sheer linen grain
        float weaveX = sin(vUv.x * 320.0) * 0.5 + 0.5;
        float weaveY = sin(vUv.y * 420.0) * 0.5 + 0.5;
        float weave = 0.94 + (weaveX * 0.03 + weaveY * 0.03);

        // Deep soft shadow inside concave folds, luminous backlit glow on outward crests
        float crest = smoothstep(-0.18, 0.2, vFold + vBreeze * 0.3);
        vec3 col = mix(uShadowColor, uBaseColor, crest);

        // Warm translucent morning sunlight pouring through sheer center folds
        float backlight = smoothstep(0.15, 0.85, 1.0 - abs(vUv.x - 0.5) * 1.4) * smoothstep(0.0, 0.75, vUv.y);
        col = mix(col, uSunColor, backlight * 0.32 * crest);
        col *= weave;

        // Slightly more opaque in deep pleats, airily sheer on stretched fabric
        float alpha = mix(0.84, 0.62, crest) * smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
}
