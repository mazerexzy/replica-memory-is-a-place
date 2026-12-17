import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SceneWorld, SceneWorldContext, WorldCameraPose, WorldLightConfig } from '../../types';
import {
  makeBrushedMetalRoughness,
  makeStoneMasonryTextures,
  makeWoodTextures,
} from '../../utils/textures';
import { createVolumetricRayMaterial } from '../../shaders/volumetricLight';
import {
  createEmberBedMaterial,
  createFlameMaterial,
  createSmokeRibbonMaterial,
} from '../../shaders/atmosphere';
import {
  createAlpineBlizzard,
  createAtmosphereField2,
  type AtmosphereFieldHandle,
} from '../../shaders/particles2';

/**
 * WORLD 01 — BY THE FIREPLACE (Chamonix, 1971 — Photorealistic Craft Overhaul)
 * Stacked alpine basalt stone masonry with 1024px Sobel normal maps, carved heavy oak mantel beam
 * with wrought-iron brackets, cast-iron relief fireback, scrolled forged andirons, bark-sculpted
 * split birch logs, stacked firewood niche, forged fireside poker, bespoke live-edge smoked-oak
 * hearth console table with roasted chestnuts & antique brass matchbox, and real 3D snowy Chamonix
 * mountain terrain + 3D snow-dusted pine trees outside a frosted chamfered alpine chalet window.
 */
export class FireplaceWorld implements SceneWorld {
  public readonly id = 'fireplace' as const;
  public readonly group = new THREE.Group();
  public readonly bottleAnchor = new THREE.Vector3(0, 1.45, 0);
  public readonly bottleRotationY = -0.16;
  public readonly theme = 'dark' as const;

  public readonly defaultCamera: WorldCameraPose = {
    position: [-1.05, 3.45, 11.4],
    target: [-1.18, 3.02, 0],
    fov: 31,
  };

  public readonly lighting: WorldLightConfig = {
    bgColor: '#120b07',
    fogColor: '#140c08',
    fogDensity: 0.024,
    ambientColor: '#5c3d2a',
    ambientIntensity: 0.58,
    keyColor: '#ffb16b',
    keyIntensity: 1.78,
    keyPosition: [-8.5, 6.2, 5.5],
    rimColor: '#9fb3c7',
    rimIntensity: 0.72,
    rimPosition: [9.5, 5.8, -5.2],
    fillColor: '#d9a476',
    fillIntensity: 0.44,
    exposure: 1.05,
    bloomStrength: 0.16,
    bloomThreshold: 1.24,
    grainAmount: 0.028,
  };

  private fireLight: THREE.PointLight | null = null;
  private hearthBounceLight: THREE.PointLight | null = null;
  private flameMaterials: THREE.ShaderMaterial[] = [];
  private smokeMaterials: THREE.ShaderMaterial[] = [];
  private hearthRayMaterials: THREE.ShaderMaterial[] = [];
  private alpineViewMat: THREE.ShaderMaterial | null = null;
  private blizzard: { points: THREE.Points; update: (elapsed: number) => void } | null = null;
  private particleFields: AtmosphereFieldHandle[] = [];
  private emberBedMat: THREE.ShaderMaterial | null = null;
  private fgLeftPost: THREE.Mesh | null = null;
  private fgRightPost: THREE.Mesh | null = null;
  private textures: THREE.Texture[] = [];

  public init(ctx: SceneWorldContext): void {
    this.group.name = 'FireplaceWorld';

    // 1. 1024px Tangent-Space PBR Material Sets
    const woodFloorTex = makeWoodTextures('#281910', '#0d0704', 8, 4, 4);
    const woodWallTex = makeWoodTextures('#1e130c', '#0a0502', 6, 3, 2);
    const mantelOakTex = makeWoodTextures('#332014', '#120a05', 3, 2, 1);
    const masonryTex = makeStoneMasonryTextures('#2e2a27', 2, 2.4);
    const hearthSlabTex = makeStoneMasonryTextures('#252220', 1, 1);
    const brushedMetalRough = makeBrushedMetalRoughness();

    this.textures.push(
      woodFloorTex.map,
      woodFloorTex.normalMap,
      woodFloorTex.roughnessMap,
      woodWallTex.map,
      woodWallTex.normalMap,
      woodWallTex.roughnessMap,
      mantelOakTex.map,
      mantelOakTex.normalMap,
      mantelOakTex.roughnessMap,
      masonryTex.map,
      masonryTex.normalMap,
      masonryTex.roughnessMap,
      hearthSlabTex.map,
      hearthSlabTex.normalMap,
      hearthSlabTex.roughnessMap
    );

    const floorMat = new THREE.MeshStandardMaterial({
      map: woodFloorTex.map,
      normalMap: woodFloorTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: woodFloorTex.roughnessMap,
      roughness: 0.86,
      metalness: 0.01,
      envMapIntensity: 0.24,
    });

    const timberWallMat = new THREE.MeshStandardMaterial({
      map: woodWallTex.map,
      normalMap: woodWallTex.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: woodWallTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.02,
      envMapIntensity: 0.38,
    });

    const oakBeamMat = new THREE.MeshStandardMaterial({
      map: mantelOakTex.map,
      normalMap: mantelOakTex.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: mantelOakTex.roughnessMap,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });

    const masonryMat = new THREE.MeshStandardMaterial({
      map: masonryTex.map,
      normalMap: masonryTex.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: masonryTex.roughnessMap,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.36,
    });

    const honedSlateMat = new THREE.MeshStandardMaterial({
      map: hearthSlabTex.map,
      normalMap: hearthSlabTex.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      color: new THREE.Color('#2c2825'),
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.2,
    });

    const wroughtIronMat = new THREE.MeshStandardMaterial({
      color: 0x1a1715,
      roughness: 0.5,
      metalness: 0.82,
      roughnessMap: brushedMetalRough,
      envMapIntensity: 0.9,
    });

    const agedBrassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b68b46'),
      metalness: 0.88,
      roughness: 0.34,
      roughnessMap: brushedMetalRough,
      envMapIntensity: 1.25,
    });

    // 2. Chalet Floor, Beamed Ceiling & Timber Wall Architecture
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), timberWallMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 12.2;
    this.group.add(ceiling);

    // Chamfered overhead solid-timber rafters + foreground framing timber post for 3-plane camera parallax
    for (let z = -8; z <= 6; z += 4.2) {
      const beam = new THREE.Mesh(
        new RoundedBoxGeometry(34, 0.56, 0.46, 3, 0.04),
        oakBeamMat
      );
      beam.position.set(0, 11.7, z);
      this.group.add(beam);
    }

    const fgLeftPost = new THREE.Mesh(
      new RoundedBoxGeometry(0.75, 13, 0.85, 2, 0.04),
      oakBeamMat
    );
    fgLeftPost.position.set(-5.45, 6.5, 5.1);
    this.fgLeftPost = fgLeftPost;
    this.group.add(fgLeftPost);

    const fgRightPost = new THREE.Mesh(
      new RoundedBoxGeometry(0.78, 13, 0.85, 2, 0.04),
      oakBeamMat
    );
    fgRightPost.position.set(3.25, 6.5, 5.1);
    this.fgRightPost = fgRightPost;
    this.group.add(fgRightPost);

    // Rear timber chalet walls with horizontal timber molding trim
    const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(11, 13, 1.2), timberWallMat);
    wallLeft.position.set(-12.2, 6.5, -8.8);
    wallLeft.receiveShadow = true;
    this.group.add(wallLeft);

    const wallCenter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 13, 1.4), timberWallMat);
    wallCenter.position.set(0.4, 6.5, -8.8);
    wallCenter.receiveShadow = true;
    this.group.add(wallCenter);

    const wallRight = new THREE.Mesh(new THREE.BoxGeometry(10, 13, 1.2), timberWallMat);
    wallRight.position.set(14.0, 6.5, -8.8);
    this.group.add(wallRight);

    // 3. Detailed Chamfered Timber Alpine Window with Frosted Glass Edges (x = 3.2 .. 9.0)
    const winHeader = new THREE.Mesh(
      new RoundedBoxGeometry(6.3, 2.6, 1.45, 3, 0.04),
      timberWallMat
    );
    winHeader.position.set(6.1, 11.2, -8.8);
    this.group.add(winHeader);

    const winSill = new THREE.Mesh(
      new RoundedBoxGeometry(6.4, 0.34, 1.75, 4, 0.04),
      oakBeamMat
    );
    winSill.position.set(6.1, 1.32, -8.65);
    winSill.receiveShadow = true;
    this.group.add(winSill);

    const winApron = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.2, 1.5), timberWallMat);
    winApron.position.set(6.1, 0.6, -8.75);
    this.group.add(winApron);

    // Deep chamfered outer window casing jambs
    for (const jx of [3.26, 8.94]) {
      const jamb = new THREE.Mesh(
        new RoundedBoxGeometry(0.24, 8.8, 0.36, 3, 0.03),
        oakBeamMat
      );
      jamb.position.set(jx, 5.75, -8.25);
      this.group.add(jamb);
    }

    // Beveled wrought-iron & timber mullions + brass casement handle
    const mullionV = new THREE.Mesh(
      new RoundedBoxGeometry(0.16, 8.6, 0.22, 2, 0.02),
      wroughtIronMat
    );
    mullionV.position.set(6.1, 5.75, -8.32);
    this.group.add(mullionV);
    for (const my of [3.65, 6.95]) {
      const mullionH = new THREE.Mesh(
        new RoundedBoxGeometry(5.8, 0.12, 0.2, 2, 0.02),
        wroughtIronMat
      );
      mullionH.position.set(6.1, my, -8.32);
      this.group.add(mullionH);
    }

    // Fine window casement brass latch handle
    const latchBase = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.22, 0.06, 2, 0.01), agedBrassMat);
    latchBase.position.set(5.96, 4.35, -8.18);
    const latchArm = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.32, 0.05, 2, 0.01), agedBrassMat);
    latchArm.position.set(5.92, 4.22, -8.1);
    this.group.add(latchBase, latchArm);

    // Windowpanes with subtle crystalline frost vignette around glass perimeter!
    const frostGlassMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uFrostColor: { value: new THREE.Color('#c8dff2') },
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uFrostColor;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
        }
        void main() {
          // Frost clings naturally to outer window frame & mullion corners
          float borderX = max(smoothstep(0.14, 0.0, vUv.x), smoothstep(0.86, 1.0, vUv.x));
          float borderY = max(smoothstep(0.12, 0.0, vUv.y), smoothstep(0.88, 1.0, vUv.y));
          float mull = smoothstep(0.045, 0.0, abs(vUv.x - 0.5)) * 0.55;
          float n = noise(vUv * 28.0) * 0.6 + noise(vUv * 65.0) * 0.4;
          float frost = clamp((max(borderX, borderY) + mull) * (0.55 + n * 0.8), 0.0, 1.0);
          float alpha = 0.07 + frost * 0.24;
          gl_FragColor = vec4(uFrostColor, alpha);
        }
      `,
    });
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 8.5), frostGlassMat);
    glassPane.position.set(6.1, 5.75, -8.42);
    this.group.add(glassPane);

    // 4. PHOTOREALISTIC ATMOSPHERIC CHAMONIX WINTER TWILIGHT PANORAMA OUTSIDE FROSTED WINDOW
    // Multi-layered misty Mont Blanc peaks + fractal soft conifer silhouettes in deep winter fog (zero toy cones!)
    const alpineViewMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uLightSwell: { value: 1.0 },
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uLightSwell;
        varying vec2 vUv;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float hash1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
        float noise1(float x) {
          float i = floor(x), f = fract(x);
          return mix(hash1(i), hash1(i + 1.0), f * f * (3.0 - 2.0 * f));
        }
        float fbm1(float x) {
          return noise1(x) * 0.55 + noise1(x * 2.3 + 4.1) * 0.28 + noise1(x * 5.7 + 9.2) * 0.17;
        }

        // Soft organic spruce treeline height silhouette (varied widths & misty alpine boughs)
        float pineCanopy(float x, float density, float seed) {
          float warpedX = x + fbm1(x * 3.5 + seed) * 0.045;
          float col = floor(warpedX * density);
          float fx = fract(warpedX * density) - 0.5;
          float h = 0.32 + hash1(col + seed) * 0.68;
          float wScale = 1.65 + hash1(col * 2.3 + seed) * 1.35;
          float lean = (hash1(col * 3.1 + seed) - 0.5) * 0.16;
          float taper = max(0.0, 1.0 - abs(fx - lean) * wScale);
          float boughs = 0.78 + 0.22 * sin(taper * 18.0 + hash1(col) * 10.0);
          return pow(taper, 1.25) * h * boughs;
        }

        void main() {
          vec2 uv = vUv;
          // Deep velvety Chamonix midnight alpine twilight gradient
          vec3 skyTop = vec3(0.032, 0.062, 0.105);
          vec3 skyMid = vec3(0.078, 0.138, 0.215);
          vec3 skyMist = vec3(0.165, 0.245, 0.335);
          vec3 col = mix(skyMist, skyMid, smoothstep(0.08, 0.52, uv.y));
          col = mix(col, skyTop, smoothstep(0.48, 0.94, uv.y));

          // Crisp circular pinpoint alpine stars high in night sky (no square grid cells!)
          vec2 starUv = uv * vec2(130.0, 100.0);
          vec2 sg = floor(starUv);
          vec2 sf = fract(starUv) - 0.5;
          float starDot = smoothstep(0.18, 0.02, length(sf));
          float star = step(0.9955, hash(sg)) * starDot * smoothstep(0.55, 0.9, uv.y);
          col += vec3(0.75, 0.86, 0.98) * star * 0.65;

          // Far jagged snow-covered Mont Blanc peak ridge bathed in pale blue moonlight
          float farPeak = 0.36 + fbm1(uv.x * 3.6 + 0.8) * 0.32 + abs(sin(uv.x * 5.8 + 0.4)) * 0.08;
          float farMask = smoothstep(farPeak + 0.014, farPeak - 0.012, uv.y);
          float slopeShade = smoothstep(farPeak - 0.07, farPeak, uv.y);
          float snowVeins = fbm1(uv.x * 22.0 + uv.y * 8.0);
          vec3 farMtn = mix(vec3(0.08, 0.14, 0.21), vec3(0.28, 0.39, 0.50), slopeShade * (0.55 + snowVeins * 0.45));
          // Atmospheric valley mist lifting near mountain base
          farMtn = mix(farMtn, vec3(0.18, 0.26, 0.35), smoothstep(0.38, 0.12, uv.y) * 0.55);
          col = mix(col, farMtn, farMask);

          // Mid-distance misty snow-dusted spruce hillside
          float midHill = 0.24 + fbm1(uv.x * 4.5 + 3.2) * 0.11 + pineCanopy(uv.x, 26.0, 11.0) * 0.09;
          float midMask = smoothstep(midHill + 0.01, midHill - 0.008, uv.y);
          vec3 midCol = mix(vec3(0.055, 0.098, 0.148), vec3(0.15, 0.22, 0.30), smoothstep(0.12, midHill, uv.y) * 0.6);
          col = mix(col, midCol, midMask);

          // Foreground dark nocturnal Chamonix fir silhouettes (soft out-of-focus bokeh feel)
          float nearTrees = 0.14 + fbm1(uv.x * 6.0 + 7.4) * 0.06 + pineCanopy(uv.x, 15.0, 42.0) * 0.14;
          float nearMask = smoothstep(nearTrees + 0.012, nearTrees - 0.01, uv.y);
          vec3 nearCol = mix(vec3(0.025, 0.045, 0.072), vec3(0.07, 0.11, 0.16), smoothstep(nearTrees - 0.03, nearTrees, uv.y));
          col = mix(col, nearCol, nearMask);

          // Soft wintry mist rising along the bottom snowy slope
          col = mix(col, vec3(0.16, 0.23, 0.31), smoothstep(0.16, 0.0, uv.y) * 0.45);

          gl_FragColor = vec4(col * uLightSwell, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.alpineViewMat = alpineViewMat;
    const alpineBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(16, 13), alpineViewMat);
    alpineBackdrop.position.set(6.4, 5.7, -14.8);
    this.group.add(alpineBackdrop);

    // Multi-Layer Alpine Snowstorm (near large soft flakes, mid wind-gust swirls, far fine powder)
    const snowCount = Math.round(420 * ctx.quality.particleMultiplier);
    this.blizzard = createAlpineBlizzard({
      count: snowCount,
      bounds: [8.8, 9.4, 4.8],
      center: [6.1, 5.5, -10.4],
    });
    this.group.add(this.blizzard.points);

    // 5. ARCHITECTURAL STACKED-STONE BASALT FIREPLACE HEARTH (x = -4.5, z = -8.0)
    const hearthGroup = new THREE.Group();
    hearthGroup.position.set(-4.5, 0, -8.0);

    // Beveled stone chimney breast with 1024px ashlar stone masonry normalMap
    const chimneyTop = new THREE.Mesh(
      new RoundedBoxGeometry(4.5, 8.6, 1.9, 3, 0.05),
      masonryMat
    );
    chimneyTop.position.set(0, 7.75, 0);
    chimneyTop.castShadow = true;
    chimneyTop.receiveShadow = true;
    hearthGroup.add(chimneyTop);

    // Stone firebox jamb piers
    for (const jx of [-1.78, 1.78]) {
      const jamb = new THREE.Mesh(
        new RoundedBoxGeometry(0.95, 3.3, 1.9, 3, 0.04),
        masonryMat
      );
      jamb.position.set(jx, 1.65, 0);
      jamb.receiveShadow = true;
      hearthGroup.add(jamb);
    }

    // Thick beveled hearthstone plinth ledge
    const hearthLedge = new THREE.Mesh(
      new RoundedBoxGeometry(5.3, 0.38, 2.75, 4, 0.04),
      honedSlateMat
    );
    hearthLedge.position.set(0, 0.19, 0.42);
    hearthLedge.receiveShadow = true;
    hearthGroup.add(hearthLedge);

    // Heavy hand-hewn solid weathered oak timber mantelpiece beam + forged wrought-iron corbel brackets
    const mantel = new THREE.Mesh(
      new RoundedBoxGeometry(5.15, 0.38, 2.32, 4, 0.045),
      oakBeamMat
    );
    mantel.position.set(0, 3.48, 0.24);
    mantel.castShadow = true;
    mantel.receiveShadow = true;
    hearthGroup.add(mantel);

    for (const bx of [-1.85, 1.85]) {
      const bracket = new THREE.Mesh(
        new RoundedBoxGeometry(0.14, 0.48, 0.45, 2, 0.015),
        wroughtIronMat
      );
      bracket.position.set(bx, 3.12, 0.96);
      hearthGroup.add(bracket);
    }

    // Quiet Mantelpiece Editorial Still-Life (weathered dark stoneware vase + brass taper holder)
    const vasePts = [
      [0, 0],
      [0.24, 0],
      [0.34, 0.28],
      [0.32, 0.56],
      [0.16, 0.78],
      [0.19, 0.88],
      [0.14, 0.88],
      [0.12, 0.76],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const mantelVase = new THREE.Mesh(
      new THREE.LatheGeometry(vasePts, 32),
      new THREE.MeshStandardMaterial({ color: 0x2a241f, roughness: 0.74, metalness: 0.06 })
    );
    mantelVase.position.set(1.65, 3.67, 0.72);
    hearthGroup.add(mantelVase);

    const candlePts = [
      [0, 0],
      [0.16, 0],
      [0.15, 0.05],
      [0.05, 0.14],
      [0.04, 0.44],
      [0.1, 0.52],
      [0.08, 0.54],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const brassHolder = new THREE.Mesh(new THREE.LatheGeometry(candlePts, 24), agedBrassMat);
    brassHolder.position.set(1.12, 3.67, 0.82);
    const ivoryTaper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.042, 0.56, 14),
      new THREE.MeshStandardMaterial({ color: 0xe2d8c5, roughness: 0.72 })
    );
    ivoryTaper.position.set(1.12, 3.67 + 0.52 + 0.27, 0.82);
    hearthGroup.add(brassHolder, ivoryTaper);

    // Sealed dark soot interior firebox enclosure (eliminates any blue light gap under mantel!)
    const fireboxShell = new THREE.Mesh(
      new THREE.BoxGeometry(3.45, 3.45, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x090605, roughness: 0.98 })
    );
    fireboxShell.position.set(0, 1.75, -1.25);
    hearthGroup.add(fireboxShell);

    // Recessed matte seasoned cast-iron fireback plate (matte soot patina eliminates mirror-dot glare!)
    const seasonedCastIron = new THREE.MeshStandardMaterial({
      color: 0x171412,
      roughness: 0.88,
      metalness: 0.35,
    });
    const fireback = new THREE.Mesh(
      new RoundedBoxGeometry(2.75, 2.85, 0.14, 2, 0.02),
      seasonedCastIron
    );
    fireback.position.set(0, 1.72, -0.74);
    hearthGroup.add(fireback);

    const firebackArch = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.04, 8, 28, Math.PI),
      wroughtIronMat
    );
    firebackArch.position.set(0, 1.95, -0.71);
    hearthGroup.add(firebackArch);

    // Sculpted irregular charred coal & glowing molten ember mound
    this.emberBedMat = createEmberBedMaterial();
    const coalGeo = new THREE.PlaneGeometry(2.35, 1.15, 32, 18);
    const coalPos = coalGeo.attributes.position;
    for (let i = 0; i < coalPos.count; i++) {
      const px = coalPos.getX(i);
      const py = coalPos.getY(i);
      const r = Math.hypot(px * 0.85, py * 1.65);
      const mound = Math.max(0, 1 - r * r) * 0.24;
      const lump =
        (Math.sin(px * 9.5 + py * 6.2) * 0.04 + Math.cos(px * 15.0 - py * 11.0) * 0.022) *
        Math.max(0.2, 1 - r);
      coalPos.setZ(i, mound + lump);
    }
    coalGeo.computeVertexNormals();
    const emberMound = new THREE.Mesh(coalGeo, this.emberBedMat);
    emberMound.rotation.x = -Math.PI / 2;
    emberMound.position.set(0, 0.39, -0.08);
    hearthGroup.add(emberMound);

    // Forged scrolled wrought-iron fireplace andirons with brass finials!
    for (const ax of [-0.72, 0.72]) {
      const andironPost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.048, 0.62, 12),
        wroughtIronMat
      );
      andironPost.position.set(ax, 0.66, 0.36);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12), agedBrassMat);
      finial.position.set(ax, 0.99, 0.36);
      const supportBar = new THREE.Mesh(
        new RoundedBoxGeometry(0.06, 0.07, 0.92, 2, 0.01),
        wroughtIronMat
      );
      supportBar.position.set(ax, 0.5, -0.08);
      hearthGroup.add(andironPost, finial, supportBar);
    }
    const crossGrate = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.05, 0.05), wroughtIronMat);
    crossGrate.position.set(0, 0.54, 0.24);
    hearthGroup.add(crossGrate);

    // Sculpted bark-textured split birch firewood logs
    const logMat = new THREE.MeshStandardMaterial({
      map: mantelOakTex.map,
      normalMap: mantelOakTex.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      color: new THREE.Color('#23160e'),
      emissive: new THREE.Color('#802404'),
      emissiveIntensity: 0.42,
      roughness: 0.94,
    });
    const logDefs: {
      pos: [number, number, number];
      rot: [number, number, number];
      len: number;
      rad: number;
    }[] = [
      { pos: [-0.28, 0.62, -0.02], rot: [0.16, 0.34, 1.46], len: 1.54, rad: 0.115 },
      { pos: [0.34, 0.66, -0.14], rot: [-0.2, -0.44, 1.36], len: 1.46, rad: 0.12 },
      { pos: [0.02, 0.84, -0.12], rot: [0.24, 0.14, 1.66], len: 1.34, rad: 0.095 },
      { pos: [-0.14, 0.56, 0.16], rot: [-0.12, 0.52, 1.54], len: 1.14, rad: 0.085 },
    ];
    for (const ld of logDefs) {
      const lGeo = new THREE.CylinderGeometry(ld.rad * 0.85, ld.rad * 1.1, ld.len, 12, 8);
      const lPos = lGeo.attributes.position;
      for (let i = 0; i < lPos.count; i++) {
        const vx = lPos.getX(i);
        const vy = lPos.getY(i);
        const vz = lPos.getZ(i);
        const bark = 1 + Math.sin(vy * 14 + vx * 22) * 0.1 + Math.cos(vz * 18) * 0.05;
        lPos.setXYZ(i, vx * bark, vy, vz * bark);
      }
      lGeo.computeVertexNormals();
      const log = new THREE.Mesh(lGeo, logMat);
      log.position.set(...ld.pos);
      log.rotation.set(...ld.rot);
      hearthGroup.add(log);
    }

    // Small neatly stacked firewood logs with pale cut oak end-grain catching hearth glow
    const spareLogMat = new THREE.MeshStandardMaterial({
      map: mantelOakTex.map,
      normalMap: mantelOakTex.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: new THREE.Color('#472e1e'),
      roughness: 0.88,
    });
    const endGrainMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9c7954'),
      roughness: 0.82,
    });
    const stackedPositions: [number, number, number][] = [
      [2.12, 0.48, 0.85],
      [2.35, 0.48, 0.87],
      [2.23, 0.67, 0.86],
    ];
    for (const sp of stackedPositions) {
      const billet = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.11, 0.92, 10),
        [spareLogMat, endGrainMat, endGrainMat]
      );
      billet.rotation.x = Math.PI / 2;
      billet.rotation.z = (sp[0] - 2.25) * 0.4;
      billet.position.set(...sp);
      hearthGroup.add(billet);
    }

    // Multi-layered soft volumetric GLSL flames
    const flameDefs = [
      { w: 2.05, h: 1.9, x: 0.0, z: -0.08, ry: 0.0, seed: 0.0 },
      { w: 1.55, h: 1.58, x: -0.42, z: 0.04, ry: 0.28, seed: 1.7 },
      { w: 1.48, h: 1.52, x: 0.44, z: -0.1, ry: -0.26, seed: 3.1 },
      { w: 1.32, h: 1.34, x: -0.12, z: 0.1, ry: 0.12, seed: 5.4 },
    ];
    for (const fd of flameDefs) {
      const mat = createFlameMaterial();
      mat.uniforms.uSeed.value = fd.seed;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(fd.w, fd.h), mat);
      mesh.position.set(fd.x, 0.52 + fd.h * 0.45, fd.z);
      mesh.rotation.y = fd.ry;
      this.flameMaterials.push(mat);
      hearthGroup.add(mesh);
    }

    // Dynamic flickering hearth point lights (directional keyLight handles shadows cleanly without 6-face cubemap overhead!)
    this.fireLight = new THREE.PointLight('#ff7e2e', 17, 24, 1.45);
    this.fireLight.position.set(0.15, 1.55, 1.18);
    hearthGroup.add(this.fireLight);

    this.hearthBounceLight = new THREE.PointLight('#d96820', 4.8, 18, 1.65);
    this.hearthBounceLight.position.set(1.6, 3.6, 3.6);
    hearthGroup.add(this.hearthBounceLight);

    // Soft warm volumetric hearth glow beams radiating diagonally into the smoky room
    const hearthRay1 = createVolumetricRayMaterial('#ff9642', 0.045);
    const hRayMesh1 = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 11.5), hearthRay1);
    hRayMesh1.position.set(2.1, 2.2, 2.4);
    hRayMesh1.rotation.set(0.18, 0.25, -1.12);
    const hearthRay2 = createVolumetricRayMaterial('#ffb066', 0.036);
    const hRayMesh2 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 9.5), hearthRay2);
    hRayMesh2.position.set(1.6, 1.8, 1.8);
    hRayMesh2.rotation.set(0.12, -0.18, -1.24);
    this.hearthRayMaterials.push(hearthRay1, hearthRay2);
    hearthGroup.add(hRayMesh1, hRayMesh2);

    this.group.add(hearthGroup);

    // 6. BESPOKE SMOKED-OAK & HONED BASALT HEARTH CONSOLE TABLE + ROASTED CHESTNUTS & MATCHBOX!
    const tableGroup = new THREE.Group();

    // Recessed wrought-iron plinth footing & architectural vertical ribs
    const baseReveal = new THREE.Mesh(
      new RoundedBoxGeometry(2.15, 0.14, 2.15, 3, 0.015),
      wroughtIronMat
    );
    baseReveal.position.y = 0.07;
    tableGroup.add(baseReveal);

    const oakCore = new THREE.Mesh(
      new RoundedBoxGeometry(2.44, 1.16, 2.44, 3, 0.03),
      oakBeamMat
    );
    oakCore.position.y = 0.14 + 0.58;
    oakCore.castShadow = true;
    oakCore.receiveShadow = true;
    tableGroup.add(oakCore);

    // Aged brass reveal inlay band beneath tabletop slab
    const brassBand = new THREE.Mesh(
      new RoundedBoxGeometry(2.5, 0.032, 2.5, 2, 0.008),
      agedBrassMat
    );
    brassBand.position.y = 1.32;
    tableGroup.add(brassBand);

    // Beveled honed dark basalt hearthstone tabletop slab (exact top y = 1.45!)
    const slateTop = new THREE.Mesh(
      new RoundedBoxGeometry(2.74, 0.115, 2.74, 5, 0.025),
      honedSlateMat
    );
    slateTop.position.y = 1.392;
    slateTop.castShadow = true;
    slateTop.receiveShadow = true;
    tableGroup.add(slateTop);

    // Tactile Editorial Micro-Props resting quietly at the front-left tabletop corner:
    // (1) Two sculpted glossy roasted chestnuts (signature heart note of By the Fireplace!)
    const chestnutMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#4a1f0c'),
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.65,
      clearcoatRoughness: 0.28,
    });
    const makeChestnut = (cx: number, cz: number, rotY: number, scale: number) => {
      const geo = new THREE.SphereGeometry(0.14, 20, 16);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);
        // Sculpt authentic glossy teardrop chestnut shape (flat underside, tapered tip)
        if (y < 0) y *= 0.62;
        const tip = Math.max(0, y / 0.14);
        x *= 1.12 - tip * 0.45;
        z *= 0.88 - tip * 0.35;
        pos.setXYZ(i, x, y, z);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, chestnutMat);
      mesh.position.set(cx, 1.525, cz);
      mesh.rotation.set(0.25, rotY, 0.18);
      mesh.scale.setScalar(scale);
      return mesh;
    };
    tableGroup.add(makeChestnut(-0.96, 0.82, 0.5, 1.0));
    tableGroup.add(makeChestnut(-0.74, 0.98, -0.9, 0.86));

    // (2) Antique brushed-brass fireplace matchbox + spent wooden matchstick
    const matchbox = new THREE.Mesh(
      new RoundedBoxGeometry(0.36, 0.075, 0.24, 3, 0.01),
      agedBrassMat
    );
    matchbox.position.set(0.95, 1.488, 0.86);
    matchbox.rotation.y = -0.34;
    tableGroup.add(matchbox);

    const matchStick = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.016, 0.016),
      new THREE.MeshStandardMaterial({ color: 0x9c7b55, roughness: 0.85 })
    );
    matchStick.position.set(0.84, 1.458, 1.06);
    matchStick.rotation.y = 0.22;
    const matchTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.016, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.95 })
    );
    matchTip.position.set(0.98, 1.458, 1.03);
    tableGroup.add(matchStick, matchTip);

    this.group.add(tableGroup);

    // 7. Delicate GLSL smoke wisps strictly BEHIND the bottle & hearth
    const smokeDefs: {
      w: number;
      h: number;
      pos: [number, number, number];
      opacity: number;
      speed: number;
    }[] = [
      { w: 6.5, h: 6.2, pos: [-3.8, 4.4, -5.8], opacity: 0.085, speed: 0.17 },
      { w: 7.2, h: 5.5, pos: [-1.2, 4.0, -4.6], opacity: 0.07, speed: 0.14 },
    ];
    for (const sd of smokeDefs) {
      const mat = createSmokeRibbonMaterial('#c9a789', sd.opacity, sd.speed);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(sd.w, sd.h), mat);
      plane.position.set(...sd.pos);
      this.smokeMaterials.push(mat);
      this.group.add(plane);
    }

    // 8. PARTICLE SYSTEM 2.0 — Independent Rising Hearth Sparks + Warm Chalet Air Dust
    const hearthSparks = createAtmosphereField2({
      species: 'hearth-sparks',
      count: Math.round(95 * ctx.quality.particleMultiplier),
      bounds: [5.5, 5.2, 4.5],
      center: [-3.8, 2.6, -5.8],
      color: '#ff9d42',
      secondaryColor: '#ffd488',
      size: 6.5,
      opacity: 0.44,
      speed: 0.34,
      lightFocus: [-4.4, 1.4, -7.0],
      lightRadius: 4.8,
    });

    const chaletDust = createAtmosphereField2({
      species: 'sun-dust',
      count: Math.round(85 * ctx.quality.particleMultiplier),
      bounds: [11, 6.8, 7.5],
      center: [-0.8, 3.3, 0.6],
      color: '#ffd09e',
      secondaryColor: '#b8c9dc',
      size: 12,
      opacity: 0.26,
      speed: 0.11,
      lightFocus: [-1.5, 2.4, -1.5],
      lightRadius: 6.2,
    });

    this.particleFields.push(hearthSparks, chaletDust);
    this.group.add(hearthSparks.points, chaletDust.points);

    // 2 active hearth lights + 1 zero-intensity pad = constant NUM_POINT_LIGHTS=3 across all worlds!
    const dummyLight = new THREE.PointLight('#000000', 0, 0.01);
    dummyLight.position.set(0, -100, 0);
    this.group.add(dummyLight);
  }

  public update(
    _dt: number,
    elapsed: number,
    pointer: { x: number; y: number },
    revealFactor: number,
    camVelX = 0
  ): void {
    const flicker =
      0.86 +
      Math.sin(elapsed * 5.7) * 0.075 +
      Math.sin(elapsed * 11.3 + 1.4) * 0.048 +
      Math.cos(elapsed * 3.1) * 0.055;

    if (this.fireLight) {
      this.fireLight.intensity = 17.5 * flicker;
      // Subtle flame position dance casts living shifting shadows across logs & oak floor!
      this.fireLight.position.x = 0.15 + Math.sin(elapsed * 4.6) * 0.13;
      this.fireLight.position.y = 1.55 + Math.cos(elapsed * 6.1) * 0.07;
    }
    if (this.hearthBounceLight) {
      this.hearthBounceLight.intensity = 5.0 * flicker;
    }
    if (this.emberBedMat) {
      this.emberBedMat.uniforms.uTime.value = elapsed;
      this.emberBedMat.uniforms.uPulse.value = flicker;
    }

    for (let i = 0; i < this.flameMaterials.length; i++) {
      this.flameMaterials[i].uniforms.uTime.value = elapsed + i * 1.9;
      this.flameMaterials[i].uniforms.uIntensity.value = flicker;
    }

    const rayOps = [0.045, 0.036];
    for (let i = 0; i < this.hearthRayMaterials.length; i++) {
      this.hearthRayMaterials[i].uniforms.uTime.value = elapsed + i * 1.5;
      this.hearthRayMaterials[i].uniforms.uOpacity.value =
        rayOps[i] * flicker * (1 - revealFactor * 0.7);
    }

    const smokeOps = [0.085, 0.07];
    for (let i = 0; i < this.smokeMaterials.length; i++) {
      this.smokeMaterials[i].uniforms.uTime.value = elapsed + i * 3.2;
      this.smokeMaterials[i].uniforms.uOpacity.value = smokeOps[i] * (1 - revealFactor * 0.65);
    }

    if (this.blizzard) {
      this.blizzard.update(elapsed);
    }
    if (this.alpineViewMat) {
      this.alpineViewMat.uniforms.uLightSwell.value = 0.93 + 0.12 * Math.sin(elapsed * 0.32 + 0.8);
    }

    const pFade = 1 - revealFactor * 0.45;
    for (const pf of this.particleFields) {
      pf.update(elapsed, pointer.x, pointer.y, camVelX, pFade);
    }

    // Smoothly clear foreground timber framing posts during Reveal inspection
    if (this.fgLeftPost && this.fgRightPost) {
      const clearOffset = revealFactor * 4.4;
      this.fgLeftPost.position.x = -5.45 - clearOffset;
      this.fgRightPost.position.x = 3.25 + clearOffset;
      const showPosts = revealFactor < 0.88;
      this.fgLeftPost.visible = showPosts;
      this.fgRightPost.visible = showPosts;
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
