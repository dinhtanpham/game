// Bakes the protagonist from Quaternius' CC0 "Universal Base Characters" and "Universal Animation Library"
// (https://quaternius.itch.io) into public/models/heroine.glb and heroine-anims.glb.
// Run from a folder that has @gltf-transform/core, @gltf-transform/functions and sharp installed:
//   node build-player-assets.mjs <unzipped packs dir> <repo>/public/models
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample } from '@gltf-transform/functions';
import sharp from 'sharp';

const [src, out] = process.argv.slice(2);
const base = src + '/Universal Base Characters[Standard]/';
const io = new NodeIO();
const doc = await io.read(base + 'Base Characters/Godot - UE/Superhero_Female_FullBody.gltf');
const root = doc.getRoot();
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const WAIST = 1.1, ANKLE = 0.1, SLEEVE = 0.335;
/** What covers a point of the T-posed body. */
function region([x, y, z]) {
  const ax = Math.abs(x);
  if (y < 0.085) return 'foot';
  if (ax > 0.2 && y > 1.3) return ax < SLEEVE ? 'shirt' : 'skin';
  if (y < WAIST) return 'trousers';
  if (y > 1.5) return 'skin';
  const neck = Math.hypot(x, (z + 0.02) * 0.9);
  return y < 1.44 || neck > 0.066 ? 'shirt' : 'skin';
}

const keep = new Set(['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']);
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives())
  for (const name of prim.listSemantics()) if (!keep.has(name)) prim.setAttribute(name, null);
for (const material of root.listMaterials()) {
  material.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null);
  material.setRoughnessFactor(0.72).setMetallicFactor(0);
}

const body = root.listMeshes().find(mesh => mesh.getName() === 'Superhero_Female').listPrimitives()[0];
const position = body.getAttribute('POSITION'), normal = body.getAttribute('NORMAL'), uv = body.getAttribute('TEXCOORD_0');
const count = position.getCount();
const rest = [], normals = [];
for (let i = 0; i < count; i++) { rest.push(position.getElement(i, [])); normals.push(normal.getElement(i, [])); }

// Loose clothes: wide-leg trousers that flare to the hem, and a tee that stands off the skin.
for (let i = 0; i < count; i++) {
  let [x, y, z] = rest[i];
  const [nx, ny, nz] = normals[i];
  const kind = region(rest[i]);
  // The base is a superhero build; bring bust, hips and thighs back to an ordinary slim figure.
  const bust = smooth(1.2, 1.29, y) * smooth(1.4, 1.33, y) * smooth(0.15, 0.6, nz) * smooth(0.17, 0.12, Math.abs(x));
  z -= 0.05 * bust;
  const hips = smooth(0.74, 0.9, y) * smooth(1.1, 1.0, y);
  x *= 1 - 0.1 * hips;
  if (z < -0.06) z += 0.022 * hips;
  // Slender arms and hands.
  if (Math.abs(x) > 0.17 && y > 1.3) {
    const slim = 1 - 0.17 * smooth(0.17, 0.25, Math.abs(x));
    y = 1.418 + (y - 1.418) * slim;
    z = -0.055 + (z + 0.055) * slim;
  }
  if (y < 0.9 && y > 0.5) { const thigh = smooth(0.5, 0.62, y) * smooth(0.9, 0.8, y); x += (0.111 * Math.sign(x) - x) * 0.07 * thigh; z += (-0.045 - z) * 0.07 * thigh; }
  let moved = [x, y, z];
  if (kind === 'trousers') {
    const drop = clamp((0.98 - y) / 0.88);
    const flat = Math.hypot(nx, nz) || 1;
    const inward = nx * Math.sign(x) < -0.2 ? 0.55 : 1;
    const amount = (0.012 + 0.05 * drop * drop + 0.012 * drop) * inward * (y > 1.04 ? 0.7 : 1);
    moved = [x + nx / flat * amount, y, z + nz / flat * amount];
  } else if (kind === 'shirt') {
    const sleeve = smooth(0.16, 0.26, Math.abs(x));
    const amount = 0.011 + 0.012 * sleeve + 0.006 * smooth(1.2, 1.12, y) - 0.007 * smooth(1.13, WAIST, y);
    moved = [x + nx * amount, y + ny * amount * (1 - sleeve * 0.4), z + nz * amount];
    // The tee hangs as a loose oval from the chest instead of clinging to the figure.
    if (Math.abs(x) < 0.2) {
      const fit = 0.87 + 0.13 * smooth(WAIST, 1.24, y);
      const angle = Math.atan2(moved[2], moved[0]);
      const oval = fit / Math.hypot(Math.cos(angle) / 0.158, Math.sin(angle) / 0.112);
      const radius = Math.hypot(moved[0], moved[2]);
      const blend = radius < oval ? smooth(1.41, 1.32, y) : smooth(1.4, 1.34, y) * smooth(0, 0.03, moved[2]);
      const draped = radius + (oval - radius) * blend;
      moved[0] *= draped / radius; moved[2] *= draped / radius;
    }
  }
  position.setElement(i, moved);
}

// Reshaped clothes need fresh normals, shared across UV seams.
const sums = new Map();
const spot = i => position.getElement(i, []).map(v => v.toFixed(4)).join();
const faces = Array.from(body.getIndices().getArray());
for (let t = 0; t < faces.length; t += 3) {
  const [a, b, c] = [0, 1, 2].map(k => position.getElement(faces[t + k], []));
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  for (let k = 0; k < 3; k++) {
    const sum = sums.get(spot(faces[t + k])) ?? [0, 0, 0];
    sum[0] += face[0]; sum[1] += face[1]; sum[2] += face[2];
    sums.set(spot(faces[t + k]), sum);
  }
}
for (let i = 0; i < count; i++) {
  if (region(rest[i]) === 'skin') continue;
  const sum = sums.get(spot(i)), length = Math.hypot(...sum) || 1;
  normal.setElement(i, sum.map(v => v / length));
}

// Bare feet go; sneakers are attached in the game.
const indices = body.getIndices(), old = Array.from(indices.getArray());
const kept = [];
for (let t = 0; t < old.length; t += 3) {
  if (Math.max(rest[old[t]][1], rest[old[t + 1]][1], rest[old[t + 2]][1]) >= ANKLE) kept.push(old[t], old[t + 1], old[t + 2]);
}
indices.setArray(new Uint16Array(kept));

// Repaint the skin texture: fair skin, teal staff tee with badge and lettering, black high-waisted trousers.
const SIZE = 2048, FINAL = 1024;
const skinTexture = body.getMaterial().getBaseColorTexture();
const pixels = await sharp(Buffer.from(skinTexture.getImage())).resize(SIZE, SIZE).removeAlpha().raw().toBuffer();
const painted = Buffer.from(pixels);
const label = { w: 280, h: 140 };
const lettering = await sharp(Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="' + label.w + '" height="' + label.h + '">' +
  '<text x="140" y="62" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold" font-size="46" fill="#fff">FamilyMart</text>' +
  '<text x="170" y="118" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-style="italic" font-size="44" fill="#fff">Staff</text></svg>',
)).extractChannel('alpha').raw().toBuffer();
const TEE = [21, 86, 94], BLACK = [30, 30, 34];
const BADGE = { x0: 0.05, x1: 0.108, y0: 1.352, y1: 1.392 }, TEXT = { x0: -0.112, x1: -0.024, y0: 1.348, y1: 1.392 };

function colour(p, n, original) {
  const [x, y] = p;
  const light = (original[0] * 0.3 + original[1] * 0.59 + original[2] * 0.11) / 255;
  const kind = region(p);
  const shade = kind === 'shirt' ? 0.9 + 0.16 * clamp(light * 1.6) : 0.72 + 0.5 * clamp(light * 1.6);
  if (kind === 'shirt') {
    let c = TEE.map(v => v * shade);
    if (Math.abs(x) > SLEEVE - 0.012) c = c.map(v => v * 0.8);
    if (n[2] > 0.35) {
      if (x > BADGE.x0 && x < BADGE.x1 && y > BADGE.y0 && y < BADGE.y1) {
        const v = (y - BADGE.y0) / (BADGE.y1 - BADGE.y0), u = (x - BADGE.x0) / (BADGE.x1 - BADGE.x0);
        const edge = u < 0.04 || u > 0.96 || v < 0.06 || v > 0.94;
        c = edge || (v > 0.52 && v < 0.62) ? [244, 246, 244] : v >= 0.62 ? [26, 160, 76] : [28, 132, 206];
      } else if (x > TEXT.x0 && x < TEXT.x1 && y > TEXT.y0 && y < TEXT.y1) {
        const u = Math.floor((x - TEXT.x0) / (TEXT.x1 - TEXT.x0) * label.w), v = Math.floor((TEXT.y1 - y) / (TEXT.y1 - TEXT.y0) * label.h);
        const a = lettering[clamp(v, 0, label.h - 1) * label.w + clamp(u, 0, label.w - 1)] / 255;
        c = c.map(value => value + (242 - value) * a);
      }
    }
    return c;
  }
  if (kind === 'trousers' || kind === 'foot') {
    let c = BLACK.map(v => v * (0.8 + 0.35 * clamp(light * 1.6)));
    const band = y > 1.04;
    if (band && (Math.abs(y - 1.042) < 0.004 || y > WAIST - 0.004)) c = c.map(v => v * 0.55);
    if (n[2] > 0.3 && Math.abs(x) < 0.0035 && y > 0.9 && y < 1.04) c = c.map(v => v * 0.6);
    if (n[2] > 0.3 && Math.hypot(x, y - 1.071) < 0.0085) c = [58, 58, 64];
    if (!band && n[2] > 0.2 && Math.abs(Math.abs(x) - 0.118) < 0.0025 && y < 0.9) c = c.map(v => v * 1.35 + 6);
    return c;
  }
  return [original[0] * 1.13 + 12, original[1] * 1.27 + 10, original[2] * 1.5 + 8];
}

const uvs = [];
for (let i = 0; i < count; i++) uvs.push(uv.getElement(i, []));
for (let t = 0; t < old.length; t += 3) {
  const ids = [old[t], old[t + 1], old[t + 2]];
  const [a, b, c] = ids.map(i => [uvs[i][0] * SIZE, uvs[i][1] * SIZE]);
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(area) < 1e-9) continue;
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 1)), x1 = Math.min(SIZE - 1, Math.ceil(Math.max(a[0], b[0], c[0]) + 1));
  const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 1)), y1 = Math.min(SIZE - 1, Math.ceil(Math.max(a[1], b[1], c[1]) + 1));
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
    const sx = px + 0.5, sy = py + 0.5;
    let wa = ((b[0] - sx) * (c[1] - sy) - (c[0] - sx) * (b[1] - sy)) / area;
    let wb = ((c[0] - sx) * (a[1] - sy) - (a[0] - sx) * (c[1] - sy)) / area;
    let wc = 1 - wa - wb;
    const slack = -1.2 / Math.sqrt(Math.abs(area));
    if (wa < slack || wb < slack || wc < slack) continue;
    wa = clamp(wa); wb = clamp(wb); wc = clamp(wc);
    const sum = wa + wb + wc;
    const mix = list => [0, 1, 2].map(k => (list[ids[0]][k] * wa + list[ids[1]][k] * wb + list[ids[2]][k] * wc) / sum);
    const at = (py * SIZE + px) * 3;
    const result = colour(mix(rest), mix(normals), [pixels[at], pixels[at + 1], pixels[at + 2]]);
    for (let k = 0; k < 3; k++) painted[at + k] = clamp(Math.round(result[k]), 0, 255);
  }
}
skinTexture.setImage(await sharp(painted, { raw: { width: SIZE, height: SIZE, channels: 3 } }).resize(FINAL, FINAL).jpeg({ quality: 90 }).toBuffer()).setMimeType('image/jpeg');

// Eyebrows and hair: plain near-black instead of the 6 MB strand textures.
const dark = doc.createMaterial('Hair').setBaseColorFactor([0.012, 0.011, 0.012, 1]).setRoughnessFactor(0.64).setMetallicFactor(0);
root.listMeshes().find(mesh => mesh.getName() === 'Eyebrows').listPrimitives()[0].setMaterial(doc.createMaterial('Brows').setBaseColorFactor([0.03, 0.022, 0.018, 1]).setRoughnessFactor(0.8).setMetallicFactor(0));

// Centre-parted, pulled-back hair: the "Buns" style without its two buns, as a rigid mesh for the head bone.
const hairDoc = await io.read(base + 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Buns.gltf');
const hair = hairDoc.getRoot().listMeshes()[0].listPrimitives()[0];
const hp = hair.getAttribute('POSITION'), hn = hair.getAttribute('NORMAL'), hi = Array.from(hair.getIndices().getArray());
const weld = new Map(), parent = [], group = [];
const find = a => (parent[a] === a ? a : (parent[a] = find(parent[a])));
for (let i = 0; i < hp.getCount(); i++) {
  const key = hp.getElement(i, []).map(v => v.toFixed(4)).join();
  if (!weld.has(key)) { weld.set(key, parent.length); parent.push(parent.length); }
  group.push(weld.get(key));
}
for (let t = 0; t < hi.length; t += 3) { parent[find(group[hi[t + 1]])] = find(group[hi[t]]); parent[find(group[hi[t + 2]])] = find(group[hi[t]]); }
const boxes = new Map();
for (let i = 0; i < hp.getCount(); i++) {
  const box = boxes.get(find(group[i])) ?? { min: 9, max: -9, back: 9 };
  const [x, , z] = hp.getElement(i, []);
  box.min = Math.min(box.min, Math.abs(x)); box.max = Math.max(box.max, Math.abs(x)); box.back = Math.min(box.back, z);
  boxes.set(find(group[i]), box);
}
const bun = id => { const box = boxes.get(id); return box.min > 0.04 && box.max > 0.13 && box.back < -0.1; };
const hairIndices = [];
for (let t = 0; t < hi.length; t += 3) if (!bun(find(group[hi[t]]))) hairIndices.push(hi[t], hi[t + 1], hi[t + 2]);
const buffer = root.listBuffers()[0];
const hairPrim = doc.createPrimitive()
  .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(hp.getArray())).setBuffer(buffer))
  .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(hn.getArray())).setBuffer(buffer))
  .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(hairIndices)).setBuffer(buffer))
  .setMaterial(dark);
root.listScenes()[0].addChild(doc.createNode('Hair').setMesh(doc.createMesh('Hair').addPrimitive(hairPrim)));

for (const texture of root.listTextures()) {
  if (texture === skinTexture) continue;
  texture.setImage(await sharp(Buffer.from(texture.getImage())).resize(256, 256).jpeg({ quality: 90 }).toBuffer()).setMimeType('image/jpeg');
}
await doc.transform(prune(), dedup());
await io.write(out + '/heroine.glb', doc);

// Animation clips. The library's skeleton has other proportions, so every bone's turn away from its own rest pose
// is carried over to this body's rest pose instead of copying joint angles.
const CLIPS = ['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Loop', 'Sitting_Idle_Loop'];
const anims = await io.read(src + '/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb');
const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const inverse = q => [-q[0], -q[1], -q[2], q[3]];
const skeleton = document => new Map(document.getRoot().listNodes().map(node => [node.getName(), { parent: node.getParentNode()?.getName(), rest: node.getRotation(), at: node.getTranslation() }]));
const from = skeleton(anims), to = skeleton(doc);
const world = (bones, name, local, memo = new Map()) => {
  if (!memo.has(name)) {
    const bone = bones.get(name), turn = local(name) ?? bone.rest;
    memo.set(name, bone.parent ? mul(world(bones, bone.parent, local, memo), turn) : turn);
  }
  return memo.get(name);
};
const fromRest = new Map(), toRest = new Map();
for (const name of from.keys()) world(from, name, () => null, fromRest);
for (const name of to.keys()) world(to, name, () => null, toRest);
const rise = to.get('pelvis').at[2] / from.get('pelvis').at[2];

for (const animation of anims.getRoot().listAnimations()) {
  if (!CLIPS.includes(animation.getName())) { animation.listSamplers().forEach(sampler => sampler.dispose()); animation.dispose(); continue; }
  const turns = new Map();
  for (const channel of animation.listChannels()) {
    const bone = channel.getTargetNode()?.getName() ?? '', path = channel.getTargetPath();
    const wanted = to.has(bone) && (path === 'rotation' ? !/index|middle|ring|pinky|thumb/.test(bone) : path === 'translation' && bone === 'pelvis');
    if (!wanted) { channel.getSampler()?.dispose(); channel.dispose(); continue; }
    const sampler = channel.getSampler(), values = Array.from(sampler.getOutput().getArray());
    if (path === 'translation') sampler.setOutput(doc2accessor(values.map(v => v * rise), 'VEC3'));
    else turns.set(bone, { sampler, values, frames: sampler.getInput().getCount() });
  }
  const frames = Math.max(...[...turns.values()].map(turn => turn.frames));
  const result = new Map([...turns.keys()].map(bone => [bone, []]));
  for (let frame = 0; frame < frames; frame++) {
    const at = bone => { const turn = turns.get(bone); if (!turn) return null; const f = Math.min(frame, turn.frames - 1) * 4; return turn.values.slice(f, f + 4); };
    const posed = new Map(), fitted = new Map();
    for (const bone of turns.keys()) world(from, bone, at, posed);
    const fit = bone => {
      if (!fitted.has(bone)) {
        const parent = to.get(bone).parent;
        fitted.set(bone, posed.has(bone) && turns.has(bone)
          ? mul(mul(posed.get(bone), inverse(fromRest.get(bone))), toRest.get(bone))
          : parent ? mul(fit(parent), to.get(bone).rest) : to.get(bone).rest);
      }
      return fitted.get(bone);
    };
    for (const bone of turns.keys()) {
      const parent = to.get(bone).parent;
      result.get(bone).push(...(parent ? mul(inverse(fit(parent)), fit(bone)) : fit(bone)));
    }
  }
  for (const [bone, turn] of turns) {
    if (turn.frames !== frames) throw new Error('uneven keys on ' + bone);
    turn.sampler.setOutput(doc2accessor(result.get(bone), 'VEC4'));
  }
}
function doc2accessor(values, type) {
  return anims.createAccessor().setType(type).setArray(new Float32Array(values)).setBuffer(anims.getRoot().listBuffers()[0]);
}
for (const node of anims.getRoot().listNodes()) node.setMesh(null).setSkin(null);
await anims.transform(resample({ tolerance: 0.0006 }), prune(), dedup());
await io.write(out + '/heroine-anims.glb', anims);
console.log('wrote', out);
