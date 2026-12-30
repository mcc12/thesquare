# The Square

A minimal 3D starter using [PixiJS](https://pixijs.com/) and the native
[`@pixi/3d`](https://www.npmjs.com/package/@pixi/3d) package.

## Run locally

```bash
npm install
npm run dev
```

Drag to orbit around the cube and use the mouse wheel to zoom. Press <kbd>L</kbd>
to switch between English, German and Welsh; the choice is saved.

## Commands

- `npm run dev` starts the development server.
- `npm run build` type-checks and creates a production build.
- `npm test` runs the tests once, without a browser.
- `npm run test:watch` reruns the tests as files change.
- `npm run test:e2e` builds the game and checks it in headless Chromium: no console
  errors, nothing drawn outside the canvas, and language switching. Screenshots are
  saved in `test-results/` for review. The first time, run
  `npx playwright install chromium`.
- `npm run preview` serves the production build locally.
