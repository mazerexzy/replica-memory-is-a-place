import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SceneWorld, SceneWorldContext, WorldCameraPose, WorldLightConfig } from '../../types';
import {
  makeBrushedMetalRoughness,
  makeConcreteTextures,
  makeTravertineTextures,
} from '../../utils/textures';
import { createVolumetricRayMaterial } from '../../shaders/volumetricLight';
import {
  createAtmosphereField2,
  type AtmosphereFieldHandle,
} from '../../shaders/particles2';

/**
 * THE MEMORY ROOM — First Screen (Photorealistic Architectural Overhaul)
 * Tadao Ando-inspired brutalist concrete gallery with 1024px tangent-space PBR normals,
 * chamfered formwork architecture, recessed bronze floor expansion inlays,
 * a sculpted fluted Roman travertine monolith pedestal with engraved brass gallery plaque,
 * and a distant monolithic gallery bench for authentic spatial scale.
 */
export class MemoryRoomWorld implements SceneWorld {
  public readonly id = 'memory-room' as const;
  public readonly group = new THREE.Group();
  public readonly bottleAnchor = new THREE.Vector3(0, 1.5, 0);
  public readonly bottleRotationY = -0.14;
  public readonly theme = 'light' as const;

  public readonly defaultCamera: WorldCameraPose = {
    position: [-1.15, 3.55, 11.9],
    target: [-1.28, 3.12, 0],
    fov: 31,
  };

  public readonly lighting: WorldLightConfig = {
    bgColor: '#aba69d',
    fogColor: '#b3aea5',
    fogDensity: 0.02,
    ambientColor: '#dad5cb',
    ambientIntensity: 0.56,
    keyColor: '#fff1d6',
    keyIntensity: 1.75,
    keyPosition: [-10.5, 11.5, 5.8],
    rimColor: '#e6e0d5',
    rimIntensity: 0.68,
    rimPosition: [7.8, 5.5, -6.5],
    fillColor: '#cfc9be',
    fillIntensity: 0.36,
    exposure: 1.02,
    bloomStrength: 0.06,
    bloomThreshold: 1.45,
    grainAmount: 0.022,
  };

  private rayMaterials: THREE.ShaderMaterial[] = [];
  private sunPatchMat: THREE.ShaderMaterial | null = null;
  private dustFields: AtmosphereFieldHandle[] = [];
  private wallPatchMesh: THREE.Mesh | null = null;
  private floorPatchMesh: THREE.Mesh | null = null;
  private fgLeftPier: THREE.Mesh | null = null;
  private fgRightPier: THREE.Mesh | null = null;
  private textures: THREE.Texture[] = [];

  public init(ctx: SceneWorldContext): void {
    this.group.name = 'MemoryRoomWorld';

    // 1. High-Res 1024px Tangent-Space PBR Texture Sets
    const concreteWallTex = makeConcreteTextures('#b6b1a7', 0.92, 3, 1.5);
    const concreteFloorTex = makeConcreteTextures('#a49f96', 0.72, 4, 4);
    const travertineTex = makeTravertineTextures('#c6bfb3', 1.4, 1.4);
    const travertineCapTex = makeTravertineTextures('#d1cabd', 1.1, 1.1);
    const brushedMetalRough = makeBrushedMetalRoughness();

    this.textures.push(
      concreteWallTex.map,
      concreteWallTex.normalMap,
      concreteWallTex.roughnessMap,
      concreteFloorTex.map,
      concreteFloorTex.normalMap,
      concreteFloorTex.roughnessMap,
      travertineTex.map,
      travertineTex.normalMap,
      travertineTex.roughnessMap,
      travertineCapTex.map,
      travertineCapTex.normalMap,
      travertineCapTex.roughnessMap
    );

    const wallMat = new THREE.MeshStandardMaterial({
      map: concreteWallTex.map,
      normalMap: concreteWallTex.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: concreteWallTex.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.34,
    });

    const deepConcreteMat = new THREE.MeshStandardMaterial({
      map: concreteWallTex.map,
      normalMap: concreteWallTex.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      color: new THREE.Color('#979288'),
      roughnessMap: concreteWallTex.roughnessMap,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.28,
    });

    const floorMat = new THREE.MeshStandardMaterial({
      map: concreteFloorTex.map,
      normalMap: concreteFloorTex.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: concreteFloorTex.roughnessMap,
      roughness: 0.62,
      metalness: 0.04,
      envMapIntensity: 0.48,
    });

    const plinthMat = new THREE.MeshStandardMaterial({
      map: travertineTex.map,
      normalMap: travertineTex.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: travertineTex.roughnessMap,
      roughness: 0.76,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });

    const plinthCapMat = new THREE.MeshStandardMaterial({
      map: travertineCapTex.map,
      normalMap: travertineCapTex.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: travertineCapTex.roughnessMap,
      roughness: 0.58,
      metalness: 0.03,
      envMapIntensity: 0.52,
    });

    const patinaBronzeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4d4438'),
      metalness: 0.86,
      roughness: 0.32,
      roughnessMap: brushedMetalRough,
      envMapIntensity: 1.25,
    });

    const darkShadowMat = new THREE.MeshStandardMaterial({
      color: 0x1e1c1a,
      roughness: 0.88,
      metalness: 0.14,
    });

    // 2. Vast Honed Concrete Gallery Floor with Recessed Architectural Brass Expansion Strips
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    for (const gx of [-8.4, -2.8, 2.8, 8.4]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.008, 36), patinaBronzeMat);
      strip.position.set(gx, 0.004, -2);
      this.group.add(strip);
    }
    for (const gz of [-8.4, -2.8, 2.8, 8.4]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(36, 0.008, 0.025), patinaBronzeMat);
      strip.position.set(0, 0.004, gz);
      this.group.add(strip);
    }

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), deepConcreteMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 14.2;
    this.group.add(ceiling);

    // 3. Monumental Board-Formed Rear Wall & Recessed Shadow Gallery Architecture
    const rearWall = new THREE.Mesh(new THREE.PlaneGeometry(46, 16), wallMat);
    rearWall.position.set(0, 8, -11.5);
    rearWall.receiveShadow = true;
    this.group.add(rearWall);

    // Architectural recessed dark bronze baseboard shadow channel
    const shadowRevealStrip = new THREE.Mesh(new THREE.BoxGeometry(46, 0.16, 0.28), darkShadowMat);
    shadowRevealStrip.position.set(0, 0.08, -11.38);
    this.group.add(shadowRevealStrip);

    const baseboardTrim = new THREE.Mesh(new THREE.BoxGeometry(46, 0.022, 0.3), patinaBronzeMat);
    baseboardTrim.position.set(0, 0.17, -11.36);
    this.group.add(baseboardTrim);

    // Beveled monolithic concrete gallery buttress on far right (chamfered architectural edge!)
    const rearRightButtress = new THREE.Mesh(
      new RoundedBoxGeometry(8.6, 15.2, 2.4, 3, 0.06),
      deepConcreteMat
    );
    rearRightButtress.position.set(11.8, 7.6, -10.35);
    rearRightButtress.castShadow = true;
    rearRightButtress.receiveShadow = true;
    this.group.add(rearRightButtress);

    // Subtle stepped architectural museum bench in the distant right-rear shadow bay (adds real scale)
    const benchGroup = new THREE.Group();
    benchGroup.position.set(5.4, 0, -9.4);
    const benchSeat = new THREE.Mesh(
      new RoundedBoxGeometry(3.8, 0.16, 0.92, 4, 0.03),
      plinthCapMat
    );
    benchSeat.position.y = 0.62;
    benchSeat.castShadow = true;
    benchSeat.receiveShadow = true;
    benchGroup.add(benchSeat);
    for (const lx of [-1.42, 1.42]) {
      const leg = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.56, 0.78, 3, 0.02), plinthMat);
      leg.position.set(lx, 0.28, 0);
      leg.castShadow = true;
      leg.receiveShadow = true;
      benchGroup.add(leg);
      // Tight grounding contact shadow strip directly beneath each travertine leg
      const legAO = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.96),
        new THREE.MeshBasicMaterial({ color: 0x181614, transparent: true, opacity: 0.38, depthWrite: false })
      );
      legAO.rotation.x = -Math.PI / 2;
      legAO.position.set(lx, 0.008, 0);
      benchGroup.add(legAO);
    }
    this.group.add(benchGroup);

    // Cantilevered upper gallery concrete beam (beveled)
    const overheadBeam = new THREE.Mesh(
      new RoundedBoxGeometry(44, 2.2, 2.8, 3, 0.05),
      deepConcreteMat
    );
    overheadBeam.position.set(0, 12.9, -4.6);
    overheadBeam.castShadow = true;
    this.group.add(overheadBeam);

    // Left clerestory skylight embrasure (beveled concrete piers far outside left typography)
    const leftWallFront = new THREE.Mesh(
      new RoundedBoxGeometry(1.8, 15, 13, 3, 0.05),
      deepConcreteMat
    );
    leftWallFront.position.set(-12.6, 7.5, 9.5);
    leftWallFront.receiveShadow = true;
    this.group.add(leftWallFront);

    const leftWallBack = new THREE.Mesh(
      new RoundedBoxGeometry(1.8, 15, 14, 3, 0.05),
      deepConcreteMat
    );
    leftWallBack.position.set(-12.6, 7.5, -11.5);
    leftWallBack.receiveShadow = true;
    this.group.add(leftWallBack);

    const windowGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fff7e8').multiplyScalar(1.25),
      toneMapped: false,
    });
    const windowAperture = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 11.0), windowGlowMat);
    windowAperture.position.set(-13.2, 8.6, -1.0);
    windowAperture.rotation.y = Math.PI / 2;
    this.group.add(windowAperture);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(44, 16), deepConcreteMat);
    rightWall.position.set(15.2, 8, -2);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.receiveShadow = true;
    this.group.add(rightWall);

    // 3b. Foreground Architectural Concrete Portal Piers (peripheral 3-plane parallax, clear of Reveal inspect!)
    const fgLeftPier = new THREE.Mesh(
      new RoundedBoxGeometry(0.85, 15, 1.2, 2, 0.04),
      deepConcreteMat
    );
    fgLeftPier.position.set(-5.55, 7.5, 5.2);
    this.fgLeftPier = fgLeftPier;
    this.group.add(fgLeftPier);

    const fgRightPier = new THREE.Mesh(
      new RoundedBoxGeometry(0.95, 15, 1.4, 2, 0.04),
      deepConcreteMat
    );
    fgRightPier.position.set(3.25, 7.5, 5.2);
    this.fgRightPier = fgRightPier;
    this.group.add(fgRightPier);

    // 4. Sculpted Warm Architectural Daylight Projection Patch BEHIND Bottle
    const sunPatchMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color('#fff2d6') },
        uIntensity: { value: 0.22 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float sx = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.90, vUv.x);
          float sy = smoothstep(0.0, 0.09, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
          float falloff = mix(1.0, 0.42, vUv.x);
          float a = sx * sy * falloff * uIntensity;
          gl_FragColor = vec4(uColor * a, a);
        }
      `,
    });
    this.sunPatchMat = sunPatchMat;

    const wallSunPatch = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 9.6), sunPatchMat);
    wallSunPatch.position.set(1.1, 4.9, -11.42);
    wallSunPatch.rotation.z = -0.14;
    this.wallPatchMesh = wallSunPatch;
    this.group.add(wallSunPatch);

    const floorSunPatch = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 5.4), sunPatchMat);
    floorSunPatch.rotation.x = -Math.PI / 2;
    floorSunPatch.rotation.z = -0.22;
    floorSunPatch.position.set(1.2, 0.015, -1.6);
    this.floorPatchMesh = floorSunPatch;
    this.group.add(floorSunPatch);

    // 5. SCULPTED FLUTED ROMAN TRAVERTINE MONOLITH PEDESTAL (bottle rests cleanly at y = 1.50)
    const plinthGroup = new THREE.Group();

    // Wide beveled architectural gallery floor dais
    const stepSlab = new THREE.Mesh(
      new RoundedBoxGeometry(5.5, 0.075, 5.5, 4, 0.018),
      floorMat
    );
    stepSlab.position.y = 0.0375;
    stepSlab.receiveShadow = true;
    plinthGroup.add(stepSlab);

    // Hairline patina-bronze inlay framing the floor dais
    const daisTrim = new THREE.Mesh(new THREE.BoxGeometry(5.54, 0.014, 5.54), patinaBronzeMat);
    daisTrim.position.y = 0.012;
    plinthGroup.add(daisTrim);

    // Floating recessed dark bronze shadow gap
    const shadowReveal = new THREE.Mesh(
      new RoundedBoxGeometry(2.08, 0.14, 2.08, 3, 0.012),
      darkShadowMat
    );
    shadowReveal.position.y = 0.075 + 0.07;
    shadowReveal.castShadow = true;
    plinthGroup.add(shadowReveal);

    // Recessed travertine plinth core (y = 0.21..1.37)
    const coreH = 1.16;
    const shaftCore = new THREE.Mesh(
      new RoundedBoxGeometry(2.38, coreH, 2.38, 3, 0.02),
      plinthMat
    );
    shaftCore.position.y = 0.21 + coreH * 0.5;
    shaftCore.castShadow = true;
    shaftCore.receiveShadow = true;
    plinthGroup.add(shaftCore);

    // Sculpted vertical architectural Roman travertine flutes wrapped cleanly around all 4 sides!
    const flutesPerSide = 11;
    const fluteGeo = new THREE.CylinderGeometry(0.068, 0.068, coreH - 0.02, 10);
    const flutes = new THREE.InstancedMesh(fluteGeo, plinthMat, flutesPerSide * 4);
    flutes.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let fi = 0;
    const span = 2.08;
    const faceOffset = 1.185;
    const fluteY = 0.21 + coreH * 0.5;
    for (let i = 0; i < flutesPerSide; i++) {
      const t = -span / 2 + (i / (flutesPerSide - 1)) * span;
      // Front (+Z)
      dummy.position.set(t, fluteY, faceOffset);
      dummy.updateMatrix();
      flutes.setMatrixAt(fi++, dummy.matrix);
      // Back (-Z)
      dummy.position.set(t, fluteY, -faceOffset);
      dummy.updateMatrix();
      flutes.setMatrixAt(fi++, dummy.matrix);
      // Left (-X)
      dummy.position.set(-faceOffset, fluteY, t);
      dummy.updateMatrix();
      flutes.setMatrixAt(fi++, dummy.matrix);
      // Right (+X)
      dummy.position.set(faceOffset, fluteY, t);
      dummy.updateMatrix();
      flutes.setMatrixAt(fi++, dummy.matrix);
    }
    flutes.instanceMatrix.needsUpdate = true;
    plinthGroup.add(flutes);

    // Sculpted corner architectural pilasters on the 4 corners of the fluted pedestal
    const cornerGeo = new RoundedBoxGeometry(0.16, coreH, 0.16, 3, 0.02);
    for (const cx of [-1.18, 1.18]) {
      for (const cz of [-1.18, 1.18]) {
        const corner = new THREE.Mesh(cornerGeo, plinthMat);
        corner.position.set(cx, fluteY, cz);
        corner.castShadow = true;
        corner.receiveShadow = true;
        plinthGroup.add(corner);
      }
    }

    // Precision brushed-bronze architectural shadow collar right under the travertine cap
    const bronzeCollar = new THREE.Mesh(
      new RoundedBoxGeometry(2.44, 0.036, 2.44, 2, 0.008),
      patinaBronzeMat
    );
    bronzeCollar.position.y = 1.385;
    plinthGroup.add(bronzeCollar);

    // Heavy beveled Roman travertine cap slab (exact top y = 1.50!)
    const cap = new THREE.Mesh(
      new RoundedBoxGeometry(2.64, 0.1, 2.64, 5, 0.024),
      plinthCapMat
    );
    cap.position.y = 1.45;
    cap.castShadow = true;
    cap.receiveShadow = true;
    plinthGroup.add(cap);

    // Subtle inlaid brushed-brass museum specimen plaque on front-left bevel of plinth cap
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.11), patinaBronzeMat);
    plaque.position.set(-0.82, 1.498, 1.16);
    plinthGroup.add(plaque);

    this.group.add(plinthGroup);

    // 6. Volumetric Daylight Shafts — strictly BEHIND the bottle (z = -2.6..-4.8)
    const rayConfigs = [
      { w: 4.8, h: 17.5, pos: [-2.8, 7.2, -2.6], rotZ: 0.56, rotY: 0.12, opacity: 0.068 },
      { w: 3.1, h: 16.0, pos: [-0.8, 6.8, -3.8], rotZ: 0.54, rotY: -0.1, opacity: 0.055 },
      { w: 2.4, h: 15.0, pos: [-5.2, 7.6, -4.8], rotZ: 0.58, rotY: 0.05, opacity: 0.048 },
    ];

    for (const rc of rayConfigs) {
      const mat = createVolumetricRayMaterial('#fff3dc', rc.opacity);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(rc.w, rc.h, 1, 1), mat);
      plane.position.set(rc.pos[0], rc.pos[1], rc.pos[2]);
      plane.rotation.set(0, rc.rotY, rc.rotZ);
      plane.renderOrder = 3;
      this.rayMaterials.push(mat);
      this.group.add(plane);
    }

    // 7. PARTICLE SYSTEM 2.0 — Dual-layer sunlit architectural dust (beam scatter + foreground bokeh)
    const beamDust = createAtmosphereField2({
      species: 'sun-dust',
      count: Math.round(130 * ctx.quality.particleMultiplier),
      bounds: [11, 8.2, 6.5],
      center: [-0.8, 4.5, -2.2],
      color: '#fff5e0',
      secondaryColor: '#e8decb',
      size: 15,
      opacity: 0.38,
      speed: 0.13,
      lightFocus: [-0.4, 3.6, -1.2],
      lightRadius: 5.8,
    });
    const foregroundDust = createAtmosphereField2({
      species: 'sun-dust',
      count: Math.round(55 * ctx.quality.particleMultiplier),
      bounds: [10, 6.0, 5.5],
      center: [-0.5, 3.2, 3.8],
      color: '#fff9ed',
      secondaryColor: '#dfd8cc',
      size: 18,
      opacity: 0.26,
      speed: 0.09,
      lightFocus: [0.0, 3.2, 0.5],
      lightRadius: 6.5,
    });
    this.dustFields.push(beamDust, foregroundDust);
    this.group.add(beamDust.points, foregroundDust.points);

    // Maintain constant NUM_POINT_LIGHTS=3 across all 5 worlds so Three.js never recompiles bottle shaders on switch!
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
    // Organic passing-cloud sunlight breathing across the concrete gallery
    const cloudBreath = 0.92 + 0.1 * Math.sin(elapsed * 0.28) + 0.04 * Math.cos(elapsed * 0.61);

    const baseOps = [0.068, 0.055, 0.048];
    for (let i = 0; i < this.rayMaterials.length; i++) {
      this.rayMaterials[i].uniforms.uTime.value = elapsed + i * 2.1;
      this.rayMaterials[i].uniforms.uOpacity.value =
        baseOps[i] * cloudBreath * (1 - revealFactor * 0.72);
    }

    if (this.sunPatchMat) {
      this.sunPatchMat.uniforms.uIntensity.value = 0.22 * cloudBreath * (1 - revealFactor * 0.45);
    }

    const dustFade = 1 - revealFactor * 0.5;
    for (const df of this.dustFields) {
      df.update(elapsed, pointer.x, pointer.y, camVelX, dustFade);
    }

    const sunDrift = Math.sin(elapsed * 0.15) * 0.14;
    if (this.wallPatchMesh) {
      this.wallPatchMesh.position.x = 1.1 + sunDrift;
    }
    if (this.floorPatchMesh) {
      this.floorPatchMesh.position.x = 1.2 + sunDrift * 0.85;
    }

    // Smoothly part foreground framing piers completely clear of Reveal inspect camera sightline
    if (this.fgLeftPier && this.fgRightPier) {
      const clearOffset = revealFactor * 4.4;
      this.fgLeftPier.position.x = -5.55 - clearOffset;
      this.fgRightPier.position.x = 3.25 + clearOffset;
      const showPiers = revealFactor < 0.88;
      this.fgLeftPier.visible = showPiers;
      this.fgRightPier.visible = showPiers;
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
