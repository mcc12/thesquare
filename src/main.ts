import {
  CubeGeometry,
  DirectionalLight,
  Material3D,
  Mesh3D,
  View3D,
} from '@pixi/3d';
import { OrbitCamera } from '@pixi/3d/extras';
import { Application } from 'pixi.js';

import './style.css';

const appElement = document.querySelector<HTMLDivElement>('#app');

if (!appElement) {
  throw new Error('Missing #app element');
}

const app = new Application();

await app.init({
  antialias: true,
  background: '#090b14',
  preference: 'webgl',
  resizeTo: window,
});

app.canvas.setAttribute('aria-label', 'Interactive rotating 3D cube');
appElement.prepend(app.canvas);

const view = new View3D({
  autoResize: true,
  environment: {
    skyColor: 0x92a8ff,
    groundColor: 0x180f2e,
  },
});

app.stage.addChild(view);

const cube = new Mesh3D({
  geometry: new CubeGeometry(),
  material: new Material3D({
    baseColor: 0x7c5cff,
    metallic: 0.2,
    roughness: 0.3,
  }),
});

const keyLight = new DirectionalLight({
  color: 0xffffff,
  intensity: 4,
});

keyLight.position.set(-3, 5, 4);
keyLight.lookAt(cube.position);

view.root.addChild(cube, keyLight);
view.camera.position.set(0, 1.4, 4);
view.camera.lookAt(cube.position);

new OrbitCamera({
  view,
});

app.ticker.add((ticker) => {
  cube.rotation.y += 0.007 * ticker.deltaTime;
  cube.rotation.x += 0.002 * ticker.deltaTime;
});
