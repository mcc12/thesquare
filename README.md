# The Square

A 1930s mystery game built with [PixiJS](https://pixijs.com/) and
[`@pixi/3d`](https://www.npmjs.com/package/@pixi/3d). The first level, "Last Call",
can now be solved one way, on a grey-box Sixpenny Block. See
[docs](docs/IMPLEMENTATION_PLAN.md) for the plan (the story notes there contain
spoilers).

## Run locally

```bash
npm install
npm run dev
```

The game opens on the title screen, where you can continue your last night, start a
new game or load a save, in any language. A new game starts with creating your
detective: a name, pronouns (or your own) and a look, shown on a figure you can drag
round. You can change them later from the pause menu.

Click the ground to walk there, or use WASD or the arrow keys. Drag to look around
and use the mouse wheel to zoom. Click someone to walk over and talk to them, or
press <kbd>E</kbd> to talk to whoever is nearest; time stands still while you talk,
except for choices marked with how long they take. What you learn can give you
something new to say in a later loop. Each loop is one night: tap the pocket watch, or
press <kbd>T</kbd>, to wait until a chosen time, and wind the watch when the night
ends to live it again. Your progress saves automatically at that point. New clues and
things you pick up are announced at the bottom of the screen. The
notebook button, or <kbd>N</kbd>, shows what you're carrying and what you've seen and
heard. Press
<kbd>Esc</kbd>, or the pause button at the top right, for the pause menu, where time
stands still, you can switch between English, German and Welsh (the choice is
saved), save or load a game, or wind the watch early. In menus, the arrows or
<kbd>Tab</kbd> move between buttons, <kbd>Enter</kbd> presses one and
<kbd>Page Up</kbd> and <kbd>Page Down</kbd> scroll. On a phone, tap to walk or to
talk to someone, drag with one finger to look around and pinch to zoom. To try it on a phone on the same
network, run `npm run dev -- --host` and open the Network address it prints.

The development server also has a debug view, opened with the <kbd>`</kbd> key or
the **debug** button: the clock with pause and speed controls, what each NPC is
doing and why, and the paths they are walking. Production builds leave it out.

## Commands

- `npm run dev` starts the development server.
- `npm run build` type-checks and creates a production build.
- `npm test` runs the tests once, without a browser.
- `npm run test:watch` reruns the tests as files change.
- `npm run test:e2e` builds the game into `dist-e2e/` and checks it in headless
  Chromium on a desktop and an emulated phone (portrait and landscape): no console
  errors, nothing drawn outside the canvas, the title screen and character creation,
  the pause menu and language switching,
  walking, turning and zooming the camera, waiting, the loop reset and autosave, the
  notebook, new-clue notices, saving and loading, and dialogue that opens up across loops.
  Screenshots are saved in `test-results/` for review. Add
  `--project=phone` to run one device. The first time, run
  `npx playwright install chromium`.
- `npm run preview` serves the production build locally.
