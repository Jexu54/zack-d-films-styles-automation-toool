// Armor format: "Could <armor> stop <weapon>?" Everything is driven by engine/job.json (written by make.py).
import * as THREE from 'three';
import { makeHuman } from './human.js';
import { gunArm, bullet, sword, mace, arrow, bow, glowSprite, sparks, rippleOverlay } from './props.js';
import { genericShot } from './generic.js';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, V, cam, place, shake, ikArm } from './anim.js';

// set by setJob() before drawing: which armour, weapon and ending, plus voice timings
let armor, weapon, outcome;
export let DURATION = 0, CAPTIONS = [], SHOTS = [];

const STAND = { lSh: [0.05, 0, 0.16], rSh: [0.05, 0, -0.16], lEl: [-0.25, 0, 0], rEl: [-0.25, 0, 0],
  lHip: [0, 0, 0.07], rHip: [0, 0, -0.07], lAn: [0, 0, -0.07], rAn: [0, 0, 0.07] };

function pose(man, t, pain = 0) {
  const sh = Math.sin(t * 23) * 0.02 * pain;
  man.setPose({ ...STAND, chest: [Math.sin(t * 1.6) * 0.012 - 0.1 * pain + sh, 0.1 * pain, 0],
    neck: [-0.2 * pain, sh, 0], head: [-0.22 * pain, 0, sh],
    lSh: [0.05, 0, 0.16 + 0.2 * pain], rSh: [0.05 - 0.4 * pain, 0, -0.16 - 0.25 * pain], rEl: [-0.25 - 0.9 * pain, 0, 0] });
  man.setMouth(pain * 0.9);
}

// stage with the armoured man and the point on his chest that gets hit
function target(makeStage, opts = {}) {
  const scene = makeStage({ shadowSize: 2.5, ...opts });
  const man = makeHuman(armor); scene.add(man.root); pose(man, 0);
  scene.updateMatrixWorld(true);
  const from = V(0.04, 1.33, 2), to = V(0.04, 1.33, 0);
  const rc = new THREE.Raycaster(from, to.clone().sub(from).normalize(), 0, 5);
  const h = rc.intersectObject(man.armor.plate, false)[0];
  const hit = h ? h.point.clone() : V(0.04, 1.33, 0.2);
  return { scene, man, hit };
}

// a weapon whose striking point is the group origin and whose travel direction is +z
function striker() {
  const g = new THREE.Group();
  if (weapon === 'bullet') {
    const b = bullet(3.5); b.rotation.x = Math.PI / 2; b.position.z = -0.065; g.add(b); g.morph = b;
  } else if (weapon === 'arrow') g.add(arrow());
  else {
    const w = weapon === 'sword' ? sword() : mace();
    // handle upright, so the camera sees the whole weapon
    if (weapon === 'sword') { w.rotation.y = Math.PI / 2; w.position.set(0, -0.5, -0.025); }
    else w.position.set(0, -0.53, -0.11);
    g.add(w);
  }
  return g;
}
// direction of attack: front and a little to the side, so the camera can see it travel
const DIR = V(-0.75, 0, -0.66).normalize();
const SIDE = V(-0.66, 0, 0.75).normalize(); // camera side: sees the attack in profile, from the front
function aim(obj, hit, back) {
  obj.position.copy(hit).addScaledVector(DIR, -back);
  obj.quaternion.setFromUnitVectors(V(0, 0, 1), DIR);
}
const red = (rp, man, hit) => { rp.material.uniforms.uCenter.value.copy(man.armor.plate.worldToLocal(hit.clone())); return rp.material.uniforms; };

// 1. hook: attacker and target
function hook({ makeStage, len, v }) {
  const { scene, man, hit } = target(makeStage, { shadowSize: 4 });
  let act = () => {};
  if (weapon === 'bullet') {
    const gun = gunArm(); scene.add(gun);
    const gp = V(-0.42, 1.3, 1.45), d = hit.clone().sub(gp).normalize();
    gun.position.copy(gp); gun.rotation.y = -Math.atan2(d.z, d.x);
    act = (t) => { gun.position.y = gp.y + Math.sin(t * 2) * 0.006; };
  } else if (weapon === 'arrow') {
    man.root.position.x = -0.35;
    const ar = makeHuman('archer'); ar.root.position.set(0.55, 0, 1.3); ar.root.rotation.y = Math.PI + 0.65; scene.add(ar.root);
    const bw = bow(); ar.j.lWr.add(bw); bw.position.set(0, -0.065, 0); bw.rotation.set(Math.PI / 2, 0, 0.12);
    act = (t) => {
      ar.setPose({ chest: [0, -0.35, 0], neck: [0.05, 0.4, 0], head: [0.1, 0.1, 0], lSh: [-1.48, 0, 0.12], lEl: [-0.08, 0, 0] });
      bw.update(easeInOut(range(t, 0.1, len)));
      ar.root.updateMatrixWorld(true);
      ikArm(ar, 'r', bw.localToWorld(bw.nock.clone()), ar.root.localToWorld(V(-0.4, 1.45, -0.6)), V(0, 0, -1).applyQuaternion(ar.root.quaternion));
    };
  } else {
    man.root.position.x = -0.25;
    const kn = makeHuman('knight'); kn.root.position.set(0.4, 0, 1.0); kn.root.rotation.y = Math.PI + 0.55; scene.add(kn.root);
    const w = weapon === 'sword' ? sword() : mace(); kn.j.rWr.add(w); w.position.set(0, -0.07, 0); w.rotation.x = Math.PI / 2;
    act = (t) => {
      const up = easeInOut(range(t, 0.1, len));
      kn.setPose({ drop: -0.04, chest: [0.05, -0.25 * up, 0], neck: [0.1, 0.2, 0], lSh: [-0.3, 0.1, 0.2], lEl: [-1.2, 0, 0],
        lHip: [-0.4, 0, 0.12], lKn: [0.45, 0, 0], rHip: [0.3, 0, -0.1], rKn: [0.25, 0, 0], rAn: [-0.2, 0, 0] });
      kn.root.updateMatrixWorld(true);
      ikArm(kn, 'r', kn.root.localToWorld(V(-0.3, 1.35 + 0.55 * up, 0.25 - 0.45 * up)), kn.root.localToWorld(V(-0.7, 1.0, -0.6)),
        V(0.3, 0.6, -0.5).applyQuaternion(kn.root.quaternion));
    };
  }
  const c = cam(40);
  return { scene, camera: c, update(t) {
    pose(man, t); act(t);
    const k = easeInOut(range(t, 0, len));
    if (v) place(c, [lerp(1.6, 1.1, k), lerp(1.6, 1.45, k), lerp(4.2, 3.7, k)], [0, 1.1, 0.3]);
    else place(c, [lerp(-0.7, -0.35, k), lerp(1.25, 1.2, k), lerp(4.6, 3.8, k)], [0, 1.05, 0.4]);
    return { dof: { focus: 4, aperture: 0.001, maxblur: 0.005 } };
  } };
}

// 2. the armour: slow orbit
function inspect({ makeStage, len, v }) {
  const { scene, man } = target(makeStage, { sunDir: [-3, 5, 5] });
  const c = cam(34);
  return { scene, camera: c, update(t) {
    pose(man, t);
    const a = lerp(-0.6, 0.5, easeInOut(range(t, 0, len)));
    const k = easeInOut(range(t, 0, len));
    if (v) place(c, [lerp(0.55, 0.3, k), lerp(1.05, 1.5, k), 0.95], [0, lerp(1.1, 1.38, k), 0.1]);
    else place(c, [Math.sin(a) * 1.45, 1.4, Math.cos(a) * 1.45], [0, 1.28, 0]);
    return { dof: { focus: 1.35, aperture: 0.006, maxblur: 0.008 }, bloom: 0.45 };
  } };
}

// 3. slow-motion approach
function approach({ makeStage, len, v }) {
  const { scene, man, hit } = target(makeStage);
  const s = striker(); scene.add(s);
  const small = weapon === 'bullet';
  const glow = glowSprite(0xff9a40, small ? 0.06 : 0.001); scene.add(glow);
  const c = cam(34);
  return { scene, camera: c, update(t) {
    pose(man, t);
    const k = range(t, 0, len);
    const back = lerp(small ? 0.5 : 0.8, small ? 0.08 : 0.2, k);
    aim(s, hit, back);
    glow.position.copy(s.position); glow.material.opacity = 0.35;
    const look = hit.clone().addScaledVector(DIR, -(small ? back : (back + 0.25) * 0.5));
    const D = (small ? 0.65 : 2.5 + back) * (v ? 0.75 : 1);
    const view = SIDE.clone().multiplyScalar(0.8).addScaledVector(DIR, -0.6).normalize(); // a little behind the weapon
    const cp = look.clone().addScaledVector(view, D).add(V(0, D * 0.1, 0));
    place(c, [cp.x, cp.y, cp.z], [look.x, look.y, look.z]);
    return { dof: { focus: c.position.distanceTo(s.position), aperture: small ? 0.02 : 0.002, maxblur: 0.01 }, bloom: 0.5 };
  } };
}

// shared behaviour once the weapon lands; it = seconds since impact
function impactFx(scene, man, hit) {
  const s = striker(); scene.add(s);
  const rp = rippleOverlay(man.armor.plate);
  const sp = sparks(70, { speed: 0.9, spread: 1.4, gravity: -4, life: 0.6, size: 0.011, seed: 7, dir: DIR.clone().negate() });
  sp.position.copy(hit); scene.add(sp);
  const glow = glowSprite(0xffb070, 0.01); glow.position.copy(hit); scene.add(glow);
  return (it) => {
    let back = it < 0 ? -it * 0.9 : 0;
    if (it >= 0) {
      if (outcome === 'through') back = -0.06 * easeOut(range(it, 0, 1.2));
      else if (weapon !== 'bullet') back = 0.09 * Math.sin(range(it, 0, 0.6) * Math.PI / 2); // bounces off
    }
    aim(s, hit, back);
    if (s.morph && outcome !== 'through') s.morph.morphTargetInfluences[0] = easeOut(range(it, 0, 0.3));
    sp.update(it);
    glow.scale.setScalar(it > 0 ? 0.05 + it * 0.1 : 0.001); glow.material.opacity = it > 0 ? Math.max(0, 0.7 - it) : 0;
    const u = red(rp, man, hit);
    u.uAmp.value = it > 0 ? Math.min(1, it * 6) * (outcome === 'stops' ? Math.max(0.25, 1 - it * 0.4) : 1) : 0;
    u.uRadius.value = it > 0 ? 0.03 + easeOut(range(it, 0, 2.5)) * (outcome === 'bruise' ? 0.4 : outcome === 'through' ? 0.1 : 0.2) : 0;
    u.uSpot.value = 0.035; u.uRings.value = outcome === 'through' ? 0 : 300; u.uTime.value = it;
  };
}

// 4. impact
function impact({ makeStage, len, v }) {
  const { scene, man, hit } = target(makeStage);
  const fx = impactFx(scene, man, hit);
  const c = cam(34);
  const TH = Math.min(1.0, len * 0.4);
  return { scene, camera: c, update(t) {
    const it = t - TH;
    pose(man, t, outcome === 'stops' ? 0 : smooth(range(it, 0.2, 0.9)));
    fx(it);
    const sh = shake(t, it > 0 ? 3 * Math.exp(-it * 3) + 0.4 : 0.4, 5);
    const look = hit.clone().addScaledVector(DIR, -0.12), cp = look.clone().addScaledVector(SIDE, 2.0);
    if (v) place(c, [0.55 + sh[0], 1.55 + sh[1], 1.9], [0.05, 1.33, 0.1]);
    else place(c, [cp.x + sh[0], cp.y + 0.15 + sh[1], cp.z], [look.x, look.y, look.z]);
    return { dof: { focus: c.position.distanceTo(hit), aperture: 0.004, maxblur: 0.01 }, bloom: 0.5 };
  } };
}

// 5. why: close on the chest while the force spreads
function mechanism({ makeStage, len, v }) {
  const { scene, man, hit } = target(makeStage, { sunDir: [-3, 5, 5] });
  const rp = rippleOverlay(man.armor.plate);
  const s = outcome === 'through' ? striker() : null;
  if (s) { scene.add(s); aim(s, hit, -0.06); }
  const c = cam(32);
  return { scene, camera: c, update(t) {
    pose(man, t);
    const k = range(t, 0, len);
    const u = red(rp, man, hit);
    u.uAmp.value = 1; u.uSpot.value = 0.045; u.uTime.value = t * 0.75;
    u.uRings.value = outcome === 'through' ? 0 : 340;
    u.uRadius.value = 0.04 + easeOut(k) * (outcome === 'bruise' ? 0.45 : outcome === 'through' ? 0.09 : 0.3);
    u.uBlot.value = outcome === 'bruise' ? 0.7 * smooth(range(k, 0.4, 0.9)) : 0;
    const a = lerp(-0.5, -0.2, k), R = lerp(1.05, 0.85, k);
    place(c, [Math.sin(v ? -a : a) * R * (v ? 1.5 : 1), v ? 1.55 : 1.42, Math.cos(a) * R * (v ? 1.5 : 1)], [0.03, 1.32, 0.05]);
    return { dof: { focus: c.position.distanceTo(hit), aperture: 0.007, maxblur: 0.01 }, bloom: 0.5 };
  } };
}

// 6. payoff: how he feels about it
function payoff({ makeStage, len, v }) {
  const { scene, man, hit } = target(makeStage);
  if (!v && outcome === 'through') { const s = striker(); scene.add(s); aim(s, hit, -0.06); }
  const c = cam(34);
  return { scene, camera: c, update(t) {
    pose(man, t, v || outcome === 'stops' ? 0 : smooth(range(t, 0, 0.6)));
    if (!v && outcome === 'stops') { const k = smooth(range(t, 0.2, 0.8)); man.setPose({ ...STAND, rSh: [-0.9 * k, 0, -0.3], rEl: [-1.7 * k, 0, 0], head: [-0.05, 0, 0.1 * k] }); }
    const k = easeInOut(range(t, 0, len));
    if (v) { const a = lerp(-0.5, 0.4, k); place(c, [Math.sin(a) * 3.6, 1.45, Math.cos(a) * 3.6], [0, 1.1, 0]); }
    else place(c, [-0.3, 1.5, lerp(2.7, 2.1, k)], [0, 1.35, 0]);
    return { dof: { focus: 2.3, aperture: 0.002, maxblur: 0.006 } };
  } };
}

// one [shot, camera variant] per script line
const SEQUENCE = [[hook, 0], [inspect, 0], [inspect, 1], [hook, 1], [payoff, 1], [approach, 0], [approach, 1],
  [impact, 0], [mechanism, 0], [mechanism, 1], [impact, 1], [approach, 0], [inspect, 0], [payoff, 0]];
export function setJob(job) {
  ({ armor, weapon, outcome } = job);
  DURATION = job.duration; CAPTIONS = job.captions;
  SHOTS = job.lines.map((l, i) => ({
    start: l.start, end: l.end,
    build: (ctx) => {
      const len = l.end - l.start;
      if (job.scenes) return genericShot(job.scenes[i] || {}, job.models || {}, i)({ ...ctx, len });
      const [shot, v] = SEQUENCE[i % SEQUENCE.length];
      return shot({ ...ctx, v, len });
    },
  }));
}
