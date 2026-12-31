import { Application } from 'pixi.js';

import { attachControls } from './engine/input/controls';
import { InputKindTracker } from './engine/input/inputKind';
import { WalkKeys } from './engine/input/walkKeys';
import { createRuleRegistry, loadLevelOrThrow } from './engine/loader/load';
import { Notebook } from './engine/notebook/notebook';
import { NotebookRecorder } from './engine/notebook/recorder';
import { defaultProfile } from './engine/persist/profile';
import { readSlot, writeSlot, type SaveGame } from './engine/persist/saves';
import { browserStore, loadSettings, saveSettings } from './engine/persist/settings';
import { recentLines } from './engine/npc/lines';
import { createBlockScene } from './engine/render/blockScene';
import { FixedClock } from './engine/sim/clock';
import { detectiveId } from './engine/sim/detective';
import { LoopController } from './engine/sim/loop';
import { formatClock, minutesToTicks, secondsToTicks, tickToClock } from './engine/sim/time';
import { Waiting, waitTimes } from './engine/sim/wait';
import { createCaptions } from './engine/ui/captions';
import { loadUiFonts } from './engine/ui/fonts';
import { engineMessages } from './engine/ui/i18n/engineMessages';
import { detectLanguage, languages } from './engine/ui/i18n/languages';
import { Localizer } from './engine/ui/i18n/localizer';
import { createCornerButton, notebookIcon, pauseIcon } from './engine/ui/kit/cornerButton';
import { createSafeAreaReader } from './engine/ui/kit/safeArea';
import { createScreens } from './engine/ui/kit/screens';
import { openResetScreen, openWaitMenu } from './engine/ui/loopScreens';
import { createNotebookScreen } from './engine/ui/notebookScreen';
import { openPauseMenu } from './engine/ui/pauseMenu';
import { createPlaceholderHud } from './engine/ui/placeholderHud';
import type { SaveSlots } from './engine/ui/saveScreens';
import { createWatch } from './engine/ui/watch';
import { level1 } from './stories/sixpenny-block/level1';
import { manifest } from './stories/sixpenny-block/manifest';
import { messages } from './stories/sixpenny-block/messages';
import { installTestHook } from './testHook';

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
for (const language of languages) {
  for (const source of messages[language]) localizer.addResource(language, source);
}
/** How long a line someone says stays over their head. */
const captionTicks = secondsToTicks(5);

const input = new InputKindTracker();
const app = new Application();

await Promise.all([
  loadUiFonts(),
  app.init({
    antialias: true,
    autoDensity: true,
    background: '#090b14',
    preference: 'webgl',
    resizeTo: window,
    // Very dense phone screens would draw far more pixels than anyone can see.
    resolution: Math.min(window.devicePixelRatio, 2),
  }),
]);

host.prepend(app.canvas);

// The story menu comes later (milestone 6); for now the game opens on the first Sixpenny level.
const rules = createRuleRegistry(manifest);
const loop = new LoopController(loadLevelOrThrow(level1, { rules }), rules);
// Observations within a game minute of each other, in any loop, are the same note.
const notebook = new Notebook(loop.level.time.ticksPerMinute);
const recorder = new NotebookRecorder(notebook, loop.level);
let detective = defaultProfile();
/** Whether a saved game belongs to the story and level being played. */
const canLoad = (game: SaveGame): boolean => game.story === manifest.id && game.level === loop.level.id;
/** Restores what the detective knew and starts that loop afresh. */
const applySave = (game: SaveGame): void => {
  detective = game.detective;
  notebook.load(game.notebook);
  loop.reset(game.loop);
};
// Carries on from the last reset. The title screen (milestone 4 step 7) will offer this and saved games.
const resume = readSlot(store, 'auto');
if (resume && resume !== 'unreadable' && canLoad(resume)) applySave(resume);
const currentGame = (number = loop.loopNumber): SaveGame => ({
  story: manifest.id,
  level: loop.level.id,
  loop: number,
  flags: loop.level.flags,
  detective,
  notebook: notebook.toJSON(),
});
/** Runs one tick and records it. When the loop ends, saves and waits for the watch to be wound. */
const stepGame = (): void => {
  if (loop.outcome) return;
  const outcome = loop.step();
  recorder.record(loop.world, loop.loopNumber);
  if (outcome) {
    writeSlot(store, 'auto', currentGame(loop.loopNumber + 1));
    openResetScreen(screens, localizer, formatClock(loop.level.time.startMinute), windTheWatch);
  }
};
const windTheWatch = (): void => {
  loop.reset();
  writeSlot(store, 'auto', currentGame());
};
const clock = new FixedClock({ step: stepGame });
const waiting = new Waiting(loop, stepGame);
const scene = await createBlockScene(app, loop.level.map!, loop.level.npcs);
const captions = createCaptions(app);
const keys = new WalkKeys();
const insets = createSafeAreaReader();
attachControls(app, scene.view, keys, () => screens.isOpen, (screen) => {
  waiting.stop();
  const target = scene.walkTargetAt(screen);
  if (target) loop.world.input({ type: 'walk-to', target });
});
createPlaceholderHud(app, localizer, input, insets);
const screens = createScreens(app, insets);
const openNotebook = createNotebookScreen(screens, localizer, notebook, loop.level.time);
const saveSlots: SaveSlots = {
  read: (slot) => readSlot(store, slot),
  canLoad,
  save: (slot) => writeSlot(store, slot, currentGame()),
  load: (game) => {
    applySave(game);
    // So that reopening carries on from the loaded game.
    writeSlot(store, 'auto', currentGame());
  },
};
const openPause = (): void => openPauseMenu(screens, localizer, { openNotebook, slots: saveSlots, onWind: windTheWatch });
/** Offers times to wait until, or stops waiting. */
const toggleWait = (): void => {
  if (waiting.active) {
    waiting.stop();
    return;
  }
  const { time, loop: limits } = loop.level;
  const times = waitTimes(time, loop.world.elapsed, minutesToTicks(time, limits.hardLimitMinutes));
  openWaitMenu(
    screens,
    localizer,
    times.map((tick) => ({ clock: tickToClock(time, tick), onTap: () => waiting.start(tick) })),
  );
};
const pauseButton = createCornerButton(app, insets, 'pause', pauseIcon, openPause);
const notebookButton = createCornerButton(app, insets, 'notebook', notebookIcon, openNotebook, 1);
const watch = createWatch(app, insets, toggleWait);
screens.onChange((open) => {
  pauseButton.visible = !open;
  notebookButton.visible = !open;
  watch.view.visible = !open;
  if (open) {
    keys.clear();
    waiting.stop();
  }
});
localizer.onChange(() => screens.refresh());
// Added after the screen stack, so its Escape has already been handled there.
window.addEventListener('keydown', (event) => {
  if (event.repeat || event.defaultPrevented || screens.isOpen || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Escape') {
    if (waiting.active) waiting.stop();
    else openPause();
  } else if (event.code === 'KeyT') {
    toggleWait();
  } else if (event.code === 'KeyN') {
    openNotebook();
  }
});
// Development builds only; the production bundle leaves it out.
const debugModule = import.meta.env.DEV ? await import('./engine/debug/overlay') : null;
let debug: ReturnType<NonNullable<typeof debugModule>['createDebugOverlay']> | undefined;
app.ticker.add((ticker) => {
  const intent = keys.intent(scene.heading(), loop.world);
  if (intent) {
    waiting.stop();
    loop.world.input(intent);
  }
  // Time stands still behind a menu or conversation.
  if (!screens.isOpen) {
    if (waiting.active) waiting.advance(ticker.deltaMS);
    else clock.advance(ticker.deltaMS * (debug?.speed ?? 1));
  }
  watch.show(loop.level.time, loop.world.elapsed, waiting.active);
  scene.update(loop.world, clock.alpha, ticker);
  debug?.update();
  const { events, elapsed } = loop.world;
  captions.show(
    recentLines(events.log, detectiveId, elapsed, captionTicks).flatMap(({ from, line }) => {
      const head = scene.headOf(from);
      return head ? [{ key: from, text: localizer.format(line), ...head }] : [];
    }),
  );
});
// Added last, so it sits above everything else.
debug = debugModule?.createDebugOverlay({ app, loop, clock, toScreen: scene.toScreen });
if (import.meta.env.MODE === 'e2e') installTestHook({ loop, notebook, step: stepGame, heading: scene.heading, stage: app.stage });

function applyLanguage(): void {
  document.documentElement.lang = localizer.language;
  document.title = localizer.format('app-title');
  app.canvas.setAttribute('aria-label', localizer.format('canvas-label', { input: input.kind }));
}

applyLanguage();
localizer.onChange((language) => {
  settings.language = language;
  saveSettings(store, settings);
  applyLanguage();
});
input.onChange(applyLanguage);
