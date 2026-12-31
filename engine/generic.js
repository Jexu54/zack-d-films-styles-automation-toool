// Any topic: the script brings its own simple 3D models and says what each shot shows.
import * as THREE from 'three';
import { makeHuman } from './human.js';
import { cam, place, shake, lerp, easeInOut, range } from './anim.js';

const PLACES = { // sky top, middle, horizon, floor, show ground shadow
  day: [0x2b78d6, 0x5b9fea, 0x92c3f2, 0xa9cdf1, true],
  night: [0x030714, 0x0a1430, 0x23335c, 0x101a30, true],
  space: [0x010104, 0x030310, 0x0a0a22, 0x010104, false],
  underwater: [0x0a5570, 0x0d6f88, 0x1b93a5, 0x032a3a, false],
  body: [0x3a060c, 0x6e111b, 0xa3303a, 0x2a0408, false],
  desert: [0x3f86d9, 0x8ab6e6, 0xf1d9ae, 0xc99f66, true],
};
const num = (v, d, lo = -20, hi = 20) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d;
const vec = (v, d, lo, hi) => [0, 1, 2].map((i) => num(v?.[i], d[i], lo, hi));

function part(p) {
  const [x, y, z] = vec(p.size, [0.3, 0.3, 0.3], 0.01, 10);
  const geo = {
    box: () => new THREE.BoxGeometry(x, y, z),
    sphere: () => new THREE.SphereGeometry(0.5, 40, 28).scale(x, y, z),
    cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 40).scale(x, y, z),
    cone: () => new THREE.ConeGeometry(0.5, 1, 40).scale(x, y, z),
    capsule: () => new THREE.CapsuleGeometry(0.5, 1, 8, 24).scale(x, y / 2, z),
    torus: () => new THREE.TorusGeometry(0.38, 0.12, 16, 48).scale(x, y, z / 0.24),
  }[p.shape] || (() => new THREE.BoxGeometry(x, y, z));
  const color = new THREE.Color(/^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#999999');
  const m = new THREE.Mesh(geo(), new THREE.MeshPhysicalMaterial({
    color, roughness: p.metal ? 0.3 : 0.6, metalness: p.metal ? 1 : 0, clearcoat: 0.3,
    emissive: p.glow ? color : 0x000000, emissiveIntensity: p.glow ? 0.9 : 0,
  }));
  m.position.set(...vec(p.pos, [0, 0, 0]));
  m.rotation.set(...vec(p.rot, [0, 0, 0], -360, 360).map(THREE.MathUtils.degToRad));
  m.castShadow = m.receiveShadow = true;
  return m;
}

function actorPose(man, action, t) {
  const s = Math.sin(t * (action === 'run' ? 10 : 5));
  const stride = action === 'run' ? 0.9 : action === 'walk' ? 0.45 : 0;
  const up = action === 'scared' ? -2.4 : 0;
  man.setPose({
    lSh: [-stride * s + up * 0.4, 0, 0.16 - up * 0.3], rSh: [stride * s + up * 0.4, 0, -0.16 + up * 0.3],
    lEl: [-0.25 + up * 0.5, 0, 0], rEl: [-0.25 + up * 0.5, 0, 0],
    lHip: [stride * s, 0, 0.07], rHip: [-stride * s, 0, -0.07],
    lKn: [stride * Math.max(0, -s), 0, 0], rKn: [stride * Math.max(0, s), 0, 0],
    chest: [Math.sin(t * 1.6) * 0.015, 0, 0],
    ...(action === 'point' ? { rSh: [-1.5, 0, -0.1], rEl: [0, 0, 0] } : {}),
    ...(action === 'wave' ? { rSh: [0, 0, -2.6], rEl: [0, 0, -0.5 + Math.sin(t * 9) * 0.4] } : {}),
  });
  man.setMouth(action === 'scared' ? 0.8 : 0);
}

function makeItem(item, models) {
  const holder = new THREE.Group();
  const inner = new THREE.Group(); holder.add(inner);
  let man = null;
  if (item.model === 'man') {
    man = makeHuman('casual'); inner.add(man.root); actorPose(man, item.action, 0);
    if (item.action === 'lie') { man.root.rotation.x = -Math.PI / 2; man.root.position.set(0, 0.16, 0.85); }
  } else {
    for (const p of (models[item.model] || []).slice(0, 30)) inner.add(part(p));
  }
  const from = vec(item.pos, [0, 0, 0]);
  const to = item.to ? vec(item.to, from) : from;
  holder.position.set(...from);
  holder.rotation.y = THREE.MathUtils.degToRad(num(item.turn, 0, -360, 360));
  holder.scale.setScalar(num(item.scale, 1, 0.05, 8));
  return { item, holder, inner, man, from, to };
}

function update({ item, holder, inner, man, from, to }, t, k) {
  holder.position.set(...from.map((v, i) => lerp(v, to[i], k)));
  if (man) actorPose(man, item.action, t);
  if (item.anim === 'spin') inner.rotation.y = t * 1.5;
  if (item.anim === 'bob') inner.position.y = Math.sin(t * 2.5) * 0.08;
  if (item.anim === 'shake') inner.position.x = Math.sin(t * 40) * 0.025;
  if (item.anim === 'grow') inner.scale.setScalar(lerp(0.3, 1.4, k));
  if (item.anim === 'shrink') inner.scale.setScalar(lerp(1.2, 0.3, k));
  if (item.anim === 'fall') inner.rotation.z = -1.5 * easeInOut(range(k, 0.1, 0.7));
}

export function genericShot(scene3d, models, index) {
  return ({ makeStage, len }) => {
    const scene = makeStage({ shadowSize: 7 });
    const [top, mid, horizon, floor, ground] = PLACES[scene3d.place] || PLACES.day;
    const u = scene.userData.sky.material.uniforms;
    u.top.value.set(top); u.mid.value.set(mid); u.horizon.value.set(horizon); u.floorC.value.set(floor);
    scene.traverse((o) => { if (o.material?.isShadowMaterial) o.visible = ground; });
    const items = (scene3d.items || []).slice(0, 8).map((i) => makeItem(i, models));
    for (const i of items) scene.add(i.holder);
    // frame whatever is in the scene, so the camera never misses it
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const i of items) {
      box.expandByObject(i.holder);
      const move = i.to.map((v, n) => v - i.from[n]);
      box.union(new THREE.Box3().setFromObject(i.holder).translate(new THREE.Vector3(...move)));
    }
    if (box.isEmpty()) box.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const c = cam(36);
    const kind = scene3d.camera;
    const zoom = { close: 0.7, wide: 1.25 }[kind] || 1;
    // 9:16 picture: the width is what limits the view
    const dist = Math.max(0.8, sphere.radius / Math.sin(Math.atan(Math.tan(THREE.MathUtils.degToRad(18)) * 720 / 1280)) * 0.8 * zoom);
    return { scene, camera: c, update(t) {
      const k = easeInOut(range(t, 0, len));
      for (const i of items) update(i, t, k);
      const side = index % 2 ? -1 : 1;
      const a = side * (kind === 'orbit' ? lerp(-0.8, 0.8, k) : lerp(0.35, 0.15, k));
      const lift = kind === 'top' ? 0.9 : kind === 'low' ? -0.12 : 0.22;
      const d = dist * lerp(1.08, 0.94, k), o = sphere.center, sh = shake(t, 0.6, index);
      const y = o.y + Math.sin(lift) * d;
      place(c, [o.x + Math.sin(a) * Math.cos(lift) * d + sh[0], ground ? Math.max(0.15, y) : y, o.z + Math.cos(a) * Math.cos(lift) * d],
        [o.x, o.y, o.z]);
      return { dof: { focus: d, aperture: 0.001, maxblur: 0.005 }, bloom: 0.4 };
    } };
  };
}
