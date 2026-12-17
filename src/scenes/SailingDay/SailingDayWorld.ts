import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SceneWorld, SceneWorldContext, WorldCameraPose, WorldLightConfig } from '../../types';
import { makePlasterTextures, makeTravertineTextures } from '../../utils/textures';
import {
  createAtmosphereField2,
  type AtmosphereFieldHandle,
} from '../../shaders/particles2';
import {
  createMediterraneanSkyMaterial,
  createMediterraneanWaterMaterial,
  createStoneCausticsMaterial,
} from '../../shaders/water';

/**
 * WORLD 02 — SAILING DAY (Paros, 2001 — Photorealistic Aegean Pavilion Overhaul)
 * Carved multi-tiered porous Paros travertine monolith with submerged stone sea steps,
 * sea-worn smooth Aegean limestone pebble detail, sculptural whitewashed hand-plastered
 * Cycladic pavilion (beveled semicircular arch + stepped stone sea platform + perpendicular
 * architectural shadow wall + organic waterline darkening & foam), and a distant minimalist
 * white sailboat drifting gracefully along the sunlit Mediterranean horizon.
 */
export class SailingDayWorld implements SceneWorld {
  public readonly id = 'sailing-day' as const;
  public readonly group = new THREE.Group();
  public readonly bottleAnchor = new THREE.Vector3(0, 1.32, 0);
  public readonly bottleRotationY = -0.14;
  public readonly theme = 'light' as const;

  public readonly defaultCamera: WorldCameraPose = {
    position: [-1.1, 3.38, 11.4],
    target: [-1.18, 2.94, 0],
    fov: 31,
  };

  public readonly lighting: WorldLightConfig = {
    bgColor: '#285675',
    fogColor: '#8eb5cb',
    fogDensity: 0.011,
    ambientColor: '#9ac6de',
    ambientIntensity: 0.72,
    keyColor: '#fff6e4',
    keyIntensity: 1.88,
    keyPosition: [-9.2, 11.8, 6.4],
    rimColor: '#6dc4e2',
    rimIntensity: 0.92,
    rimPosition: [7.5, 4.8, -7.2],
    fillColor: '#9ec4d6',
    fillIntensity: 0.44,
    exposure: 0.98,
    bloomStrength: 0.12,
    bloomThreshold: 1.34,
    grainAmount: 0.02,
  };

  private waterMat: THREE.ShaderMaterial | null = null;
  private causticMat: THREE.ShaderMaterial | null = null;
  private mistFields: AtmosphereFieldHandle[] = [];
  private sailboatGroup: THREE.Group | null = null;
  private textures: THREE.Texture[] = [];

  public init(ctx: SceneWorldContext): void {
    this.group.name = 'SailingDayWorld';

    // 1. Mediterranean Sky Dome & Animated GLSL Ocean
    const skyMat = createMediterraneanSkyMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(88, 36, 24), skyMat);
    this.group.add(skyDome);

    this.waterMat = createMediterraneanWaterMaterial();
    const waterSegs = ctx.quality.tier === 'high' ? 96 : ctx.quality.tier === 'medium' ? 72 : 48;
    const waterGeo = new THREE.PlaneGeometry(140, 140, waterSegs, waterSegs);
    const waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = 0;
    this.group.add(waterMesh);

    // 2. 1024px Tangent-Space PBR Limestone, Wet Tidal Stone & Large-Scale Non-Repeating Cycladic Lime Plaster
    const stoneTex = makeTravertineTextures('#e5dfd4', 1.6, 1.4);
    const wetStoneTex = makeTravertineTextures('#657980', 1.5, 1.2);
    // Note: ExtrudeGeometry uses raw world-unit UVs, so repeat 0.12 prevents any tiled waffle grid!
    const limePlasterTex = makePlasterTextures('#f0ece4', 0.12, 0.12);
    const wingPlasterTex = makePlasterTextures('#eeeae1', 1.0, 1.0);
    this.textures.push(
      stoneTex.map,
      stoneTex.normalMap,
      stoneTex.roughnessMap,
      wetStoneTex.map,
      wetStoneTex.normalMap,
      wetStoneTex.roughnessMap,
      limePlasterTex.map,
      limePlasterTex.normalMap,
      limePlasterTex.roughnessMap,
      wingPlasterTex.map,
      wingPlasterTex.normalMap,
      wingPlasterTex.roughnessMap
    );

    const dryStoneMat = new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: stoneTex.roughnessMap,
      roughness: 0.82,
      metalness: 0.01,
      envMapIntensity: 0.42,
    });

    const wetStoneMat = new THREE.MeshStandardMaterial({
      map: wetStoneTex.map,
      normalMap: wetStoneTex.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.24,
      metalness: 0.06,
      envMapIntensity: 0.88,
    });

    const limePlasterMat = new THREE.MeshStandardMaterial({
      map: limePlasterTex.map,
      normalMap: limePlasterTex.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: limePlasterTex.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.36,
    });

    const wingPlasterMat = new THREE.MeshStandardMaterial({
      map: wingPlasterTex.map,
      normalMap: wingPlasterTex.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: wingPlasterTex.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.36,
    });

    // 3. SCULPTED CARVED PAROS LIMESTONE MONOLITH + SUBMERGED SEA STEPS (bottle at y = 1.32)
    const plinthGroup = new THREE.Group();

    // Submerged wide travertine dock step just below water surface (darkened teal-wet stone)
    const submergedStep = new THREE.Mesh(
      new RoundedBoxGeometry(3.4, 0.5, 3.4, 3, 0.05),
      new THREE.MeshStandardMaterial({
        map: wetStoneTex.map,
        color: new THREE.Color('#205064'),
        roughness: 0.55,
        metalness: 0.04,
      })
    );
    submergedStep.position.y = -0.34;
    plinthGroup.add(submergedStep);

    // Wet darkened tidal stone course emerging out of the waves (y = -0.18 .. 0.32)
    const wetCourse = new THREE.Mesh(
      new RoundedBoxGeometry(2.88, 0.5, 2.88, 4, 0.045),
      wetStoneMat
    );
    wetCourse.position.y = 0.07;
    wetCourse.receiveShadow = true;
    plinthGroup.add(wetCourse);

    // Sculpted recessed stone mortar shadow joint between wet & sun-bleached stone courses
    const stoneJoint1 = new THREE.Mesh(
      new THREE.BoxGeometry(2.74, 0.032, 2.74),
      new THREE.MeshStandardMaterial({ color: 0x455359, roughness: 0.9 })
    );
    stoneJoint1.position.y = 0.33;
    plinthGroup.add(stoneJoint1);

    // Lower sun-bleached porous Paros ashlar stone course (y = 0.34 .. 0.82)
    const dryCourseLower = new THREE.Mesh(
      new RoundedBoxGeometry(2.76, 0.48, 2.76, 4, 0.04),
      dryStoneMat
    );
    dryCourseLower.position.y = 0.58;
    dryCourseLower.castShadow = true;
    dryCourseLower.receiveShadow = true;
    plinthGroup.add(dryCourseLower);

    // Upper stepped limestone course (y = 0.82 .. 1.21)
    const dryCourseUpper = new THREE.Mesh(
      new RoundedBoxGeometry(2.68, 0.39, 2.68, 4, 0.038),
      dryStoneMat
    );
    dryCourseUpper.position.y = 1.015;
    dryCourseUpper.castShadow = true;
    dryCourseUpper.receiveShadow = true;
    plinthGroup.add(dryCourseUpper);

    // Honed, softly beveled Paros marble cap slab (top surface exact y = 1.32)
    const capSlab = new THREE.Mesh(
      new RoundedBoxGeometry(2.8, 0.11, 2.8, 5, 0.03),
      dryStoneMat
    );
    capSlab.position.y = 1.265;
    capSlab.castShadow = true;
    capSlab.receiveShadow = true;
    plinthGroup.add(capSlab);

    // Editorial Micro-Details on the sunlit limestone corner: two smooth sea-worn Aegean pebbles!
    const pebbleMat1 = new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      color: new THREE.Color('#dbd4c6'),
      roughness: 0.56,
    });
    const pebbleMat2 = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6f8590'),
      roughness: 0.38,
    });
    const makePebble = (px: number, pz: number, sx: number, sy: number, sz: number, mat: THREE.Material) => {
      const geo = new THREE.IcosahedronGeometry(0.14, 3);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const warp = 1 + Math.sin(vx * 11 + vz * 9) * 0.08;
        pos.setXYZ(i, vx * sx * warp, vy * sy, vz * sz * warp);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(px, 1.32 + sy * 0.09, pz);
      mesh.rotation.y = px * 2.1;
      mesh.castShadow = true;
      return mesh;
    };
    plinthGroup.add(makePebble(-0.98, 0.88, 1.25, 0.52, 0.95, pebbleMat1));
    plinthGroup.add(makePebble(-0.78, 1.04, 0.82, 0.44, 0.72, pebbleMat2));

    // Animated GLSL water caustic light projections dancing across the limestone sides & top
    this.causticMat = createStoneCausticsMaterial();
    const frontCaustics = new THREE.Mesh(new THREE.PlaneGeometry(2.68, 1.05), this.causticMat);
    frontCaustics.position.set(0, 0.66, 1.405);
    plinthGroup.add(frontCaustics);

    const topCaustics = new THREE.Mesh(new THREE.PlaneGeometry(2.72, 2.72), this.causticMat);
    topCaustics.rotation.x = -Math.PI / 2;
    topCaustics.position.set(0, 1.325, 0);
    plinthGroup.add(topCaustics);

    this.group.add(plinthGroup);

    // 4. SCULPTURAL CYCLADIC SEA PAVILION (beveled whitewashed arch + shadow wing + stone sea steps!)
    const pavilionGroup = new THREE.Group();
    pavilionGroup.position.set(6.9, 0, -15.5);
    pavilionGroup.rotation.y = -0.28;

    const archShape = new THREE.Shape();
    const outerW = 3.75;
    const outerH = 8.4;
    const innerR = 2.05;
    const springY = 4.95;

    archShape.moveTo(-outerW, -2.2);
    archShape.lineTo(-outerW, outerH);
    archShape.lineTo(outerW, outerH);
    archShape.lineTo(outerW, -2.2);
    archShape.lineTo(innerR, -2.2);
    archShape.lineTo(innerR, springY);
    archShape.absarc(0, springY, innerR, 0, Math.PI, false);
    archShape.lineTo(-innerR, -2.2);
    archShape.closePath();

    const archGeo = new THREE.ExtrudeGeometry(archShape, {
      depth: 1.35,
      bevelEnabled: true,
      bevelThickness: 0.22,
      bevelSize: 0.18,
      bevelSegments: 6,
      curveSegments: 40,
    });
    // Align origin horizontally, keep world y=0 right at the sea surface!
    archGeo.translate(0, 0, -0.675);

    const cycladicArch = new THREE.Mesh(archGeo, limePlasterMat);
    cycladicArch.position.y = -0.35;
    cycladicArch.castShadow = true;
    cycladicArch.receiveShadow = true;
    pavilionGroup.add(cycladicArch);

    // Perpendicular stepped Cycladic shadow wall extending right-rear (classic Paros/Santorini shadow geometry!)
    const sideWing = new THREE.Mesh(
      new RoundedBoxGeometry(1.15, 6.2, 6.4, 5, 0.14),
      wingPlasterMat
    );
    sideWing.position.set(3.55, 2.3, -3.3);
    sideWing.castShadow = true;
    sideWing.receiveShadow = true;
    pavilionGroup.add(sideWing);

    // Stepped whitewashed stone sea-landing terrace emerging gently beside the right arch pier
    const terrace1 = new THREE.Mesh(
      new RoundedBoxGeometry(4.6, 1.3, 3.2, 4, 0.12),
      wingPlasterMat
    );
    terrace1.position.set(4.5, 0.22, -0.5);
    pavilionGroup.add(terrace1);

    // Wet darkened tidal base masonry collars + visible white lapping sea-foam collar right above wave height
    const softFoamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color('#eef7fc') } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float d = length((vUv - 0.5) * 2.0);
          float ring = smoothstep(1.0, 0.45, d) * smoothstep(0.15, 0.62, d);
          gl_FragColor = vec4(uColor, ring * 0.58);
        }
      `,
    });

    for (const px of [-2.9, 2.9]) {
      const tidalBand = new THREE.Mesh(
        new RoundedBoxGeometry(1.96, 0.62, 1.82, 3, 0.08),
        wetStoneMat
      );
      tidalBand.position.set(px, 0.12, 0);
      pavilionGroup.add(tidalBand);

      const foam = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.6), softFoamMat);
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(px, 0.13, 0);
      pavilionGroup.add(foam);
    }

    this.group.add(pavilionGroup);

    // 5. Distant Hazy Cycladic Island Silhouette + Minimalist White Sailboat Far on the Aegean Horizon!
    const islandMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uColor: { value: new THREE.Color('#7aa2ba') },
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float ridge = 0.05
            + exp(-pow((vUv.x - 0.72) * 5.0, 2.0)) * 0.28
            + exp(-pow((vUv.x - 0.56) * 4.2, 2.0)) * 0.16
            + exp(-pow((vUv.x - 0.18) * 3.8, 2.0)) * 0.11;
          float mask = smoothstep(ridge + 0.015, ridge - 0.015, vUv.y) * smoothstep(0.0, 0.05, vUv.y);
          float fade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          gl_FragColor = vec4(uColor, mask * fade * 0.45);
          #include <colorspace_fragment>
        }
      `,
    });
    const islandHorizon = new THREE.Mesh(new THREE.PlaneGeometry(96, 12), islandMat);
    islandHorizon.position.set(0, 4.8, -56);
    this.group.add(islandHorizon);

    // Crisp minimalist Cycladic white sloop framed squarely inside the semicircular arch opening!
    this.sailboatGroup = new THREE.Group();
    this.sailboatGroup.position.set(8.8, 0.12, -22.5);
    this.sailboatGroup.rotation.y = -0.22;

    // Graceful tapered nautical hull profile (sleek flared bow & stern shear)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.95, 0.22);
    hullShape.lineTo(0.95, 0.24);
    hullShape.quadraticCurveTo(0.86, 0.02, 0.68, -0.02);
    hullShape.lineTo(-0.78, -0.02);
    hullShape.quadraticCurveTo(-0.92, 0.04, -0.95, 0.22);
    const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    hullGeo.translate(0, 0, -0.18);
    const hull = new THREE.Mesh(
      hullGeo,
      new THREE.MeshStandardMaterial({ color: 0x1c3447, roughness: 0.42 })
    );

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(1.88, 0.055, 0.38),
      new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.52 })
    );
    deck.position.y = 0.24;

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.028, 2.65, 8),
      new THREE.MeshStandardMaterial({ color: 0xd9d4cb, metalness: 0.5, roughness: 0.4 })
    );
    mast.position.set(-0.08, 1.54, 0);

    // Subtle wind-bellied curved mainsail & jib so sunlight creates natural soft curvature shading
    const mainSailShape = new THREE.Shape();
    mainSailShape.moveTo(0, 0);
    mainSailShape.lineTo(1.12, 0.06);
    mainSailShape.quadraticCurveTo(0.42, 1.35, 0, 2.52);
    mainSailShape.closePath();
    const mainSailGeo = new THREE.ShapeGeometry(mainSailShape, 12);
    const msPos = mainSailGeo.attributes.position;
    for (let i = 0; i < msPos.count; i++) {
      const sx = msPos.getX(i);
      const sy = msPos.getY(i);
      msPos.setZ(i, Math.sin(Math.min(1, sx) * Math.PI) * Math.sin(Math.min(1, sy / 2.5) * Math.PI) * 0.16);
    }
    mainSailGeo.computeVertexNormals();

    const sailMat = new THREE.MeshStandardMaterial({
      color: 0xf7f4ed,
      emissive: new THREE.Color('#dbd6cc'),
      emissiveIntensity: 0.16,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const mainSail = new THREE.Mesh(mainSailGeo, sailMat);
    mainSail.position.set(-0.06, 0.3, 0);

    const jibShape = new THREE.Shape();
    jibShape.moveTo(-0.14, 0.06);
    jibShape.lineTo(-0.92, 0.0);
    jibShape.lineTo(-0.14, 2.02);
    jibShape.closePath();
    const jib = new THREE.Mesh(new THREE.ShapeGeometry(jibShape), sailMat);
    jib.position.set(-0.02, 0.3, 0);

    // Rippled soft vertical reflection beneath the hull and sails directly on the Aegean water!
    const boatReflMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSailCol: { value: new THREE.Color('#e8f3f9') },
        uHullCol: { value: new THREE.Color('#132c40') },
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uSailCol, uHullCol;
        varying vec2 vUv;
        void main() {
          float stripes = 0.55 + 0.45 * sin(vUv.y * 38.0);
          float hullBand = smoothstep(0.24, 0.04, vUv.y) * smoothstep(0.0, 0.06, vUv.y);
          float sailBand = smoothstep(0.18, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
          float horiz = smoothstep(0.0, 0.32, vUv.x) * smoothstep(1.0, 0.68, vUv.x);
          vec3 col = mix(uSailCol, uHullCol, hullBand * 0.85);
          float alpha = (hullBand * 0.45 + sailBand * 0.32) * horiz * stripes;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const boatRefl = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.6), boatReflMat);
    boatRefl.rotation.x = -Math.PI / 2;
    boatRefl.position.set(0.02, -0.02, 1.9);

    this.sailboatGroup.add(hull, deck, mast, mainSail, jib, boatRefl);
    this.group.add(this.sailboatGroup);

    // 6. PARTICLE SYSTEM 2.0 — Multi-layer shimmering Aegean sea-spray & sunlit horizon mist
    const seaSpray = createAtmosphereField2({
      species: 'sea-mist',
      count: Math.round(130 * ctx.quality.particleMultiplier),
      bounds: [15, 6.5, 10],
      center: [0, 2.8, -2.5],
      color: '#e3f6ff',
      secondaryColor: '#fff9e6',
      size: 15,
      opacity: 0.34,
      speed: 0.2,
      lightFocus: [-1.5, 3.2, -1.0],
      lightRadius: 7.5,
    });
    const foregroundSpray = createAtmosphereField2({
      species: 'sea-mist',
      count: Math.round(45 * ctx.quality.particleMultiplier),
      bounds: [10, 5.2, 5.0],
      center: [0, 2.4, 3.8],
      color: '#ffffff',
      secondaryColor: '#bce8fa',
      size: 18,
      opacity: 0.24,
      speed: 0.15,
      lightFocus: [0, 2.6, 1.5],
      lightRadius: 6.0,
    });
    this.mistFields.push(seaSpray, foregroundSpray);
    this.group.add(seaSpray.points, foregroundSpray.points);

    // Constant NUM_POINT_LIGHTS=3 across all worlds (eliminates bottle shader recompile on world transitions)
    for (let i = 0; i < 3; i++) {
      const dummyLight = new THREE.PointLight('#000000', 0, 0.01);
      dummyLight.position.set(0, -100, 0);
      this.group.add(dummyLight);
    }
  }

  public update(
    _dt: number,
    elapsed: number,
    pointer: { x: number; y: number },
    revealFactor: number,
    camVelX = 0
  ): void {
    if (this.waterMat) {
      this.waterMat.uniforms.uTime.value = elapsed;
    }
    if (this.causticMat) {
      this.causticMat.uniforms.uTime.value = elapsed;
      this.causticMat.uniforms.uOpacity.value = 0.24 * (1 - revealFactor * 0.45);
    }
    const fade = 1 - revealFactor * 0.45;
    for (const mf of this.mistFields) {
      mf.update(elapsed, pointer.x, pointer.y, camVelX, fade);
    }
    if (this.sailboatGroup) {
      this.sailboatGroup.position.x = 8.95 + Math.sin(elapsed * 0.055) * 0.65;
      this.sailboatGroup.rotation.z = Math.sin(elapsed * 0.9) * 0.03;
      this.sailboatGroup.position.y = 0.14 + Math.sin(elapsed * 1.2) * 0.035;
    }
  }

  public dispose(): void {
    this.textures.forEach((t) => t.dispose());
    this.textures = [];
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
