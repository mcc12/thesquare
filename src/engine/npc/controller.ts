import type { EventPayload, EventSystem } from '../events/events';
import type { RuleRegistry } from '../events/rules';
import type { NavGrid, NavPoint } from '../nav/path';
import type { FactStore } from '../sim/facts';
import { clockToTick, minutesToTicks, ticksPerSecond, type Tick, type TimeScale } from '../sim/time';
import { Walker } from '../sim/walker';
import type { Body } from './perception';
import { Reservations } from './reservations';
import type {
  NpcCommands,
  NpcDefinition,
  NpcRuleContext,
  ScheduleEntry,
  StepDefinition,
  TaskDefinition,
  TaskSwitch,
  TravelTime,
} from './types';

export interface NpcSystemOptions<C extends NpcRuleContext> {
  readonly npcs: readonly NpcDefinition[];
  readonly events: EventSystem;
  readonly facts: FactStore;
  readonly rules: RuleRegistry<C>;
  readonly time: TimeScale;
  readonly travel: TravelTime;
  /** With a grid, NPCs walk the map instead of taking timed trips, and `travel` is not used. */
  readonly grid?: NavGrid;
  /** Where anyone who isn't an NPC is, such as the detective, so they can be approached. */
  readonly others?: (id: string) => Body | undefined;
  /** Walking pace in metres per real second. */
  readonly speed?: number;
  /** Builds the context for conditions and effects run on an NPC's behalf. */
  readonly contextFor: (cause: string) => C;
}

/** Walking pace of NPCs in metres per real second: a little slower than the detective, so they can be followed. */
export const npcWalkSpeed = 2;
/** How close an `approach` step gets before stopping, in metres. */
export const approachRange = 1.5;

/** A read-only view of one NPC, for debugging and tests. */
export interface NpcState {
  readonly id: string;
  /** Null while on a timed trip. */
  readonly place: string | null;
  readonly task: string | null;
  readonly step: number | null;
  readonly queued: readonly string[];
}

/** What an NPC is doing and has waiting, and why, for the debug overlay. */
export interface NpcReport {
  readonly place: string | null;
  readonly active: {
    readonly task: string;
    readonly step: number;
    readonly steps: readonly StepDefinition[];
    readonly cause: string;
  } | null;
  readonly queued: readonly { readonly task: string; readonly cause: string }[];
}

interface Trip {
  readonly from: string;
  readonly to: string;
  readonly departed: Tick;
  readonly arrives: Tick;
}

/** How far the current step has got. Cleared when the step finishes or is interrupted. */
interface StepProgress {
  readonly startedAt: Tick;
  until?: Tick;
  trip?: Trip;
  /** Whether a `go` step has set off on the map. */
  walking?: boolean;
  /** Where an `approach` step last routed to. */
  aim?: NavPoint;
  /** Whether a `use` step holds its target. */
  using?: boolean;
}

interface TaskRun {
  readonly id: string;
  readonly definition: TaskDefinition;
  /** When it was queued. Between equal priorities, the earlier one goes first. */
  readonly order: number;
  readonly deadline: Tick | null;
  cause: string;
  started: boolean;
  step: number;
  progress: StepProgress | null;
  /** Targets claimed by `reserve` steps, claimed again when an interrupted task resumes. */
  held: string[];
}

interface Release {
  readonly tick: Tick;
  readonly order: number;
  readonly task: string;
  readonly cause: string;
}

interface Npc {
  readonly id: string;
  readonly definition: NpcDefinition;
  place: string | null;
  /** Whether they are away from the block, rather than on a timed trip. */
  offBlock: boolean;
  /** Their body, on levels with a map, while on the block. */
  walker?: Walker;
  /** Metres they can still walk this tick. */
  budget: number;
  active: TaskRun | null;
  /** Waiting tasks: highest priority first, then earliest queued. */
  readonly queue: TaskRun[];
  /** Schedule entries waiting for their time. */
  readonly releases: Release[];
  /** Tasks cancelled this loop, whose schedule entries are skipped. */
  readonly cancelled: Set<string>;
  /** Until this tick they stay where they are, busy with the detective. */
  heldUntil: Tick;
}

type StepResult = 'done' | 'waiting' | { readonly failed: string };

const comesBefore = (a: TaskRun, b: TaskRun): boolean =>
  a.definition.priority > b.definition.priority ||
  (a.definition.priority === b.definition.priority && a.order < b.order);

/**
 * Runs every NPC's schedule and tasks (technical spec section 6). NPCs update in the order the
 * level lists them, so two runs from the same data always match.
 *
 * Each tick, for each NPC:
 * 1. Schedule entries whose time has come queue their tasks.
 * 2. Tasks past their deadline fail.
 * 3. The highest-priority task whose preconditions hold starts, preempting the active task only if
 *    its priority is strictly higher. Ties go to whichever was queued first.
 * 4. The active task runs as many steps as it can. Instant steps chain within one tick.
 *
 * A task that ends leaves the NPC idle until the next tick. Emits `task-started`, `task-resumed`,
 * `task-interrupted`, `task-done`, `task-failed` and `task-abandoned`, each with `npc` and `task`,
 * plus `npc-departed`, `npc-arrived`, `npc-used` and `npc-said`. Keeps the facts `<npc>.place` and
 * `<npc>.task` up to date.
 *
 * On a map, NPCs walk: `<npc>.place` is the area they stand in, and `npc-arrived` is emitted each
 * time they walk into another, with `from`. `npc-departed` is emitted when setting off for another
 * area. An interrupted walk stops where it is. `enter` also emits `npc-arrived`; `exit` emits
 * `npc-left` and leaves `<npc>.place` null.
 */
export class NpcSystem<C extends NpcRuleContext> implements NpcCommands {
  /** Every change of active task, with its cause. */
  readonly switches: TaskSwitch[] = [];
  readonly reservations: Reservations;

  private readonly npcs = new Map<string, Npc>();
  private readonly stride: number;
  private nextOrder = 0;

  constructor(private readonly options: NpcSystemOptions<C>) {
    this.reservations = new Reservations(options.facts);
    this.stride = (options.speed ?? npcWalkSpeed) / ticksPerSecond;
    for (const definition of options.npcs) {
      if (this.npcs.has(definition.id)) {
        throw new Error(`NPC "${definition.id}" is defined twice`);
      }
      const npc: Npc = {
        id: definition.id,
        definition,
        place: definition.place,
        offBlock: definition.place === null,
        budget: 0,
        active: null,
        queue: [],
        releases: [],
        cancelled: new Set(),
        heldUntil: 0,
      };
      this.npcs.set(definition.id, npc);
      if (options.grid && definition.place !== null) {
        npc.walker = this.spawn(npc, options.grid, definition.place);
        npc.place = npc.walker.place;
      }
      options.facts.set(`${npc.id}.place`, npc.place);
      options.facts.set(`${npc.id}.task`, null);
      for (const entry of definition.schedule) {
        this.schedule(npc, entry);
      }
    }
  }

  get ids(): string[] {
    return [...this.npcs.keys()];
  }

  /** Runs one tick. Events up to this tick must be handled first, so `events.now` equals `tick`. */
  update(tick: Tick): void {
    if (tick !== this.now) {
      throw new Error(`Handle events up to tick ${tick} before updating NPCs; events are at tick ${this.now}`);
    }
    for (const npc of this.npcs.values()) {
      npc.walker?.begin();
      npc.budget = this.stride;
      this.releaseDue(npc);
      this.expireDeadlines(npc);
      if (tick < npc.heldUntil) continue;
      this.selectTask(npc);
      if (npc.active) {
        this.advance(npc, npc.active);
      }
      // Finishes a stair or ladder they were on when interrupted.
      this.walk(npc);
    }
  }

  /** An NPC's body on the map, for drawing and perception. Undefined while off the block. */
  body(npcId: string): Walker | undefined {
    return this.npc(npcId).walker;
  }

  addTask(npcId: string, task: string, cause: string): boolean {
    return this.enqueue(this.npc(npcId), task, cause);
  }

  /** Keeps someone where they are until `until`, without starting or going on with tasks. */
  hold(npcId: string, until: Tick): void {
    const npc = this.npc(npcId);
    npc.heldUntil = Math.max(npc.heldUntil, until);
  }

  /** Also skips the task's schedule entries for the rest of the loop. A rule can still add it again. */
  cancelTask(npcId: string, task: string, cause: string): boolean {
    const npc = this.npc(npcId);
    this.taskDefinition(npc, task);
    npc.cancelled.add(task);
    const run = npc.active?.id === task ? npc.active : npc.queue.find((queued) => queued.id === task);
    if (!run) {
      return false;
    }
    this.drop(npc, run, `cancelled by ${cause}`);
    this.emit('task-abandoned', { npc: npc.id, task, reason: 'cancelled' });
    return true;
  }

  state(npcId: string): NpcState {
    const npc = this.npc(npcId);
    return {
      id: npc.id,
      place: npc.place,
      task: npc.active?.id ?? null,
      step: npc.active?.step ?? null,
      queued: npc.queue.map((run) => run.id),
    };
  }

  report(npcId: string): NpcReport {
    const { place, active, queue } = this.npc(npcId);
    return {
      place,
      active: active && { task: active.id, step: active.step, steps: active.definition.steps, cause: active.cause },
      queued: queue.map(({ id, cause }) => ({ task: id, cause })),
    };
  }

  private get now(): Tick {
    return this.options.events.now;
  }

  private npc(id: string): Npc {
    const npc = this.npcs.get(id);
    if (!npc) {
      throw new Error(`No NPC "${id}"`);
    }
    return npc;
  }

  private taskDefinition(npc: Npc, task: string): TaskDefinition {
    const definition = Object.hasOwn(npc.definition.tasks, task) ? npc.definition.tasks[task] : undefined;
    if (!definition) {
      throw new Error(`NPC "${npc.id}" has no task "${task}"`);
    }
    return definition;
  }

  private ticks(minutes: number): Tick {
    return minutesToTicks(this.options.time, minutes);
  }

  private emit(type: string, payload: EventPayload): void {
    this.options.events.emit(type, payload);
  }

  private context(npc: Npc, run: TaskRun): C {
    return this.options.contextFor(`task ${npc.id}/${run.id}`);
  }

  private schedule(npc: Npc, entry: ScheduleEntry): void {
    this.taskDefinition(npc, entry.task);
    if ('at' in entry) {
      const tick = clockToTick(this.options.time, entry.at);
      npc.releases.push({ tick, order: this.nextOrder++, task: entry.task, cause: `schedule at ${entry.at}` });
      return;
    }
    const stop = this.options.events.on(entry.after.event, (event) => {
      stop();
      npc.releases.push({
        tick: event.tick + this.ticks(entry.after.minutes ?? 0),
        order: this.nextOrder++,
        task: entry.task,
        cause: `schedule after ${event.type} #${event.seq}`,
      });
    });
  }

  private releaseDue(npc: Npc): void {
    const due = npc.releases.filter((release) => release.tick <= this.now);
    due.sort((a, b) => a.tick - b.tick || a.order - b.order);
    for (const release of due) {
      npc.releases.splice(npc.releases.indexOf(release), 1);
      if (!npc.cancelled.has(release.task)) {
        this.enqueue(npc, release.task, release.cause);
      }
    }
  }

  private enqueue(npc: Npc, task: string, cause: string): boolean {
    const definition = this.taskDefinition(npc, task);
    if (npc.active?.id === task || npc.queue.some((run) => run.id === task)) {
      return false;
    }
    this.insert(npc, {
      id: task,
      definition,
      order: this.nextOrder++,
      deadline: definition.deadline === undefined ? null : clockToTick(this.options.time, definition.deadline),
      cause,
      started: false,
      step: 0,
      progress: null,
      held: [],
    });
    return true;
  }

  private insert(npc: Npc, run: TaskRun): void {
    const index = npc.queue.findIndex((other) => comesBefore(run, other));
    npc.queue.splice(index === -1 ? npc.queue.length : index, 0, run);
  }

  private expireDeadlines(npc: Npc): void {
    const late = (run: TaskRun) => run.deadline !== null && this.now > run.deadline;
    if (npc.active && late(npc.active)) {
      this.fail(npc, npc.active, 'deadline');
    }
    for (const run of npc.queue.filter(late)) {
      this.fail(npc, run, 'deadline');
    }
  }

  private selectTask(npc: Npc): void {
    const active = npc.active;
    for (const run of npc.queue) {
      if (active && run.definition.priority <= active.definition.priority) {
        return;
      }
      if (run.started || this.options.rules.test(run.definition.preconditions, this.context(npc, run))) {
        this.start(npc, run);
        return;
      }
    }
  }

  private start(npc: Npc, run: TaskRun): void {
    npc.queue.splice(npc.queue.indexOf(run), 1);
    const previous = npc.active;
    if (previous) {
      this.interrupt(npc, previous, run.id);
    }
    npc.active = run;
    this.options.facts.set(`${npc.id}.task`, run.id);
    this.switches.push({ tick: this.now, npc: npc.id, from: previous?.id ?? null, to: run.id, cause: run.cause });
    const resuming = run.started;
    run.started = true;
    this.emit(resuming ? 'task-resumed' : 'task-started', { npc: npc.id, task: run.id });
    if (resuming && !run.held.every((target) => this.reservations.claim(target, npc.id))) {
      this.fail(npc, run, 'lost-reservation');
    }
  }

  /** Makes way for a higher-priority task, following the task's `onInterrupt` rule. */
  private interrupt(npc: Npc, run: TaskRun, by: string): void {
    this.halt(npc, run);
    this.emit('task-interrupted', { npc: npc.id, task: run.id, by });
    const rule = run.definition.onInterrupt ?? 'resume';
    if (rule === 'abandon') {
      this.emit('task-abandoned', { npc: npc.id, task: run.id, reason: 'interrupted' });
      return;
    }
    if (rule === 'restart') {
      run.started = false;
      run.step = 0;
      run.held = [];
    }
    run.cause = `${rule} after ${by}`;
    this.insert(npc, run);
  }

  /** Stops the current step: a walker stops, a traveller ends up at the nearer end, and claims are let go. */
  private halt(npc: Npc, run: TaskRun): void {
    const trip = run.progress?.trip;
    if (trip && npc.place === null) {
      this.arrive(npc, this.now * 2 >= trip.departed + trip.arrives ? trip.to : trip.from);
    }
    npc.walker?.stop();
    this.reservations.releaseAll(npc.id);
    run.progress = null;
  }

  /** Removes a task whether it is active or queued. */
  private drop(npc: Npc, run: TaskRun, cause: string): void {
    if (npc.active !== run) {
      npc.queue.splice(npc.queue.indexOf(run), 1);
      return;
    }
    this.halt(npc, run);
    npc.active = null;
    this.options.facts.set(`${npc.id}.task`, null);
    this.switches.push({ tick: this.now, npc: npc.id, from: run.id, to: null, cause });
  }

  private fail(npc: Npc, run: TaskRun, reason: string): void {
    this.drop(npc, run, `failed: ${reason}`);
    this.emit('task-failed', { npc: npc.id, task: run.id, reason });
    if (run.definition.onFail !== undefined) {
      this.enqueue(npc, run.definition.onFail, `fallback from ${run.id} (${reason})`);
    }
  }

  private advance(npc: Npc, run: TaskRun): void {
    while (npc.active === run) {
      const step = run.definition.steps[run.step];
      if (step === undefined) {
        this.drop(npc, run, 'done');
        this.emit('task-done', { npc: npc.id, task: run.id });
        return;
      }
      run.progress ??= { startedAt: this.now };
      const result = this.runStep(npc, run, step, run.progress);
      if (result === 'waiting') {
        return;
      }
      if (result !== 'done') {
        this.fail(npc, run, result.failed);
        return;
      }
      run.step++;
      run.progress = null;
    }
  }

  private runStep(npc: Npc, run: TaskRun, step: StepDefinition, progress: StepProgress): StepResult {
    const now = this.now;
    const blocked = (timeoutMinutes: number | undefined, reason: string): StepResult =>
      timeoutMinutes !== undefined && now >= progress.startedAt + this.ticks(timeoutMinutes) ? { failed: reason } : 'waiting';

    switch (step.do) {
      case 'go':
        if (npc.offBlock) {
          return { failed: 'off-block' };
        }
        return npc.walker ? this.walkTo(npc, npc.walker, step.to, progress) : this.go(npc, step.to, progress);
      case 'approach': {
        if (npc.offBlock) {
          return { failed: 'off-block' };
        }
        const result = this.approach(npc, step.who, progress);
        return result === 'waiting' ? blocked(step.timeoutMinutes, 'timeout') : result;
      }
      case 'enter':
        this.enter(npc, step.at);
        return 'done';
      case 'exit':
        this.exit(npc);
        return 'done';
      case 'wait':
        progress.until ??= now + this.ticks(step.minutes);
        return now >= progress.until ? 'done' : 'waiting';
      case 'wait-until':
        return this.options.rules.test([step.condition], this.context(npc, run))
          ? 'done'
          : blocked(step.timeoutMinutes, 'timeout');
      case 'use':
        if (!progress.using) {
          if (!this.reservations.claim(step.target, npc.id)) {
            return blocked(step.timeoutMinutes, 'blocked');
          }
          progress.using = true;
          progress.until = now + this.ticks(step.minutes);
        }
        if (now < (progress.until as Tick)) {
          return 'waiting';
        }
        if (!run.held.includes(step.target)) {
          this.reservations.release(step.target, npc.id);
        }
        this.emit('npc-used', { npc: npc.id, target: step.target });
        return 'done';
      case 'reserve':
        if (!this.reservations.claim(step.target, npc.id)) {
          return blocked(step.timeoutMinutes, 'blocked');
        }
        if (!run.held.includes(step.target)) {
          run.held.push(step.target);
        }
        return 'done';
      case 'release':
        this.reservations.release(step.target, npc.id);
        run.held = run.held.filter((target) => target !== step.target);
        return 'done';
      case 'say':
        this.emit('npc-said', { npc: npc.id, line: step.line, ...(step.to === undefined ? {} : { to: step.to }) });
        return 'done';
      case 'effects':
        this.options.rules.apply(step.effects, this.context(npc, run));
        return 'done';
      default:
        throw new Error(`NPC "${npc.id}" task "${run.id}" has an unknown step "${(step as { do: string }).do}"`);
    }
  }

  /** Walks to a marker, or to the middle of an area unless already in it. */
  private walkTo(npc: Npc, walker: Walker, to: string, progress: StepProgress): StepResult {
    if (!progress.walking) {
      const grid = this.options.grid!;
      const marker = grid.map.markers.get(to);
      if (!marker && walker.place === to && walker.pose.climbing === null) {
        return 'done';
      }
      const from = walker.place;
      const target = this.spot(grid, to);
      if (!walker.routeTo(target)) {
        return { failed: 'no-way' };
      }
      progress.walking = true;
      if ((marker?.area ?? to) !== from) {
        this.emit('npc-departed', { npc: npc.id, from, to });
      }
    }
    this.walk(npc);
    return walker.walking ? 'waiting' : 'done';
  }

  /** Walks toward someone, routing afresh whenever they move, until close enough to talk. */
  private approach(npc: Npc, who: string, progress: StepProgress): StepResult {
    const walker = npc.walker;
    const target = this.npcs.has(who) ? this.npcs.get(who)!.walker : this.options.others?.(who);
    if (!walker) {
      return { failed: 'no-way' };
    }
    if (!target) {
      return { failed: 'gone' };
    }
    const grid = this.options.grid!;
    const spot = target.position;
    const reached = () => {
      const { position, pose } = walker;
      return (
        pose.climbing === null &&
        position.level === spot.level &&
        (spot.x - position.x) ** 2 + (spot.z - position.z) ** 2 <= approachRange ** 2 &&
        grid.canSee(position, spot)
      );
    };
    if (!reached()) {
      const { aim } = progress;
      if (!aim || aim.level !== spot.level || (aim.x - spot.x) ** 2 + (aim.z - spot.z) ** 2 > 0.25 || !walker.walking) {
        if (!walker.routeTo(spot)) {
          return { failed: 'no-way' };
        }
        if (!aim && target.place !== walker.place) {
          this.emit('npc-departed', { npc: npc.id, from: walker.place, to: target.place });
        }
        progress.aim = spot;
      }
      this.walk(npc);
    }
    if (!reached()) {
      return 'waiting';
    }
    walker.stop();
    walker.face(spot);
    return 'done';
  }

  private walk(npc: Npc): void {
    if (npc.walker && npc.budget > 0) {
      npc.budget = npc.walker.advance(npc.budget);
    }
  }

  private enter(npc: Npc, at: string): void {
    if (!npc.offBlock) return;
    npc.offBlock = false;
    if (this.options.grid) {
      npc.walker = this.spawn(npc, this.options.grid, at);
    }
    this.arrive(npc, npc.walker?.place ?? at);
  }

  private exit(npc: Npc): void {
    if (npc.offBlock) return;
    const from = npc.place;
    npc.offBlock = true;
    npc.walker = undefined;
    npc.place = null;
    this.options.facts.set(`${npc.id}.place`, null);
    this.emit('npc-left', { npc: npc.id, from });
  }

  private spawn(npc: Npc, grid: NavGrid, at: string): Walker {
    return new Walker({
      grid,
      at: this.spot(grid, at),
      onEnter: (place, from) => {
        npc.place = place;
        this.options.facts.set(`${npc.id}.place`, place);
        this.emit('npc-arrived', { npc: npc.id, place, from });
      },
    });
  }

  private spot(grid: NavGrid, id: string): NavPoint {
    const spot = grid.spot(id);
    if (!spot) {
      throw new Error(`No marker or area "${id}" on the map`);
    }
    return spot;
  }

  private go(npc: Npc, to: string, progress: StepProgress): StepResult {
    if (!progress.trip) {
      if (npc.place === to) {
        return 'done';
      }
      if (npc.place === null) {
        throw new Error(`NPC "${npc.id}" cannot set off while already travelling`);
      }
      const from = npc.place;
      progress.trip = { from, to, departed: this.now, arrives: this.now + this.ticks(this.options.travel(from, to)) };
      npc.place = null;
      this.options.facts.set(`${npc.id}.place`, null);
      this.emit('npc-departed', { npc: npc.id, from, to });
    }
    if (this.now < progress.trip.arrives) {
      return 'waiting';
    }
    this.arrive(npc, progress.trip.to);
    return 'done';
  }

  private arrive(npc: Npc, place: string): void {
    npc.place = place;
    this.options.facts.set(`${npc.id}.place`, place);
    this.emit('npc-arrived', { npc: npc.id, place });
  }
}
