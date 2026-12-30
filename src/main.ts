import { Application } from 'pixi.js';

import { createPlaceholderScene } from './engine/render/placeholderScene';

import './style.css';

const host = document.querySelector<HTMLDivElement>('#app');

if (!host) {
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
host.prepend(app.canvas);

createPlaceholderScene(app);
