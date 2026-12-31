import { Application } from 'pixi.js';

import { Approach } from './engine/dialogue/approach';
import { Conversation, conversationWith, talkableNpc } from './engine/dialogue/conversation';
import { attachControls } from './engine/input/controls';
import { InputKindTracker } from './engine/input/inputKind';
import { WalkKeys } from './engine/input/walkKeys';
import { itemFact, itemGained } from './engine/events/coreRules';
import { createRuleRegistry, loadLevelOrThrow } from './engine/loader/load';
import { Notebook } from './engine/notebook/notebook';
import { NotebookRecorder } from './engine/notebook/recorder';
import { figureLook } from './engine/persist/appearance';
import { defaultProfile, type DetectiveProfile } from './engine/persist/profile';
import { readSlot, writeSlot, type SaveGame } from './engine/persist/saves';
import { browserStore, defaultSettings, loadSettings, saveSettings, textSizes } from './engine/persist/settings';
import { createSound } from './engine/audio/sound';
import { recentLines, speakers } from './engine/npc/lines';
import { createBlockScene } from './engine/render/blockScene';
import { FixedClock } from './engine/sim/clock';
import { detectiveId } from './engine/sim/detective';
import { LoopController } from './engine/sim/loop';
import { formatClock, minutesToTicks, secondsToTicks, tickToClock } from './engine/sim/time';
import { Waiting, waitTimes } from './engine/sim/wait';
import { createAtmosphere } from './engine/ui/atmosphere';
import { createCaptions } from './engine/ui/captions';
import { openCharacterScreen } from './engine/ui/characterScreen';
import { openDialogue } from './engine/ui/dialogueScreen';
import { loadUiFonts } from './engine/ui/fonts';
import { detectiveArgs } from './engine/ui/i18n/detectiveArgs';
import { engineMessages } from './engine/ui/i18n/engineMessages';
import { detectLanguage, languages } from './engine/ui/i18n/languages';
import { Localizer } from './engine/ui/i18n/localizer';
import { createCornerButton, notebookIcon, pauseIcon } from './engine/ui/kit/cornerButton';
import { createSafeAreaReader } from './engine/ui/kit/safeArea';
import { createScreens } from './engine/ui/kit/screens';
import { setTextScale } from './engine/ui/kit/textSize';
import { openResetScreen, openWaitMenu } from './engine/ui/loopScreens';
import { createNotebookScreen } from './engine/ui/notebookScreen';
import { createNotices } from './engine/ui/notices';
import { openPauseMenu } from './engine/ui/pauseMenu';
import { createPlaceholderHud } from './engine/ui/placeholderHud';
import type { SaveSlots } from './engine/ui/saveScreens';
import { openSettingsScreen } from './engine/ui/settingsScreen';
import { createTalkPrompt } from './engine/ui/talkPrompt';
import { createTextEntry } from './engine/ui/textEntry';
import { openTitleScreen } from './engine/ui/titleScreen';
import { createWatch } from './engine/ui/watch';
import { level1 } from './stories/sixpenny-block/level1';
import { manifest } from './stories/sixpenny-block/manifest';
import { messages } from './stories/sixpenny-block/messages';
import { scenery, tints } from './stories/sixpenny-block/scenery';
import { installTestHook } from './testHook';

import './style.css';

const host = document.querySelector<HTMLDivElement>('#app');

if (!host) {
  throw new Error('Missing #app element');
}

const store = browserStore();
const settings = loadSettings(store);
const applySettings = (): void => setTextScale(textSizes[settings.textSize ?? defaultSettings.textSize]);
applySettings();
const localizer = new Localizer(engineMessages, {
  language: settings.language ?? detectLanguage(navigator.languages),
});
for (const language of languages) {
  for (const source of messages[language]) localizer.addResource(language, source);
}
let detective = defaultProfile();
/** Messages can use the detective's name and pronouns. */
const updateDetectiveMessages = (): void =>
  localizer.setVariables((language) => detectiveArgs(localizer, detective, language));
updateDetectiveMessages();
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
const recorder = new NotebookRecorder(notebook, loop.level, (text) =>
  notices.push(() => localizer.format('notice-noted', { text: localizer.format(text) })),
);
/** Whether a saved game belongs to the story and level being played. */
const canLoad = (game: SaveGame): boolean => game.story === manifest.id && game.level === loop.level.id;
/** Takes on a detective's name, pronouns and look. */
const setDetective = (profile: DetectiveProfile): void => {
  detective = profile;
  updateDetectiveMessages();
  scene.dressDetective(figureLook(profile.appearance));
};
/** Restores what the detective knew and starts that loop afresh. */
const applySave = (game: SaveGame): void => {
  setDetective(game.detective);
  notebook.load(game.notebook);
  loop.reset(game.loop);
  notices.clear();
};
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
    openResetScreen(screens, localizer, outcome.won, formatClock(loop.level.time.startMinute), windTheWatch);
  }
};
const windTheWatch = (): void => {
  loop.reset();
  notices.clear();
  writeSlot(store, 'auto', currentGame());
};
const clock = new FixedClock({ step: stepGame });
const waiting = new Waiting(loop, stepGame);
const scene = await createBlockScene(app, loop.level.map!, loop.level.npcs, scenery, tints);
const atmosphere = createAtmosphere(app);
const sound = createSound();
setDetective(detective);
const captions = createCaptions(app);
const keys = new WalkKeys();
const insets = createSafeAreaReader();
const approach = new Approach();
attachControls(app, scene.view, keys, () => screens.isOpen, (screen) => {
  waiting.stop();
  const npc = scene.npcAt(screen);
  if (npc) {
    approach.start(npc);
    return;
  }
  approach.cancel();
  const target = scene.walkTargetAt(screen, loop.world.detective?.position.level);
  if (target) loop.world.input({ type: 'walk-to', target });
});
const hud = createPlaceholderHud(app, localizer, input, insets);
const talkPrompt = createTalkPrompt(app, insets, () => talkToNearest());
const notices = createNotices(app, insets);
/** The events already looked at for notices, in the world they happened in. */
let noticed = { world: loop.world, events: 0 };
/** Puts up notices for what happened that the notebook doesn't record. */
const readNotices = (): void => {
  if (noticed.world !== loop.world) noticed = { world: loop.world, events: 0 };
  const { log } = loop.world.events;
  for (; noticed.events < log.length; noticed.events++) {
    const { type, payload, tick } = log[noticed.events]!;
    if (type === itemGained) {
      const item = loop.level.items.find(({ id }) => id === payload.item);
      if (item) notices.push(() => localizer.format('notice-item', { item: localizer.format(item.name) }));
    } else if (type === 'sound') {
      // Audio and captions are chosen separately; what happened long ago (a loaded game) is silent.
      if (tick > loop.world.elapsed - captionTicks) sound.play(String(payload.sound));
      if (settings.soundCaptions ?? defaultSettings.soundCaptions) {
        notices.push(() => localizer.format(`sound-${String(payload.sound)}`));
      }
    }
  }
};
const screens = createScreens(app, insets);
/** Opens a conversation with someone close by. Time only passes for what options cost. */
const talkTo = (npc: string): void => {
  if (screens.isOpen || loop.outcome) return;
  const definition = conversationWith(loop.level, loop.world, npc);
  if (!definition) return;
  waiting.stop();
  approach.cancel();
  keys.clear();
  const number = loop.loopNumber;
  const conversation = new Conversation(definition, {
    level: loop.level,
    world: loop.world,
    notebook,
    recorder,
    loop: number,
    pass: (ticks) => {
      for (let tick = 0; tick < ticks && !loop.outcome && loop.loopNumber === number; tick++) stepGame();
      return !loop.outcome && loop.loopNumber === number;
    },
  });
  openDialogue(screens, localizer, conversation);
};
const talkToNearest = (): void => {
  const npc = talkableNpc(loop.level, loop.world);
  if (npc) talkTo(npc);
};
const openNotebook = createNotebookScreen(screens, localizer, notebook, loop.level.time, () =>
  loop.level.items.filter(({ id }) => loop.world.facts.get(itemFact(id)) === true).map(({ name }) => name),
);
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
const textEntry = createTextEntry(app.canvas);
const openDetectiveScreen = (mode: 'create' | 'edit', profile: DetectiveProfile, onDone: (profile: DetectiveProfile) => void) =>
  openCharacterScreen(screens, localizer, {
    profile,
    mode,
    textEntry,
    preview: scene.createFigurePreview(figureLook(profile.appearance)),
    input: () => input.kind,
    onDone,
  });
const startNewGame = (profile: DetectiveProfile): void => {
  setDetective(profile);
  notebook.load(new Notebook(loop.level.time.ticksPerMinute).toJSON());
  loop.reset(1);
  notices.clear();
  writeSlot(store, 'auto', currentGame());
};
const openSettings = (): void =>
  openSettingsScreen(screens, localizer, settings, () => {
    applySettings();
    saveSettings(store, settings);
  });
const openPause = (): void =>
  openPauseMenu(screens, localizer, {
    openNotebook,
    openSettings,
    openDetective: () =>
      openDetectiveScreen('edit', detective, (profile) => {
        setDetective(profile);
        writeSlot(store, 'auto', currentGame());
      }),
    slots: saveSlots,
    onWind: windTheWatch,
  });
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
  hud.visible = !open;
  scene.hold(open);
  if (open) {
    keys.clear();
    waiting.stop();
    approach.cancel();
    talkPrompt.show(null);
  }
});
localizer.onChange(() => screens.refresh());
// Time stands still until the player chooses how to begin.
openTitleScreen(screens, localizer, {
  openSettings,
  slots: saveSlots,
  onContinue: applySave,
  onNewGame: (started) =>
    openDetectiveScreen('create', defaultProfile(), (profile) => {
      started();
      startNewGame(profile);
    }),
});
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
  } else if (event.code === 'KeyE') {
    talkToNearest();
  }
});
// Development builds only; the production bundle leaves it out.
const debugModule = import.meta.env.DEV ? await import('./engine/debug/overlay') : null;
let debug: ReturnType<NonNullable<typeof debugModule>['createDebugOverlay']> | undefined;
app.ticker.add((ticker) => {
  const intent = keys.intent(scene.heading(), loop.world);
  if (intent) {
    waiting.stop();
    approach.cancel();
    loop.world.input(intent);
  }
  // Time stands still behind a menu or conversation.
  if (!screens.isOpen) {
    if (waiting.active) waiting.advance(ticker.deltaMS);
    else clock.advance(ticker.deltaMS * (debug?.speed ?? 1));
  }
  if (!screens.isOpen && approach.active) {
    const npc = approach.update(loop.level, loop.world);
    if (npc) talkTo(npc);
  }
  readNotices();
  notices.update(ticker.deltaMS, screens.isOpen);
  watch.show(loop.level.time, loop.world.elapsed, waiting.active);
  scene.update(loop.world, clock.alpha, ticker, speakers(loop.world.events.log, loop.world.elapsed, captionTicks));
  const place = loop.world.detective?.place;
  const outdoors = !place || !loop.level.map!.areas.get(place)?.building;
  atmosphere.update(screens.isOpen ? 0 : ticker.deltaMS, outdoors);
  sound.update(settings.volume ?? defaultSettings.volume, outdoors);
  debug?.update();
  const nearby = screens.isOpen || waiting.active ? null : talkableNpc(loop.level, loop.world);
  talkPrompt.show(nearby && localizer.format('talk-to', { person: localizer.format(`person-${nearby}`) }));
  const { events, elapsed } = loop.world;
  captions.show(
    // While a screen is up, what was said is on it.
    (screens.isOpen ? [] : recentLines(events.log, detectiveId, elapsed, captionTicks)).flatMap(({ from, line }) => {
      const head = scene.headOf(from);
      return head ? [{ key: from, text: localizer.format(line), ...head }] : [];
    }),
  );
});
// Added last, so it sits above everything else.
debug = debugModule?.createDebugOverlay({ app, loop, clock, toScreen: scene.toScreen });
if (import.meta.env.MODE === 'e2e') {
  installTestHook({ loop, notebook, step: stepGame, heading: scene.heading, headOf: scene.headOf, stage: app.stage });
}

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
