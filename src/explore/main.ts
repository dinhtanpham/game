import './walk.css';
import * as THREE from 'three';
import { bike, Bicycle } from './bicycle';
import { loadDistrict, WalkableDistrict } from './district';
import { makeHud } from './hud';
import { bikeLabels, bikeSpot, bikeStands, type BikeSpot } from './bikeItem';
import { makeHome } from './home';
import { Minimap } from './minimap';
import { Navigation } from './navigation';
import { stretches } from './route';
import { Neighbours } from './neighbours';
import { damp, turn, MAX_PEDESTRIANS, Pedestrians, PeopleMeshes, Person } from './people';
import { Railway } from './railway';
import { makeSky } from './sky';
import { addBakedShadows, makeStreets } from './streetScene';
import { Traffic } from './traffic';
import { WorldMap } from './worldMap';
import { WalkInput } from './walkInput';
import { nearbyStreet, VISIT_RADIUS } from './visitStreet';
import type { Point } from '../engine/worldCoords';

const hud = makeHud(document.getElementById('app')!);

async function explore() {
  const data = await loadDistrict();
  const walkable = new WalkableDistrict(data);
  const view = document.getElementById('map')!;
  view.setAttribute('aria-label', 'Đường phố 3D Suehirochō, Kadoma');
  const touch = matchMedia('(pointer: coarse)').matches;
  // Ask a throwaway context which graphics card this is: smooth edges must be chosen before the real one exists.
  const probe = document.createElement('canvas').getContext('webgl2');
  const debug = probe?.getExtension('WEBGL_debug_renderer_info');
  const gpu = probe && debug ? String(probe.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : '';
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  // `?quality=low` or `?quality=high` overrides the choice made from the graphics card.
  const quality = new URLSearchParams(location.search).get('quality');
  const software = quality ? quality === 'low' : /swiftshader|llvmpipe|software|lavapipe/i.test(gpu);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: !software, stencil: false, powerPreference: 'high-performance' });
  if (!context) throw new Error('WebGL 2 is unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  view.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#e4dac1', 58, 265);
  const sky = makeSky(scene);
  // Paintwork and glass mirror the sky.
  const reflections = new THREE.PMREMGenerator(renderer);
  scene.environment = reflections.fromScene(scene, 0, 1, 600).texture;
  scene.environmentIntensity = 0.75;
  reflections.dispose();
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
  const people = new PeopleMeshes(scene, MAX_PEDESTRIANS + 4);
  scene.add(makeHome(data));
  const neighbours = new Neighbours(scene);
  const paused = () => hud.dialog.open || hud.map.open;
  const navigation = new Navigation(scene, stretches(data.roads, p => walkable.inside(p, 0.3)), p => walkable.canStand(p, 0.3));
  const worldMap = new WorldMap(hud.map, hud.mapCanvas, minimap, (destination, name) => {
    navigation.go(point, destination, name);
    minimap.setRoute(navigation.route);
  }, visitArea);
  for (const button of hud.mapButtons) button.addEventListener('click', () => worldMap.toggle());
  window.addEventListener('keydown', event => {
    if (event.code === 'KeyM' && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !hud.dialog.open) {
      event.preventDefault();
      worldMap.toggle();
    }
  });
  const pedestrians = new Pedestrians(data, walkable);
  const traffic = new Traffic(scene, data, walkable);
  const railway = new Railway(scene, data);
  // Her orange bicycle is hers to take out and ride anywhere. Put away, it stands outside her house or the shop
  // while she is there, and is otherwise carried out of sight.
  const bicycle = new Bicycle();
  scene.add(bicycle.root);
  let riding = false, bikeHeading = walkable.facing, rolled = 0, crank = 0, pedalling = false;
  let spot: BikeSpot = 'home', shown = 1;
  function toggleBike() {
    if (paused()) return;
    setRiding(!riding);
  }
  function setRiding(value: boolean) {
    riding = value;
    if (riding) {
      bikeHeading = player.heading;
      spot = 'ride';
      shown = 0.25;
    } else {
      vx *= 0.25;
      vz *= 0.25;
    }
    hud.bike.setAttribute('aria-pressed', String(riding));
    hud.bike.title = riding ? 'Xuống xe và cất xe (E)' : 'Lấy xe đạp ra đi (E)';
  }
  hud.bike.addEventListener('click', toggleBike);
  window.addEventListener('keydown', event => {
    if (event.code === 'KeyE' && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) toggleBike();
  });

  const follow = new THREE.Vector3(), anchor = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3();
  const desired = new THREE.Vector3();
  let point = { ...walkable.spawn }, vx = 0, vz = 0, yaw = walkable.facing, pitch = 0.19;
  let cameraDistance = 4.6, cameraLift = 0, elapsed = 0;
  /**
   * Which way "forward" on the keys points. It is read from the camera when she sets off, changes direction or
   * looks around, and kept while she keeps pushing the same way, so the camera swinging round behind her does not bend her path.
   * `held` is the way the keys or stick last pointed, as an angle; pushing the stick further the same way is not a turn.
   */
  let steer = yaw, held: number | null = null;
  const input = new WalkInput(view, hud.joystick, hud.sprint, [hud.dialog, hud.map], reset);
  hud.reset.addEventListener('click', reset);
  function reset() {
    point = { ...walkable.spawn };
    vx = vz = 0;
    yaw = steer = input.yaw = player.heading = bikeHeading = walkable.facing;
    if (riding) toggleBike();
    spot = 'home';
    shown = 1;
    pitch = input.pitch = 0.19;
    follow.set(point.x, 1.29, point.z);
    cameraDistance = 4.6;
    cameraLift = 0;
  }
  reset();
  function visitArea(target: Point, heading?: number, named = false) {
    if (!walkable.inside(target)) return false;
    const clear = (p: Point) => walkable.canStand(p, VISIT_RADIUS) && !traffic.lanes.onStreet(p) && !traffic.blocks(p, 0.5);
    const arrival = named && clear(target) ? target : nearbyStreet(target, data.roads, clear);
    if (!arrival) return false;
    // When the safe sidewalk is across the street, turn back towards the chosen storefront.
    if (arrival !== target && named && heading !== undefined) {
      const lookX = target.x + Math.sin(heading) * 1.6;
      const lookZ = target.z - Math.cos(heading) * 1.6;
      heading = Math.atan2(lookX - arrival.x, arrival.z - lookZ);
    }
    if (riding) setRiding(false);
    spot = bikeSpot(arrival, false);
    shown = spot === 'stowed' ? 0 : 1;
    point = { ...arrival };
    vx = vz = 0;
    held = null;
    yaw = steer = input.yaw = player.heading = heading ?? yaw;
    pitch = input.pitch = 0.19;
    cameraDistance = 4.6;
    cameraLift = 0;
    follow.set(point.x, 1.29, point.z);
    navigation.go(point);
    minimap.setRoute(navigation.route);
    return true;
  }
  if (import.meta.env.DEV) Object.assign(window, { walkTo: (x: number, z: number, heading = 0, view = heading) => { point = { x, z }; follow.set(x, 0, z); player.heading = heading; yaw = input.yaw = view; }, walkInfo: () => ({ x: point.x, z: point.z, ...renderer.info.render, resolution, fps }), walkScene: scene });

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
    const stride = riding ? (control.sprint ? 8.4 : 5.3) : control.sprint ? 5.55 : 2.02;
    const push = Math.hypot(control.x, control.z) > 0.1 ? Math.atan2(control.x, control.z) : null;
    const turned = push !== null && (held === null || Math.cos(push - held) < 0.95);
    if (input.looking || turned) steer = yaw;
    if (push === null || turned) held = push;
    const sin = Math.sin(steer), cos = Math.cos(steer);
    const targetX = (control.x * cos + control.z * sin) * stride;
    const targetZ = (control.x * sin - control.z * cos) * stride;
    pedalling = riding && Boolean(targetX || targetZ);
    const rate = riding ? (pedalling ? 2.4 : 1.2) : targetX || targetZ ? 9 : 13;
    vx = damp(vx, targetX, rate, dt);
    vz = damp(vz, targetZ, rate, dt);
    if (Math.hypot(vx, vz) < 0.012) return 0;
    const x = vx * dt, z = vz * dt;
    const origin = point;
    const next = { x: point.x + x, z: point.z + z };
    // Walls, water and vehicles block the way; a car that has pulled up against her never traps her.
    const trapped = traffic.blocks(point);
    const free = (p: typeof point) => walkable.canStand(p) && (trapped || !traffic.blocks(p));
    if (free(next)) point = next;
    else {
      const slideX = { x: point.x + x, z: point.z };
      if (free(slideX)) point = slideX;
      const slideZ = { x: point.x, z: point.z + z };
      if (free(slideZ)) point = slideZ;
    }
    const moved = Math.hypot(point.x - origin.x, point.z - origin.z) / dt;
    if (moved > 0.04) player.heading = turn(player.heading, Math.atan2(point.x - origin.x, origin.z - point.z), riding ? 7 : 14, dt);
    // The camera swings round behind her as she goes, so steering needs no mouse. Walking towards it leaves it be.
    const ahead = Math.cos(player.heading - input.yaw);
    if (moved > 0.4 && ahead > -0.35 && !input.looking) input.yaw = turn(input.yaw, player.heading, (riding ? 2.6 : 2) * Math.min(1, ahead + 0.6), dt);
    rolled += moved * dt;
    if (pedalling) crank += moved * dt * 1.45;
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
    let reach = 4.6, overVehicle = false;
    for (let d = 0.25; d < 4.61; d += 0.19) {
      eye.copy(anchor).addScaledVector(desired, d);
      if (walkable.blockedByWall({ x: eye.x, z: eye.z }, 0.25, eye.y - 0.09)) {
        reach = Math.max(0.24, d - 0.23);
        break;
      }
      overVehicle ||= traffic.blocks({ x: eye.x, z: eye.z }, 0.35);
    }
    cameraDistance = Math.min(reach, damp(cameraDistance, reach, 4, dt));
    camera.position.copy(anchor).addScaledVector(desired, cameraDistance);
    // Vehicles come and go behind her, so the camera rises to see over one anywhere between it and her
    // instead of closing in on her.
    cameraLift = damp(cameraLift, overVehicle ? Math.max(0, 4.2 - camera.position.y) : 0, overVehicle ? 9 : 4, dt);
    camera.position.y += cameraLift;
    look.set(follow.x + Math.sin(yaw) * 3.6, 1.14 - pitch * 0.48, follow.z - Math.cos(yaw) * 3.6);
    camera.lookAt(look);
    sky.position.copy(camera.position);
  }

  let last = performance.now(), lastMap = -1;
  let sampledTime = 0, sampledFrames = 0, fps = 0;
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
        fps = sampledFrames / sampledTime;
        if (fps < 31 && resolution > 0.65) {
          resolution = Math.max(0.65, resolution * 0.85);
          resize();
        }
        sampledTime = sampledFrames = 0;
      }
    }
    elapsed += dt;
    const steps = Math.ceil(dt / 0.035);
    let speed = 0;
    if (!paused()) {
      for (let step = 0; step < steps; step++) speed += move(dt / steps) / steps;
    }
    updateCamera(dt);
    if (riding) bikeHeading = turn(bikeHeading, player.heading, 30, dt);
    // The bicycle folds away where it is, then turns up wherever it belongs next.
    const next = bikeSpot(point, riding);
    shown = damp(shown, next === spot && spot !== 'stowed' ? 1 : 0, 11, dt);
    if (next !== spot && shown < 0.05) spot = next;
    const ahead = 0.1;
    const sin = Math.sin(bikeHeading), cos = Math.cos(bikeHeading);
    if (spot === 'ride') bicycle.place(point.x + sin * ahead, point.z - cos * ahead, bikeHeading, rolled, crank);
    else if (spot !== 'stowed') {
      const { point: rack, heading } = bikeStands[spot];
      bicycle.place(rack.x, rack.z, heading, rolled, crank, 0.07);
    }
    bicycle.root.scale.setScalar(Math.max(0.001, shown));
    bicycle.root.visible = shown > 0.03;
    hud.bikeState.textContent = bikeLabels[next];
    // Hand and foot targets in body-local metres: [right, up, forward].
    const body = 1 / player.root.scale.x;
    const [gripX, gripY, gripZ] = bike.grip;
    const hold = [-1, 1].map(hand => [hand * gripX * body, gripY * body, (ahead - gripZ) * body]);
    const pedals = [Math.PI, 0].map(offset => [0, (bike.crank[0] + Math.cos(crank + offset) * bike.crankLength + 0.03) * body,
      (ahead - bike.crank[1] + Math.sin(crank + offset) * bike.crankLength) * body]);
    player.pose(point, speed, elapsed, dt, riding ? 'ride' : 'walk', hold, pedals);
    const walkers = pedestrians.update(point, elapsed, dt);
    // Backed against a wall the camera ends up inside her, so she is left out of the picture.
    people.update([...(cameraDistance > 0.8 ? [player] : []), ...neighbours.update(point, elapsed, dt), ...walkers]);
    traffic.update(point, walkers.map(({ root }) => ({ x: root.position.x, z: root.position.z })), elapsed, dt);
    railway.update(elapsed);
    sun.target.position.set(Math.round(point.x / 3) * 3, 0, Math.round(point.z / 3) * 3);
    sun.position.copy(sun.target.position).add(lightDirection);
    renderer.render(scene, camera);
    const before = navigation.route;
    hud.guide(navigation.update(point, elapsed));
    if (navigation.route !== before) minimap.setRoute(navigation.route);
    worldMap.update(point, player.heading, navigation.route);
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
