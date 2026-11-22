import './walk.css';
import * as THREE from 'three';
import { loadDistrict, WalkableDistrict } from './district';
import { makeHud } from './hud';
import { Minimap } from './minimap';
import { damp, turn, MAX_PEDESTRIANS, Pedestrians, PeopleMeshes, Person } from './people';
import { makeSky } from './sky';
import { addBakedShadows, makeStreets } from './streetScene';
import { WalkInput } from './walkInput';

const hud = makeHud(document.getElementById('app')!);

async function explore() {
  const data = await loadDistrict();
  const walkable = new WalkableDistrict(data);
  const view = document.getElementById('map')!;
  view.setAttribute('aria-label', 'Đường phố 3D Furukawachō, Kadoma');
  const touch = matchMedia('(pointer: coarse)').matches;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, stencil: false, powerPreference: 'high-performance' });
  if (!context) throw new Error('WebGL 2 is unavailable');
  const debug = context.getExtension('WEBGL_debug_renderer_info');
  const gpu = debug ? String(context.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : '';
  const software = /swiftshader|llvmpipe|software|lavapipe/i.test(gpu);
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  view.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#e4dac1', 58, 265);
  const sky = makeSky(scene);
  scene.add(new THREE.HemisphereLight('#d9e8f2', '#9f8b71', 1.8));
  const sun = new THREE.DirectionalLight('#ffe0a7', 2.05);
  const shadowExtent = 43;
  const lightDirection = new THREE.Vector3(-55, 48, -38);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { near: 5, far: 155, left: -shadowExtent, right: shadowExtent, top: shadowExtent, bottom: -shadowExtent });
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.022;
  scene.add(sun, sun.target);
  makeStreets(scene, data, walkable);
  if (software) addBakedShadows(scene, data, lightDirection);
  const camera = new THREE.PerspectiveCamera(56, 1, 0.09, 540);
  const minimap = new Minimap(hud.minimap, hud.coordinates, data);
  const player = new Person(0, true);
  const people = new PeopleMeshes(scene, MAX_PEDESTRIANS + 1);
  const pedestrians = new Pedestrians(data, walkable);

  const follow = new THREE.Vector3(), anchor = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3();
  const desired = new THREE.Vector3();
  let point = { ...walkable.spawn }, vx = 0, vz = 0, yaw = walkable.facing, pitch = 0.19;
  let cameraDistance = 4.6, elapsed = 0;
  const input = new WalkInput(view, hud.joystick, hud.sprint, hud.dialog, reset);
  hud.reset.addEventListener('click', reset);
  function reset() {
    point = { ...walkable.spawn };
    vx = vz = 0;
    yaw = input.yaw = player.heading = walkable.facing;
    pitch = input.pitch = 0.19;
    follow.set(point.x, 1.29, point.z);
    cameraDistance = 4.6;
  }
  reset();

  let resolution = 1;
  function resize() {
    const width = view.clientWidth, height = view.clientHeight;
    camera.aspect = width / Math.max(1, height);
    camera.fov = camera.aspect < 1.1 ? 64 : 55;
    camera.updateProjectionMatrix();
    const base = software ? Math.min(0.72, 680 / Math.max(width, height)) : Math.min(devicePixelRatio, touch ? 1.25 : 1.55);
    renderer.setPixelRatio(base * resolution);
    renderer.setSize(width, height);
  }
  window.addEventListener('resize', resize);
  resize();

  function move(dt: number) {
    const control = input.movement();
    const stride = control.sprint ? 5.55 : 2.02;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const targetX = (control.x * cos + control.z * sin) * stride;
    const targetZ = (control.x * sin - control.z * cos) * stride;
    const rate = targetX || targetZ ? 9 : 13;
    vx = damp(vx, targetX, rate, dt);
    vz = damp(vz, targetZ, rate, dt);
    if (Math.hypot(vx, vz) < 0.012) return 0;
    const x = vx * dt, z = vz * dt;
    const origin = point;
    const next = { x: point.x + x, z: point.z + z };
    if (walkable.canStand(next)) point = next;
    else {
      const slideX = { x: point.x + x, z: point.z };
      if (walkable.canStand(slideX)) point = slideX;
      const slideZ = { x: point.x, z: point.z + z };
      if (walkable.canStand(slideZ)) point = slideZ;
    }
    const moved = Math.hypot(point.x - origin.x, point.z - origin.z) / dt;
    if (moved > 0.04) player.heading = turn(player.heading, Math.atan2(point.x - origin.x, origin.z - point.z), 14, dt);
    return moved;
  }

  function updateCamera(dt: number) {
    yaw = damp(yaw, input.yaw, 16, dt);
    pitch = damp(pitch, input.pitch, 16, dt);
    follow.x = damp(follow.x, point.x, 13, dt);
    follow.z = damp(follow.z, point.z, 13, dt);
    // Trace the real footprint walls behind the character. Pull in immediately and ease out as space opens up.
    anchor.set(follow.x, 1.32, follow.z);
    desired.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    let reach = 4.6;
    for (let d = 0.25; d < 4.61; d += 0.19) {
      eye.copy(anchor).addScaledVector(desired, d);
      if (walkable.blockedByWall({ x: eye.x, z: eye.z }, 0.25, eye.y - 0.09)) {
        reach = Math.max(0.24, d - 0.23);
        break;
      }
    }
    cameraDistance = Math.min(reach, damp(cameraDistance, reach, 4, dt));
    camera.position.copy(anchor).addScaledVector(desired, cameraDistance);
    look.set(follow.x + Math.sin(yaw) * 3.6, 1.14 - pitch * 0.48, follow.z - Math.cos(yaw) * 3.6);
    camera.lookAt(look);
    sky.position.copy(camera.position);
  }

  let last = performance.now(), lastMap = -1;
  let sampledTime = 0, sampledFrames = 0;
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    sampledTime = sampledFrames = 0;
  });
  renderer.setAnimationLoop((now: number) => {
    const frame = (now - last) / 1000;
    const dt = THREE.MathUtils.clamp(frame, 0.001, 0.14);
    last = now;
    if (document.hidden) return;
    if (elapsed > 0.7) {
      sampledTime += frame;
      sampledFrames++;
      if (sampledTime > 1.5) {
        if (sampledFrames / sampledTime < 31 && resolution > 0.65) {
          resolution = Math.max(0.65, resolution * 0.85);
          resize();
        }
        sampledTime = sampledFrames = 0;
      }
    }
    elapsed += dt;
    const steps = Math.ceil(dt / 0.035);
    let speed = 0;
    if (!hud.dialog.open) {
      for (let step = 0; step < steps; step++) speed += move(dt / steps) / steps;
    }
    updateCamera(dt);
    player.pose(point, speed, elapsed, dt);
    people.update([player, ...pedestrians.update(point, elapsed, dt)]);
    sun.target.position.set(Math.round(point.x / 3) * 3, 0, Math.round(point.z / 3) * 3);
    sun.position.copy(sun.target.position).add(lightDirection);
    renderer.render(scene, camera);
    if (elapsed - lastMap > 0.065) {
      minimap.draw(point, player.heading);
      lastMap = elapsed;
    }
    hud.loading.hidden = true;
  });
}

explore().catch(error => {
  console.error(error);
  hud.loading.textContent = 'Không mở được cảnh 3D. Hãy tải lại trang hoặc dùng trình duyệt có WebGL 2.';
});
