import { Application } from 'pixi.js';

import { browserStore, loadSettings, saveSettings } from './engine/persist/settings';
import { createPlaceholderScene } from './engine/render/placeholderScene';
import { engineMessages } from './engine/ui/i18n/engineMessages';
import { detectLanguage, nextLanguage } from './engine/ui/i18n/languages';
import { Localizer } from './engine/ui/i18n/localizer';

import './style.css';

const host = document.querySelector<HTMLDivElement>('#app');

if (!host) {
  throw new Error('Missing #app element');
}

const store = browserStore();
const settings = loadSettings(store);
const localizer = new Localizer(engineMessages, {
  language: settings.language ?? detectLanguage(navigator.languages),
});

const app = new Application();

await app.init({
  antialias: true,
  background: '#090b14',
  preference: 'webgl',
  resizeTo: window,
});

host.prepend(app.canvas);

createPlaceholderScene(app);

function applyLanguage(): void {
  document.documentElement.lang = localizer.language;
  document.title = localizer.format('app-title');
  app.canvas.setAttribute('aria-label', localizer.format('canvas-label'));
}

applyLanguage();
localizer.onChange((language) => {
  settings.language = language;
  saveSettings(store, settings);
  applyLanguage();
});

// Temporary until the settings menu exists (milestone 6).
window.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 'l' && !event.repeat) {
    localizer.setLanguage(nextLanguage(localizer.language));
  }
});
