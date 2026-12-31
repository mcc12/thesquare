# The Square: Implementation Plan

The order of work. Design and reasoning are in [TECHNICAL_SPEC.md](TECHNICAL_SPEC.md); story content is in [Sixpenny Block 1](STORY_SIXPENNY_BLOCK_LEVEL_1.md) and [Sixpenny Block 2](STORY_SIXPENNY_BLOCK_LEVEL_2.md).

## Constraints for every milestone

The full list is in section 3 of the spec.

- Canvas only: all 2D and 3D is drawn with PixiJS.
- Desktop and mobile: everything works with mouse and keyboard and with touch, in portrait and landscape.
- All player-facing text comes from translation files (English, German, Welsh).
- Low-poly art, noir monochrome with accent colors. Grey-box placeholders come first.

## Pattern for every future level

Follow the structure of the Sixpenny Block story files.

- Winning has two goals: **stop the threat** and **catch the criminal with evidence**.
- Each goal has several methods (about five), and any method for one combines with any method for the other.
- Win conditions check world state, never the route taken.
- Each method lists its requirements, its catch and, for catching the criminal, its evidence.
- Every method is discoverable through clues and has its own headless test.
- In a second level, the listed methods work in every carried-over state. Survivor bonuses add options but are never required.

## Current state

Milestones 0 to 2 are done.

- **Foundations:** the `engine/` and `stories/` folders with boundary tests, English, German and Welsh messages through Fluent, and a canvas-only HUD drawn in PixiJS. Vitest covers unit tests; Playwright checks the page in a real browser on a desktop and an emulated phone in portrait and landscape.
- **Simulation core (headless):** ticks and a fixed clock, a seeded random generator, the fact store, the event system with data-defined triggers, the NPC controller, the level loader with flag variants, and the loop controller. A small test level in `stories/test-block/` plays a full loop in milliseconds, with tests for determinism, delays, reuse and a scripted win.
- **Grey-box block:** the Sixpenny Block as text maps, A* navigation, and a detective who walks it by click, tap or keys. The camera follows and the walls in the way are cut down. Speed on a real phone is still untested.

Next is milestone 3.

## How we'll work

- **One milestone at a time,** following its numbered steps. At the end, `npm run build` and `npm test` pass and the boxes are ticked. Work then continues into the next milestone without stopping. Copilot asks only when it needs a decision, a command only you can run (such as `git push`), or approval for anything risky to the system.
- **Small commits:** one per step, so any step can be reviewed or undone.
- **Simulation first.** Milestones 0 and 1 have almost nothing to look at. This is deliberate: the simulation is the core of the game and is tested headless.
- **Try before building on.** Unproven libraries (`@fluent/bundle` in milestone 0, `@pixi/3d` in milestone 2) are tried on their own first. If one has a blocker, stop and decide together.
- **Three languages from the start.** Every new string gets English, German and Welsh at the same time. German and Welsh are marked as drafts until reviewed.
- **Docs stay true.** When a decision changes, update the spec or story file in the same commit.
- **Detailed steps are written when a milestone starts,** using what earlier ones taught. Milestones 0 to 3 are detailed below.

## Decisions

| Decision | Choice |
| --- | --- |
| Version control | Git, hosted in a private GitHub repository |
| Browser smoke test | Playwright, so Copilot can check the canvas actually renders |
| Level data format | TypeScript data files: type-checked while writing, with no logic in them, and still validated by the loader |

Other open questions in section 13 of the spec are needed from milestone 3 onwards.

## Milestone 0: Foundations

1. [x] Put the project under git in a private GitHub repository, and commit the starter and docs.
2. [x] Pin `@pixi/3d` to an exact version.
3. [x] Add Vitest and a headless `test` script.
4. [x] Create the `src/engine/` and `src/stories/` folders from the spec. Move the starter scene into `src/engine/render/`, leaving `src/main.ts` as a small bootstrap.
5. [x] Add a boundary test that fails if:
   - the engine imports from `stories/`
   - `sim`, `npc`, `events`, `loader` or `nav` import PixiJS or rendering code, or use unseeded randomness, the wall clock (`Date`, `performance`) or timers
   - `@pixi/3d` is imported outside `engine/render/`
6. [x] **Languages:** try `@fluent/bundle`, then add `en`, `de` and `cy` message files, a saved language setting (browser language first, English fallback) and the translation test. A temporary key (<kbd>L</kbd>) cycles languages until the settings menu exists.
7. [x] **Replace the HTML heading with PixiJS.** The starter breaks the canvas-only constraint.
   - Remove the `.hud` block from `index.html`, keeping `#app` as the canvas host.
   - Remove the `.hud` rules from `src/style.css`, keeping only full-page canvas styling.
   - Bundle a font that covers German and Welsh characters, and load it before drawing text.
   - Draw the title and controls hint with PixiJS `Text`, from the message files, in a UI container above the `View3D`.
   - Set `resolution` and `autoDensity` in `app.init` so text is sharp on high-DPI screens.
   - Keep the text placed correctly when the window resizes.
8. [x] Browser smoke test (`npm run test:e2e`, Playwright): the page loads with no console errors, nothing is drawn outside the canvas, languages switch and are remembered, and screenshots are saved for review.
9. [x] **Phones:** run the browser tests on emulated phones with touch, in portrait and landscape. Tapping the placeholder title switches language (the touch equivalent of <kbd>L</kbd>), and the hint names the player's input.

**Done when:** all visible content is inside the canvas, the title switches between all three languages on desktop and phones, and `build` and `test` pass.

## Milestone 1: Simulation core (headless)

Each step comes with its own unit tests. Until navigation exists (milestone 2), movement is a timed trip between named places. Perception and reactions wait for milestone 3.

1. [x] Game time in ticks, converted using the level's time scale
2. [x] Fixed-tick clock: pause, a cap on ticks per frame, and a fast "run N ticks" for tests and the wait control
3. [x] Seeded random generator whose state can be saved
4. [x] World fact store with change notifications
5. [x] Reusable event system: typed events, a queue ordered by tick then sequence, data-defined triggers (when, if, then), conditions and effects registered by ID, and an event log
6. [x] Reusable NPC controller: clock and event-relative schedules, a priority task queue with preemption, interrupt and fallback rules, reservations, and a recorded cause for every task switch
7. [x] Reusable level loader: story package format, validation with clear errors, and flag-based variants
8. [x] Loop controller: crime resolution, aftermath, hard limit, win checks on world state, and reset by rebuilding from data
9. [x] Test level in `src/stories/test-block/`, separate from Level 1: 3 NPCs and a short criminal chain that can be delayed
10. [x] Tests: determinism, baseline, delay, reuse and a scripted win

**Done when:** a test runs two full loops of the test level with identical event logs, a delayed event extends the loop, and a full loop runs headless in under a second.

## Milestone 2: Grey-box block

The detective walks the Sixpenny Block in 3D. Their movement is part of the simulation, so it stays deterministic and NPCs can see them in milestone 3. The renderer only draws what the simulation says, smoothing between ticks. NPCs still make timed trips between places until milestone 3.

1. [x] **Spike `@pixi/3d`** on a dev-only page left out of the build. A script generates a low-poly test figure as glTF, so no third-party art is needed: one skeleton, idle and walk clips, and a body and hat as separate meshes so parts can be swapped. Check loading, playing and cross-fading clips, swapping parts, picking the figure and the ground, and a shadow-casting light, on a desktop and an emulated phone. A Playwright check records the results and saves screenshots. Findings go in spec section 13; a blocker stops the milestone for a decision.
2. [x] **Block map format:** each floor drawn as a text grid with a legend (walls, doors, windows, named areas and markers), stairs and hatches linking floors, buildings with storeys, and the detective's start. Every place in a level must be an area on its map. The loader validates maps with clear errors, as it does levels.
3. [x] **The Sixpenny Block in grey-box,** in `src/stories/sixpenny-block/`: every place in the story file, about 8 buildings, interiors for the diner, barbershop and pawn shop, the speakeasy cellar, the tenement stair and the alley. The layout is added to the story file. A test checks that every walkable cell can be reached from the start.
4. [x] **Navigation (`engine/nav/`):** a walkable grid per floor, deterministic A* across floors, and paths smoothed by line of sight. Tests cover routes, ties, unreachable targets, and a path across the block found in under 2 ms.
5. [x] **The detective in the simulation:** position, facing and walking speed per tick. "Walk to" follows a path; "walk in a direction" slides along walls. The engine sets `detective.place` as they move between areas. Input arrives as intents, applied at the start of the next tick. Headless tests.
6. [x] **Grey-box renderer:** low-poly geometry built from the map (ground, walls, floors, roofs, doors and stairs) in noir greys with amber accents, a shadow-casting moon and a fill light. The detective is the spike figure, playing idle or walk, smoothed between ticks. This replaces the starter cube.
7. [x] **Click, tap and keys:** clicking or tapping the ground walks there, and a tap is told apart from a drag by how far the pointer moved. WASD and the arrow keys walk relative to the camera and cancel a path. Taps on the HUD never reach the world. Every device produces the same intents. The hint explains the controls for the player's input, in all three languages.
8. [x] **Camera:** follows the detective with limited pitch and distance and no panning. Dragging with the mouse or one finger rotates it; the wheel or a pinch zooms.
9. [x] **Cutaway:** the roof and upper floors of the building the detective is in are hidden, and walls between the camera and the detective are cut down, along with anything else in the way.
10. [x] **Browser tests:** on a desktop and on phones in both orientations, clicks, taps and keys move the detective, a drag rotates the camera without moving them, a pinch zooms, and screenshots are saved for review.

**Done when:** the detective can walk the whole block with mouse, keyboard or touch, on desktop and on a phone.

## Milestone 3: Living NPCs

Eddie, Doyle and Lou walk the block on their own timetables, notice things and react. Other residents come in milestone 7. There is no dialogue UI yet, so anything said shows as a caption over the speaker.

1. [x] **Shared walking:** move route following, climbing and facing out of the detective into `engine/sim/walker.ts`, used by the detective and, next, by NPCs. No behaviour changes.
2. [x] **NPCs walk the map:** on levels with a map, `go` walks a route to a marker or area. `<npc>.place` follows the area they stand in, as `detective.place` does, and an interrupted walk stops where it is. Levels without a map keep timed trips. Headless tests.
3. [x] **The cast's timetables:** Eddie, Doyle and Lou in Level 1, following the undisturbed timeline, with reservations for the phone booth. A baseline test checks where each one is at each time in the story file.
4. [x] **Figures:** each NPC is drawn, told apart by colour and hat, smoothed between ticks. Captions show what they say, from the story's `en`, `de` and `cy` files. For now, people inside a building the detective isn't in are not drawn (see spec section 13), except in glazed ones such as the phone booth.
5. [x] **Perception:** NPCs see each other and the detective along lines of sight on their floor, and hear noises in their area and the ones next to it. Headless tests.
6. [x] **Reactions:** rules that queue tasks on what an NPC perceives, with a suspicion value for criminals. Doyle moves on a detective loitering in the alley at the swap, and Lou delays if he sees he is watched.
7. [x] **Debug overlay** (in PixiJS, development builds only): the clock, pause and speed controls, each NPC's task, queue and why, and their paths.
8. [x] **Browser tests:** the cast moves in the browser, and being seen interrupts one of them, who then goes back to their day.

**Done when:** interrupting an NPC changes their day and they recover sensibly.

## Milestone 4: Loop, notebook and dialogue

1. [x] **Canvas UI kit:** panel, button, wrapped and scrolling text that fits German lengths. Touch targets of at least 44 CSS pixels, layouts for portrait and landscape, and phone safe areas. Input on UI never reaches the world. Evaluated `@pixi/ui` and `@pixi/layout` (wrote our own), with a first pause menu using it.
2. [x] **Notebook model:** what the detective sees, hears and learns, with the time and loop, recorded from perception outside world state. Level data grants clues with a `learn` effect and defines deductions. Headless tests.
3. [x] **Saves:** versioned save data (detective, notebook, progress) in manual slots plus an automatic save at each reset, which the game carries on from. Headless tests. Loading manual slots comes with the pause menu (step 5).
4. [x] **Watch and reset:** pocket-watch clock, the reset at the end of a loop with "wind the watch", and a wait control that skips ahead without changing outcomes.
5. [x] **Pause menu and notebook screen:** both stop time; language control and save slots; the notebook listed by time and person.
6. [x] **Dialogue:** interaction prompts, data-defined conversations that stop time, options unlocked by notebook knowledge, and their effects and game-time costs.
7. [x] **Title and character creation:** continue, new game or load; name entry through a hidden text field so phones show their keyboard; preset and custom pronouns; appearance options; live 3D preview rotatable by drag or touch; editable later; name and pronoun placeholders working in dialogue.
8. [x] **Browser tests:** something learned in one loop unlocks a dialogue option in the next, on desktop and phone.

**Done when:** something learned in one loop unlocks a dialogue option in the next.

## Milestone 5: Vertical slice

- [x] Remaining story NPCs and interiors
- [x] Items: deliberate acquisition with a game-time cost, use, lose at reset
- [x] Two or three background residents, to test sifting early
- [x] Baseline crime at 11:56
- [x] One winning combination (convince Sal to empty the room, plus Turn Doyle) with its clues
- [x] Headless solution test

**Done when:** a new player can discover and complete that path. The headless test shows it can be completed; whether a new player can discover it still needs playtesting.

## Milestone 6: Content and polish

- [ ] Remaining solution methods (with a headless test each), criminal contingencies and character threads
  - [x] Lou takes the back stair once he has been spotted
  - [x] Stop the swap, Lou's pawn receipt as proof, and Vivian warning the room
  - [x] Every other solution method in the Level 1 story notes
  - [x] Lou's fire when the barrel goes with no decoy, the padlocked cage, Doyle moving Eddie along
  - [x] The Vivian, Eddie and Rosie, and Mrs. Pruitt threads
- [x] All background residents, with their schedules, items and red herrings (grey-box)
- [x] Notebook pinning and crossing off (filtering by person is the grouped "By person" view)
- [ ] Performance test with about 20 characters, on desktop and a real mid-range phone
  - [x] Desktop: 60fps at busy moments, about 2ms of main thread a frame (RTX 5080)
  - [x] Emulated phone (4x CPU throttle, desktop GPU): 60fps, about 6-10ms of main thread a frame
  - [ ] A real mid-range phone, which is the only test of its GPU
- [ ] Low-poly noir art (including final character creation parts), animation, audio and captions
  - [x] Set dressing, fire, Biscuit, rain and vignette
  - [x] Talking gestures, bowler and cloche hats
  - [x] Sound synthesised in the browser, with captions for story sounds
  - [ ] An art and sound review by playing it: the models and effects are deliberately simple
- [x] Title screen, drawn in PixiJS, with a disclaimer saying (done early, in milestone 4):
  - the project was an experiment with GitHub Copilot's capabilities
  - it was completely vibe coded
- [ ] Complete German and Welsh translations, reviewed by fluent speakers
- [x] Settings (language, text size, sound volume, sound captions) and keyboard navigation

## Milestone 7: Level 2

- [ ] Level 1 perils for Sal, Vivian and Eddie
- [ ] "Let the night end" choice, saved outcome flags and callback facts
- [ ] "Previous case" notebook section
- [ ] Level 2 dialogue that refers back to Level 1
- [ ] Level 2 content with its flag variants
- [ ] Endings
- [ ] Headless tests across all 8 starting states

**Done when:** every Level 1 outcome leads to a winnable Level 2.
