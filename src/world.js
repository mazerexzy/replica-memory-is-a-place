import * as THREE from 'three';
import { createBottle, makeLabelTexture } from './bottle.js';
import { FRAGRANCES, NEUTRAL } from './data.js';

/* ---------- studio environment: dark room with three softboxes ---------- */

function studioEnvironment(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x030303);
  const box = (w, h, intensity, pos, look) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(intensity, intensity, intensity), side: THREE.DoubleSide, toneMapped: false })
    );
    m.position.set(...pos);
    m.lookAt(...look);
    env.add(m);
  };
  box(1.1, 9, 7, [-5, 1.5, 2.5], [0, 1.5, 0]); // left strip
  box(1.1, 9, 5, [5, 1.5, 2.5], [0, 1.5, 0]); // right strip
  box(7, 3, 2.2, [0, 7, 1], [0, 0, 0]); // top softbox
  box(3, 7, 0.6, [0, 2, -6], [0, 2, 0]); // weak back light
  box(9, 4, 1.2, [0, 3.5, 9], [0, 2, 0]); // broad front fill (for chrome & cotton)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0).texture;
  pmrem.dispose();
  return tex;
}

/* ---------- cyclorama: floor curving into the wall (opaque, so the glass refracts it) ---------- */

function createCyclorama() {
  const L = 40, W = 80, segs = 200;
  const geo = new THREE.PlaneGeometry(W, L, 1, segs);
  const pos = geo.attributes.position;
  // path in (z, y): floor from z=12 to z=-3, arc r=3, wall up to y=25
  const r = 3, floorLen = 15, arcLen = (Math.PI / 2) * r;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const s = (pos.getY(i) / L + 0.5) * (floorLen + arcLen + 22);
    let y, z;
    if (s < floorLen) { z = 12 - s; y = 0; }
    else if (s < floorLen + arcLen) {
      const a = (s - floorLen) / r;
      z = -3 - Math.sin(a) * r; y = r - Math.cos(a) * r;
    } else { z = -6; y = r + (s - floorLen - arcLen); }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uBg: { value: new THREE.Color('#0c0c0c') },
      uGlow: { value: new THREE.Color() },
      uLight: { value: new THREE.Vector2(0, 0) },
      uPanelW: { value: 1.5 },
      uShadows: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBg, uGlow;
      uniform vec2 uLight;
      uniform float uPanelW;
      uniform vec3 uShadows[5];
      varying vec3 vW;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 col = uBg;
        // soft light pool on the wall behind the bottle
        vec3 L = vec3(uLight.x, 2.3, -6.0);
        vec3 d = vW - L;
        float spot = exp(-(d.x * d.x) / 16.0 - (d.y * d.y) / 10.0 - (d.z * d.z) / 60.0);
        // light spill on the floor
        float onFloor = 1.0 - smoothstep(0.0, 1.2, vW.y);
        float pool = exp(-(pow(vW.x - uLight.x, 2.0) / 12.0) - pow(vW.z + 2.0, 2.0) / 14.0) * onFloor;
        col += uGlow * (spot * 1.15 + pool * 0.35);
        // tall soft backlight panel behind the bottle: the glass turns it into a bright core
        float bx = abs(vW.x - uLight.x);
        float soft = 1.15 + (uPanelW - 1.5) * 0.3;
        float panel = smoothstep(uPanelW, uPanelW - soft, bx) * smoothstep(0.4, 2.0, vW.y) * smoothstep(8.5, 4.5, vW.y) * (1.0 - onFloor);
        col += mix(uGlow, vec3(1.0), 0.55) * panel * 0.55;
        // contact shadows
        float sh = 0.0;
        for (int i = 0; i < 5; i++) {
          float dd = length(vW.xz - uShadows[i].xy);
          sh += uShadows[i].z * (0.7 * exp(-dd * dd / 0.75) + 0.25 * exp(-dd * dd / 3.5));
        }
        col *= 1.0 - clamp(sh, 0.0, 0.85) * onFloor;
        col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* ---------- colours ---------- */

const GLOW_N = new THREE.Color(NEUTRAL.glow);
const GLOWS = FRAGRANCES.map((f) => new THREE.Color(f.glow));
const JUICES = FRAGRANCES.map((f) => new THREE.Color(f.juice));
const tmp = new THREE.Color();

function along(list, k, out) {
  const i = Math.max(0, Math.min(list.length - 1, Math.floor(k)));
  const j = Math.min(list.length - 1, i + 1);
  return out.copy(list[i]).lerp(list[j], THREE.MathUtils.smoothstep(k - i, 0, 1));
}

/* ---------- world ---------- */

export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);

    // driven by the scroll timeline
    this.S = {
      neutral: 1,
      mem: 0,
      cx: 0, cy: 2.2, cz: 13,
      tx: 0, ty: 1.85,
      bx: 0, rotY: 0, sway: 1,
      shelf: 0,
    };
    this.mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    this.hovered = -1;
    this.glow = new THREE.Color();
    this.juice = new THREE.Color();
  }

  init() {
    const { renderer, scene } = this;
    scene.environment = studioEnvironment(renderer);

    const key = new THREE.DirectionalLight(0xffffff, 1.3);
    key.position.set(2, 6, 8);
    scene.add(key);

    this.cyc = createCyclorama();
    scene.add(this.cyc);

    this.labels = FRAGRANCES.map((f) => makeLabelTexture(f, renderer));

    this.bottle = createBottle();
    scene.add(this.bottle.root);

    // the other three bottles join for the collection shot
    this.shelf = [0, 1, 2].map((i) => {
      const b = createBottle();
      b.setLabel(this.labels[i]);
      b.setJuice(JUICES[i]);
      b.root.visible = false;
      b.hover = 0;
      b.vol.userData.index = i;
      scene.add(b.root);
      return b;
    });
    this.bottle.vol.userData.index = 3;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-10, -10);

    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointermove', (e) => {
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.pointer.set(this.mouse.x, this.mouse.y);
    });

    this.shelf.forEach((b) => (b.root.visible = true));
    renderer.compile(scene, this.camera);
    this.shelf.forEach((b) => (b.root.visible = false));
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.zoom = w / h < 1.2 ? (1.2 / (w / h)) * 0.95 : 1; // keep framing on narrow screens
  }

  update(dt, t) {
    const { S, bottle, camera } = this;
    const m = this.mouse;
    m.sx += (m.x - m.sx) * Math.min(1, dt * 2.5);
    m.sy += (m.y - m.sy) * Math.min(1, dt * 2.5);

    // colours
    along(GLOWS, S.mem, this.glow).lerp(GLOW_N, S.neutral);
    along(JUICES, S.mem, this.juice);
    const u = this.cyc.material.uniforms;
    u.uGlow.value.copy(this.glow);
    u.uLight.value.set(S.bx * (1 - S.shelf), 0);
    u.uPanelW.value = 1.5 + S.shelf * 5.2;

    // camera
    camera.position.set(S.cx + m.sx * 0.25, S.cy + m.sy * 0.12, S.cz * this.zoom);
    camera.lookAt(S.tx, S.ty, 0);

    // hero bottle
    bottle.root.position.x = S.bx;
    bottle.spin.rotation.y = S.rotY + Math.sin(t * 0.35) * 0.3 * S.sway + m.sx * 0.15;
    bottle.setLabel(this.labels[Math.round(S.mem)]);
    bottle.setJuice(this.juice);

    // collection
    this.hovered = -1;
    if (S.shelf > 0.98) {
      this.raycaster.setFromCamera(this.pointer, camera);
      const hits = this.raycaster.intersectObjects([...this.shelf.map((b) => b.vol), bottle.vol], false);
      if (hits.length) this.hovered = hits[0].object.userData.index;
    }
    const slot = (i) => (i - 1.5) * 2.45;
    this.shelf.forEach((b, i) => {
      const k = THREE.MathUtils.clamp(S.shelf * 1.5 - (2 - i) * 0.25, 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      b.root.visible = k > 0;
      b.hover += ((this.hovered === i ? 1 : 0) - b.hover) * Math.min(1, dt * 5);
      b.root.position.set(THREE.MathUtils.lerp(-14, slot(i), e), 0, b.hover * 0.5);
      b.spin.rotation.y = (1 - e) * 2.5 + Math.sin(t * 0.35 + i) * 0.22 * (1 - b.hover) + m.sx * 0.15;
    });
    bottle.hover = (bottle.hover || 0) + ((this.hovered === 3 ? 1 : 0) - (bottle.hover || 0)) * Math.min(1, dt * 5);
    bottle.root.position.z = bottle.hover * 0.5;

    // contact shadows
    const sh = u.uShadows.value;
    sh[0].set(bottle.root.position.x, bottle.root.position.z, 1);
    this.shelf.forEach((b, i) => sh[i + 1].set(b.root.position.x, b.root.position.z, b.root.visible ? 1 : 0));

    this.renderer.render(this.scene, camera);
  }

  /** screen position of a world point */
  toScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
  }

  /** bottles in collection order: Jazz, Fireplace, Lazy, Bubble */
  get collection() {
    return [...this.shelf, this.bottle];
  }
}
