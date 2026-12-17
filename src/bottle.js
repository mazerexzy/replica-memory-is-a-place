import * as THREE from 'three';

/*
  Bottle built after the real Replica 100 ml:
  tall cylinder, soft domed shoulder, heavy base, cotton-wrapped neck,
  chrome spray pump (no cap), big framed paper label.
  Units: body radius = 1, bottle stands on y = 0.
*/

export const FILL_Y = 2.62;
export const BOTTLE_H = 3.9;
const R = 1;
const WALL_TOP = 2.4;
const NECK_R = 0.47;
const NECK_Y = 2.96;
const NECK_TOP = 3.36;

function outerProfile(scale = 1) {
  const pts = [];
  const v = (x, y) => pts.push(new THREE.Vector2(x * scale, y));
  v(0, 0);
  v(0.86, 0);
  // rounded foot
  const fr = 0.12;
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * (Math.PI / 2);
    v(R - fr + Math.cos(a) * fr, fr + Math.sin(a) * fr);
  }
  v(R, WALL_TOP);
  // domed shoulder (cubic bezier)
  const sh = new THREE.CubicBezierCurve(
    new THREE.Vector2(R, WALL_TOP),
    new THREE.Vector2(R, 2.78),
    new THREE.Vector2(0.66, NECK_Y - 0.02),
    new THREE.Vector2(NECK_R, NECK_Y)
  );
  sh.getPoints(40).slice(1).forEach((p) => v(p.x, p.y));
  v(NECK_R, NECK_TOP - 0.03);
  v(NECK_R - 0.03, NECK_TOP);
  v(0, NECK_TOP);
  return pts;
}

/** cut a lathe profile to the band a..b, closing it on the axis */
function clipProfile(pts, a, b) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[i + 1];
    if (p.y >= a && p.y <= b) out.push(p.clone());
    if (!q) break;
    for (const lim of [a, b]) {
      if ((p.y - lim) * (q.y - lim) < 0) {
        const t = (lim - p.y) / (q.y - p.y);
        out.push(new THREE.Vector2(p.x + (q.x - p.x) * t, lim));
      }
    }
  }
  out.sort((m, n) => m.y - n.y || 0);
  if (out[0].x > 0) out.unshift(new THREE.Vector2(0, out[0].y));
  if (out[out.length - 1].x > 0) out.push(new THREE.Vector2(0, out[out.length - 1].y));
  return out;
}

/** inner cavity: thick base and walls */
function innerProfile() {
  const pts = [];
  const v = (x, y) => pts.push(new THREE.Vector2(x, y));
  v(0, 0.27);
  v(0.84, 0.27);
  for (let i = 1; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
    v(0.86 + Math.cos(a) * 0.08, 0.35 + Math.sin(a) * 0.08);
  }
  v(0.94, WALL_TOP - 0.02);
  const sh = new THREE.CubicBezierCurve(
    new THREE.Vector2(0.94, WALL_TOP - 0.02),
    new THREE.Vector2(0.94, 2.72),
    new THREE.Vector2(0.58, NECK_Y - 0.06),
    new THREE.Vector2(0.38, NECK_Y - 0.03)
  );
  sh.getPoints(30).slice(1).forEach((p) => v(p.x, p.y));
  v(0.36, NECK_TOP - 0.05);
  v(0, NECK_TOP - 0.05);
  return pts;
}

/* ---------- label: framed paper tag ---------- */

export function makeLabelTexture(f, renderer) {
  const W = 1200, H = 1500;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');

  g.fillStyle = '#fbfbf8';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 14000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.018)' : 'rgba(255,255,255,0.5)';
    g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
  }

  const ink = '#141414';
  const sans = (w, s) => `${w} ${s}px "Inter Variable", "Helvetica Neue", Arial, sans-serif`;
  const type = (s) => `400 ${s}px "Courier Prime", "Courier New", monospace`;
  const serif = (s) => `400 ${s}px "Libre Caslon Text", "Times New Roman", serif`;
  const spacing = (px) => { try { g.letterSpacing = px; } catch (e) { /* noop */ } };

  // frame
  g.strokeStyle = ink;
  g.lineWidth = 7;
  g.strokeRect(52, 52, W - 104, H - 104);

  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';

  g.font = sans(800, 168);
  spacing('-2px');
  g.fillText('REPLICA', W / 2, 270);
  spacing('0px');

  g.font = sans(700, 44);
  ['REPRODUCTION OF FAMILIAR', 'SCENTS AND MOMENTS OF VARYING', 'LOCATIONS AND PERIODS'].forEach((l, i) =>
    g.fillText(l, W / 2, 352 + i * 54)
  );

  const rows = [
    ['Originally:', f.name],
    ['Provenance and Period:', `${f.place}, ${f.year}`],
    ['Fragrance Description:', f.description],
    ['Style Description:', f.style],
  ];
  let y = 590;
  const left = 120, right = W - 120;
  for (const [k, v] of rows) {
    g.textAlign = 'left';
    g.font = sans(700, 56);
    g.fillStyle = ink;
    g.fillText(k, left, y);
    y += 70;
    g.textAlign = 'center';
    g.fillStyle = '#4a4a4a';
    let s = 50;
    g.font = type(s);
    while (g.measureText(v).width > right - left - 40 && s > 30) { s -= 2; g.font = type(s); }
    g.fillText(v, W / 2, y);
    g.fillStyle = '#6a6a6a';
    for (let x = left + 40; x < right - 40; x += 11) g.fillRect(x, y + 14, 5, 2.5);
    y += 84;
  }

  g.fillStyle = ink;
  g.textAlign = 'center';
  g.font = serif(112);
  g.fillText('Maison Margiela', W / 2, H - 190);
  g.font = sans(600, 34);
  spacing('9px');
  g.fillText('PARIS', W / 2 + 4, H - 128);
  spacing('0px');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

/* ---------- materials shared across bottles ---------- */

let shared;
function sharedMaterials() {
  if (shared) return shared;
  shared = {
    chrome: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, metalness: 1, roughness: 0.12, envMapIntensity: 2.2 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0b0b0b, metalness: 0.2, roughness: 0.5 }),
    cotton: new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.9, metalness: 0, envMapIntensity: 1.6 }),
    // reflection-only glass skin, added on top of the refracting volume
    shell: new THREE.MeshPhysicalMaterial({
      color: 0x000000,
      metalness: 0,
      roughness: 0.015,
      ior: 1.5,
      specularIntensity: 1,
      clearcoat: 1,
      clearcoatRoughness: 0.01,
      envMapIntensity: 1.4,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide, // back faces add the far wall's reflections, seen through the glass
    }),
    labelBack: new THREE.MeshStandardMaterial({ color: 0xe4e1da, roughness: 0.9, side: THREE.BackSide, transparent: true }),
    // thin bright contour where the inner wall turns away: reads as thick glass
    innerRim: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - w.xyz);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV;
        void main() {
          float f = 1.0 - abs(dot(normalize(vN), vV));
          float rim = pow(f, 4.0) * 0.4;
          gl_FragColor = vec4(vec3(rim), 1.0);
        }`,
    }),
    // darkens the silhouette like real thick glass (multiplied over the refraction)
    edge: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.ZeroFactor,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - w.xyz);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV;
        void main() {
          float f = 1.0 - max(dot(normalize(vN), vV), 0.0);
          float k = 1.0 - smoothstep(0.35, 0.95, f) * 0.78;
          gl_FragColor = vec4(vec3(k), 1.0);
        }`,
    }),
    meniscus: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }),
  };
  return shared;
}

/* ---------- bottle ---------- */

export function createBottle() {
  const M = sharedMaterials();
  const root = new THREE.Group();
  const spin = new THREE.Group();
  root.add(spin);

  // refracting volume: thick glass + juice behave almost as one solid
  const volMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0,
    transmission: 1,
    thickness: 1.5,
    ior: 1.45,
    dispersion: 0.35,
    specularIntensity: 0.25,
    attenuationColor: new THREE.Color('#ffffff'),
    attenuationDistance: 9,
  });
  const outer = outerProfile(0.997);
  const vol = new THREE.Mesh(new THREE.LatheGeometry(clipProfile(outer, 0, FILL_Y), 160), volMat);
  spin.add(vol);

  // air above the juice: same glass, less material to look through
  const airMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0,
    transmission: 1,
    thickness: 0.35,
    ior: 1.5,
    specularIntensity: 0.25,
  });
  const air = new THREE.Mesh(new THREE.LatheGeometry(clipProfile(outer, FILL_Y, NECK_TOP), 160), airMat);
  spin.add(air);

  const inner = new THREE.Mesh(new THREE.LatheGeometry(innerProfile(), 128), M.innerRim);
  inner.renderOrder = 1;
  spin.add(inner);

  const shellGeo = new THREE.LatheGeometry(outerProfile(1.002), 160);
  const edge = new THREE.Mesh(shellGeo, M.edge);
  edge.renderOrder = 1;
  spin.add(edge);
  const shell = new THREE.Mesh(shellGeo, M.shell);
  shell.renderOrder = 2;
  spin.add(shell);

  // juice line
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.905, 0.004, 6, 128), M.meniscus);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = FILL_Y;
  ring.renderOrder = 3;
  spin.add(ring);

  // cotton-wrapped neck
  const turns = 11;
  const h0 = NECK_Y + 0.01, h1 = NECK_TOP + 0.01;
  // two-ply cord: each ply twists around the helical path
  class Ply extends THREE.Curve {
    constructor(phase) { super(); this.phase = phase; }
    getPoint(t, out = new THREE.Vector3()) {
      const a = t * turns * Math.PI * 2;
      const b = a * 9 + this.phase;
      const r = 0.507 + Math.cos(b) * 0.011;
      return out.set(Math.cos(a) * r, h0 + (h1 - h0) * t + Math.sin(b) * 0.011, Math.sin(a) * r);
    }
  }
  for (const ph of [0, Math.PI]) {
    spin.add(new THREE.Mesh(new THREE.TubeGeometry(new Ply(ph), turns * 160, 0.0135, 6, false), M.cotton));
  }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, h1 - h0, 64), M.cotton);
  core.position.y = (h0 + h1) / 2;
  spin.add(core);

  // chrome pump
  const lathe = (pts, mat) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 96), mat);
  const collar = lathe([[0, 0], [0.43, 0], [0.445, 0.015], [0.445, 0.07], [0.43, 0.085], [0.16, 0.09], [0, 0.09]], M.chrome);
  collar.position.y = NECK_TOP + 0.02;
  const actuator = lathe([[0, 0], [0.12, 0], [0.12, 0.06], [0.3, 0.06], [0.315, 0.075], [0.315, 0.39], [0.3, 0.41], [0.2, 0.425], [0, 0.428]], M.chrome);
  actuator.position.y = NECK_TOP + 0.1;
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 24), M.dark);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, NECK_TOP + 0.36, 0.305);
  const dimple = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.008, 8, 48), M.dark);
  dimple.rotation.x = Math.PI / 2;
  dimple.position.y = NECK_TOP + 0.528;
  spin.add(collar, actuator, nozzle, dimple);

  // label (transparent queue keeps it out of the refraction pass)
  const arc = 1.58;
  const labelGeo = new THREE.CylinderGeometry(R + 0.006, R + 0.006, 1.97, 96, 1, true, -arc / 2, arc);
  const labelMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, transparent: true });
  const label = new THREE.Mesh(labelGeo, labelMat);
  const labelBack = new THREE.Mesh(labelGeo, M.labelBack);
  label.position.y = labelBack.position.y = 1.4;
  label.renderOrder = labelBack.renderOrder = 4;
  spin.add(label, labelBack);

  return {
    root,
    spin,
    vol,
    volMat,
    setLabel(tex) {
      if (labelMat.map !== tex) {
        labelMat.map = tex;
        labelMat.needsUpdate = true;
      }
    },
    setJuice(color) {
      volMat.attenuationColor.copy(color);
    },
  };
}
