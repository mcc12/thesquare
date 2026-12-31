import type { EventPattern } from '../events/events';
import type { ConditionSpec, EffectSpec, RuleContext } from '../events/rules';
import type { Tick } from '../sim/time';

/**
 * One thing a task does (technical spec section 6.1, "actions"). Durations are in game minutes.
 * With a map, `go` walks to an area or marker; without one, it is a timed trip between places.
 */
export type StepDefinition =
  | { readonly do: 'go'; readonly to: string }
  /** Walks up to someone, following them if they move. Fails if they leave the block. */
  | { readonly do: 'approach'; readonly who: string; readonly timeoutMinutes?: number }
  /** Comes onto the block at a spot. Nothing happens if already on it. */
  | { readonly do: 'enter'; readonly at: string }
  /** Leaves the block from wherever they are. */
  | { readonly do: 'exit' }
  | { readonly do: 'wait'; readonly minutes: number }
  /** Waits until the condition holds. Without a timeout it may wait for the rest of the loop. */
  | { readonly do: 'wait-until'; readonly condition: ConditionSpec; readonly timeoutMinutes?: number }
  /** Claims `target`, uses it for a while, then lets go. Waits while someone else holds it. */
  | { readonly do: 'use'; readonly target: string; readonly minutes: number; readonly timeoutMinutes?: number }
  /** Claims `target` until a `release` step or the end of the task. */
  | { readonly do: 'reserve'; readonly target: string; readonly timeoutMinutes?: number }
  | { readonly do: 'release'; readonly target: string }
  /** Says a line, by message ID. Emits `npc-said`. */
  | { readonly do: 'say'; readonly line: string; readonly to?: string }
  | { readonly do: 'effects'; readonly effects: readonly EffectSpec[] };

export type StepKind = StepDefinition['do'];

/** What happens to a task when a higher-priority task takes over. */
export type InterruptRule = 'resume' | 'restart' | 'abandon';

export interface TaskDefinition {
  /** Higher wins. Suggested bands: routine 10, errand 30, reaction 60, danger 90. */
  readonly priority: number;
  readonly steps: readonly StepDefinition[];
  /** Checked before the task first starts. Until they hold, the task waits in the queue. */
  readonly preconditions?: readonly ConditionSpec[];
  /** Defaults to `resume`, which carries on from the step that was interrupted. */
  readonly onInterrupt?: InterruptRule;
  /** A task of the same NPC to queue if this one fails. */
  readonly onFail?: string;
  /** A clock time. A task not finished by then fails. */
  readonly deadline?: string;
}

/** Releases a task once per loop: at a clock time, or a number of game minutes after an event. */
export type ScheduleEntry =
  | { readonly task: string; readonly at: string }
  | { readonly task: string; readonly after: { readonly event: EventPattern; readonly minutes?: number } };

/** How an NPC is told apart on screen. Nothing marks who matters to the story (spec section 6.6). */
export interface NpcLook {
  /** Coat colour, as 0xrrggbb. */
  readonly coat: number;
  readonly hat?: Hat;
}

export const hats = ['fedora', 'cap', 'bowler', 'cloche'] as const;
export type Hat = (typeof hats)[number];

export interface NpcDefinition {
  readonly id: string;
  /** Where the NPC is when the loop starts, or null if they are not on the block yet. */
  readonly place: string | null;
  readonly look?: NpcLook;
  readonly tasks: Readonly<Record<string, TaskDefinition>>;
  readonly schedule: readonly ScheduleEntry[];
}

/** A change of an NPC's active task, and why, so "why is he here?" always has an answer. */
export interface TaskSwitch {
  readonly tick: Tick;
  readonly npc: string;
  readonly from: string | null;
  readonly to: string | null;
  readonly cause: string;
}

/** What rules may ask of the NPC system. */
export interface NpcCommands {
  /** Queues a task. Returns false if the NPC is already doing it or has it queued. */
  addTask(npc: string, task: string, cause: string): boolean;
  /** Drops a task, active or queued. Returns false if the NPC was not doing it. */
  cancelTask(npc: string, task: string, cause: string): boolean;
}

/** What rules may ask of perception. */
export interface Senses {
  /** Whether `by` can see `who` now. */
  sees(by: string, who: string): boolean;
}

export interface NpcRuleContext extends RuleContext {
  readonly npcs: NpcCommands;
  readonly senses: Senses;
}

/** Travel time between two places, in game minutes. */
export type TravelTime = (from: string, to: string) => number;
