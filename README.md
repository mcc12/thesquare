# The Square

A minimal 3D starter using [PixiJS](https://pixijs.com/) and the native
[`@pixi/3d`](https://www.npmjs.com/package/@pixi/3d) package.

## Run locally

```bash
npm install
npm run dev
```

Drag to orbit around the cube and use the mouse wheel to zoom. Press <kbd>L</kbd>,
or click the title, to switch between English, German and Welsh; the choice is
saved. On a phone, drag with one finger to orbit, pinch to zoom, and tap the title
to switch language. To try it on a phone on the same network, run
`npm run dev -- --host` and open the Network address it prints.

## Commands

- `npm run dev` starts the development server.
- `npm run build` type-checks and creates a production build.
- `npm test` runs the tests once, without a browser.
- `npm run test:watch` reruns the tests as files change.
- `npm run test:e2e` builds the game and checks it in headless Chromium on a desktop
  and an emulated phone (portrait and landscape): no console errors, nothing drawn
  outside the canvas, and language switching by key, click or tap. Screenshots are
  saved in `test-results/` for review. Add `--project=phone` to run one device. The first time, run
  `npx playwright install chromium`.
- `npm run preview` serves the production build locally.
