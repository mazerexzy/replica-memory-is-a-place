import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SceneWorld, SceneWorldContext, WorldCameraPose, WorldLightConfig } from '../../types';
import {
  makeBrushedMetalRoughness,
  makeLinenFabricTextures,
  makeParquetTextures,
  makePlasterTextures,
  makeTravertineTextures,
} from '../../utils/textures';
import { createVolumetricRayMaterial } from '../../shaders/volumetricLight';
import { createSheerCurtainMaterial } from '../../shaders/fabric';
import {
  createAtmosphereField2,
  type AtmosphereFieldHandle,
} from '../../shaders/particles2';

/**
 * WORLD 04 — LAZY SUNDAY MORNING (Florence, 2003 — Photorealistic Florentine Loft Overhaul)
 * 1024px bleached European white-oak parquet floorboards, smooth hand-troweled Venetian plaster
 * with classic minimalist Florentine boiserie wall moldings, deep chamfered Italian French
 * casement windows with honed marble sill & brass espagnolette latch, bronze curtain rings &
 * finial rod brackets above GLSL billowing sheer curtains, sculpted travertine fluted bedside
 * monolith with hand-thrown stoneware espresso cup/saucer & linen-bound book, and a tousled
 * woven-flax linen bed with folded oatmeal waffle throw & Oxford-border pillows.
 */
export class LazySundayMorningWorld implements SceneWorld {
  public readonly id = 'lazy-sunday' as const;
  public readonly group = new THREE.Group();
  public readonly bottleAnchor = new THREE.Vector3(0, 1.45, 0);
  public readonly bottleRotationY = -0.14;
  public readonly theme = 'light' as const;

  public readonly defaultCamera: WorldCameraPose = {
    position: [-1.1, 3.46, 11.6],
    target: [-1.22, 3.04, 0],
    fov: 31,
  };

  public readonly lighting: WorldLightConfig = {
    bgColor: '#cfc9bf',
    fogColor: '#d9d3c9',
    fogDensity: 0.017,
    ambientColor: '#f2ece2',
    ambientIntensity: 0.62,
    keyColor: '#fff5e0',
    keyIntensity: 1.68,
    keyPosition: [-9.8, 10.6, 5.2],
    rimColor: '#eae3d6',
    rimIntensity: 0.64,
    rimPosition: [7.5, 5.2, -6.8],
    fillColor: '#dcd6cb',
    fillIntensity: 0.36,
    exposure: 0.99,
    bloomStrength: 0.05,
    bloomThreshold: 1.55,
    grainAmount: 0.02,
  };

  private curtainMaterials: THREE.ShaderMaterial[] = [];
  private rayMaterials: THREE.ShaderMaterial[] = [];
  private dustFields: AtmosphereFieldHandle[] = [];
  private duvetMesh: THREE.Mesh | null = null;
  private sunPatchMesh: THREE.Mesh | null = null;
  private textures: THREE.Texture[] = [];

  public init(ctx: SceneWorldContext): void {
    this.group.name = 'LazySundayMorningWorld';

    // 1. 1024px Tangent-Space PBR Florentine Plaster, Bleached Oak Parquet, Travertine & Woven Flax Linen
    const plasterTex = makePlasterTextures('#ded8ce', 1.6, 1.2);
    const parquetTex = makeParquetTextures('#ccc4b5', 3.4, 3.4);
    const travertineTex = makeTravertineTextures('#d2cbc0', 1.3, 1.3);
    const linenTex = makeLinenFabricTextures('#e6e1d7', 10, 10);
    const throwTex = makeLinenFabricTextures('#c2b7a5', 14, 14);
    const brushedRough = makeBrushedMetalRoughness();

    this.textures.push(
      plasterTex.map,
      plasterTex.normalMap,
      plasterTex.roughnessMap,
      parquetTex.map,
      parquetTex.normalMap,
      parquetTex.roughnessMap,
      travertineTex.map,
      travertineTex.normalMap,
      travertineTex.roughnessMap,
      linenTex.map,
      linenTex.normalMap,
      linenTex.roughnessMap,
      throwTex.map,
      throwTex.normalMap,
      throwTex.roughnessMap
    );

    const plasterMat = new THREE.MeshStandardMaterial({
      map: plasterTex.map,
      normalMap: plasterTex.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: plasterTex.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.3,
    });

    const moldingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d2ccc2'),
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.34,
    });

    const shadedPlasterMat = new THREE.MeshStandardMaterial({
      map: plasterTex.map,
      color: new THREE.Color('#c2bcb1'),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });

    const floorMat = new THREE.MeshStandardMaterial({
      map: parquetTex.map,
      normalMap: parquetTex.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: parquetTex.roughnessMap,
      roughness: 0.64,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });

    const travertineMat = new THREE.MeshStandardMaterial({
      map: travertineTex.map,
      normalMap: travertineTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: travertineTex.roughnessMap,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.46,
    });

    const bronzeHardwareMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8e7a5e'),
      metalness: 0.86,
      roughness: 0.34,
      roughnessMap: brushedRough,
      envMapIntensity: 1.15,
    });

    const windowTimberMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c4bdb0'),
      roughness: 0.74,
      metalness: 0.04,
      envMapIntensity: 0.38,
    });

    const linenBedMat = new THREE.MeshPhysicalMaterial({
      map: linenTex.map,
      normalMap: linenTex.normalMap,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughnessMap: linenTex.roughnessMap,
      roughness: 0.96,
      metalness: 0,
      sheen: 0.45,
      sheenColor: new THREE.Color('#fffdf8'),
      sheenRoughness: 0.85,
      envMapIntensity: 0.26,
    });

    const throwBlanketMat = new THREE.MeshPhysicalMaterial({
      map: throwTex.map,
      normalMap: throwTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.97,
      metalness: 0,
      sheen: 0.35,
      sheenColor: new THREE.Color('#efe9dd'),
      sheenRoughness: 0.9,
      envMapIntensity: 0.22,
    });

    // 2. Bleached European White-Oak Parquet Floor & Loft Ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), shadedPlasterMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 13.8;
    this.group.add(ceiling);

    // 3. Florentine Venetian Plaster Wall with Classic Minimalist Recessed Boiserie Moldings!
    const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(16, 14.5, 1.2), plasterMat);
    wallLeft.position.set(-9.2, 7.25, -10.2);
    wallLeft.receiveShadow = true;
    this.group.add(wallLeft);

    // Delicate European boiserie frame moldings on the left Florentine wall (quiet Parisian/Italian elegance!)
    const addBoiserieRect = (cx: number, cy: number, w: number, h: number) => {
      const t = 0.075;
      const d = 0.055;
      const top = new THREE.Mesh(new RoundedBoxGeometry(w, t, d, 2, 0.015), moldingMat);
      top.position.set(cx, cy + h / 2, -9.58);
      const bot = new THREE.Mesh(new RoundedBoxGeometry(w, t, d, 2, 0.015), moldingMat);
      bot.position.set(cx, cy - h / 2, -9.58);
      const lft = new THREE.Mesh(new RoundedBoxGeometry(t, h, d, 2, 0.015), moldingMat);
      lft.position.set(cx - w / 2, cy, -9.58);
      const rgt = new THREE.Mesh(new RoundedBoxGeometry(t, h, d, 2, 0.015), moldingMat);
      rgt.position.set(cx + w / 2, cy, -9.58);
      this.group.add(top, bot, lft, rgt);
    };
    addBoiserieRect(-5.6, 5.4, 5.2, 6.8);
    addBoiserieRect(-5.6, 1.15, 5.2, 1.15);

    // Tall stepped European architectural baseboard plinth along rear plaster wall
    const baseboardBody = new THREE.Mesh(
      new RoundedBoxGeometry(16.2, 0.34, 0.12, 2, 0.015),
      moldingMat
    );
    baseboardBody.position.set(-9.2, 0.17, -9.56);
    const baseboardCap = new THREE.Mesh(
      new RoundedBoxGeometry(16.2, 0.05, 0.16, 2, 0.015),
      moldingMat
    );
    baseboardCap.position.set(-9.2, 0.35, -9.54);
    this.group.add(baseboardBody, baseboardCap);

    const wallRight = new THREE.Mesh(new THREE.BoxGeometry(12, 14.5, 1.2), shadedPlasterMat);
    wallRight.position.set(13.8, 7.25, -10.2);
    wallRight.receiveShadow = true;
    this.group.add(wallRight);

    const wallHeader = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.2, 1.2), plasterMat);
    wallHeader.position.set(3.3, 12.6, -10.2);
    this.group.add(wallHeader);

    const wallSillBase = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.85, 1.3), plasterMat);
    wallSillBase.position.set(3.3, 0.425, -10.15);
    this.group.add(wallSillBase);

    // Honed beveled travertine Italian window sill ledge
    const windowSill = new THREE.Mesh(
      new RoundedBoxGeometry(9.5, 0.12, 1.65, 3, 0.025),
      travertineMat
    );
    windowSill.position.set(3.3, 0.91, -9.98);
    this.group.add(windowSill);

    // 4. Deep Chamfered Florentine French Window Casements + Brushed-Bronze Espagnolette Latch
    for (const jx of [-1.14, 7.74]) {
      const jamb = new THREE.Mesh(
        new RoundedBoxGeometry(0.2, 10.2, 0.34, 3, 0.025),
        windowTimberMat
      );
      jamb.position.set(jx, 5.95, -9.92);
      this.group.add(jamb);
    }

    const winCenterStile = new THREE.Mesh(
      new RoundedBoxGeometry(0.16, 10.2, 0.22, 3, 0.02),
      windowTimberMat
    );
    winCenterStile.position.set(3.3, 5.95, -9.96);
    this.group.add(winCenterStile);

    for (const wy of [4.2, 7.8]) {
      const muntin = new THREE.Mesh(
        new RoundedBoxGeometry(8.9, 0.1, 0.16, 2, 0.018),
        windowTimberMat
      );
      muntin.position.set(3.3, wy, -9.96);
      this.group.add(muntin);
    }

    // Fine brushed-bronze Italian casement espagnolette handle on center stile
    const latchPlate = new THREE.Mesh(
      new RoundedBoxGeometry(0.055, 0.28, 0.04, 2, 0.01),
      bronzeHardwareMat
    );
    latchPlate.position.set(3.26, 4.65, -9.82);
    const latchHandle = new THREE.Mesh(
      new RoundedBoxGeometry(0.04, 0.3, 0.045, 2, 0.012),
      bronzeHardwareMat
    );
    latchHandle.position.set(3.24, 4.5, -9.74);
    this.group.add(latchPlate, latchHandle);

    // Luminous warm golden-white Florentine morning sky outside the tall windows
    const morningSkyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color('#cfdbe3') },
        uMid: { value: new THREE.Color('#efeae0') },
        uWarm: { value: new THREE.Color('#fff5df') },
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uTop, uMid, uWarm;
        varying vec2 vUv;
        void main() {
          vec3 c = mix(uWarm, uMid, smoothstep(0.05, 0.55, vUv.y));
          c = mix(c, uTop, smoothstep(0.5, 0.95, vUv.y));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    const morningBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), morningSkyMat);
    morningBackdrop.position.set(3.3, 6.2, -14.8);
    this.group.add(morningBackdrop);

    // 5. Brushed-Bronze Curtain Rod, Architectural Brackets, Finials, Curtain Rings & GLSL Sheer Linen Curtains!
    const curtainRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 11.4, 16),
      bronzeHardwareMat
    );
    curtainRod.rotation.z = Math.PI / 2;
    curtainRod.position.set(3.3, 10.95, -9.08);
    this.group.add(curtainRod);

    for (const fx of [-2.42, 9.02]) {
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), bronzeHardwareMat);
      finial.position.set(fx, 10.95, -9.08);
      this.group.add(finial);
    }
    for (const bx of [-1.7, 3.3, 8.3]) {
      const bracket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.028, 0.65, 10),
        bronzeHardwareMat
      );
      bracket.rotation.x = Math.PI / 2;
      bracket.position.set(bx, 10.95, -9.38);
      this.group.add(bracket);
    }

    // 22 delicate hanging bronze curtain rings sliding along the top of both sheer curtains
    const ringGeo = new THREE.TorusGeometry(0.058, 0.012, 8, 16);
    const ringInst = new THREE.InstancedMesh(ringGeo, bronzeHardwareMat, 22);
    const rDummy = new THREE.Object3D();
    for (let i = 0; i < 11; i++) {
      rDummy.position.set(-1.55 + i * 0.34, 10.92, -9.08);
      rDummy.rotation.y = Math.PI / 2;
      rDummy.updateMatrix();
      ringInst.setMatrixAt(i, rDummy.matrix);

      rDummy.position.set(4.55 + i * 0.37, 10.92, -9.08);
      rDummy.updateMatrix();
      ringInst.setMatrixAt(11 + i, rDummy.matrix);
    }
    ringInst.instanceMatrix.needsUpdate = true;
    this.group.add(ringInst);

    const curtainSegsX = ctx.quality.tier === 'low' ? 20 : 38;
    const curtainSegsY = ctx.quality.tier === 'low' ? 24 : 46;

    const leftCurtainMat = createSheerCurtainMaterial(0.0);
    const leftCurtain = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 10.8, curtainSegsX, curtainSegsY),
      leftCurtainMat
    );
    leftCurtain.position.set(0.15, 5.5, -9.05);
    this.curtainMaterials.push(leftCurtainMat);
    this.group.add(leftCurtain);

    const rightCurtainMat = createSheerCurtainMaterial(2.4);
    const rightCurtain = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 10.8, curtainSegsX, curtainSegsY),
      rightCurtainMat
    );
    rightCurtain.position.set(6.45, 5.5, -9.05);
    this.curtainMaterials.push(rightCurtainMat);
    this.group.add(rightCurtain);

    // 6. TACTILE FLORENTINE WOVEN-LINEN BED WITH DRAPED DUVET, WAFFLE THROW & OXFORD PILLOWS
    const bedGroup = new THREE.Group();
    bedGroup.position.set(5.2, 0, -4.5);
    bedGroup.rotation.y = -0.18;

    // Minimalist upholstered pale-linen headboard rising subtly behind the pillows
    const headboard = new THREE.Mesh(
      new RoundedBoxGeometry(5.55, 2.35, 0.32, 4, 0.08),
      throwBlanketMat
    );
    headboard.position.set(0, 1.32, -2.02);
    headboard.castShadow = true;
    headboard.receiveShadow = true;
    bedGroup.add(headboard);

    const bedFrame = new THREE.Mesh(
      new RoundedBoxGeometry(5.1, 0.38, 3.9, 3, 0.04),
      travertineMat
    );
    bedFrame.position.y = 0.19;
    bedFrame.receiveShadow = true;
    bedGroup.add(bedFrame);

    // Overhanging tousled woven-flax white linen duvet covering top & softly cascading down sides
    const duvetGeo = new THREE.PlaneGeometry(6.1, 4.9, 34, 28);
    const dPos = duvetGeo.attributes.position;
    for (let i = 0; i < dPos.count; i++) {
      const dx = dPos.getX(i);
      const dy = dPos.getY(i);
      const edgeX = Math.max(0, Math.abs(dx) - 2.45) / 0.6;
      const edgeY = Math.max(0, Math.abs(dy) - 1.85) / 0.6;
      const overhang = Math.min(1, Math.hypot(edgeX, edgeY));
      const drop = Math.pow(overhang, 1.65) * 0.72;

      const organicFold =
        Math.sin(dx * 1.65 + dy * 0.85) * 0.095 +
        Math.cos(dx * 3.1 - dy * 1.45) * 0.048 +
        Math.sin(dx * 5.2 + dy * 4.0) * 0.016;
      const pillowyCrown = (1 - Math.min(1, overhang)) * 0.16;
      const zVal = pillowyCrown + organicFold - drop;
      dPos.setZ(i, zVal);
    }
    duvetGeo.computeVertexNormals();
    this.duvetMesh = new THREE.Mesh(duvetGeo, linenBedMat);
    this.duvetMesh.rotation.x = -Math.PI / 2;
    this.duvetMesh.position.y = 0.96;
    this.duvetMesh.receiveShadow = true;
    bedGroup.add(this.duvetMesh);

    // Layered warm oatmeal-beige folded waffle-linen throw blanket draped across the lower bed edge!
    const throwGeo = new THREE.PlaneGeometry(5.95, 1.75, 34, 16);
    const tPos = throwGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const tx = tPos.getX(i);
      const ty = tPos.getY(i);
      const ex = Math.max(0, Math.abs(tx) - 2.42) / 0.56;
      const ey = Math.max(0, ty - 0.35) / 0.52;
      const drop = Math.pow(Math.min(1, Math.hypot(ex, ey)), 1.6) * 0.68;
      const folds = Math.sin(tx * 2.2 + ty * 1.9) * 0.065 + Math.cos(tx * 4.1) * 0.024;
      tPos.setZ(i, 0.18 + folds - drop);
    }
    throwGeo.computeVertexNormals();
    const throwBlanket = new THREE.Mesh(throwGeo, throwBlanketMat);
    throwBlanket.rotation.x = -Math.PI / 2;
    throwBlanket.position.set(0.05, 1.0, 1.35);
    throwBlanket.castShadow = true;
    throwBlanket.receiveShadow = true;
    bedGroup.add(throwBlanket);

    // Plush creased Italian Oxford linen pillows
    const makePillow = (px: number, rotY: number) => {
      const pGeo = new THREE.BoxGeometry(1.78, 0.4, 1.08, 18, 6, 14);
      const pPos = pGeo.attributes.position;
      for (let i = 0; i < pPos.count; i++) {
        const x = pPos.getX(i);
        const y = pPos.getY(i);
        const z = pPos.getZ(i);
        const nx = x / 0.89;
        const nz = z / 0.54;
        const edgePinch = Math.max(0.16, 1 - (nx * nx * 0.5 + nz * nz * 0.5));
        const centerDip = Math.exp(-(nx * nx * 3.2 + nz * nz * 3.2)) * -0.058;
        const crease = Math.sin(x * 6.5 + z * 4.2) * 0.016;
        pPos.setY(i, y * edgePinch + (y > 0 ? centerDip + crease : 0));
      }
      pGeo.computeVertexNormals();
      const mesh = new THREE.Mesh(pGeo, linenBedMat);
      mesh.position.set(px, 1.18, -1.24);
      mesh.rotation.set(0.18, rotY, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };
    bedGroup.add(makePillow(-1.12, 0.09));
    bedGroup.add(makePillow(1.08, -0.12));
    this.group.add(bedGroup);

    // 7. SCULPTED FLUTED ITALIAN TRAVERTINE BEDSIDE TABLE + ESPRESSO CUP & LINEN BOOK!
    const plinthGroup = new THREE.Group();

    const baseGap = new THREE.Mesh(
      new RoundedBoxGeometry(2.06, 0.12, 2.06, 3, 0.015),
      new THREE.MeshStandardMaterial({ color: 0x6f685e, roughness: 0.88 })
    );
    baseGap.position.y = 0.06;
    plinthGroup.add(baseGap);

    const coreH = 1.22;
    const monolithCore = new THREE.Mesh(
      new RoundedBoxGeometry(2.38, coreH, 2.38, 3, 0.025),
      travertineMat
    );
    monolithCore.position.y = 0.12 + coreH * 0.5;
    monolithCore.castShadow = true;
    monolithCore.receiveShadow = true;
    plinthGroup.add(monolithCore);

    // Subtle soft scalloped flutes along the front & side faces of the Italian travertine bedside plinth
    const flutesPerSide = 9;
    const fluteGeo = new THREE.CylinderGeometry(0.082, 0.082, coreH - 0.03, 10);
    const flutes = new THREE.InstancedMesh(fluteGeo, travertineMat, flutesPerSide * 4);
    flutes.receiveShadow = true;
    const fDummy = new THREE.Object3D();
    let fi = 0;
    const fSpan = 2.0;
    const fOff = 1.18;
    const fY = 0.12 + coreH * 0.5;
    for (let i = 0; i < flutesPerSide; i++) {
      const t = -fSpan / 2 + (i / (flutesPerSide - 1)) * fSpan;
      fDummy.position.set(t, fY, fOff);
      fDummy.updateMatrix();
      flutes.setMatrixAt(fi++, fDummy.matrix);
      fDummy.position.set(t, fY, -fOff);
      fDummy.updateMatrix();
      flutes.setMatrixAt(fi++, fDummy.matrix);
      fDummy.position.set(-fOff, fY, t);
      fDummy.updateMatrix();
      flutes.setMatrixAt(fi++, fDummy.matrix);
      fDummy.position.set(fOff, fY, t);
      fDummy.updateMatrix();
      flutes.setMatrixAt(fi++, fDummy.matrix);
    }
    flutes.instanceMatrix.needsUpdate = true;
    plinthGroup.add(flutes);

    // Thin brushed-bronze reveal collar beneath top stone slab
    const bronzeTrim = new THREE.Mesh(
      new RoundedBoxGeometry(2.44, 0.025, 2.44, 2, 0.006),
      bronzeHardwareMat
    );
    bronzeTrim.position.y = 1.35;
    plinthGroup.add(bronzeTrim);

    // Beveled honed pale Italian travertine tabletop (exact top y = 1.45!)
    const monolithCap = new THREE.Mesh(
      new RoundedBoxGeometry(2.64, 0.095, 2.64, 5, 0.026),
      new THREE.MeshStandardMaterial({
        map: travertineTex.map,
        normalMap: travertineTex.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        color: new THREE.Color('#e0dbd2'),
        roughness: 0.62,
        metalness: 0.01,
        envMapIntensity: 0.45,
      })
    );
    monolithCap.position.y = 1.402;
    monolithCap.castShadow = true;
    monolithCap.receiveShadow = true;
    plinthGroup.add(monolithCap);

    // Quiet Florentine Morning Still-Life on the Bedside Table:
    // (1) Linen-bound minimalist hardcover book resting on front-left corner
    const bookGroup = new THREE.Group();
    bookGroup.position.set(-0.88, 1.45, 0.78);
    bookGroup.rotation.y = 0.28;
    const bookCover = new THREE.Mesh(
      new RoundedBoxGeometry(0.52, 0.078, 0.68, 2, 0.012),
      throwBlanketMat
    );
    bookCover.position.y = 0.039;
    bookCover.castShadow = true;
    const bookPages = new THREE.Mesh(
      new THREE.BoxGeometry(0.49, 0.056, 0.65),
      new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.92 })
    );
    bookPages.position.set(0.018, 0.039, 0);
    bookGroup.add(bookCover, bookPages);
    plinthGroup.add(bookGroup);

    // (2) Hand-thrown matte bisque ceramic Italian espresso cup & saucer (LatheGeometry!) resting on right corner
    const cupGroup = new THREE.Group();
    cupGroup.position.set(0.95, 1.45, 0.82);
    const ceramicMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ece7de'),
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
    });
    const saucerPts = [
      [0, 0],
      [0.14, 0],
      [0.24, 0.025],
      [0.26, 0.042],
      [0.245, 0.046],
      [0.12, 0.018],
      [0, 0.018],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const saucer = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 32), ceramicMat);
    saucer.castShadow = true;

    const cupPts = [
      [0, 0.018],
      [0.09, 0.018],
      [0.135, 0.09],
      [0.148, 0.22],
      [0.134, 0.224],
      [0.122, 0.09],
      [0, 0.04],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const cup = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 32), ceramicMat);
    cup.castShadow = true;

    const cupHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.012, 8, 20, Math.PI * 1.15),
      ceramicMat
    );
    cupHandle.position.set(0.145, 0.135, 0);
    cupHandle.rotation.z = -Math.PI * 0.55;

    const espressoCrema = new THREE.Mesh(
      new THREE.CircleGeometry(0.132, 24),
      new THREE.MeshStandardMaterial({ color: 0x3b2110, roughness: 0.14 })
    );
    espressoCrema.rotation.x = -Math.PI / 2;
    espressoCrema.position.y = 0.205;

    cupGroup.add(saucer, cup, cupHandle, espressoCrema);
    plinthGroup.add(cupGroup);

    this.group.add(plinthGroup);

    // 8. Diagonal Golden Morning Windowpane Sun-Patch across Left Plaster Wall & Oak Parquet Floor
    const sunPatchMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color('#fff4db') } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float sx = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          float sy = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          float mullion = smoothstep(0.02, 0.055, abs(vUv.x - 0.5));
          float a = sx * sy * (0.45 + 0.55 * mullion) * 0.22;
          gl_FragColor = vec4(uColor * a, a);
        }
      `,
    });

    const wallSunPatch = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 7.6), sunPatchMat);
    wallSunPatch.position.set(-4.6, 4.9, -9.52);
    wallSunPatch.rotation.z = -0.16;
    this.group.add(wallSunPatch);

    const floorSun = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 6.6), sunPatchMat);
    floorSun.rotation.x = -Math.PI / 2;
    floorSun.rotation.z = 0.18;
    floorSun.position.set(1.0, 0.012, -2.2);
    this.sunPatchMesh = floorSun;
    this.group.add(floorSun);

    // 9. Soft Morning Light Shafts strictly BEHIND the bottle
    const rayDefs = [
      { w: 5.2, h: 15.5, pos: [2.2, 6.6, -5.6], rotZ: -0.36, opacity: 0.065 },
      { w: 3.6, h: 14.5, pos: [4.8, 6.2, -6.8], rotZ: -0.34, opacity: 0.052 },
    ];
    for (const rd of rayDefs) {
      const mat = createVolumetricRayMaterial('#fff5df', rd.opacity);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(rd.w, rd.h), mat);
      plane.position.set(rd.pos[0], rd.pos[1], rd.pos[2]);
      plane.rotation.z = rd.rotZ;
      this.rayMaterials.push(mat);
      this.group.add(plane);
    }

    // 10. PARTICLE SYSTEM 2.0 — Sunlit morning linen motes & foreground airy bokeh
    const morningDust = createAtmosphereField2({
      species: 'morning-pollen',
      count: Math.round(115 * ctx.quality.particleMultiplier),
      bounds: [12, 8, 7.5],
      center: [1.2, 4.2, -3.2],
      color: '#fff9eb',
      secondaryColor: '#efe5d2',
      size: 14,
      opacity: 0.34,
      speed: 0.1,
      lightFocus: [1.8, 4.5, -4.2],
      lightRadius: 6.8,
    });
    const fgMotes = createAtmosphereField2({
      species: 'morning-pollen',
      count: Math.round(45 * ctx.quality.particleMultiplier),
      bounds: [9.5, 5.5, 5.0],
      center: [-0.2, 2.9, 3.6],
      color: '#ffffff',
      secondaryColor: '#eae1d0',
      size: 17,
      opacity: 0.24,
      speed: 0.08,
      lightFocus: [0, 3.0, 1.0],
      lightRadius: 6.0,
    });
    this.dustFields.push(morningDust, fgMotes);
    this.group.add(morningDust.points, fgMotes.points);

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
    for (let i = 0; i < this.curtainMaterials.length; i++) {
      this.curtainMaterials[i].uniforms.uTime.value = elapsed;
    }

    const baseOps = [0.065, 0.052];
    for (let i = 0; i < this.rayMaterials.length; i++) {
      this.rayMaterials[i].uniforms.uTime.value = elapsed + i * 1.9;
      this.rayMaterials[i].uniforms.uOpacity.value = baseOps[i] * (1 - revealFactor * 0.72);
    }

    const fade = 1 - revealFactor * 0.45;
    for (const df of this.dustFields) {
      df.update(elapsed, pointer.x, pointer.y, camVelX, fade);
    }

    if (this.sunPatchMesh) {
      this.sunPatchMesh.position.x = 1.0 + Math.sin(elapsed * 0.14) * 0.12;
    }

    // Zero-upload gentle organic fabric breath (replaces per-frame 1739-vertex CPU buffer upload!)
    if (this.duvetMesh) {
      this.duvetMesh.scale.z = 1 + Math.sin(elapsed * 0.65) * 0.014;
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
