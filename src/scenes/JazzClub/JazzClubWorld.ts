import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SceneWorld, SceneWorldContext, WorldCameraPose, WorldLightConfig } from '../../types';
import { makeBrushedMetalRoughness, makeWoodTextures } from '../../utils/textures';
import { createVolumetricRayMaterial } from '../../shaders/volumetricLight';
import { createSmokeRibbonMaterial } from '../../shaders/atmosphere';
import {
  createAtmosphereField2,
  type AtmosphereFieldHandle,
} from '../../shaders/particles2';

/**
 * WORLD 03 — JAZZ CLUB (Brooklyn, 2013 — Photorealistic Craft Overhaul)
 * 1024px Sobel normal-mapped dark walnut & lacquered mahogany bar millwork,
 * beveled champagne-brass inlay molding & cast-brass footrail brackets,
 * LatheGeometry cut-crystal rocks tumbler with beveled ice cubes on a turned brass coaster,
 * glowing ribbed amber-glass votive candle on the far bar edge, varied LatheGeometry
 * decanters & cocktail glassware inside brass-trimmed backlit arched alcoves,
 * spun-brass Edison pendant lamps, and a sculptural Art-Deco vintage studio floor microphone.
 */
export class JazzClubWorld implements SceneWorld {
  public readonly id = 'jazz-club' as const;
  public readonly group = new THREE.Group();
  public readonly bottleAnchor = new THREE.Vector3(0, 1.45, 0);
  public readonly bottleRotationY = -0.15;
  public readonly theme = 'dark' as const;

  public readonly defaultCamera: WorldCameraPose = {
    position: [-1.05, 3.42, 11.3],
    target: [-1.18, 3.0, 0],
    fov: 31,
  };

  public readonly lighting: WorldLightConfig = {
    bgColor: '#090604',
    fogColor: '#0c0805',
    fogDensity: 0.03,
    ambientColor: '#482e19',
    ambientIntensity: 0.5,
    keyColor: '#f5b86d',
    keyIntensity: 1.72,
    keyPosition: [6.8, 8.2, 6.2],
    rimColor: '#c47b35',
    rimIntensity: 1.05,
    rimPosition: [-7.2, 5.2, -5.8],
    fillColor: '#c99762',
    fillIntensity: 0.36,
    exposure: 1.03,
    bloomStrength: 0.075,
    bloomThreshold: 1.54,
    grainAmount: 0.028,
  };

  private pendantLights: THREE.PointLight[] = [];
  private votiveLight: THREE.PointLight | null = null;
  private rayMaterials: THREE.ShaderMaterial[] = [];
  private smokeMaterials: THREE.ShaderMaterial[] = [];
  private hazeFields: AtmosphereFieldHandle[] = [];
  private textures: THREE.Texture[] = [];

  public init(ctx: SceneWorldContext): void {
    this.group.name = 'JazzClubWorld';

    // 1. 1024px Tangent-Space PBR Walnut, Lacquered Mahogany & Brushed Champagne Brass
    const walnutTex = makeWoodTextures('#22140c', '#0b0603', 6, 3, 2);
    const barTopTex = makeWoodTextures('#2f1a0e', '#110703', 4, 2, 1);
    const brushedBrassRough = makeBrushedMetalRoughness();
    this.textures.push(
      walnutTex.map,
      walnutTex.normalMap,
      walnutTex.roughnessMap,
      barTopTex.map,
      barTopTex.normalMap,
      barTopTex.roughnessMap
    );

    const walnutMat = new THREE.MeshStandardMaterial({
      map: walnutTex.map,
      normalMap: walnutTex.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: walnutTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.44,
    });

    const barTopMat = new THREE.MeshStandardMaterial({
      map: barTopTex.map,
      normalMap: barTopTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: barTopTex.roughnessMap,
      roughness: 0.4,
      metalness: 0.06,
      envMapIntensity: 0.92,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#cca058'),
      metalness: 0.92,
      roughness: 0.25,
      roughnessMap: brushedBrassRough,
      envMapIntensity: 1.45,
    });

    const darkBrassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6f5329'),
      metalness: 0.88,
      roughness: 0.38,
      roughnessMap: brushedBrassRough,
      envMapIntensity: 1.0,
    });

    const darkLeatherMat = new THREE.MeshStandardMaterial({
      color: 0x160f0b,
      roughness: 0.65,
      metalness: 0.05,
      envMapIntensity: 0.45,
    });

    const darkRoomMat = new THREE.MeshStandardMaterial({
      color: 0x0c0806,
      roughness: 0.9,
      metalness: 0.02,
    });

    // 2. Club Floor & Low Coffered Ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), darkRoomMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), darkRoomMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 10.8;
    this.group.add(ceiling);

    // 3. BESPOKE VINTAGE MAHOGANY & FLUTED WALNUT BAR COUNTER (bottle at y = 1.45)
    const barGroup = new THREE.Group();

    const barBody = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.32, 2.48), darkLeatherMat);
    barBody.position.set(1.4, 0.66, -0.1);
    barBody.receiveShadow = true;
    barGroup.add(barBody);

    // Architectural vertical half-round walnut tambour flutes across bar front
    const slatGeo = new THREE.CylinderGeometry(0.068, 0.068, 1.26, 10);
    const slatCount = 54;
    const slats = new THREE.InstancedMesh(slatGeo, walnutMat, slatCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < slatCount; i++) {
      dummy.position.set(-4.1 + i * 0.205, 0.66, 1.15);
      dummy.updateMatrix();
      slats.setMatrixAt(i, dummy.matrix);
    }
    slats.instanceMatrix.needsUpdate = true;
    barGroup.add(slats);

    // Chamfered recessed dark brass reveal molding right beneath counter bullnose
    const underMolding = new THREE.Mesh(
      new RoundedBoxGeometry(11.65, 0.06, 2.68, 2, 0.015),
      darkBrassMat
    );
    underMolding.position.set(1.4, 1.31, -0.02);
    barGroup.add(underMolding);

    // Rounded-bullnose polished lacquered mahogany countertop slab (exact top y = 1.45)
    const counterSlab = new THREE.Mesh(
      new RoundedBoxGeometry(11.88, 0.13, 2.92, 5, 0.036),
      barTopMat
    );
    counterSlab.position.set(1.4, 1.385, 0.0);
    counterSlab.castShadow = true;
    counterSlab.receiveShadow = true;
    barGroup.add(counterSlab);

    // Precision inlaid brushed champagne-brass strip recessed along the front bar bullnose
    const brassEdgeFront = new THREE.Mesh(
      new RoundedBoxGeometry(11.9, 0.024, 0.024, 2, 0.006),
      brassMat
    );
    brassEdgeFront.position.set(1.4, 1.405, 1.455);
    barGroup.add(brassEdgeFront);

    // Heavy tubular brass footrail with cast-brass wall-mount stanchion brackets
    const brassRail = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 11.4, 18), brassMat);
    brassRail.rotation.z = Math.PI / 2;
    brassRail.position.set(1.4, 0.34, 1.56);
    barGroup.add(brassRail);

    for (const bx of [-3.2, -0.8, 1.6, 4.0, 6.2]) {
      const bracketArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.028, 0.44, 10),
        brassMat
      );
      bracketArm.rotation.x = Math.PI / 2;
      bracketArm.position.set(bx, 0.34, 1.34);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.014, 8, 18), brassMat);
      collar.rotation.y = Math.PI / 2;
      collar.position.set(bx, 0.34, 1.56);
      barGroup.add(bracketArm, collar);
    }

    // 4. PHOTOREALISTIC CUT-CRYSTAL OLD-FASHIONED RUM TUMBLER ON TURNED BRASS COASTER (far right)
    const rocksGlassGroup = new THREE.Group();
    rocksGlassGroup.position.set(3.25, 1.45, -0.42);

    // Turned stepped champagne-brass coaster (LatheGeometry with raised perimeter lip)
    const coasterPts = [
      [0, 0],
      [0.49, 0],
      [0.5, 0.018],
      [0.48, 0.042],
      [0.44, 0.042],
      [0.43, 0.022],
      [0, 0.022],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const coaster = new THREE.Mesh(new THREE.LatheGeometry(coasterPts, 48), brassMat);
    rocksGlassGroup.add(coaster);

    // Sculpted LatheGeometry heavy-bottomed crystal rocks glass
    const tumblerPts = [
      [0, 0.024],
      [0.31, 0.024],
      [0.335, 0.055],
      [0.375, 0.82],
      [0.362, 0.84],
      [0.345, 0.82],
      [0.305, 0.16],
      [0, 0.16],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const crystalGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.025,
      metalness: 0,
      transparent: true,
      opacity: 0.14,
      clearcoat: 1,
      clearcoatRoughness: 0.015,
      ior: 1.54,
      depthWrite: false,
      envMapIntensity: 1.75,
    });
    const tumbler = new THREE.Mesh(new THREE.LatheGeometry(tumblerPts, 48), crystalGlassMat);
    tumbler.renderOrder = 2;
    rocksGlassGroup.add(tumbler);

    // Subtle vertical cut-crystal facets around lower third of the tumbler catching warm brass glints
    const facetGeo = new THREE.BoxGeometry(0.036, 0.42, 0.014);
    const facetMat = new THREE.MeshPhysicalMaterial({
      color: 0xffdfad,
      roughness: 0.04,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const facetMesh = new THREE.InstancedMesh(facetGeo, facetMat, 18);
    const fDummy = new THREE.Object3D();
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      fDummy.position.set(Math.cos(ang) * 0.342, 0.32, Math.sin(ang) * 0.342);
      fDummy.rotation.set(0, -ang + Math.PI / 2, 0);
      fDummy.updateMatrix();
      facetMesh.setMatrixAt(i, fDummy.matrix);
    }
    facetMesh.instanceMatrix.needsUpdate = true;
    rocksGlassGroup.add(facetMesh);

    // Crisp specular crystal lip ring & heavy crystal base ring
    const glassRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.366, 0.008, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xffe8c4, transparent: true, opacity: 0.46 })
    );
    glassRim.rotation.x = Math.PI / 2;
    glassRim.position.y = 0.835;
    const baseRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.325, 0.008, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd596, transparent: true, opacity: 0.28 })
    );
    baseRim.rotation.x = Math.PI / 2;
    baseRim.position.y = 0.14;
    rocksGlassGroup.add(glassRim, baseRim);

    // Rich glowing dark-amber aged rum core inside the crystal tumbler
    const rumLiquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.325, 0.305, 0.32, 36),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#8a3305'),
        emissive: new THREE.Color('#3b1202'),
        emissiveIntensity: 0.38,
        roughness: 0.04,
        metalness: 0.02,
        clearcoat: 1,
        transparent: true,
        opacity: 0.84,
        envMapIntensity: 1.45,
      })
    );
    rumLiquid.position.y = 0.32;
    rocksGlassGroup.add(rumLiquid);

    const rumMeniscus = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.007, 6, 36),
      new THREE.MeshBasicMaterial({ color: 0xffca7a, transparent: true, opacity: 0.52 })
    );
    rumMeniscus.rotation.x = Math.PI / 2;
    rumMeniscus.position.y = 0.48;
    rocksGlassGroup.add(rumMeniscus);

    // Two chamfered translucent crystal ice cubes catching warm speakeasy highlights
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff0d4,
      emissive: new THREE.Color('#4a2006'),
      emissiveIntensity: 0.22,
      roughness: 0.05,
      metalness: 0,
      transparent: true,
      opacity: 0.48,
      clearcoat: 1,
      envMapIntensity: 1.85,
    });
    const ice1 = new THREE.Mesh(new RoundedBoxGeometry(0.21, 0.2, 0.21, 3, 0.032), iceMat);
    ice1.position.set(0.06, 0.41, 0.03);
    ice1.rotation.set(0.28, 0.55, 0.22);
    const ice2 = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.16, 0.17, 3, 0.028), iceMat);
    ice2.position.set(-0.11, 0.34, -0.05);
    ice2.rotation.set(-0.22, -0.4, 0.35);
    rocksGlassGroup.add(ice1, ice2);

    // Slender brushed-brass cocktail stirrer resting diagonally beside the coaster
    const stirrer = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.85, 10), brassMat);
    stirrer.rotation.z = Math.PI / 2;
    stirrer.rotation.y = 0.42;
    stirrer.position.set(-0.48, 0.012, 0.56);
    const stirrerTip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), brassMat);
    stirrerTip.position.set(-0.1, 0.02, 0.39);
    rocksGlassGroup.add(stirrer, stirrerTip);

    barGroup.add(rocksGlassGroup);

    // Smoked-amber cut-crystal votive candle holder on turned brass rim resting at rear-left bar edge
    const votiveGroup = new THREE.Group();
    votiveGroup.position.set(-3.15, 1.45, -0.58);

    const votiveBaseRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.23, 0.03, 28),
      darkBrassMat
    );
    votiveBaseRim.position.y = 0.015;

    const votivePts = [
      [0, 0.025],
      [0.19, 0.025],
      [0.225, 0.36],
      [0.212, 0.375],
      [0.198, 0.36],
      [0.175, 0.07],
      [0, 0.07],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const votiveGlass = new THREE.Mesh(
      new THREE.LatheGeometry(votivePts, 32),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#5a2608'),
        roughness: 0.08,
        metalness: 0.02,
        clearcoat: 1,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
        envMapIntensity: 1.3,
      })
    );
    votiveGlass.renderOrder = 2;

    // Warm ivory recessed beeswax candle pillar seated neatly inside bottom of votive glass
    const candleWax = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.16, 24),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#d6c09c'),
        emissive: new THREE.Color('#8f4712'),
        emissiveIntensity: 0.35,
        roughness: 0.72,
      })
    );
    candleWax.position.y = 0.14;

    const candleWick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.04, 6),
      new THREE.MeshBasicMaterial({ color: 0x1a120c })
    );
    candleWick.position.y = 0.235;

    // Crisp miniature warm teardrop flame hovering cleanly above wick inside the upper rim
    const flameGeo = new THREE.ConeGeometry(0.034, 0.115, 12);
    const votiveFlame = new THREE.Mesh(
      flameGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffda8c').multiplyScalar(1.25),
        toneMapped: false,
      })
    );
    votiveFlame.position.y = 0.305;

    const votiveHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 14, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffa63d,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    votiveHalo.position.y = 0.295;

    this.votiveLight = new THREE.PointLight('#ff9a36', 2.4, 5.2, 1.9);
    this.votiveLight.position.set(0, 0.46, 0.05);
    votiveGroup.add(votiveBaseRim, candleWax, candleWick, votiveFlame, votiveHalo, votiveGlass, this.votiveLight);
    barGroup.add(votiveGroup);

    this.group.add(barGroup);

    // 5. MOODY BACKLIT ARCHED BROOKLYN BACK-BAR WALL WITH VARIED LATHE DECANTERS & BRASS TRIM
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(36, 13), walnutMat);
    backWall.position.set(0, 6.0, -9.2);
    backWall.receiveShadow = true;
    this.group.add(backWall);

    const alcoveXs = [-4.8, 0.5, 5.8];
    const alcoveBackMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color('#1a0e07') },
        uGlow: { value: new THREE.Color('#a45f24') },
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uTop, uGlow;
        varying vec2 vUv;
        void main() {
          float g = exp(-pow((vUv.x - 0.5) * 2.15, 2.0)) * smoothstep(0.04, 0.74, vUv.y) * smoothstep(1.0, 0.34, vUv.y);
          vec3 c = mix(uTop, uGlow, g * 0.8);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });

    const silhouetteGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0c0806,
      roughness: 0.24,
      metalness: 0.35,
      envMapIntensity: 0.8,
    });

    // Five sculpted LatheGeometry silhouettes for varied vintage spirit decanters & glassware!
    const makeProfile = (pts: [number, number][]) =>
      new THREE.LatheGeometry(
        pts.map(([x, y]) => new THREE.Vector2(x, y)),
        18
      );
    const spiritGeos = [
      // Cognac bulbous decanter with spherical stopper
      makeProfile([[0, 0], [0.18, 0], [0.22, 0.22], [0.19, 0.44], [0.06, 0.56], [0.06, 0.72], [0.09, 0.78], [0.05, 0.84], [0, 0.85]]),
      // Tall slender Bordeaux / Amaro bottle
      makeProfile([[0, 0], [0.12, 0], [0.125, 0.62], [0.05, 0.76], [0.048, 0.98], [0.058, 1.0], [0, 1.0]]),
      // Wide squat vintage Scotch apothecary bottle
      makeProfile([[0, 0], [0.19, 0], [0.195, 0.42], [0.17, 0.52], [0.065, 0.58], [0.065, 0.74], [0.08, 0.76], [0, 0.76]]),
      // Stemmed vintage champagne coupe glass
      makeProfile([[0, 0], [0.14, 0], [0.13, 0.02], [0.018, 0.06], [0.016, 0.28], [0.18, 0.36], [0.19, 0.48], [0.17, 0.48], [0.14, 0.37], [0, 0.32]]),
      // Art-Deco cocktail shaker
      makeProfile([[0, 0], [0.11, 0], [0.16, 0.46], [0.145, 0.54], [0.07, 0.65], [0.065, 0.74], [0, 0.75]]),
    ];

    for (let ai = 0; ai < alcoveXs.length; ai++) {
      const ax = alcoveXs[ai];
      const frameShape = new THREE.Shape();
      frameShape.moveTo(-2.1, 0);
      frameShape.lineTo(-2.1, 7.6);
      frameShape.lineTo(2.1, 7.6);
      frameShape.lineTo(2.1, 0);
      frameShape.lineTo(1.55, 0);
      frameShape.lineTo(1.55, 5.1);
      frameShape.absarc(0, 5.1, 1.55, 0, Math.PI, false);
      frameShape.lineTo(-1.55, 0);
      frameShape.closePath();

      const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
        depth: 0.78,
        bevelEnabled: true,
        bevelThickness: 0.07,
        bevelSize: 0.055,
        bevelSegments: 4,
        curveSegments: 32,
      });
      const frameMesh = new THREE.Mesh(frameGeo, walnutMat);
      frameMesh.position.set(ax, 1.2, -9.05);
      this.group.add(frameMesh);

      // Subtle inner champagne-brass arch trim catching warm cove light!
      const innerBrassArch = new THREE.Mesh(
        new THREE.TorusGeometry(1.54, 0.028, 8, 36, Math.PI),
        brassMat
      );
      innerBrassArch.position.set(ax, 6.3, -8.32);
      this.group.add(innerBrassArch);

      const glowBack = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 6.9), alcoveBackMat);
      glowBack.position.set(ax, 4.6, -9.12);
      this.group.add(glowBack);

      // Brass bar shelves with slender brass gallery rails + varied sculpted bottle/glass silhouettes
      for (let si = 0; si < 2; si++) {
        const sy = si === 0 ? 2.9 : 4.65;
        const shelf = new THREE.Mesh(
          new RoundedBoxGeometry(3.04, 0.065, 0.56, 2, 0.012),
          brassMat
        );
        shelf.position.set(ax, sy, -8.72);
        this.group.add(shelf);

        // Slender brass safety gallery rail hovering above shelf edge
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 2.95, 8), brassMat);
        rail.rotation.z = Math.PI / 2;
        rail.position.set(ax, sy + 0.14, -8.46);
        this.group.add(rail);

        const offsets = [-1.05, -0.38, 0.34, 1.02];
        for (let bi = 0; bi < offsets.length; bi++) {
          const geoIdx = (ai * 3 + si * 2 + bi) % spiritGeos.length;
          const isShaker = geoIdx === 4;
          const item = new THREE.Mesh(
            spiritGeos[geoIdx],
            isShaker ? darkBrassMat : silhouetteGlassMat
          );
          item.position.set(ax + offsets[bi], sy + 0.032, -8.72 + (bi % 2) * 0.08);
          this.group.add(item);
        }
      }
    }

    // 6. SCULPTED SPUN-BRASS OVERHEAD PENDANT LAMPS (positioned clear of top-right BAG nav text!)
    const pendantDefs = [
      { x: -4.2, y: 6.38, z: -4.2, intensity: 14 },
      { x: 3.45, y: 5.95, z: -4.6, intensity: 16 },
    ];
    const bulbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd38a').multiplyScalar(1.3),
      toneMapped: false,
    });

    const shadeProfile = [
      [0.06, 0.42],
      [0.09, 0.36],
      [0.24, 0.25],
      [0.48, 0.08],
      [0.64, -0.02],
      [0.62, -0.04],
      [0.45, 0.06],
      [0.08, 0.32],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const shadeGeo = new THREE.LatheGeometry(shadeProfile, 40);

    for (const pd of pendantDefs) {
      const pGroup = new THREE.Group();
      pGroup.position.set(pd.x, pd.y, pd.z);

      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 4.4, 8), darkLeatherMat);
      cord.position.y = 2.6;
      pGroup.add(cord);

      // Knurled brass socket ferrule above shade
      const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.18, 16), brassMat);
      ferrule.position.y = 0.46;
      pGroup.add(ferrule);

      const shade = new THREE.Mesh(shadeGeo, brassMat);
      pGroup.add(shade);

      // Warm vintage teardrop Edison bulb
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), bulbMat);
      bulb.scale.set(0.88, 1.25, 0.88);
      bulb.position.y = 0.08;
      pGroup.add(bulb);

      const light = new THREE.PointLight('#f5aa4c', pd.intensity, 18, 1.55);
      light.position.y = -0.35;
      pGroup.add(light);
      this.pendantLights.push(light);

      const coneMat = createVolumetricRayMaterial('#f5b462', 0.06);
      const cone = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 7.6), coneMat);
      cone.position.y = -3.95;
      this.rayMaterials.push(coneMat);
      pGroup.add(cone);

      this.group.add(pGroup);
    }

    // 7. SCULPTURAL VINTAGE ART-DECO RIBBED CHROME/BRASS STUDIO FLOOR MICROPHONE (replaces crude sphere silhouette!)
    const micGroup = new THREE.Group();
    micGroup.position.set(-2.55, 0, -6.5);
    micGroup.rotation.y = 0.32;

    const micBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.42, 0.09, 24),
      darkBrassMat
    );
    micBase.position.y = 0.045;
    const micPoleLower = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 2.2, 12), darkBrassMat);
    micPoleLower.position.y = 1.15;
    const micClutch = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 14), brassMat);
    micClutch.position.y = 2.25;
    const micPoleUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 1.35, 12), brassMat);
    micPoleUpper.position.y = 2.95;
    // Classic 1950s ribbed Art-Deco pill vocal mic head + U-yoke mount
    const micYoke = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 8, 20, Math.PI), brassMat);
    micYoke.rotation.z = Math.PI;
    micYoke.position.y = 3.74;
    const micHead = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.18, 10, 18), brassMat);
    micHead.position.y = 3.78;
    micHead.rotation.x = 0.18;
    // Horizontal Art-Deco grille ribs around the capsule
    for (const ry of [-0.07, -0.02, 0.03, 0.08]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.008, 6, 20), darkBrassMat);
      rib.rotation.x = Math.PI / 2 + 0.18;
      rib.position.set(0, 3.78 + ry, 0);
      micGroup.add(rib);
    }
    micGroup.add(micBase, micPoleLower, micClutch, micPoleUpper, micYoke, micHead);
    this.group.add(micGroup);

    // 8. Drifting Velvet Haze Ribbons strictly BEHIND the bar
    const smokeDefs: {
      w: number;
      h: number;
      pos: [number, number, number];
      opacity: number;
      speed: number;
    }[] = [
      { w: 9.5, h: 5.8, pos: [-2.4, 4.1, -4.6], opacity: 0.095, speed: 0.13 },
      { w: 8.8, h: 5.4, pos: [2.8, 3.8, -5.6], opacity: 0.085, speed: 0.11 },
    ];
    for (const sd of smokeDefs) {
      const mat = createSmokeRibbonMaterial('#c79f74', sd.opacity, sd.speed);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(sd.w, sd.h), mat);
      plane.position.set(...sd.pos);
      this.smokeMaterials.push(mat);
      this.group.add(plane);
    }

    // 9. PARTICLE SYSTEM 2.0 — Layered golden spotlight dust & foreground lounge bokeh
    const clubDust = createAtmosphereField2({
      species: 'velvet-haze',
      count: Math.round(115 * ctx.quality.particleMultiplier),
      bounds: [13, 7, 8],
      center: [0, 3.8, -3.0],
      color: '#f5c784',
      secondaryColor: '#d9934c',
      size: 13,
      opacity: 0.36,
      speed: 0.11,
      lightFocus: [0.5, 4.2, -3.6],
      lightRadius: 6.4,
    });
    const fgBokeh = createAtmosphereField2({
      species: 'velvet-haze',
      count: Math.round(42 * ctx.quality.particleMultiplier),
      bounds: [9, 5, 4.5],
      center: [0, 2.8, 3.6],
      color: '#ffd89c',
      secondaryColor: '#b87634',
      size: 16,
      opacity: 0.24,
      speed: 0.08,
      lightFocus: [0, 2.5, 1.0],
      lightRadius: 5.5,
    });
    this.hazeFields.push(clubDust, fgBokeh);
    this.group.add(clubDust.points, fgBokeh.points);
  }

  public update(
    _dt: number,
    elapsed: number,
    pointer: { x: number; y: number },
    revealFactor: number,
    camVelX = 0
  ): void {
    const breath = 0.94 + Math.sin(elapsed * 0.95) * 0.06;
    for (let i = 0; i < this.pendantLights.length; i++) {
      const base = i === 0 ? 14 : 16;
      this.pendantLights[i].intensity = base * breath;
    }

    if (this.votiveLight) {
      this.votiveLight.intensity = 2.3 + Math.sin(elapsed * 7.4) * 0.24 + Math.cos(elapsed * 12.1) * 0.14;
    }

    for (let i = 0; i < this.rayMaterials.length; i++) {
      this.rayMaterials[i].uniforms.uTime.value = elapsed + i * 2.4;
      this.rayMaterials[i].uniforms.uOpacity.value = 0.06 * (1 - revealFactor * 0.6);
    }

    const smokeOps = [0.095, 0.085];
    for (let i = 0; i < this.smokeMaterials.length; i++) {
      this.smokeMaterials[i].uniforms.uTime.value = elapsed + i * 3.7;
      this.smokeMaterials[i].uniforms.uOpacity.value = smokeOps[i] * (1 - revealFactor * 0.7);
    }

    const fade = 1 - revealFactor * 0.45;
    for (const hf of this.hazeFields) {
      hf.update(elapsed, pointer.x, pointer.y, camVelX, fade);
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
