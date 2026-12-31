/**
 * Milestone 2 spike: can @pixi/3d do what the game needs? Dev-only and left out of the build.
 * Open `/spikes/pixi3d/` with `npm run dev`, or run `npx playwright test -c spikes/playwright.config.ts`.
 * Results are collected on `window.spike` for the Playwright check.
 */
import { DirectionalLight, Material3D, Mesh3D, Model3D, Plane, PlaneGeometry, Vector3, View3D } from '@pixi/3d';
import type { AnimationState, Pointer3DEvent, Scene3DSource } from '@pixi/3d';
import { Application, Assets, Point } from 'pixi.js';

export interface SpikeResults {
  ready: boolean;
  clips: string[];
  partsSwap: boolean;
  materialsPerModel: boolean;
  boneMoves: boolean;
  crossFade: boolean;
  pickFigure: string | null;
  pickGround: number | null;
  walkerScreen: { x: number; y: number } | null;
  groundScreen: { x: number; y: number } | null;
  tapped: string[];
  framesPerSecond: number;
  renderer: string;
  gpu: string;
}

declare global {
  interface Window {
    spike: SpikeResults;
  }
}

const spike: SpikeResults = {
  ready: false,
  clips: [],
  partsSwap: false,
  materialsPerModel: false,
  boneMoves: false,
  crossFade: false,
  pickFigure: null,
  pickGround: null,
  walkerScreen: null,
  groundScreen: null,
  tapped: [],
  framesPerSecond: 0,
  renderer: '',
  gpu: '',
};
window.spike = spike;

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const app = new Application();
await app.init({
  antialias: true,
  autoDensity: true,
  background: '#090b14',
  preference: 'webgl',
  resizeTo: window,
  resolution: Math.min(window.devicePixelRatio, 2),
});
document.body.append(app.canvas);
spike.renderer = app.renderer.name;
const gl = app.canvas.getContext('webgl2');
const debugInfo = gl?.getExtension('WEBGL_debug_renderer_info');
spike.gpu = gl && debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : 'unknown';

const view = new View3D({
  autoResize: true,
  shadowQuality: 'high',
  environment: { skyColor: 0x4a5878, groundColor: 0x141418, intensity: 0.7 },
});
app.stage.addChild(view);

const moon = new DirectionalLight({ color: 0xdfe6ff, intensity: 3.2, castShadow: true });
moon.position.set(3, 8, 5);
moon.lookAt({ x: 0, y: 0, z: 0 });
view.root.addChild(moon);

const ground = new Mesh3D({
  geometry: new PlaneGeometry({ width: 24, height: 24 }),
  material: new Material3D({ baseColor: 0x6a6d74, roughness: 1 }),
  rotation: { x: -Math.PI / 2, y: 0, z: 0 },
  castShadow: false,
  eventMode: 'static',
  label: 'ground',
});
view.root.addChild(ground);

view.camera.position.set(0, 2.6, 5.5);
view.camera.lookAt({ x: 0, y: 0.9, z: 0 });

const source = await Assets.load<Scene3DSource>('/models/figure.glb');
spike.clips = Object.keys(source.animations);

const hats = ['hatFedora', 'hatCap'] as const;

function figure(label: string, x: number, hat: (typeof hats)[number] | null): Model3D {
  const model = new Model3D({ source, autoPlay: 'idle', label, parent: view.root });
  model.position.set(x, 0, 0);
  model.eventMode = 'static';
  model.cursor = 'pointer';
  for (const part of hats) {
    const node = model.getChildByLabel(part, true);
    if (node) node.visible = part === hat;
  }
  model.on('pointertap', (event: Pointer3DEvent) => spike.tapped.push(event.currentTarget3D?.label ?? '?'));
  return model;
}

const left = figure('fedora', -1.2, 'hatFedora');
const walker = figure('walker', 0, 'hatCap');
const right = figure('bare', 1.2, null);
walker.rotation.y = Math.PI / 4;

// Parts: each model shows only its own hats, though all three share one source.
const shown = (model: Model3D, part: string): boolean => model.getChildByLabel(part, true)?.visible === true;
spike.partsSwap =
  shown(left, 'hatFedora') && !shown(left, 'hatCap') && shown(walker, 'hatCap') && !shown(walker, 'hatFedora') && !shown(right, 'hatFedora');

// Materials: one model gets a red accent coat without changing the others.
const sourceCoat = source.materials.find((material) => material.label === 'coat');
const accent = new Material3D({ baseColor: 0x8a1c1c, roughness: 0.9 });
right.materials = { coat: accent };
spike.materialsPerModel = right.materials.includes(accent) && !left.materials.includes(accent) && sourceCoat !== undefined && left.materials.includes(sourceCoat);

await nextFrame();
await nextFrame();

// Cross-fade the walker from idle to walk over 0.3 seconds, then check its leg moves.
const player = walker.player;
if (player) {
  const idle = player.getState('idle');
  const walk = player.getState('walk');
  walk.weight = 0;
  walk.gotoAndPlay(0);
  await new Promise<void>((resolve) => {
    let fade = 0;
    const step = (): void => {
      fade = Math.min(1, fade + app.ticker.deltaMS / 300);
      walk.weight = fade;
      idle.weight = 1 - fade;
      if (fade === 1) {
        idle.stop();
        app.ticker.remove(step);
        resolve();
      }
    };
    app.ticker.add(step);
  });
  spike.crossFade = walk.playing && !idle.playing;

  const skeleton = walker.skeletons[0];
  const leg = skeleton.indexOf('upperLegL') * 4;
  const before = Array.from(skeleton.localRotation.slice(leg, leg + 4));
  await wait(250);
  const after = Array.from(skeleton.localRotation.slice(leg, leg + 4));
  spike.boneMoves = leg >= 0 && before.some((value, index) => Math.abs(value - after[index]) > 1e-3);
}

// Picking: a ray at the walker's chest hits the walker, and the ground under a point maps back to it.
await nextFrame();
const chest = view.worldToScreen(new Vector3(0, 1.3, 0), new Point());
if (chest) {
  spike.walkerScreen = { x: chest.x, y: chest.y };
  spike.pickFigure = view.raycast(chest)?.target?.label ?? null;
}
const spot = new Vector3(0.6, 0, 2);
const spotScreen = view.worldToScreen(spot, new Point());
if (spotScreen) {
  spike.groundScreen = { x: spotScreen.x, y: spotScreen.y };
  const hit = view.screenToWorld(spotScreen, new Plane(new Vector3(0, 1, 0), 0));
  spike.pickGround = hit ? Math.hypot(hit.x - spot.x, hit.y - spot.y, hit.z - spot.z) : null;
}
ground.on('pointertap', () => spike.tapped.push('ground'));

// A rough load test: 20 walking figures behind the first three.
const crowd: Model3D[] = [];
for (let i = 0; i < 20; i++) {
  const model = new Model3D({ source, autoPlay: 'walk', parent: view.root });
  model.position.set(-4.5 + (i % 10), 0, -2 - Math.floor(i / 10) * 1.5);
  const state: AnimationState | undefined = model.player?.getState('walk');
  if (state) state.gotoAndPlay((state.animation.duration * i) / 20);
  crowd.push(model);
}
let frames = 0;
const counter = (): void => void frames++;
app.ticker.add(counter);
await wait(2000);
app.ticker.remove(counter);
spike.framesPerSecond = Math.round(frames / 2);

spike.ready = true;
