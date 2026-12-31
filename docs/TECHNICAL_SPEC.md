# The Square: Technical Spec

Status: draft for review. Story content lives in one file per level: [Sixpenny Block 1](STORY_SIXPENNY_BLOCK_LEVEL_1.md) and [Sixpenny Block 2](STORY_SIXPENNY_BLOCK_LEVEL_2.md). New locations follow the pattern `STORY_<BLOCK>_LEVEL_<N>.md`.

## 1. Why

A detective mystery set in a Prohibition-era American city, told as a series of stories. The first takes place on the Sixpenny Block. In each, the same stretch of time repeats until the player thwarts the criminals. The player wins by **learning** the block: who goes where, when, and why, then stepping in at the right moment.

Design pillars, in priority order:

1. **The block runs without you.** NPCs follow their own lives whether or not the player is watching.
2. **Predictable until disturbed.** The same inputs give the same loop. Knowledge is only valuable if it stays true.
3. **Interference has consequences.** Delaying, warning or robbing someone changes what they do next, and what others do because of it.
4. **Fair mysteries.** Every solution can be found through in-game clues, with more than one path to each key fact.

## 2. Decisions

| Topic | Decision |
| --- | --- |
| Camera | Angled, rotatable diorama view of the block |
| Movement | Click or tap to move, plus WASD on keyboards |
| Devices | Desktop and mobile browsers: mouse and keyboard, or touch, in portrait or landscape |
| Loop length | 10 real minutes, longer if the player delays the criminals; a wait control skips ahead |
| Reuse | Level loader, NPC controller and event system are shared by all stories |
| Carried between loops | Knowledge only (the detective's notebook) |
| The loop | Supernatural; the detective knows it is happening |
| Art | Low-poly, noir monochrome with accent colors |

## 3. Constraints

### Technical
- TypeScript (strict), Vite, PixiJS 8 and `@pixi/3d`. No backend.
- `@pixi/3d` is at 0.x. Expect breaking changes: pin the version and keep its imports inside `src/engine/render/`.
- **Desktop and mobile browsers.** The game is responsive: every feature works with mouse and keyboard and with touch alone, in portrait and landscape. The starter currently requests WebGL; WebGPU can be evaluated later.
- Target 60 fps on integrated graphics and at least 30 fps on a mid-range phone, with about 20 characters on screen.
- **Purely canvas.** One PixiJS canvas holds everything: the 3D scene and all 2D elements (HUD, menus, notebook, dialogue, captions, prompts, debug overlay). No HTML or CSS UI; the page only hosts the canvas. CSS is used only to size the canvas and register fonts with `@font-face`.
  - Text wrapping, scrolling, buttons, focus and layout are handled in PixiJS by our own small kit (`src/engine/ui/kit`). `@pixi/layout` (which adds the yoga flexbox engine) and `@pixi/ui` (its own tween library and interaction model) were weighed in milestone 4 and judged more than these few screens need. CSS is also used to read the phone's safe-area insets.
  - UI must handle resizing, high-DPI screens, both orientations and phone safe areas (notches, home bars), and load fonts before drawing text.
  - Touch targets are at least 44 CSS pixels. Every keyboard shortcut has an on-screen equivalent, and prompts name the player's input ("Click" or "Tap").
  - The browser gives no accessibility for canvas content, so text size, contrast and keyboard navigation are our job.
  - **One exception, for typing:** a canvas can't open a phone's on-screen keyboard. While the player types (the detective's name, custom pronouns), an invisible, one-pixel text field holds focus so phones show their keyboard. The typed text is drawn on the canvas; nothing in HTML is visible.

- **Three languages:** English, German and Welsh, switchable in game (section 10).

### Art
- **Low-poly** for everything in 3D: buildings, props, items and characters, including character creation parts.
- Noir monochrome with authored accent colors (section 10). Skin and hair stay distinct, and no character is visually marked as important.

### Design
- One level is one block, about 8 buildings, 3 to 5 enterable interiors and about 16 named NPCs: 8 in the story and 8 background residents.
- Each location has at most two levels. The first sets up the second.
- Nothing but knowledge survives a reset. Items can be carried within a loop but are lost at reset. No stats or unlocks.
- No solution may depend on luck or twitch reflexes.
- No loop may become unrecoverable in a confusing way. If it is lost, the player can end it early ("wind the watch").
- Every important scheduled event must be observable by the player from somewhere.

### Content
- Stories are data. Adding an NPC, level or whole story, or changing a timetable, must not require engine changes.
- Period-accurate within reason: no anachronistic technology.

## 4. Architecture

The key rule: **the simulation knows nothing about rendering.** It runs headless in tests, and the renderer only reads its state.

```
src/
  engine/       reusable by every story; knows no story names
    sim/        clock, world facts (no Pixi imports)
    npc/        NPC controller: scheduler, tasks, perception, reactions
    events/     event bus and triggers
    loader/     loads and validates story and level packages
    nav/        walkable grid and pathfinding
    render/     @pixi/3d scene, models, animation, camera
    input/      mouse, keyboard and touch, mapped to player intents
    ui/         HUD, notebook, dialogue (2D PixiJS)
    persist/    saves and settings
  stories/
    <story-id>/ manifest, levels, characters, schedules, events, dialogue, clues
```

`sim/`, `npc/`, `events/`, `loader/` and `nav/` run without PixiJS. Data flow each tick: input intents → simulation step → events → renderer, UI and notebook react.

### 4.1 Reusable systems

**Dependency rule:** the engine never imports from `stories/`. Stories are data that refer to engine behavior by ID. A story needing something new registers a named action, condition or effect, without editing the core systems.

- **Level loader.** Reads a story manifest and level package: map, characters, schedules, events, interactions, dialogue, clues, loop settings and win conditions. It validates references and reports authoring errors before play.
- **NPC controller.** Runs any NPC from its data (section 6). Criminals are NPCs with extra rules, not special classes.
- **Event system.** One typed, deterministic, ordered queue for everything that happens. Level data declares triggers as *when this event, if these conditions, apply these effects*. Events drive schedules, reactions, clues, dialogue and the end of the loop.

Each save slot holds one detective, their notebook and their progress (section 8). Notebook and progress are kept per story and level. A tiny second test level proves nothing is tied to Level 1.

### 4.2 Carry-over between levels

- A level declares the **outcome flags** it exports, such as `salAlive`. Keep them few: three yes/no flags for the first block.
- When a level is won, the player confirms the outcome or winds the watch to retry. Confirmed flags are saved and are not world state.
- A level also exports **callback facts** from the accepted loop, such as how the criminal was caught or who the detective helped. They change dialogue only, so they can be plentiful without multiplying gameplay states.
- Level data tags notebook entries that carry over. Those the player observed, plus pinned entries, appear in the next level under "Previous case".
- The next level uses flags as conditions on characters, schedules, clues and dialogue. It is one level package with variants, not one copy per combination.
- Tests check that every combination can be produced by Level 1 and that Level 2 is winnable from each.

### 4.3 Level format

A level is plain data (`LevelDefinition` in `engine/loader/types.ts`): `id`, `seed`, `time` (start clock and ticks per game minute), `loop` (events that resolve the crime, aftermath, hard limit and win conditions), `flags` (`uses` from the previous level and `exports` for the next), `map` (optional: the block, floor by floor), `places`, `travel` (a default time and two-way routes), `facts`, `items`, `npcs`, `triggers`, `clues`, `deductions` and `conversations`.

- **Variants.** Places, NPCs, schedule entries, triggers, items, clues, deductions and conversations take `ifFlags`, such as `ifFlags: { salAlive: false }`, and are included only when every listed flag matches. `factVariants` replace or add facts the same way. (`when` is not used for this, because a trigger's `when` is its event.)
- **Validation.** Every combination of the flags a level uses is validated, so a reference that only breaks in one variant is still caught. Errors give the path to the field at fault, with the flags that cause it when they don't apply everywhere, such as `with salAlive=false: triggers.visit.then[0].npc: no npc "sal"`. Unknown fields are errors, so misspellings are caught.
- **Maps** (`MapDefinition` in `engine/nav/map.ts`). Each floor is a text grid at a level: 0 is the street, -1 a cellar, 1 the floor above. Every row of every floor is the same width, so floors line up. North is up the page; columns run east along x and rows south along z.
  - Fixed symbols: space is nothing, `#` a wall, `=` a window (blocks walking, not sight) and `+` a door. The legend names every other character as floor in an area, as a marker (one named cell in an area, used for the start, links and spots NPCs go to), or as solid: the street-level footprint of a closed building that has no way in.
  - An area is on one floor, in one piece. Areas off street level must belong to a building, which lists its areas and storeys; its roof is the floor at `storeys`. A closed building lists no areas.
  - Links join markers on neighbouring floors as a stair, ladder or hatch. The start is a marker and a facing.
  - With a map, every place must be one of its areas, and NPCs start, `go` and `enter` at an area or a marker. An NPC whose `place` is null starts off the block, until an `enter` step. Levels on the same block import the same map. A marker may not share a name with an area.
  - A building marked `private` is never cut through: routes only go inside to start or end there. One marked `glazed` can be seen into, so people inside are drawn from outside.
  - `travel` times are only used on levels without a map, where `go` is a timed trip.
- **Loading.** `loadLevel` validates, requires a value for every flag in `uses`, then resolves the variant into a `ResolvedLevel`. Rules come from `createRuleRegistry(story)`: the engine's own, then the story's.

## 5. Time and the loop

- The simulation uses a **fixed timestep** of 10 ticks per real second, independent of frame rate. Rendering interpolates between ticks.
  - Each tick runs the player's intents and the detective's walk, then the events due, then the NPCs, then the events they caused. The player acts between ticks, and what they do is stamped with the tick about to run, the time on the clock.
- An undisturbed loop is 6,000 ticks (10 minutes). In Level 1 it represents one in-world hour, so 1 game minute = 10 real seconds. Duration and time scale are level data.
- **Wait:** the player can skip ahead. The simulation runs every tick, only faster, so results are identical to waiting in real time. It stops at a chosen time, on player input, or when someone addresses or confronts the detective. Observations made while waiting are still recorded.
  - Tapping the pocket watch, or pressing T, offers the next five-minute marks. Waiting runs at 40 times real time (`engine/sim/wait.ts`) with the detective standing still. A walk command, the watch, Escape or opening any screen stops it; looking around doesn't.
- **Delays extend the loop.** The loop ends a set aftermath period after the crime resolves (Level 1: 4 game minutes), not at a fixed time. If the player's actions cause a chain of events that delays the criminals, the crime and the reset move later.
  - Criminal plan steps are triggered by earlier steps finishing ("10 minutes after the swap"). Unrelated routines keep their clock times.
  - Proposed: each level sets a hard limit (Level 1: 15 real minutes) so the criminals cannot be stalled forever. At the limit the loop resets.
  - The crime resolves at the first event the level lists in `loop.endsAfter`, such as an explosion or a defusing. Every way the crime can resolve, including the criminals being caught before acting, must emit one of these events. The loop ends `aftermathMinutes` later, or at `hardLimitMinutes` (game minutes) if that comes first. Win conditions and exported flags are checked on world state as it ends. A loop that reaches the hard limit before the crime resolves is never a win.
- All randomness comes from a seeded generator owned by the simulation. No `Math.random()` or wall-clock reads in `sim/`.
- Iteration order of agents and events is fixed.
- **Reset** discards the world state and rebuilds it from level data. Nothing is "rewound", so state cannot leak between loops.
  - When a loop ends, time stops on a screen with "wind the watch", which starts the next one. The screen says whether the night was won. The automatic save is written as that screen appears, so closing the game there loses nothing. The pause menu can wind the watch early, after asking.
- The notebook lives outside the world state.
- **Dialogue pauses time**: while the detective is in a conversation, no ticks run, so NPCs, timers and animations hold while the UI stays responsive. The notebook and pause menu do the same.
- Conversations between NPCs run in game time and can be overheard. Any time cost of talking to the detective must be an explicit effect of the dialogue, such as making an NPC late.
- Loop duration counts unpaused time only.

## 6. NPC scheduling and task system

This is the core of the game.

### 6.1 Layers

| Layer | Purpose | Example |
| --- | --- | --- |
| Schedule | Authored timetable: what should happen when | 11:10, park the truck in the alley |
| Goals | Why they are doing it; drives replanning | Deliver all barrels before 11:30 |
| Tasks | Interruptible units of work in a priority queue | Carry barrel to cellar |
| Actions | Primitives the body performs | Walk, wait, use, say, pick up |
| Reactions | Rules that add tasks in response to perception | Hears a shot, so flee |

This is deliberately **not** open-ended planning (such as GOAP). Authored schedules with explicit fallbacks are predictable, debuggable and writable by a designer. Revisit only if content demands it.

### 6.2 Core types (sketch)

```ts
interface Task {
  id: string;
  priority: number;              // routine 10, errand 30, reaction 60, danger 90
  earliestStart?: GameTime;
  deadline?: GameTime;
  preconditions: Condition[];    // checked against world facts
  steps: Action[];
  onInterrupt: 'resume' | 'restart' | 'abandon';
  onFail?: TaskId;               // authored fallback
}

interface Agent {
  id: string;
  schedule: ScheduleEntry[];     // starts at a clock time, or after an event
  goals: Goal[];
  tasks: TaskQueue;
  beliefs: FactStore;            // what this NPC thinks is true
  reactions: ReactionRule[];
}
```

### 6.3 Per-tick behavior

1. The scheduler releases tasks whose start time has arrived.
2. Perception delivers events each agent can see or hear.
3. Reaction rules may push new tasks.
4. The highest-priority eligible task runs. A higher one preempts it.
5. A blocked or failed task retries, falls back through `onFail`, or is abandoned.
6. A goal at risk of missing its deadline may raise priority or select an alternative task.

### 6.4 Rules that keep it sane

- **Beliefs differ from facts.** NPCs act on what they know. A moved object is only missed when someone looks for it.
- **Reservations.** Chairs, phones, doors and props are claimed by one agent at a time, preventing overlaps and deadlocks.
- **Lateness propagates.** Meetings are tasks that wait for both parties, with a timeout and fallback.
- **Traceability.** Every task switch records its cause, so "why is he here?" always has an answer.

### 6.5 Criminal interference

Criminals use the same system with extra reaction rules: if suspicious, if the plan is delayed, or if the player is seen somewhere sensitive, switch to an authored contingency. Each contingency must leave its own clues. A per-NPC **suspicion** value controls escalation: ignore, confront, avoid, or change the plan.

### 6.6 Background residents

Residents pursue goals unrelated to the story, to make the block feel alive and to make the player sift for what matters.

- They are ordinary NPCs: same controller, schedules, reactions, dialogue and interactions.
- Nothing visible marks an NPC as important: no icons, special prompts, models or notebook styling.
- Some hold useful items or information; others are pure noise or red herrings.
- They can affect the story only by ordinary means, such as being a witness or standing in a doorway. The undisturbed baseline must still play out the same.
- Fairness: no solution depends solely on a resident unless clues lead to them.

### 6.7 Controller rules

These hold for every story, so authors can predict what NPCs do.

- NPCs update in the order the level lists them. Each tick: queue tasks whose schedule time has come, fail tasks past their deadline, start the best task, then run the active task's steps. Instant steps chain within one tick.
- A queued task starts once its preconditions hold. It preempts the active task only if its own priority is **strictly** higher; equal priorities go in the order queued.
- A finished task leaves the NPC idle until the next tick.
- An interrupted task follows its `onInterrupt` rule. `resume` repeats the interrupted step from its start, `restart` begins again, and `abandon` drops it.
- An NPC interrupted on a walk stops where it is, finishing a stair or ladder first. On a level without a map, a timed trip ends at its nearer end.
- `exit` takes an NPC off the block, leaving `<npc>.place` null and emitting `npc-left` (`npc`, `from`); `enter` brings them back at a spot. A `go` while off the block fails with `off-block`.
- Interruption, failure and completion release reservations. A resumed task claims its reservations again, and fails with `lost-reservation` if someone else took one.
- Cancelling a task also skips its remaining schedule entries for the loop. Rules can still add it again.
- Every change of active task is recorded with its cause: a schedule entry, a trigger, a fallback, or the detective.
- `approach` walks up to another NPC or the detective, following them if they move, and is done once they are on the same floor, within 1.5 m and in sight. It fails with `gone` if they are off the block, or `timeout` if the step has a limit and it runs out.
- A reaction is a trigger that queues a higher-priority task. It is written either as `when` (an event happens) or as `while` (conditions hold, such as "sees the detective in the alley"), with an optional `forMinutes` that they must hold first. A `while` trigger fires once, then re-arms when its conditions stop holding.
- Each tick, the world moves the detective, then the NPCs, then updates what everyone perceives, and only then checks `while` triggers.

## 7. World and interaction model

- World state is a set of typed facts (`barrel_3.location = cellar`, `doyle.suspicion = 2`).
- Objects and NPCs expose interactions with conditions, duration and effects.
- Items can be bought, traded, borrowed or taken from NPCs, with consequences: an owner who misses one reacts.
- Items never carry over; each must be obtained again in every loop where it is needed.
- Getting an item is always a deliberate choice: the player picks that option. Nothing is handed over or picked up automatically.
- Because dialogue pauses time, each acquisition has an explicit game-time cost (fetching, haggling, a small favor), shown before the player commits.
- Items are level data (`items`: an `id` and a `name` message ID). The `give-item` effect puts one in the detective's pockets as a world fact, so a reset takes it back, and `has-item` tests for it. Picking one up is announced on screen, and the notebook lists what is being carried.
- Dialogue options can require notebook knowledge. This is how knowledge becomes power.
- **Conversations** (`engine/dialogue/`) are level data. Each names the NPC (`with`), optional `when` conditions, a `start` node and `nodes`. A node is the line the NPC says and the options offered. An option has a `text`, and may have `needs` (clues or deductions the notebook must hold), `when` conditions, `minutes`, `effects` and a `next` node; without `next` the conversation ends. The first conversation listed for an NPC whose conditions hold is the one offered.
  - The detective can talk to someone on their floor, within 2.5 m, in sight, who has a conversation now. Lines said in one are heard like any other, so they go in the notebook. Effects apply at once, and clues and deductions they lead to unlock options in the same conversation.
  - An option with a time cost is labelled with it. Choosing it holds the NPC where they are and runs the game on by that many minutes before they answer; if the loop ends in between, so does the conversation.
- **Win conditions test world state, never a scripted route.** For example: no victims, criminal detained, evidence held by the law. Methods combine freely.
- Perception uses rooms and line of sight. Sound carries to adjacent areas. In detail (`engine/npc/perception.ts`), for NPCs and the detective, on levels with a map:
  - Someone sees another person on the same floor within 15 m with no wall or solid object between them. There is no field of view: people see all around. `saw` (`by`, `who`) and `lost-sight` (`by`, `who`) mark each change.
  - A spoken line is heard by those within 8 m in the speaker's area or one next to it, and a `noise` (`area`, `sound`) by everyone in that area or one next to it. Each emits `heard` (`by`, with `from` and `line`, or `sound`).
  - Areas are next to each other when joined by open floor, a door, a window, a stair, ladder or hatch (`engine/nav/adjacency.ts`). A plain wall separates them.
  - The `sees` condition (`by`, `who`) asks whether one person can see another now, so reactions can depend on being watched.

## 8. The notebook

- Records observed facts: sightings with times, overheard lines, clues and deductions.
- Observations of the same thing within about a game minute, in any loop, are one entry, which lists the loops it was seen in. Times are in the hour, not real time.
- Clues are level data (`clues`), granted by the `learn` effect from a trigger or, later, a conversation or item. Deductions (`deductions`) list the clues or other deductions they need and are made as soon as those are held.
- Records relevant and irrelevant observations alike. The player can filter by person, pin entries and cross them off.
- Builds a timeline per NPC showing only what the player has witnessed.
- Persists across loops, and between visits through save slots, versioned so content updates can migrate it.
- **Notebook screen** (`engine/ui/notebookScreen.ts`): opened from its corner button, the pause menu or N. Time stands still while it's open. It lists what is being carried, then conclusions, then everything by time of night or grouped by person. People, places and levels are named by the story's `person-`, `place-` and `level-` messages.
- **Notices** (`engine/ui/notices.ts`): a short banner near the bottom of the screen for a newly learned clue or conclusion, an item picked up, or a `sound` event such as the explosion (`sound-` messages). They queue, wait while a menu or conversation is open, and let taps through to the scene. A new loop clears them.

### Saves

- Several manual save slots in `localStorage`. Each holds its own detective, notebook and progress (loop count and confirmed level flags), and shows the detective's name, level and loop number.
- A separate automatic save is written at each loop reset, so closing the tab never loses more than the current loop.
- Saves hold what the detective knows, not the middle of a loop: loading starts a fresh loop.
- Saving and loading are in the pause menu; replacing a save or loading one asks first. Loading also writes the automatic save, so reopening carries on from the loaded game.
- Saves hold message IDs and parameters, are versioned, and are kept apart from settings such as language.

## 9. Navigation, camera and input

- Walkable grid per floor with A* pathfinding; stairs and doors link areas. NPCs use simple local avoidance and never hard-block a doorway.
  - Moves go in 8 directions, but a diagonal needs both side cells open, so routes never cut a wall corner and doors are crossed straight on.
  - A stair, ladder or hatch costs its 3D length, so a climb is never free. Ties break in a fixed order, so the same request always gives the same route.
  - Routes are smoothed by line of sight within each floor. `NavGrid.route` returns waypoints in world units; two waypoints in a row on different levels mean the link between them is taken.
- **The detective** (`engine/sim/detective.ts`) walks at a fixed 2.5 m per real second, following a route or a direction.
  - Intents (`walk-to`, `walk` in a direction, `stop`) queue up and are applied at the start of the next tick, before anything else in it. A `walk-to` with no way there is ignored. A new intent during a climb applies once the detective is off the link.
  - Walking in a direction moves one axis at a time against the cells, so they slide along walls and never squeeze past a corner. Walking into a stair takes it; ladders and hatches are taken only by routes, and later by interactions.
  - The engine keeps the fact `detective.place` as the area they stand in, unchanged in doorways and on links, and emits `detective-arrived` (`place`, `from`) when it changes. Levels may not set this fact, and no NPC may be called `detective`.
  - The simulation uses only arithmetic and square roots for movement, and facing is a direction rather than an angle, so results don't depend on a browser's trig functions.
- **NPCs** walk the same way (`engine/sim/walker.ts`, shared with the detective) at 2 m per real second, so the detective can catch them up. A `go` step walks to a marker, or to the middle of an area unless already in it, and fails with `no-way` when there is no route. `<npc>.place` is the area they stand in; `npc-arrived` (`npc`, `place`, `from`) is emitted on entering each one, and `npc-departed` on setting off for another.
- Orbit camera following the detective (`engine/render/followCamera.ts`). Pitch stays between about 14° and 69° from straight down and distance between 6 and 40 m, with no panning. It starts south of the detective, looking north.
- **Cutaway** (`engine/render/cutaway.ts`): the camera must see the detective and the floor around them (5 m to each side, 8 m toward the camera). In the building they are in, the roof and floors above are hidden and the walls on the camera side are cut down to 0.6 m stubs. Any other building or loose piece in the way is cut down the same way, and in the cellar this lifts the ground above. Stairs in their building stay whole. Nothing is see-through. Interiors show when entered or when cut down.
- WASD and the arrow keys walk relative to camera yaw and cancel any click path. Click an object or NPC to walk over and interact. Gamepad is out of scope for the prototype.
  - Clicking or tapping someone walks over, following if they move, and starts talking on arrival. Walking elsewhere cancels it. When someone can be talked to, a "talk" button shows at the bottom, and E talks to the nearest.
  - Keys are read by physical position, so QWERTZ and other layouts work unchanged.
  - Clicking a wall walks to its foot. A click with nowhere nearby to stand, such as on a roof, does nothing. Clicks hit only what is drawn, so they reach into whatever has been cut away.
  - Clicking or tapping a stair, ladder or hatch takes the detective up or down it, to the end on the other floor. Ladders have a generous hit area for fingertips.
- **Touch:** tap the ground to walk there, or an object or NPC to walk over and interact. Drag with one finger to rotate the camera and pinch to zoom. There is no on-screen joystick; tap-to-move replaces WASD. A tap must be told apart from the start of a drag.
- Input devices map to the same player intents (move to, interact, rotate camera, zoom), so the simulation never knows which device was used.

## 10. Art, UI and audio

- Low-poly glTF models with mostly grayscale materials. Accents are authored per material, for example red for danger, amber for light and clues. This avoids relying on a post-processing filter to remove color.
- Grey-box first; no final art until the loop is fun. The grey-box figure is generated by `scripts/models/figure.ts` with glTF Transform (`npm run models`), and a test checks that the committed `public/models/figure.glb` matches it.
- **Grey-box block:** `engine/render/blockModel.ts` turns a parsed map into boxes (ground, floors, roofs, walls with doors and windows, stairs, ladders and lamps) without touching Pixi, so tests check the geometry headlessly. Pieces are grouped by building and level so the cutaway can hide them. `blockScene.ts` builds the meshes, lights a moon with shadows and an amber lamp at each outside door, and draws the detective and NPCs between simulation ticks.
- **People:** everyone shares the figure model. A level's NPC can give a `look` (coat colour and a fedora or cap) to tell people apart; nothing marks who matters to the story. NPCs off the block aren't drawn, nor, for now, are those inside a building the detective isn't in, unless it is `glazed` (the phone booth) or they are on its roof (`engine/render/visibility.ts`, see section 13).
- **Captions:** a line the detective overhears shows over the speaker's head for 5 seconds while they are drawn (`engine/ui/captions.ts`). Captions hide while a screen, including a conversation, is open.
- **Dialogue screen** (`engine/ui/dialogueScreen.ts`): a panel along the bottom with the speaker's name, their line, the options and "goodbye". People freeze in place while it is open.
- **Performance:** the render resolution is capped at 2, so very dense phone screens don't draw far more pixels than anyone can see. Without a GPU the block renders in software at a few frames a second.
- HUD, drawn in PixiJS over the 3D view: pocket-watch clock, interaction prompt, notebook, dialogue. Clicks and taps on UI must not pass through to the world. On phones, panels such as the notebook and dialogue fill more of the screen and rearrange for portrait.
- Audio carries information: distant truck engines, a phone ringing, the radio as a time cue. Provide captions for all gameplay-relevant sounds.

### Character creation

A screen shown when starting a new game, drawn entirely in PixiJS, with a live, rotatable 3D preview of the detective. Name, pronouns and appearance can be changed later from the pause menu.

- **Name:** drawn on the canvas, with a length limit, a default for blank entries and only characters the font can draw. Typing goes through the hidden text field (section 3), so phones show their keyboard.
- **Pronouns:** feminine, masculine and neutral presets plus custom entry, chosen separately from appearance. English uses she/her, he/him and they/them; Welsh uses *hi*, *fe/fo* and *nhw*. German has no settled neutral pronoun, so German neutral lines are written to avoid pronouns. Custom forms are entered for the language in use; other languages use the neutral forms.
- **Appearance:** modular parts for build, skin, hair, face, outfit, coat colour, hat and accent colour (`engine/persist/appearance.ts`). Any option combines with any pronouns.
- **Text:** dialogue and UI use the detective's name and pronouns through per-language message rules (see Languages). Messages can use `{ $detectiveName }`, `{ $they }`, `{ $them }`, `{ $their }`, `{ $theirs }`, `{ $themself }`, `{ $themDative }`, `{ $They }`, `{ $pronouns }` and `{ $verbs }` (singular or plural). In English and German, custom entry also asks whether verbs are singular or plural. Until every custom form is filled in, the neutral forms are used.
- **Art:** all parts share one skeleton so animations are reused. Skin and hair must stay distinct in the noir palette.
- **Saving:** stored with the save, outside world state, so it survives loop resets. It is cosmetic and never changes the simulation.

### Languages

English, German and Welsh, for all UI, dialogue, notebook entries, captions, prompts, item names and the title screen disclaimer.

- **Language control:** on the title screen and pause menu, switchable at any time without restarting. The first run follows the browser's language, falling back to English. The choice is saved.
- **No hard-coded text.** Code, level data and saves hold message IDs and parameters, so the notebook re-renders in the new language and the simulation is identical in all three.
- **Files:** one set per language, in `engine/ui/locales/{en,de,cy}/` and `stories/<story-id>/locales/{en,de,cy}/`.
- **Format:** Fluent (`@fluent/bundle`), which handles plural rules (Welsh has six plural categories) and selection by gender and pronoun. Bidi isolation marks are turned off because canvas fonts draw them as boxes. Each language folder is loaded with Vite's `import.meta.glob`.
- **Grammar:** each language has its own rules. German needs case and gendered nouns (*Detektiv*, *Detektivin*); Welsh needs initial mutations, some of which depend on gender. Never build sentences by joining fragments.
- **Layout and fonts:** German text often runs longer than English, so UI must wrap and grow. Fonts and name entry need ä, ö, ü, ß, ẞ, ŵ, ŷ and the other accented vowels. UI text uses Libre Baskerville (SIL Open Font License) from Fontsource, loaded before the first frame; the milestone 6 art pass may add a display face.
- **Writing:** clues must not rely on English wordplay. Signs or writing in the world that carry clues need translated captions.
- **Quality:** fluent speakers should review German and Welsh before release.

## 11. Testing and debugging

- Add Vitest. Run full loops headless, faster than real time.
- **Determinism test:** two identical runs produce identical event logs.
- **Baseline test:** with no player input, the crime happens on schedule.
- **Delay test:** delaying a criminal step moves the crime and reset later, within the limit.
- **Reuse test:** a second test level loads and runs without engine changes.
- **Solution tests:** a scripted input sequence for each solution reaches the win state.
- **Translation test:** every message ID exists in all three languages and renders with each pronoun preset.
- **Browser tests (Playwright):** run on desktop and on emulated phones with touch, in portrait and landscape.
- Debug overlay: time scale, jump to time (by re-simulating), NPC task queues, paths, beliefs.

## 12. Milestones

Milestones and tasks are tracked in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## 13. Risks and open questions

**Risks**
- Interference combinations grow quickly. Mitigate with a few strong contingencies and headless tests.
- Replaying 10-minute loops can get tedious. The wait control must be quick and easy to reach.
- Too much noise in a loop could bury the real clues. Add residents gradually and playtest.
- Over-abstracting before a second story exists. Build only what Level 1 and the test level need.
- `@pixi/3d` maturity. The milestone 2 spike (`spikes/pixi3d/`, run with `npx playwright test -c spikes/playwright.config.ts`) passed on desktop and an emulated phone: a generated skinned figure loads, plays and cross-fades idle and walk clips, swaps hats by hiding nodes, takes per-model materials and poses bones from code; a directional light casts shadows; and raycasts, clicks and taps pick both figures and the ground. Two things to remember: `pointertap` also fires after a drag, so input must measure how far the pointer moved, and Playwright's headless Chromium draws in software (SwiftShader), so its 10 to 15 fps with 23 skinned figures says nothing about real hardware. Speed is the remaining risk.
- Phones have weaker GPUs and small screens. Keep geometry and lights cheap, test on a real mid-range phone, and check that dialogue and the notebook stay readable in portrait.

**Open questions**
- Is there a fail state beyond the reset, such as arrest ending the loop early?
- Can the player replay a finished level to change its outcome?
- When a building the detective isn't in is cut down, should the people inside be drawn? Hiding them keeps what goes on indoors a secret until the player goes in.
