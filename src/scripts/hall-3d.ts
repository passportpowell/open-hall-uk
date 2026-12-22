import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DirectionalLight, DoubleSide,
  DynamicDrawUsage, Group, HemisphereLight, InstancedMesh, LatheGeometry, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NeutralToneMapping, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, RepeatWrapping, Scene, SphereGeometry,
  SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderer
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MOST_DRAWN, plan } from '../art/chairs.mjs';

// The hall in 3D. One unit is a metre, the stage is at z = 0 and the room runs towards us.
// It draws only when something changes, so an idle page costs nothing.

export interface Setup { people: number; event: string | null; stepFree: boolean; kitchen: boolean; evening: boolean; coming?: number | null }
export interface Box { x: number; y: number; width: number; height: number }
type Spot = { x: number; y: number; z: number; a: number; s: number; tone: number };

const INK = '#2b0d17', CURTAIN = '#6d1229', FLOOR = '#c8dfce', LINE = '#a9c8b2', SEAT = '#ff6a28', PAPER = '#ffffff';
const MOST_TABLES = 30;
const EYE = 1.18;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeBoth = (t: number) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/* Shapes */

/** A moulded seat: one curve from the front lip, across the seat and up the back. */
function shell() {
  const curve = new CatmullRomCurve3([
    [-.235, .405], [-.222, .438], [-.15, .447], [0, .432], [.12, .436], [.192, .478], [.228, .58], [.262, .72], [.292, .83], [.3, .85]
  ].map(([z, y]) => new Vector3(0, y, z)));
  const along = 26, across = 10, points: number[] = [], faces: number[] = [];
  for (let i = 0; i <= along; i++) {
    const u = i / along, p = curve.getPoint(u);
    const end = Math.min(u, 1 - u) / .09;
    const half = (u < .5 ? .222 : .212) * (end < 1 ? .72 + .28 * Math.sqrt(1 - (1 - end) ** 2) : 1);
    const back = MathUtils.smoothstep(u, .5, .72);
    for (let j = 0; j <= across; j++) {
      const v = (j / across) * 2 - 1, curl = v * v;
      points.push(v * half, p.y + curl * .016 * (1 - back), p.z - curl * .035 * back);
    }
  }
  for (let i = 0; i < along; i++) for (let j = 0; j < across; j++) {
    const a = i * (across + 1) + j, b = a + across + 1;
    faces.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}

function legs() {
  const tube = (points: number[][]) => new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p as [number, number, number])), false, 'catmullrom', .12), 14, .0125, 6);
  // Two bent steel frames, like the real thing.
  return mergeGeometries([-1, 1].map(side => tube([
    [side * .235, 0, -.24], [side * .2, .41, -.17], [side * .19, .425, 0], [side * .2, .41, .14], [side * .235, 0, .26]
  ])).concat(tube([[-.195, .418, -.1], [.195, .418, -.1]]), tube([[-.195, .418, .1], [.195, .418, .1]])))!;
}

/** A cloth that hangs in soft folds from a round table. */
function cloth() {
  const shape = new LatheGeometry([[0, .745], [.7, .745], [.735, .735], [.75, .7], [.775, .45], [.8, .2]].map(([x, y]) => new Vector2(x, y)), 72);
  const at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const drop = MathUtils.clamp((.7 - y) / .5, 0, 1), fold = 1 + Math.sin(Math.atan2(z, x) * 12) * .035 * drop;
    at.setXYZ(i, x * fold, y, z * fold);
  }
  shape.computeVertexNormals();
  return shape;
}

function curtain(width: number, height: number) {
  const shape = new PlaneGeometry(width, height, Math.round(width * 14), 1);
  const at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    at.setZ(i, Math.sin(x * 5.2) * .17 + Math.sin(x * 11.7 + 1) * .06 + Math.sin(x * 1.3) * .08);
  }
  shape.computeVertexNormals();
  return shape;
}

function paint(size: [number, number], draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = size;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Woodblock floor: five strips one way, then five the other. */
function boards() {
  const texture = paint([512, 512], c => {
    c.fillStyle = FLOOR; c.fillRect(0, 0, 512, 512);
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) for (let k = 0; k < 4; k++) {
      const across = (row + col) % 2 === 0, x = col * 128 + (across ? 0 : k * 32), y = row * 128 + (across ? k * 32 : 0);
      c.fillStyle = `hsl(${138 + random() * 8} ${22 + random() * 8}% ${78 + random() * 6}%)`;
      c.fillRect(x, y, across ? 128 : 32, across ? 32 : 128);
      c.strokeStyle = LINE; c.lineWidth = 1.6;
      c.strokeRect(x, y, across ? 128 : 32, across ? 32 : 128);
    }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

const soft = () => paint([128, 128], c => {
  const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(38,58,46,.62)'); g.addColorStop(.55, 'rgba(38,58,46,.28)'); g.addColorStop(1, 'rgba(38,58,46,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
});

const bayMark = () => paint([256, 256], c => {
  c.fillStyle = CURTAIN; c.beginPath(); c.roundRect(6, 6, 244, 244, 18); c.fill();
  c.translate(118, 132); c.scale(8.6, 8.6);
  c.strokeStyle = c.fillStyle = PAPER; c.lineWidth = 2.3; c.lineCap = c.lineJoin = 'round';
  c.beginPath(); c.arc(-1.5, -9, 2.1, 0, 7); c.fill();
  c.stroke(new Path2D('M-1.5-5.5V2H5l3 6.5M-1.5-2H4M-4.5-1A6 6 0 1 0 4 6'));
});

/* The hall */

export function createHall(canvas: HTMLCanvasElement, { calm = false, onSeat = (_: number | null) => {}, onLook = (_: boolean) => {} } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  scene.background = new Color('#430b1a');
  const camera = new PerspectiveCamera(20, 2, .05, 120);

  const standard = (color: string, roughness = .8, extra = {}) => new MeshStandardMaterial({ color, roughness, ...extra });
  const add = (shape: BufferGeometry, material: any, { cast = false, receive = true, to = scene as Object3D } = {}) => {
    const mesh = new Mesh(shape, material);
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    to.add(mesh);
    return mesh;
  };

  // Light. Sun comes through tall windows, so it falls on the floor in panes.
  const sky = new HemisphereLight('#fffaf4', '#d8dcd0', 2.5);
  const sun = new DirectionalLight('#fff0d2', 3);
  sun.position.set(-7, 13, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 5;
  scene.add(sky, sun, sun.target);
  const lamps = [-1, 0, 1].map(i => { const lamp = new PointLight('#ffdcae', 0, 30, 1.3); lamp.position.set(i * 6, 4.6, 4.5); scene.add(lamp); return lamp; });

  const frames = new Group();
  const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const beam = (w: number, d: number, x: number, z: number) => { const m = add(new BoxGeometry(w, .05, d), unseen, { cast: true, receive: false, to: frames }); m.position.set(x, 8, z); };
  for (let i = -5; i <= 5; i++) { beam(1.5, 60, i * 4.6 + 2.3, 0); beam(.14, 60, i * 4.6, 0); }
  for (let k = -5; k <= 5; k++) { beam(60, 2, 0, k * 6.4); beam(60, .14, 0, k * 6.4 + 3.2); }
  scene.add(frames);

  // Floor, stage and curtain.
  const wood = boards();
  wood.repeat.set(240 / 5.6, 240 / 5.6);
  const floor = add(new PlaneGeometry(240, 240), new MeshStandardMaterial({ map: wood, roughness: .62 }));
  floor.rotation.x = -Math.PI / 2;
  const velvet = standard('#560e20', .92, { side: DoubleSide });
  const drape = add(curtain(130, 34), velvet, { receive: false });
  drape.position.set(0, 17.62, -1.1);
  const riser = add(new BoxGeometry(130, .62, 3), standard('#4c0e1e', .6), { cast: true });
  riser.position.set(0, .31, -1.55);
  const lip = add(new BoxGeometry(130, .07, 3.1), standard('#8a5a3c', .5), { cast: true });
  lip.position.set(0, .655, -1.5);

  // Side walls and a ceiling, seen when you look round or sit down.
  const walls = [-1, 1].map(side => {
    const wall = new Group();
    const skin = add(new PlaneGeometry(60, 34), standard('#eef4ea', .95), { to: wall }); skin.position.y = 17;
    const dado = add(new PlaneGeometry(60, 1.25), standard('#8fb79d', .8), { to: wall }); dado.position.set(0, .625, .01);
    const rail = add(new BoxGeometry(60, .09, .06), standard('#fbfdf9', .6), { to: wall }); rail.position.set(0, 1.28, .03);
    for (let i = -6; i <= 6; i++) {
      const glass = add(new PlaneGeometry(1.9, 2.7), glow, { to: wall, receive: false }); glass.position.set(i * 3.6, 3.35, .03);
      for (const [w, h, x, y] of [[2.1, .1, 0, 1.4], [2.1, .1, 0, -1.4], [.1, 2.8, -1, 0], [.1, 2.8, 1, 0], [.06, 2.7, 0, 0], [2, .06, 0, .45]]) {
        const bar = add(new BoxGeometry(w, h, .08), frameWood, { to: wall }); bar.position.set(i * 3.6 + x, 3.35 + y, .06);
      }
    }
    wall.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(wall);
    return wall;
  });
  const roof = new Group();
  const ceiling = add(new PlaneGeometry(60, 60), standard('#f6f3ea', 1), { to: roof, receive: false });
  ceiling.rotation.x = Math.PI / 2; ceiling.position.y = 7;
  for (let i = 0; i < 9; i++) {
    const tie = add(new BoxGeometry(60, .3, .18), standard('#9a6a47', .7), { to: roof, receive: false }); tie.position.set(0, 6.7, 1.5 + i * 3.6);
    for (const x of [-4, 0, 4]) {
      const wire = add(new CylinderGeometry(.01, .01, 1.4), standard(INK), { to: roof, receive: false }); wire.position.set(x, 5.9, 3.3 + i * 3.6);
      const shade = add(new SphereGeometry(.34, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), standard('#b4163a', .4, { side: DoubleSide }), { to: roof, receive: false }); shade.position.set(x, 4.95, 3.3 + i * 3.6);
      const bulb = add(new SphereGeometry(.12, 12, 8), bulbGlow, { to: roof, receive: false }); bulb.position.set(x, 4.97, 3.3 + i * 3.6);
    }
  }
  roof.visible = false;
  scene.add(roof);

  // Things that repeat are drawn in one go.
  const many = (shape: BufferGeometry, material: any, count: number, cast = true) => {
    const mesh = new InstancedMesh(shape, material, count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = cast; mesh.receiveShadow = cast; mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const seats = many(shell(), standard('#ffffff', .42, { side: DoubleSide }), MOST_DRAWN);
  const steel = many(legs(), standard('#5b3a43', .35, { metalness: .5 }), MOST_DRAWN);
  const blob = new PlaneGeometry(1, 1); blob.rotateX(-Math.PI / 2);
  const shade = new MeshBasicMaterial({ map: soft(), transparent: true, depthWrite: false });
  const under = many(blob, shade, MOST_DRAWN + MOST_TABLES, false);
  const tops = many(cloth(), standard(PAPER, .9, { side: DoubleSide }), MOST_TABLES);
  const balloon = new SphereGeometry(.17, 20, 16); balloon.scale(1, 1.18, 1);
  const balloons = many(balloon, standard('#ffffff', .22), MOST_TABLES * 3);
  const string = new CylinderGeometry(.0022, .0022, 1, 4); string.translate(0, .5, 0);
  const strings = many(string, standard('#7f6a70'), MOST_TABLES * 3, false);

  const bay = add(new PlaneGeometry(.95, .95), new MeshStandardMaterial({ map: bayMark(), roughness: .7, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
  bay.rotation.x = -Math.PI / 2; bay.visible = false;

  const long = add(new BoxGeometry(1, .05, 1.1), standard('#b98458', .45), { cast: true });
  const trestle = add(new BoxGeometry(1, .68, .06), standard('#8a5a3c', .6), { cast: true });
  const props = new Group(), onStage = new Group(); scene.add(props, onStage);
  const kitchen = new Group(); scene.add(kitchen);

  {
    const top = add(new BoxGeometry(1.7, .05, .75), standard(PAPER, .7), { cast: true, to: kitchen }); top.position.y = .85;
    const skirt = add(new BoxGeometry(1.62, .82, .68), standard('#8fb79d', .8), { cast: true, to: kitchen }); skirt.position.y = .42;
    const metal = standard('#d9dcdc', .22, { metalness: .85 });
    const urn = add(new CylinderGeometry(.2, .2, .5, 28), metal, { cast: true, to: kitchen }); urn.position.set(-.5, 1.16, 0);
    const lid = add(new SphereGeometry(.2, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), metal, { cast: true, to: kitchen }); lid.scale.y = .4; lid.position.set(-.5, 1.41, 0);
    const knob = add(new SphereGeometry(.035, 12, 8), standard(INK), { to: kitchen }); knob.position.set(-.5, 1.51, 0);
    const tap = add(new BoxGeometry(.05, .05, .12), standard(INK), { to: kitchen }); tap.position.set(-.5, 1, .24);
    for (let i = 0; i < 8; i++) {
      const cup = add(new CylinderGeometry(.055, .04, .09, 16), standard(i % 3 ? PAPER : CURTAIN, .3), { cast: true, to: kitchen });
      cup.position.set(-.08 + (i % 4) * .19, .92, i < 4 ? -.13 : .12);
    }
    kitchen.visible = false;
  }

  /** What each kind of event brings with it. */
  function dress(event: string | null, box: { x0: number; x1: number; z0: number; z1: number }) {
    for (const group of [props, onStage]) {
      group.traverse(item => { if (item instanceof Mesh) { item.geometry.dispose(); item.material.dispose(); } });
      group.clear();
    }
    const put = (shape: BufferGeometry, material: any, x: number, y: number, z: number, cast = true) => { const m = add(shape, material, { cast, to: z < 0 ? onStage : props }); m.position.set(x, y, z); return m; };
    if (event === 'wedding') {
      const runner = put(new PlaneGeometry(1.05, box.z1 + 1.2), standard('#fffaf2', .95), 0, .008, (box.z1 + 1.2) / 2 + .1, false); runner.rotation.x = -Math.PI / 2;
      const arch = put(new TorusGeometry(1.1, .05, 10, 40, Math.PI), standard('#7fa88c', .7), 0, .95, .75);
      for (const x of [-1.1, 1.1]) put(new CylinderGeometry(.05, .05, .95, 10), arch.material, x, .475, .75);
      const colours = ['#ff8f5c', '#ffffff', '#ffd9c7', '#a4c9b0', '#e2517a'].map(c => standard(c, .8));
      for (let i = 0; i < 54; i++) {
        const t = i / 53, r = .09 + (i * 7 % 5) * .016, up = t < .16 ? t / .16 : t > .84 ? (1 - t) / .16 : 1, a = Math.PI * MathUtils.clamp((t - .16) / .68, 0, 1);
        const flower = put(new SphereGeometry(r, 9, 7), colours[i * 3 % 5], up < 1 ? (t < .5 ? 1.1 : -1.1) : Math.cos(a) * 1.1, up < 1 ? up * .95 : .95 + Math.sin(a) * 1.1, .75 + ((i * 5 % 7) - 3) * .025);
        flower.scale.y = .8;
      }
    }
    if (event === 'meeting') {
      put(new BoxGeometry(3.3, 1.95, .05), standard(PAPER, .9, { emissive: '#ffffff', emissiveIntensity: .12 }), 0, 1.95, -.45);
      put(new BoxGeometry(3.5, .1, .1), standard(INK), 0, 2.97, -.45);
      put(new BoxGeometry(1.3, .12, .01), standard(CURTAIN), -.75, 2.55, -.41, false);
      [1.1, .6, .85, 1.35].forEach((h, i) => put(new BoxGeometry(.26, h * .75, .01), standard(i === 3 ? SEAT : '#8fb79d'), .15 + i * .36, 1.2 + h * .375, -.41, false));
    }
    if (event === 'performance') {
      put(new CylinderGeometry(.012, .012, 1.4), standard(INK, .3), 0, 1.38, -.5);
      const head = put(new CylinderGeometry(.04, .028, .17, 14), standard('#1c1c1c', .5), 0, 2.12, -.45); head.rotation.x = .9;
      put(new CylinderGeometry(.18, .18, .03, 24), standard(INK, .3), 0, .7, -.5);
      const pool = put(new PlaneGeometry(3.4, 1.6), new MeshBasicMaterial({ color: '#ffe3a8', transparent: true, opacity: .5, map: poolOfLight, depthWrite: false }), 0, .7, -.62, false); pool.rotation.x = -Math.PI / 2;
    }
    if (event === 'sport') {
      const tape = standard('#fffdf5', .7), z = (box.z0 + box.z1) / 2, w = 9, d = 3.7;
      const line = (lw: number, ld: number, x: number, dz: number) => { const m = put(new PlaneGeometry(lw, ld), tape, x, .007, z + dz, false); m.rotation.x = -Math.PI / 2; };
      for (const s of [-1, 1]) { line(w, .06, 0, s * d / 2); line(.06, d, s * w / 2, 0); line(.06, d, s * 1.6, 0); line(w / 2 - 1.6, .06, s * (w / 4 + .8), 0); }
      put(new BoxGeometry(.03, .6, d + .3), standard(PAPER, .9, { transparent: true, opacity: .6 }), 0, 1.2, z);
      for (const s of [-1, 1]) put(new CylinderGeometry(.03, .03, 1.52, 10), standard(INK, .4), 0, .76, z + s * (d / 2 + .15));
    }
  }

  /* State */
  const nowhere = (): Spot => ({ x: 0, y: 0, z: 0, a: 0, s: 0, tone: 0 });
  const from: Spot[] = Array.from({ length: MOST_DRAWN }, nowhere), to = from.map(nowhere), now = from.map(nowhere);
  const tables = Array.from({ length: MOST_TABLES }, () => ({ x: 0, z: 0, s: 0, fx: 0, fz: 0, fs: 0, tx: 0, tz: 0, ts: 0 }));
  let setup: Setup | null = null;
  let count = 0, moveStart = 0, moveEnd = 0, evening = 0, eveningTo = 0, party = 0, partyTo = 0;
  let region: Box = { x: 0, y: 0, width: 1, height: 1 };
  let size = { width: 1, height: 1 };
  let words: Box | null = null;
  const bounds = { x0: -4, x1: 4, z0: 1, z1: 6 };
  const pose = { at: new Vector3(), look: new Vector3(0, 1, 2), fov: 20 };
  const flight = { at: new Vector3(), look: new Vector3(), fov: 20, start: 0, long: 0 };
  let sitting: number | null = null, hover = -1;
  let turn = 0, turnTo = 0, tilt = 0, tiltTo = 0, asleep = true, wanted = true, dirtyShadow = true;
  const tones = [new Color(SEAT), new Color('#ffffff'), new Color('#ffb48f')];
  const helper = new Object3D(), tint = new Color();
  const PARTY = [SEAT, '#ffffff', '#f2b8c6', '#8a1734', '#ffd08a'].map(c => new Color(c));

  function arrange(next: Setup, clock: number) {
    const n = Math.max(1, Math.min(MOST_DRAWN, next.people));
    const shape = MathUtils.clamp((region.width / Math.max(1, region.height)) * .82, .75, 3.6);
    const { places, tables: set } = plan(n, next.event, next.kitchen ? shape * .86 : shape) as { places: any[]; tables: any[] };
    const xs = places.map(p => p.x), ys = places.map(p => p.y), y0 = Math.min(...ys);
    const front = next.event === 'wedding' ? 2.4 : 1.35;
    for (const p of places) p.y += front - y0;
    for (const t of set) t.y += front - y0;
    Object.assign(bounds, { x0: Math.min(...xs) - .4, x1: Math.max(...xs) + .4, z0: front - .4, z1: Math.max(...places.map(p => p.y)) + .45 });

    let spot: any = null;
    if (next.stepFree) {
      spot = set.length ? places.reduce((a, b) => (b.y + b.x * .01 > a.y + a.x * .01 ? b : a)) : places.reduce((a, b) => (b.y < a.y - .01 || (Math.abs(b.y - a.y) < .01 && b.x > a.x) ? b : a));
      bay.position.set(spot.x, .012, spot.y);
    }
    bay.visible = Boolean(spot);

    const round = set[0]?.r ? set : [];
    const gap = calm ? 0 : Math.min(9, 620 / n), last = calm ? 1 : 620;
    for (let i = 0; i < MOST_DRAWN; i++) {
      Object.assign(from[i], now[i]);
      const p = places[i];
      if (p) {
        const spare = next.coming != null && i >= next.coming;
        Object.assign(to[i], { x: p.x, y: 0, z: p.y, a: -p.a, s: p === spot ? 0 : 1, tone: spare ? 1 : 0 });
        if (from[i].s < .02) Object.assign(from[i], { x: p.x, y: 2.1, z: p.y, a: -p.a + .5, tone: to[i].tone });
        // Turn the short way round.
        from[i].a = to[i].a + MathUtils.euclideanModulo(from[i].a - to[i].a + Math.PI, Math.PI * 2) - Math.PI;
      } else Object.assign(to[i], { ...now[i], y: 1.1, s: 0 });
    }
    tables.forEach((t, i) => {
      [t.fx, t.fz, t.fs] = [t.x, t.z, t.s];
      const p = round[i];
      if (p) { [t.tx, t.tz, t.ts] = [p.x, p.y, 1]; if (t.fs < .02) [t.fx, t.fz] = [p.x, p.y]; } else t.ts = 0;
    });
    const board = set[0]?.w ? set[0] : null;
    boardTable(board);
    dress(next.event, bounds);
    kitchen.visible = next.kitchen;
    if (next.kitchen) {
      kitchen.position.set(bounds.x1 + 1.5, 0, Math.min(bounds.z1 - .5, (bounds.z0 + bounds.z1) / 2 + .4));
      kitchen.rotation.y = -.35;
      bounds.x1 += 2.5;
    }
    partyTo = next.event === 'party' ? 1 : 0;
    eveningTo = next.evening ? 1 : 0;
    count = n;
    moveStart = clock; moveEnd = clock + gap * n + last;
    moveGap = gap; moveLong = last;
    const half = setWalls();
    const wide = Math.max(half, bounds.z1) + 3;
    Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, near: 1, far: 50 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.target.position.set(0, 0, bounds.z1 / 2);
    sun.position.set(-7, 13, 6 + bounds.z1 / 2);
  }
  let moveGap = 0, moveLong = 1;
  function boardTable(t: any) {
    long.visible = trestle.visible = Boolean(t);
    if (!t) return;
    long.scale.x = t.w * 2; long.position.set(t.x, .73, t.y);
    trestle.scale.x = t.w * 2 - .5; trestle.position.set(t.x, .36, t.y);
  }

  /** Put the side walls far enough apart that the page's words always have the dark curtain behind them. */
  function setWalls() {
    let half = Math.max(9, Math.max(-bounds.x0, bounds.x1) + 3.5);
    if (words) {
      const { at, look, fov } = standBack(0, 0), eye = new PerspectiveCamera(fov, region.width / region.height, .1, 200);
      eye.position.copy(at); eye.lookAt(look); eye.updateMatrixWorld();
      const across = (x: number) => region.x + (new Vector3(x, .62, -1).project(eye).x + 1) / 2 * region.width;
      while (half < 60 && (across(half) < words.x + words.width + 16 || across(-half) > words.x - 16)) half += .5;
    }
    walls[0].position.set(-half, 0, 9); walls[1].position.set(half, 0, 9);
    return half;
  }

  /** Where to stand so everything fits the space the page has left us. */
  function standBack(sway: number, lift: number) {
    const look = new Vector3((bounds.x0 + bounds.x1) / 2, .35, (bounds.z0 + bounds.z1) / 2);
    const high = .46 + lift, way = new Vector3(Math.sin(sway) * Math.cos(high), Math.sin(high), Math.cos(sway) * Math.cos(high));
    const aspect = region.width / Math.max(1, region.height), fov = 24;
    const test = new PerspectiveCamera(fov, aspect, .1, 200);
    const corners: Vector3[] = [];
    const tall = setup?.event === 'party' ? 2.1 : setup?.event === 'wedding' ? 2.35 : 1;
    for (const x of [bounds.x0, bounds.x1]) for (const z of [bounds.z0, bounds.z1]) for (const y of [0, z === bounds.z0 || setup?.event === 'party' ? tall : 1]) corners.push(new Vector3(x, y, z));
    let [near, far] = [2, 120];
    const fits = (r: number) => {
      test.position.copy(look).addScaledVector(way, r); test.lookAt(look); test.updateMatrixWorld();
      return corners.every(c => { const p = c.clone().project(test); return p.z < 1 && Math.abs(p.x) < .97 && Math.abs(p.y) < .95; });
    };
    for (let i = 0; i < 18; i++) { const mid = (near + far) / 2; if (fits(mid)) far = mid; else near = mid; }
    return { at: look.clone().addScaledVector(way, Math.max(far, 7)), look, fov };
  }

  function seatView(i: number) {
    const s = to[i], facing = !setup?.event || ['wedding', 'performance'].includes(setup.event) || (setup.event === 'class' && count > 60) || (setup.event === 'meeting' && count > 40);
    // In rows you watch the stage. Round a table you face the people opposite.
    const yaw = (facing ? Math.atan2(s.x, s.z + .6) : s.a) - turn * 2.4;
    const at = new Vector3(s.x + Math.sin(yaw) * .15, EYE, s.z + Math.cos(yaw) * .15);
    return { at, look: at.clone().add(new Vector3(-Math.sin(yaw), -.1 - tilt * 1.6, -Math.cos(yaw))), fov: 62 };
  }

  function fly(clock: number, long: number) {
    flight.at.copy(pose.at); flight.look.copy(pose.look); flight.fov = pose.fov;
    flight.start = clock; flight.long = calm ? 0 : long;
  }

  function place(clock: number) {
    const goal = sitting == null ? standBack(turn, tilt) : seatView(sitting);
    const t = flight.long ? easeBoth(MathUtils.clamp((clock - flight.start) / flight.long, 0, 1)) : 1;
    pose.at.lerpVectors(flight.at, goal.at, t);
    if (t < 1 && t > 0) pose.at.y += Math.sin(t * Math.PI) * (sitting == null ? .4 : 1.2);
    pose.look.lerpVectors(flight.look, goal.look, t);
    pose.fov = MathUtils.lerp(flight.fov, goal.fov, t);
    camera.position.copy(pose.at);
    camera.fov = pose.fov;
    const whole = sitting != null;
    // The page's words cover part of the canvas. Centre the room in what's left.
    const box = { x: 0, y: 0, width: size.width, height: region.y + region.height };
    const mix = whole ? t : wasSitting ? 1 - t : 0;
    const r = {
      x: MathUtils.lerp(region.x, box.x, mix), y: MathUtils.lerp(region.y, box.y, mix),
      width: MathUtils.lerp(region.width, box.width, mix), height: MathUtils.lerp(region.height, box.height, mix)
    };
    camera.aspect = r.width / r.height;
    camera.setViewOffset(r.width, r.height, -r.x, -r.y, size.width, size.height);
    camera.updateProjectionMatrix();
    camera.lookAt(pose.look);
    roof.visible = pose.at.y < 6 && sitting != null && t > .55;
    onStage.visible = sitting != null && t > .25;
    if (t >= 1 && sitting == null) wasSitting = false;
    return t < 1;
  }
  let wasSitting = false;

  function pour(clock: number) {
    const moving = clock < moveEnd;
    for (let i = 0; i < MOST_DRAWN; i++) {
      const [a, b, c] = [from[i], to[i], now[i]];
      const t = MathUtils.clamp((clock - moveStart - (b.s ? i * moveGap : (i % 12) * 12 * (moveGap ? 1 : 0))) / (b.s ? moveLong : moveLong * .55), 0, 1), e = easeOut(t);
      const far = Math.hypot(b.x - a.x, b.z - a.z), hop = a.s > .02 && b.s > .02 && far > .05 ? Math.sin(Math.PI * easeBoth(t)) * Math.min(.55, .15 + far * .06) : 0;
      const g = hop || far > .05 ? easeBoth(t) : e;
      c.x = MathUtils.lerp(a.x, b.x, g); c.z = MathUtils.lerp(a.z, b.z, g);
      c.y = MathUtils.lerp(a.y, b.y, e) + hop; c.a = MathUtils.lerp(a.a, b.a, g);
      c.s = b.s > a.s ? (t > 0 ? Math.min(1, .6 + e * .4) : 0) : MathUtils.lerp(a.s, b.s, e);
      c.tone = t > .5 ? b.tone : a.tone;
      helper.position.set(c.x, c.y, c.z); helper.rotation.set(0, c.a, 0); helper.scale.setScalar(c.s || 1e-5); helper.updateMatrix();
      seats.setMatrixAt(i, helper.matrix); steel.setMatrixAt(i, helper.matrix);
      seats.setColorAt(i, tint.copy(tones[i === hover ? 2 : c.tone]));
      const ground = c.s * MathUtils.clamp(1 - c.y * .7, 0, 1);
      helper.position.y = .006; helper.scale.set(ground * .84 || 1e-5, 1, ground * .84 || 1e-5); helper.updateMatrix();
      under.setMatrixAt(i, helper.matrix);
    }
    tables.forEach((t, i) => {
      const k = easeBoth(MathUtils.clamp((clock - moveStart) / Math.max(1, (moveEnd - moveStart) * .7), 0, 1));
      t.x = MathUtils.lerp(t.fx, t.tx, k); t.z = MathUtils.lerp(t.fz, t.tz, k); t.s = MathUtils.lerp(t.fs, t.ts, k);
      helper.rotation.set(0, i, 0); helper.position.set(t.x, 0, t.z); helper.scale.setScalar(t.s || 1e-5); helper.updateMatrix();
      tops.setMatrixAt(i, helper.matrix);
      helper.position.y = .005; helper.scale.set(2.5 * t.s || 1e-5, 1, 2.5 * t.s || 1e-5); helper.updateMatrix();
      under.setMatrixAt(MOST_DRAWN + i, helper.matrix);
      for (let b = 0; b < 3; b++) {
        const j = i * 3 + b, lean = i * 1.7 + b * 2.1, high = (1.02 + b * .17) * party, r = .12 + b * .03, s = t.s * party;
        helper.position.set(t.x + Math.sin(lean) * r, .75 + high, t.z + Math.cos(lean) * r); helper.rotation.set(Math.cos(lean) * .15, 0, -Math.sin(lean) * .15);
        helper.scale.setScalar(s || 1e-5); helper.updateMatrix(); balloons.setMatrixAt(j, helper.matrix);
        balloons.setColorAt(j, PARTY[(i * 2 + b) % PARTY.length]);
        helper.position.set(t.x, .74, t.z); helper.rotation.set(Math.cos(lean) * r / Math.max(.1, high), 0, -Math.sin(lean) * r / Math.max(.1, high));
        helper.scale.set(s || 1e-5, high * t.s || 1e-5, s || 1e-5); helper.updateMatrix(); strings.setMatrixAt(j, helper.matrix);
      }
    });
    for (const mesh of [seats, steel, under, tops, balloons, strings]) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    if (!moving) { seats.computeBoundingSphere(); steel.computeBoundingSphere(); }
    return moving;
  }

  const night = { sky: new Color('#d9c3cf'), day: new Color('#ffffff'), pane: new Color('#1f2650'), light: new Color('#f7fbff') };
  function light() {
    const e = evening;
    sky.color.lerpColors(night.day, night.sky, e); sky.intensity = MathUtils.lerp(2.5, .95, e);
    sun.color.set('#fff0d2').lerp(tint.set('#7f8fdc'), e); sun.intensity = MathUtils.lerp(2.5, .55, e);
    lamps.forEach(lamp => { lamp.intensity = e * 24; });
    glow.color.lerpColors(night.light, night.pane, e);
    bulbGlow.color.set('#fff6dd').multiplyScalar(MathUtils.lerp(.9, 1, e));
  }

  function draw(clock: number) {
    asleep = true;
    if (!wanted || !setup) return;
    const near = (a: number, b: number) => Math.abs(a - b) < .0015;
    const ease = (a: number, b: number, k: number) => (calm || near(a, b) ? b : a + (b - a) * k);
    turn = ease(turn, turnTo, .16); tilt = ease(tilt, tiltTo, .16);
    evening = ease(evening, eveningTo, .07); party = ease(party, partyTo, .09);
    const moving = pour(clock);
    light();
    const flying = place(clock);
    dirtyShadow ||= moving || party !== partyTo;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = dirtyShadow; dirtyShadow = false;
    renderer.render(scene, camera);
    if (moving || flying || turn !== turnTo || tilt !== tiltTo || evening !== eveningTo || party !== partyTo) wake();
  }
  function wake() { if (asleep) { asleep = false; requestAnimationFrame(draw); } }

  /* Looking round and sitting down */
  const caster = new Raycaster(), point = new Vector2();
  function chairAt(event: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    point.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
    caster.setFromCamera(point, camera);
    const hit = caster.intersectObject(seats)[0];
    return hit?.instanceId != null && to[hit.instanceId].s > 0 ? hit.instanceId : -1;
  }
  let drag: { x: number; y: number; turn: number; tilt: number; moved: boolean } | null = null;
  canvas.addEventListener('pointerdown', event => { if (event.button) return; drag = { x: event.clientX, y: event.clientY, turn: turnTo, tilt: tiltTo, moved: false }; });
  canvas.addEventListener('pointermove', event => {
    if (drag) {
      const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      if (!drag.moved) { drag.moved = true; canvas.setPointerCapture(event.pointerId); onLook(true); }
      const most = sitting == null ? .42 : 9;
      turnTo = MathUtils.clamp(drag.turn - dx / size.width * (sitting == null ? 1.3 : 1.1), -most, most);
      tiltTo = MathUtils.clamp(drag.tilt + dy / size.height * .8, sitting == null ? -.2 : -.35, sitting == null ? .5 : .35);
      wake();
    } else if (sitting == null && event.pointerType === 'mouse') {
      const over = chairAt(event);
      if (over !== hover) { hover = over; canvas.style.cursor = over < 0 ? '' : 'pointer'; wake(); }
    }
  });
  const letGo = (event: PointerEvent) => {
    const was = drag; drag = null;
    if (!was) return;
    if (was.moved) { onLook(false); if (sitting == null) { turnTo = 0; tiltTo = 0; wake(); } return; }
    if (event.type === 'pointerup' && sitting == null) { const i = chairAt(event); if (i >= 0) sit(i); }
  };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);
  canvas.addEventListener('pointerleave', () => { if (hover >= 0) { hover = -1; wake(); } });

  /** With no chair chosen, take one near the back and the middle that faces the stage. */
  function goodSeat() {
    const score = (s: Spot) => Math.abs(MathUtils.euclideanModulo(s.a + Math.PI, Math.PI * 2) - Math.PI) * 6 + Math.abs(s.x) - s.z * .5 + (s.tone ? 50 : 0);
    let best = 0;
    to.forEach((s, i) => { if (s.s && (!to[best].s || score(s) < score(to[best]))) best = i; });
    return best;
  }
  function sit(i = goodSeat()) {
    hover = -1; canvas.style.cursor = '';
    turn = turnTo = tilt = tiltTo = 0;
    sitting = i; wasSitting = true;
    fly(performance.now(), 1300); onSeat(i); wake();
  }
  function stand() {
    if (sitting == null) return;
    sitting = null; turn = turnTo = tilt = tiltTo = 0;
    fly(performance.now(), 900); onSeat(null); wake();
  }

  return {
    set(next: Setup) {
      if (sitting != null) stand();
      const clock = performance.now(), first = !setup;
      setup = next;
      arrange(next, clock);
      if (first) { evening = eveningTo; party = partyTo; }
      fly(clock, first ? 0 : 700);
      wake();
    },
    resize(width: number, height: number, left: Box, text: Box | null = null) {
      words = text;
      size = { width, height };
      const turned = Math.abs(region.width / region.height - left.width / left.height) > .4;
      region = left;
      renderer.setPixelRatio(Math.min(devicePixelRatio, width > 900 ? 1.75 : 2));
      renderer.setSize(width, height, false);
      if (setup) { if (turned) arrange(setup, performance.now()); else setWalls(); dirtyShadow = true; }
      wake();
    },
    look(by: number) { turnTo = sitting == null ? MathUtils.clamp(turnTo + by, -.42, .42) : turnTo + by; wake(); },
    show(on: boolean) { wanted = on; if (on) wake(); },
    sit, stand,
    get people() { return count; }
  };
}
export type Hall = ReturnType<typeof createHall>;

// Shared by every window and bulb, so evening can change them all at once.
const glow = new MeshBasicMaterial({ color: '#f7fbff' });
const bulbGlow = new MeshBasicMaterial({ color: '#fff6dd' });
const frameWood = new MeshStandardMaterial({ color: '#fbfdf9', roughness: .6 });
const poolOfLight = paint([128, 128], c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
