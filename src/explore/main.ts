import './walk.css';
import './life.css';
import * as THREE from 'three';
import { bike, Bicycle } from './bicycle';
import { loadDistrict, WalkableDistrict } from './district';
import { makeHud } from './hud';
import { bikeLabels, bikeSpot, bikeStands, type BikeSpot } from './bikeItem';
import { makeHome } from './home';
import {
  buildEntrances, buyShopItem, cameraReach, canStandInside, createWallet, InteriorScene,
  makeEntranceMarkers, nearestEntrance, nearestInteriorSpot, SHOP_CATALOG,
} from './interiors';
import { makeLifeHud } from './lifeHud';
import { Minimap } from './minimap';
import { Navigation } from './navigation';
import { stretches } from './route';
import { Neighbours } from './neighbours';
import { damp, turn, MAX_PEDESTRIANS, Pedestrians, PeopleMeshes } from './people';
import { PlayerModel } from './playerModel';
import { Railway } from './railway';
import { makeSky } from './sky';
import { addBakedShadows, makeStreets } from './streetScene';
import { Traffic, type StreetVehicle } from './traffic';
import {
  CAR_SPEC, crashBounce, createJumpState, SCOOTER_SPEC, stepDrive, stepJump, triggerJump, type DriveState,
} from './vehicleDrive';
import { WorldMap } from './worldMap';
import { WalkInput } from './walkInput';
import { nearbyStreet, VISIT_RADIUS } from './visitStreet';
import { clearSave, loadSave, writeSave } from './saveGame';
import { SHIFT } from './shift';
import { POKE_BANK, WorkLife, type LifeEvent, type SpotId } from './workLife';
import { managerFigure } from './storeLife';
import { CHASE_STARS } from './storeStaff';
import { StreetChase } from './streetChase';
import { Basket } from './shelfShop';
import { StreetEncounters, stepToward } from './streetEncounters';
import { streetFigure, streetMark } from './streetFigures';
import { Voices } from './voice';
import { GREETINGS } from './neuralVoice';
import { PokeDeck } from './pokeBank';
import { gossipCorner } from './home';
import { SoundManager } from '../audio/soundManager';
import type { Point } from '../engine/worldCoords';

const hud = makeHud(document.getElementById('app')!);
const lifeHud = makeLifeHud(document.getElementById('app')!);
const WORK = 'familymart-work', SAVE_EVERY = 5, CHASE_DELAY = 2, HEAD_START = 3;
const LIFE_SPOTS = new Set<SpotId>(['clock', 'snack', 'nap', 'mic']);

async function explore() {
  const data = await loadDistrict();
  const walkable = new WalkableDistrict(data);
  const view = document.getElementById('map')!;
  view.setAttribute('aria-label', 'Đường phố 3D Suehirochō, Kadoma');
  const touch = matchMedia('(pointer: coarse)').matches;
  const probe = document.createElement('canvas').getContext('webgl2');
  const debug = probe?.getExtension('WEBGL_debug_renderer_info');
  const gpu = probe && debug ? String(probe.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : '';
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  const quality = new URLSearchParams(location.search).get('quality');
  const software = quality ? quality === 'low' : /swiftshader|llvmpipe|software|lavapipe/i.test(gpu);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: !software, stencil: false, powerPreference: 'high-performance' });
  if (!context) throw new Error('WebGL 2 is unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The shadows are drawn on every other frame: half the cost, and the sun hardly moves between two.
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  view.append(renderer.domElement);

  const scene = new THREE.Scene();
  const outdoorFog = new THREE.Fog('#e4dac1', 58, 265);
  scene.fog = outdoorFog;
  const sky = makeSky(scene);
  const reflections = new THREE.PMREMGenerator(renderer);
  scene.environment = reflections.fromScene(scene, 0, 1, 600).texture;
  scene.environmentIntensity = 0.75;
  reflections.dispose();
  const hemi = new THREE.HemisphereLight('#d9e8f2', '#9f8b71', 1.8);
  const sun = new THREE.DirectionalLight('#ffe0a7', 2.05);
  const shadowExtent = 43;
  const lightDirection = new THREE.Vector3(-55, 48, -38);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { near: 5, far: 155, left: -shadowExtent, right: shadowExtent, top: shadowExtent, bottom: -shadowExtent });
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.022;
  scene.add(hemi, sun, sun.target);

  const keepVisible = new Set<THREE.Object3D>([sky, hemi, sun, sun.target]);
  makeStreets(scene, data, walkable);
  if (software) addBakedShadows(scene, data, lightDirection);
  const camera = new THREE.PerspectiveCamera(56, 1, 0.09, 540);
  const minimap = new Minimap(hud.minimap, hud.coordinates, data);
  const people = new PeopleMeshes(scene, MAX_PEDESTRIANS + 8);
  scene.add(makeHome(data));
  const neighbours = new Neighbours(scene);
  const entrances = buildEntrances();
  scene.add(makeEntranceMarkers(entrances));
  const paused = () => hud.dialog.open || hud.map.open || hud.shopDialog.open || lifeHud.dialogs.some(d => d.open);
  const navigation = new Navigation(scene, stretches(data.roads, p => walkable.inside(p, 0.3)), p => walkable.canStand(p, 0.3));
  const worldMap = new WorldMap(hud.map, hud.mapCanvas, minimap, (destination, name) => {
    if (interior.active) leaveInterior();
    navigation.go(point, destination, name);
    minimap.setRoute(navigation.route);
  }, visitArea);
  for (const button of hud.mapButtons) button.addEventListener('click', () => worldMap.toggle());
  window.addEventListener('keydown', event => {
    if (event.code === 'KeyM' && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !hud.dialog.open && !hud.shopDialog.open && !lifeHud.dialogs.some(d => d.open)) {
      event.preventDefault();
      worldMap.toggle();
    }
  });
  const pedestrians = new Pedestrians(data, walkable);
  const traffic = new Traffic(scene, data, walkable);
  const railway = new Railway(scene, data);
  const bicycle = new Bicycle();
  scene.add(bicycle.root);

  // Snapshot all outdoor scene objects so entering a building hides the street cleanly.
  const outdoorObjects = scene.children.filter(obj => !keepVisible.has(obj));

  const player = new PlayerModel(scene);
  const sound = new SoundManager();
  const gestures = ['pointerup', 'touchend', 'click', 'keydown'];
  const unlockSound = () => {
    sound.unlock();
    for (const gesture of gestures) window.removeEventListener(gesture, unlockSound);
  };
  for (const gesture of gestures) window.addEventListener(gesture, unlockSound);
  const interior = new InteriorScene(scene, { software, chime: brand => sound.chime(brand), greet: moment => {
    const said = GREETINGS.filter(g => (moment === 'welcome') === g.ja.startsWith('いらっしゃい'));
    voices.aside(said[Math.floor(Math.random() * said.length)]);
  } });
  const wallet = createWallet();
  const life = new WorkLife(wallet, loadSave(localStorage), Math.random);
  hud.setWallet(wallet);
  const work = entrances.find(e => e.id === WORK)!;
  let restarting = false, savedAt = 0;
  const persist = () => {
    if (!restarting) writeSave(localStorage, life.save());
  };
  const NO_VOICE = 'Máy này chưa có giọng đọc tiếng Nhật nên chỉ hiện phụ đề. Hãy cài giọng tiếng Nhật (Japanese) trong cài đặt giọng nói của máy, hoặc mở game bằng Chrome, Edge hay Safari.';
  const voices = new Voices(line => lifeHud.subtitle(line), () => lifeHud.phone(NO_VOICE), import.meta.env.BASE_URL);
  lifeHud.listen.addEventListener('click', () => {
    if (voices.status === 'no' || voices.status === 'none') {
      lifeHud.phone(NO_VOICE);
      return;
    }
    if (sound.muted) lifeHud.mute.click();
    voices.say([POKE_BANK.situations[1].openings[0], ...POKE_BANK.situations[1].wild[0].lines, ...POKE_BANK.ping[0]]);
  });
  /** Shows what her day says: toasts, the phone, the choice card, the payslip, her gestures; the lines are spoken. */
  function show(events: LifeEvent[]) {
    for (const e of events) {
      if (e.type === 'toast') hud.toast(e.text);
      else if (e.type === 'phone') {
        lifeHud.phone(e.text, e.route ? {
          label: 'Chỉ đường',
          run: () => {
            if (interior.active) return;
            navigation.go(point, work.exitPoint, work.name);
            minimap.setRoute(navigation.route);
          },
        } : undefined);
        sound.chime();
        voices.say(e.lines);
      } else if (e.type === 'gesture') player.play(e.gesture);
      else if (e.type === 'choice') {
        lifeHud.choose(e.title, e.line, e.labels, index => {
          show(e.pick(index));
          persist();
        }, e.opening.ja);
        voices.say([e.opening], e.kind);
      }
      else if (e.type === 'slip') {
        lifeHud.slip(e.slip, e.lightDays);
        persist();
      } else if (e.type === 'speech') voices.say(e.lines, e.kind);
      else lifeHud.light();
    }
    if (events.length) hud.setWallet(wallet);
  }
  lifeHud.burst.addEventListener('click', () => show(life.burst()));
  lifeHud.mute.addEventListener('click', () => {
    sound.muted = voices.muted = !sound.muted;
    if (sound.muted) voices.stop();
    lifeHud.mute.setAttribute('aria-pressed', String(sound.muted));
  });
  lifeHud.restart.addEventListener('click', () => {
    if (!confirm('Chơi lại từ đầu? Ngày, tiền, túi đồ và thanh Uất ức sẽ về như lúc mới chơi.')) return;
    restarting = true;
    clearSave(localStorage);
    location.reload();
  });
  window.addEventListener('pagehide', persist);
  const neighbourTalk = new PokeDeck(POKE_BANK, Math.random);
  const basket = new Basket();
  let gossipAt = 6;
  const chase = new StreetChase(), chaser = managerFigure();
  let chaseAt: number | null = null;
  const encounters = new StreetEncounters(Math.random), mark = streetMark();
  scene.add(mark);
  /** Whoever has stopped her on the street: their figure, where it stands, and until when it lingers after she answered. */
  let met: { person: ReturnType<typeof streetFigure>; at: Point; heading: number; leaveAt: number | null } | null = null;
  const police = new StreetChase(), officer = streetFigure('police', 11);
  let policeAt: number | null = null;
  const patrol = { person: streetFigure('police', 13), at: { x: 0, z: 0 }, to: { x: 0, z: 0 }, active: false, next: 80 };
  const freeOnFoot = (p: Point) => walkable.canStand(p, 0.3);
  /** A place `far` metres from her where someone can stand, off the roadway when there is one. */
  function spawnNear(far: number): Point | null {
    let fallback: Point | null = null;
    for (const r of [far, far * 0.8, far * 0.6, far * 0.45]) {
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2, p = { x: point.x + Math.sin(a) * r, z: point.z + Math.cos(a) * r };
        if (!walkable.canStand(p, 0.4)) continue;
        if (!traffic.lanes.onStreet(p)) return p;
        fallback ??= p;
      }
      if (fallback) return fallback;
    }
    return fallback;
  }
  function endEncounter() {
    encounters.done();
    met = null;
    mark.visible = false;
  }
  function stopPolice() {
    police.stop();
    policeAt = null;
  }
  /** The police caught her: the card, after which talking back lets her run on 3 s ahead. */
  function caughtByPolice(): LifeEvent[] {
    return life.policeCaught().map(e => e.type !== 'choice' ? e : {
      ...e,
      pick: (index: number) => {
        const told = e.pick(index);
        if (told.length && life.wanted.stars > 0 && !interior.active) {
          police.start(police.runner, police.runner);
          police.stall(HEAD_START);
        }
        return told;
      },
    });
  }
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 26, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  pillar.position.set(work.point.x, 13, work.point.z);
  scene.add(pillar);
  function stopChase() {
    chase.stop();
    chaseAt = null;
  }
  /** He caught her on the street: the card of being caught, after which talking back lets her run on 3 s ahead of him. */
  function caughtOnStreet(): LifeEvent[] {
    return life.caught().map(e => e.type !== 'choice' ? e : {
      ...e,
      pick: (index: number) => {
        const told = e.pick(index);
        if (told.length && life.wanted.stars > 0 && !interior.active) {
          chase.start(chase.runner, work.exitPoint);
          chase.stall(HEAD_START);
        }
        return told;
      },
    });
  }
  const inWork = () => interior.active?.entrance.id === WORK && interior.life !== null;
  /** "Ca 09:00–15:00 · còn 2h10", or what stands in for it before and after. */
  function shiftText(): string {
    const minute = life.clock.minute, phase = life.shift.phase;
    if (phase === 'working') {
      const left = Math.max(0, Math.ceil(SHIFT.end - minute));
      return `Ca 09:00–15:00 · còn ${Math.floor(left / 60)}h${String(left % 60).padStart(2, '0')}`;
    }
    if (phase === 'done' || minute >= SHIFT.end) return 'Hết ca hôm nay';
    if (minute < SHIFT.ping) return 'Ca hôm nay 09:00–15:00';
    return minute < SHIFT.start ? 'Ca 09:00 · tới bấm thẻ nhé!' : 'Ca 09:00 · trễ rồi, đi mau!';
  }

  let riding = false, bikeHeading = walkable.facing, rolled = 0, crank = 0, pedalling = false;
  let spot: BikeSpot = 'home', shown = 1;
  let drivenVehicle: StreetVehicle | null = null;
  let driveState: DriveState | null = null;
  const jump = createJumpState();

  function setOutdoorVisible(visible: boolean) {
    for (const obj of outdoorObjects) obj.visible = visible;
    sky.visible = visible;
    scene.fog = visible ? outdoorFog : null;
    scene.background = visible ? null : new THREE.Color('#222428');
  }

  function toggleBike() {
    if (paused() || interior.active || drivenVehicle) return;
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

  function enterInterior(entrance: (typeof entrances)[number]) {
    stopChase();
    stopPolice();
    if (met) endEncounter();
    patrol.active = false;
    if (riding) setRiding(false);
    if (drivenVehicle) exitDrivenVehicle();
    const active = interior.enter(entrance);
    setOutdoorVisible(false);
    point = { ...active.spawn };
    vx = vz = 0;
    jump.altitude = jump.vy = 0;
    jump.grounded = true;
    yaw = steer = input.yaw = player.heading = active.facing;
    follow.set(point.x, 1.29, point.z);
    cameraDistance = 3.2;
    hud.toast(`Đã vào ${entrance.name}`);
    if (entrance.id === WORK && interior.life) {
      const { crowd, staff } = interior.life;
      life.enterStore({ layout: active.layout!, crowd, staff });
    }
  }

  function leaveInterior() {
    const active = interior.active;
    if (!active) return;
    if (hud.shopDialog.open) hud.shopDialog.close();
    const told = active.entrance.id === WORK ? life.leaveStore() : [];
    if (basket.items.length) {
      for (const item of basket.items) wallet.items[item.id] = (wallet.items[item.id] ?? 0) + 1;
      hud.setWallet(wallet);
      life.wanted.add(2);
      basket.clear();
      hud.toast('Ơ kìa, chưa trả tiền đã ôm hàng chạy ra! Chuông cửa kêu inh ỏi. Thêm 2 sao!');
    }
    interior.leave();
    setOutdoorVisible(true);
    point = { ...active.entrance.exitPoint };
    vx = vz = 0;
    yaw = steer = input.yaw = player.heading = active.entrance.exitHeading;
    follow.set(point.x, 1.29, point.z);
    cameraDistance = 4.6;
    hud.toast(`Đã rời khỏi ${active.entrance.name}`);
    show(told);
    if (active.entrance.id === WORK && life.wanted.stars >= CHASE_STARS) chaseAt = elapsed + CHASE_DELAY;
  }

  function exitDrivenVehicle() {
    if (!drivenVehicle) return;
    const label = drivenVehicle.kind.label;
    const safe = traffic.exitVehicle(drivenVehicle, p => walkable.canStand(p));
    drivenVehicle = null;
    driveState = null;
    point = safe;
    vx = vz = 0;
    follow.set(point.x, 1.29, point.z);
    cameraDistance = 4.6;
    hud.toast(`Đã xuống ${label}`);
  }

  function onJump() {
    if (paused() || drivenVehicle || riding) return;
    triggerJump(jump);
  }

  function onInteract() {
    if (paused()) return;
    if (interior.active) {
      const spotInside = nearestInteriorSpot(interior.active, point);
      const handled = inWork() || spotInside?.id === 'rest' || spotInside?.id === 'eat' ? life.interact(point, spotInside?.id ?? null) : null;
      if (handled) {
        show(handled);
        persist();
        return;
      }
      if (!spotInside) return;
      if (spotInside.id === 'exit') {
        leaveInterior();
      } else if (spotInside.id === 'pick' && spotInside.item) {
        basket.add(spotInside.item);
        sound.click();
        hud.toast(`Đã lấy ${spotInside.item.name}. Giỏ: ${basket.items.length} món, ¥${basket.total.toLocaleString('en-US')}. Mang ra quầy tính tiền nhé.`);
      } else if (spotInside.id === 'shop' && basket.items.length) {
        const paid = basket.pay(wallet);
        hud.setWallet(wallet);
        hud.toast(paid.ok ? `Tít tít! Tính tiền ${paid.count} món: ¥${paid.paid.toLocaleString('en-US')}. 「ありがとうございました！」` : `Không đủ tiền: giỏ hàng ¥${basket.total.toLocaleString('en-US')}, ví chỉ có ¥${wallet.yen.toLocaleString('en-US')}.`);
        if (paid.ok) sound.success();
      } else if (spotInside.id === 'shop' && interior.active.entrance.kind !== 'home') {
        hud.toast('Giỏ đang trống. Đi tới kệ, lấy món muốn mua rồi mang ra quầy nhé.');
      }
      return;
    }

    if (drivenVehicle) {
      exitDrivenVehicle();
      return;
    }

    const stopped = encounters.current;
    if (met && stopped && met.leaveAt === null && Math.hypot(met.at.x - point.x, met.at.z - point.z) < 2.4) {
      const lingering = met;
      show([life.streetCard(stopped.situation)].map(e => e.type !== 'choice' ? e : {
        ...e,
        pick: (index: number) => {
          const told = e.pick(index);
          if (told.length) {
            lingering.leaveAt = elapsed + 4;
            mark.visible = false;
          }
          return told;
        },
      }));
      return;
    }

    const entrance = nearestEntrance(point, entrances);
    if (entrance) {
      enterInterior(entrance);
      return;
    }

    const near = traffic.nearestVehicle(point);
    if (near) {
      if (riding) setRiding(false);
      drivenVehicle = near.vehicle;
      traffic.enterVehicle(drivenVehicle);
      driveState = { point: { ...drivenVehicle.point }, heading: drivenVehicle.heading, speed: 0 };
      point = { ...drivenVehicle.point };
      player.heading = drivenVehicle.heading;
      input.yaw = yaw = drivenVehicle.heading;
      vx = vz = 0;
      hud.toast(`Đã lấy ${near.label}! (W/S chạy, A/D lái, Space phanh, F xuống xe)`);
    }
  }
  hud.promptButton.addEventListener('click', onInteract);

  const follow = new THREE.Vector3(), anchor = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3();
  const desired = new THREE.Vector3();
  let point = { ...walkable.spawn }, vx = 0, vz = 0, yaw = walkable.facing, pitch = 0.19;
  let cameraDistance = 4.6, cameraLift = 0, elapsed = 0, shake = 0, crashUntil = 0, frames = 0;
  let steer = yaw, held: number | null = null;
  const input = new WalkInput(view, hud.joystick, hud.sprint, hud.jump, [hud.dialog, hud.map, hud.shopDialog, ...lifeHud.dialogs], reset, onJump, onInteract);
  hud.reset.addEventListener('click', reset);

  function reset() {
    if (interior.active) leaveInterior();
    stopChase();
    stopPolice();
    if (met) endEncounter();
    if (drivenVehicle) exitDrivenVehicle();
    point = { ...walkable.spawn };
    vx = vz = 0;
    jump.altitude = jump.vy = 0;
    jump.grounded = true;
    yaw = steer = input.yaw = player.heading = bikeHeading = walkable.facing;
    if (riding) setRiding(false);
    spot = 'home';
    shown = 1;
    pitch = input.pitch = 0.19;
    follow.set(point.x, 1.29, point.z);
    cameraDistance = 4.6;
    cameraLift = 0;
  }
  reset();

  function visitArea(target: Point, heading?: number, named = false) {
    if (interior.active) leaveInterior();
    if (drivenVehicle) exitDrivenVehicle();
    if (!walkable.inside(target)) return false;
    const clear = (p: Point) => walkable.canStand(p, VISIT_RADIUS) && !traffic.lanes.onStreet(p) && !traffic.blocks(p, 0.5);
    const arrival = named && clear(target) ? target : nearbyStreet(target, data.roads, clear);
    if (!arrival) return false;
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

  if (import.meta.env.DEV) {
    Object.assign(window, {
      walkTo: (x: number, z: number, heading = 0, view = heading) => {
        if (interior.active) leaveInterior();
        if (drivenVehicle) exitDrivenVehicle();
        point = { x, z };
        follow.set(x, 0, z);
        player.heading = heading;
        yaw = input.yaw = view;
      },
      walkActions: {
        interact: onInteract,
        jump: onJump,
        toggleBike,
        enterById: (id: string) => {
          const found = entrances.find(e => e.id === id);
          if (found) enterInterior(found);
        },
        leaveInterior,
        standAt: (x: number, z: number, heading = player.heading) => {
          point = { x, z };
          follow.set(x, 1.29, z);
          player.heading = input.yaw = yaw = heading;
        },
      },
      walkInfo: () => ({
        x: point.x, z: point.z, altitude: jump.altitude,
        interior: interior.active?.entrance.id ?? null,
        driving: drivenVehicle?.kind.label ?? null,
        yen: wallet.yen,
        customers: interior.life?.crowd.customers.length ?? 0,
        ...renderer.info.render, resolution, fps,
      }),
      walkScene: scene,
      walkLife: life,
      walkStreet: {
        encounters, police, patrol,
        bring: () => {
          if (met) met.at = { x: point.x + 1.2, z: point.z + 0.3 };
          if (patrol.active) patrol.at = { x: point.x - 3, z: point.z + 2 };
          return Boolean(met);
        },
      },
      walkShow: show,
    });
    const query = new URLSearchParams(location.search);
    const time = query.get('clock')?.match(/^(\d{1,2}):(\d{2})$/);
    if (time) life.clock.minute = Math.min(23 * 60 + 59, Number(time[1]) * 60 + Number(time[2]));
    const start = entrances.find(e => e.id === query.get('enter'));
    if (start) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        enterInterior(start);
        const at = query.get('at')?.split(',').map(Number);
        if (at?.length === 3 && at.every(Number.isFinite)) {
          point = { x: at[0], z: at[1] };
          player.heading = input.yaw = at[2];
        }
      }));
    }
    const room = query.get('room');
    const load = room ? import.meta.glob<Record<string, unknown>>('./*Layout.ts')[`./${room}Layout.ts`] : undefined;
    if (load) {
      requestAnimationFrame(() => requestAnimationFrame(async () => {
        const layout = Object.values(await load()).find((value): value is import('./storeLayout').StoreLayout =>
          Array.isArray((value as { fixtures?: unknown } | null)?.fixtures));
        const work = entrances.find(e => e.id === 'familymart-work');
        if (!layout || !work) return;
        enterInterior({ ...work, id: `room-${room}`, name: layout.id, layout });
        const at = query.get('at')?.split(',').map(Number);
        if (at?.length === 3 && at.every(Number.isFinite)) {
          point = { x: at[0], z: at[1] };
          player.heading = input.yaw = at[2];
        }
      }));
    }
    const pictured = query.get('look');
    if (pictured) {
      document.getElementById('app')!.hidden = true;
      const lane = walkable.facing + Math.PI, face = pictured === 'face';
      player.heading = lane + ({ side: Math.PI / 2, back: Math.PI }[pictured] ?? 0);
      if (query.has('ride')) setRiding(true);
      const act = query.get('act') as Parameters<typeof player.play>[0], held = Number(query.get('t'));
      let played = -Infinity;
      const draw = renderer.render.bind(renderer);
      renderer.render = (world, lens) => {
        point = { ...walkable.spawn };
        vx = vz = 0;
        if (act && held > 0) {
          player.play(act);
          player.pose(point, 0, elapsed, held);
        } else if (act && elapsed - played > 3) {
          player.play(act);
          played = elapsed;
        }
        if (resolution < 1) {
          resolution = 1;
          resize();
        }
        if (lens === camera) {
          const [height, aim, distance] = face ? [1.53, 1.53, 0.7 + 0.085] : [1.25, 0.9, 2.6];
          camera.position.set(point.x + Math.sin(lane) * distance, height, point.z - Math.cos(lane) * distance);
          camera.lookAt(point.x, aim, point.z);
          camera.fov = face ? 24 : 42;
          camera.updateProjectionMatrix();
        }
        draw(world, lens);
      };
    }
  }

  let resolution = 1;
  function resize() {
    const width = view.clientWidth, height = view.clientHeight;
    camera.aspect = width / Math.max(1, height);
    camera.fov = camera.aspect < 1.1 ? 64 : 55;
    camera.updateProjectionMatrix();
    const base = software ? Math.min(0.72, 680 / Math.max(width, height)) : Math.min(devicePixelRatio, touch ? 1.25 : 1.35);
    renderer.setPixelRatio(base * resolution);
    renderer.setSize(width, height);
  }
  window.addEventListener('resize', resize);
  resize();

  function move(dt: number) {
    const control = input.movement();
    if (drivenVehicle && driveState) {
      const spec = drivenVehicle.kind.twoWheel ? SCOOTER_SPEC : CAR_SPEC;
      const { length, width } = drivenVehicle.kind;
      const halfL = Math.max(0, length / 2 - width * 0.35);
      const bodyRadius = Math.max(0.32, width / 2);
      const canDrive = (p: Point, _r: number, h: number) => {
        const fx = Math.sin(h) * halfL, fz = -Math.cos(h) * halfL;
        const pts: Point[] = [p, { x: p.x + fx, z: p.z + fz }, { x: p.x - fx, z: p.z - fz }];
        return pts.every(pt => walkable.canStand(pt, bodyRadius) && !traffic.blocks(pt, bodyRadius * 0.65));
      };
      const ahead = Math.sign(driveState.speed) * (halfL + 0.55);
      const nose = { x: driveState.point.x + Math.sin(driveState.heading) * ahead, z: driveState.point.z - Math.cos(driveState.heading) * ahead };
      const struck = elapsed > crashUntil && ahead ? traffic.hitBy([nose], bodyRadius * 0.65) : null;
      const hit = struck ? crashBounce(driveState.speed) : null;
      if (struck && hit?.crash) {
        driveState = { ...driveState, speed: hit.speed };
        traffic.knock(struck);
        shake = hit.shake ?? 0;
        crashUntil = elapsed + 1;
        sound.crash();
        hud.toast(`RẦM! Tông phải ${struck.kind.label} rồi!`);
        life.wanted.add(1);
      }
      driveState = stepDrive(
        driveState,
        { throttle: control.z, steer: control.x, handbrake: control.handbrake },
        dt,
        canDrive,
        spec,
      );
      point = { ...driveState.point };
      player.heading = driveState.heading;
      traffic.syncDriven(drivenVehicle, driveState.point, driveState.heading, driveState.speed);
      if (!input.looking && Math.abs(driveState.speed) > 0.35) {
        input.yaw = turn(input.yaw, driveState.heading, 3.8, dt);
      }
      return Math.abs(driveState.speed);
    }

    stepJump(jump, dt);
    const stride = interior.active
      ? (control.sprint ? 3.6 : 1.95)
      : riding
        ? (control.sprint ? 8.4 : 5.3)
        : control.sprint ? 5.55 : 2.02;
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
    const free = interior.active
      ? (p: Point) => canStandInside(interior.active!, p)
      : (() => {
        const trapped = traffic.blocks(point);
        return (p: Point) => walkable.canStand(p) && (trapped || !traffic.blocks(p));
      })();
    if (free(next)) point = next;
    else {
      const slideX = { x: point.x + x, z: point.z };
      if (free(slideX)) point = slideX;
      const slideZ = { x: point.x, z: point.z + z };
      if (free(slideZ)) point = slideZ;
    }
    const moved = Math.hypot(point.x - origin.x, point.z - origin.z) / dt;
    if (moved > 0.04) player.heading = turn(player.heading, Math.atan2(point.x - origin.x, origin.z - point.z), riding ? 7 : 14, dt);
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
    const targetDist = interior.active ? 3.0 : drivenVehicle ? (drivenVehicle.kind.twoWheel ? 4.8 : 6.4) : 4.6;
    const anchorY = (drivenVehicle ? 1.55 : 1.32) + jump.altitude * 0.45;
    anchor.set(follow.x, anchorY, follow.z);
    desired.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    let reach = targetDist, lift = 0, overVehicle = false;
    if (interior.active) {
      ({ reach, lift } = cameraReach(interior.active, anchor, desired, targetDist));
    } else {
      for (let d = 0.25; d < targetDist + 0.01; d += 0.19) {
        eye.copy(anchor).addScaledVector(desired, d);
        if (walkable.blockedByWall({ x: eye.x, z: eye.z }, 0.25, eye.y - 0.09)) {
          reach = Math.max(0.24, d - 0.23);
          break;
        }
        overVehicle ||= traffic.blocks({ x: eye.x, z: eye.z }, 0.35);
      }
    }
    cameraDistance = Math.min(reach, damp(cameraDistance, reach, 5, dt));
    camera.position.copy(anchor).addScaledVector(desired, cameraDistance);
    if (overVehicle) lift = Math.max(0, 4.2 - camera.position.y);
    cameraLift = damp(cameraLift, lift, overVehicle || lift > 0 ? 9 : 4, dt);
    camera.position.y += cameraLift;
    if (shake > 0.002) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake * 0.6;
      camera.position.z += (Math.random() - 0.5) * shake;
      shake = damp(shake, 0, 6, dt);
    }
    look.set(follow.x + Math.sin(yaw) * 3.6, (drivenVehicle ? 1.3 : 1.14) + jump.altitude * 0.3 - pitch * 0.48, follow.z - Math.cos(yaw) * 3.6);
    camera.lookAt(look);
    sky.position.copy(camera.position);
  }

  function updatePrompt() {
    if (interior.active) {
      const spotInside = nearestInteriorSpot(interior.active, point);
      const told = inWork() ? life.prompt(point, spotInside?.id ?? null) : null;
      hud.setPrompt(told ?? (spotInside && !LIFE_SPOTS.has(spotInside.id) ? spotInside.label : null));
      return;
    }
    if (drivenVehicle) {
      hud.setPrompt(`Xuống ${drivenVehicle.kind.label}`);
      return;
    }
    if (met && met.leaveAt === null && encounters.current && Math.hypot(met.at.x - point.x, met.at.z - point.z) < 2.4) {
      hud.setPrompt(encounters.current.situation.who === 'police' ? 'Nói chuyện với cảnh sát' : 'Nói chuyện với người qua đường');
      return;
    }
    const entrance = nearestEntrance(point, entrances);
    if (entrance) {
      hud.setPrompt(`Vào ${entrance.name}`);
      return;
    }
    const near = traffic.nearestVehicle(point);
    if (near) {
      hud.setPrompt(`Lấy ${near.label}`);
      return;
    }
    hud.setPrompt(null);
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
        if (fps < 42 && resolution > 0.6) {
          resolution = Math.max(0.6, resolution * 0.85);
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
    updatePrompt();

    if (!interior.active) {
      if (riding) bikeHeading = turn(bikeHeading, player.heading, 30, dt);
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
      hud.bikeState.textContent = drivenVehicle
        ? `Đang lái ${drivenVehicle.kind.label}`
        : bikeLabels[next];

      const body = 1 / player.root.scale.x;
      const [gripX, gripY, gripZ] = bike.grip;
      const hold = [-1, 1].map(hand => [hand * gripX * body, gripY * body, (ahead - gripZ) * body]);
      const pedals = [Math.PI, 0].map(offset => [0, (bike.crank[0] + Math.cos(crank + offset) * bike.crankLength + 0.03) * body,
        (ahead - bike.crank[1] + Math.sin(crank + offset) * bike.crankLength) * body]);
      player.visible = !drivenVehicle && cameraDistance > 0.8;
      if (player.visible) {
        const stance = riding ? 'ride' : !jump.grounded ? 'jump' : 'walk';
        player.pose(point, speed, elapsed, dt, stance, hold, pedals, jump.altitude);
      }
      const walkers = pedestrians.update(point, elapsed, dt);
      if (!paused()) {
        if (chaseAt !== null && elapsed >= chaseAt) {
          chaseAt = null;
          chase.start(work.exitPoint, work.exitPoint);
        }
        if (chase.active && life.wanted.stars === 0) chase.stop();
        const state = chase.update(dt, point, p => walkable.canStand(p, 0.3));
        if (state === 'caught') show(caughtOnStreet());
        else if (state === 'gaveUp') {
          show(life.escaped());
          hud.toast('Quản lý bỏ cuộc rồi!');
        }
      }
      if (!paused()) {
        for (const ev of encounters.update(dt, { indoors: false, busy: chase.active || police.active || policeAt !== null, riding })) {
          if (ev.type === 'ignored') {
            met = null;
            mark.visible = false;
            continue;
          }
          const at = spawnNear(14);
          if (!at) {
            encounters.done();
            continue;
          }
          met = { person: streetFigure(ev.encounter.situation.kind, 20 + Math.floor(Math.random() * 90)), at, heading: 0, leaveAt: null };
        }
        if (met) {
          const close = Math.hypot(met.at.x - point.x, met.at.z - point.z);
          if (met.leaveAt !== null && elapsed >= met.leaveAt) endEncounter();
          else if (met.leaveAt === null && close > 1.4) {
            const from = met.at;
            met.at = stepToward(from, point, encounters.current?.situation.who === 'police' ? 1.6 : 1.35, dt, freeOnFoot);
            if (met.at !== from) met.heading = Math.atan2(met.at.x - from.x, from.z - met.at.z);
          } else if (met.leaveAt === null) {
            encounters.arrived();
            met.heading = Math.atan2(point.x - met.at.x, met.at.z - point.z);
          }
        }
        if (!police.active && !chase.active && chaseAt === null && life.wanted.stars >= CHASE_STARS) {
          policeAt ??= elapsed + 3;
          if (elapsed >= policeAt) {
            const from = spawnNear(22);
            policeAt = null;
            if (from) {
              police.start(from, from);
              hud.toast('Cảnh sát tới kìa! Chạy thôi!');
            }
          }
        } else if (life.wanted.stars < CHASE_STARS) policeAt = null;
        if (police.active && life.wanted.stars === 0) police.stop();
        const state = police.update(dt, point, freeOnFoot);
        if (state === 'caught') show(caughtByPolice());
        else if (state === 'gaveUp') {
          show(life.escaped());
          hud.toast('Cảnh sát bỏ cuộc rồi!');
        }
        patrol.next -= dt;
        if (!patrol.active && patrol.next <= 0 && !police.active) {
          const from = spawnNear(26);
          patrol.next = 70 + Math.random() * 50;
          if (from) Object.assign(patrol, { active: true, at: from, to: { x: 2 * point.x - from.x, z: 2 * point.z - from.z } });
        }
        if (patrol.active) {
          const from = patrol.at;
          patrol.at = stepToward(from, patrol.to, 1.2, dt, freeOnFoot);
          if (patrol.at === from || Math.hypot(patrol.at.x - patrol.to.x, patrol.at.z - patrol.to.z) < 0.2) patrol.active = false;
          else patrol.person.heading = Math.atan2(patrol.at.x - from.x, from.z - patrol.at.z);
        }
      }
      const extras = [];
      if (met) {
        met.person.heading = met.heading;
        met.person.pose(met.at, met.leaveAt === null && Math.hypot(met.at.x - point.x, met.at.z - point.z) > 1.4 ? 1.35 : 0, elapsed, dt);
        extras.push(met.person);
        mark.visible = met.leaveAt === null;
        mark.position.set(met.at.x, 2.35 + Math.sin(elapsed * 5) * 0.08, met.at.z);
      }
      if (police.active) {
        officer.heading = police.runner.heading;
        officer.pose(police.runner, police.runner.speed, elapsed, dt);
        extras.push(officer);
      }
      if (patrol.active) {
        patrol.person.pose(patrol.at, 1.2, elapsed, dt);
        extras.push(patrol.person);
      }
      const chasing = chase.active ? [chaser] : [];
      if (chase.active) {
        chaser.heading = chase.runner.heading;
        chaser.pose(chase.runner, chase.runner.speed, elapsed, dt);
      }
      const gossipRange = Math.hypot(point.x - gossipCorner.x, point.z - gossipCorner.z);
      if (!paused() && elapsed >= gossipAt && gossipRange > 4.2 && gossipRange < 16 && !voices.busy && !drivenVehicle) {
        gossipAt = elapsed + 14 + Math.random() * 8;
        const talk = neighbourTalk.gossip();
        if (talk.length) voices.say(talk);
      }
      people.update([...neighbours.update(point, elapsed, dt), ...walkers, ...chasing, ...extras]);
      pillar.visible = life.shift.canPunchIn(life.clock);
      traffic.update(point, walkers.map(({ root }) => ({ x: root.position.x, z: root.position.z })), elapsed, dt);
      railway.update(elapsed);
      sun.target.position.set(Math.round(point.x / 3) * 3, 0, Math.round(point.z / 3) * 3);
      sun.position.copy(sun.target.position).add(lightDirection);
      const before = navigation.route;
      hud.guide(navigation.update(point, elapsed));
      if (navigation.route !== before) minimap.setRoute(navigation.route);
      worldMap.update(point, player.heading, navigation.route);
      if (elapsed - lastMap > 0.065) {
        minimap.draw(point, player.heading);
        lastMap = elapsed;
      }
    } else {
      hud.bikeState.textContent = interior.active.entrance.name;
      pillar.visible = false;
      player.visible = cameraDistance > 0.8;
      if (player.visible) {
        player.pose(point, speed, elapsed, dt, !jump.grounded ? 'jump' : 'walk', [], [], jump.altitude);
      }
      if (!paused()) {
        if (interior.life) interior.life.crowd.hour = life.clock.hour;
        interior.update(point, elapsed, dt);
      }
    }
    player.outfit = inWork() ? 'uniform' : 'jacket';
    show(life.update(dt, point, paused()));
    interior.life?.mark(inWork() ? life.raised?.at ?? null : null);
    lifeHud.setClock(life.clock.day, life.clock.label());
    lifeHud.setShift(shiftText());
    lifeHud.setMood(life.mood.value, life.mood.canBurst);
    lifeHud.setStars(life.wanted.stars);
    if (elapsed - savedAt > SAVE_EVERY) {
      savedAt = elapsed;
      persist();
    }

    renderer.shadowMap.needsUpdate = frames++ % 2 === 0;
    renderer.render(scene, camera);
    hud.loading.hidden = true;
  });
}

explore().catch(error => {
  console.error(error);
  hud.loading.textContent = 'Không mở được cảnh 3D. Hãy tải lại trang hoặc dùng trình duyệt có WebGL 2.';
});
