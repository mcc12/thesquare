import type { ConversationDefinition } from '../dialogue/types';
import type { EventPattern } from '../events/events';
import type { ConditionSpec, RuleRegistry } from '../events/rules';
import type { TriggerDefinition } from '../events/triggers';
import type { BlockMap, MapDefinition } from '../nav/map';
import type { Deduction } from '../notebook/notebook';
import type { NpcDefinition, NpcRuleContext, ScheduleEntry } from '../npc/types';
import type { Facts } from '../sim/facts';
import type { TimeScale } from '../sim/time';

/** Outcome flags carried from one level to the next, such as `{ salAlive: true }`. */
export type FlagValues = Readonly<Record<string, boolean>>;

/** Data included only when every listed flag has the given value. */
export interface Variant {
  readonly ifFlags?: FlagValues;
}

export interface LoopSettings {
  /** Events that resolve the crime, one way or another. The first to happen starts the aftermath. */
  readonly endsAfter: readonly EventPattern[];
  /** Game minutes the loop runs on after the crime resolves. */
  readonly aftermathMinutes: number;
  /** Game minutes from the start after which the loop resets, however far the crime has got. */
  readonly hardLimitMinutes: number;
  /** Checked on the world when the loop ends. All must hold to win. */
  readonly win: readonly ConditionSpec[];
}

export interface Route {
  readonly from: string;
  readonly to: string;
  readonly minutes: number;
}

/** Travel times in game minutes. Routes work both ways; any other trip takes the default. */
export interface TravelSettings {
  readonly defaultMinutes: number;
  readonly routes?: readonly Route[];
}

export type LevelScheduleEntry = ScheduleEntry & Variant;

export interface LevelNpc extends Omit<NpcDefinition, 'schedule'>, Variant {
  readonly schedule: readonly LevelScheduleEntry[];
}

/** Something the detective can learn, added to the notebook by the `learn` effect. */
export interface ClueDefinition {
  readonly id: string;
  /** A message ID. */
  readonly text: string;
}

/** Something the detective can carry until the loop resets, gained by the `give-item` effect. */
export interface ItemDefinition {
  readonly id: string;
  /** A message ID. */
  readonly name: string;
}

/**
 * One level of a story, as data (technical spec section 4.1). Places, NPCs, schedule entries,
 * triggers, conversations, items, clues and deductions may depend on flags from the previous level
 * through `ifFlags`.
 */
export interface LevelDefinition {
  readonly id: string;
  readonly seed: number | string;
  /** The clock time when the loop starts, and how many ticks make a game minute. */
  readonly time: { readonly start: string; readonly ticksPerMinute: number };
  readonly loop: LoopSettings;
  readonly flags?: {
    /** Flags from the previous level that this level depends on. */
    readonly uses?: readonly string[];
    /** Flags for the next level, each true when all its conditions hold as a won loop ends. */
    readonly exports?: Readonly<Record<string, readonly ConditionSpec[]>>;
  };
  /** The block, drawn floor by floor. With a map, every place must be one of its areas. */
  readonly map?: MapDefinition;
  readonly places: readonly (Variant & { readonly id: string })[];
  readonly travel: TravelSettings;
  readonly facts?: Facts;
  /** Facts that replace or add to `facts` when their flags match, applied in order. */
  readonly factVariants?: readonly { readonly ifFlags: FlagValues; readonly facts: Facts }[];
  readonly npcs: readonly LevelNpc[];
  readonly triggers?: readonly (TriggerDefinition & Variant)[];
  readonly conversations?: readonly (ConversationDefinition & Variant)[];
  readonly items?: readonly (ItemDefinition & Variant)[];
  readonly clues?: readonly (ClueDefinition & Variant)[];
  /** Made by the notebook once every clue or deduction in `needs` is held. */
  readonly deductions?: readonly (Deduction & Variant)[];
}

/** A level with its variants chosen for a set of flags, ready to build a world from. */
export interface ResolvedLevel {
  readonly id: string;
  readonly seed: number | string;
  readonly time: TimeScale;
  readonly loop: LoopSettings;
  /** The flags it was resolved with. */
  readonly flags: FlagValues;
  readonly exports: Readonly<Record<string, readonly ConditionSpec[]>>;
  readonly map?: BlockMap;
  readonly places: readonly string[];
  readonly travel: TravelSettings;
  readonly facts: Facts;
  readonly npcs: readonly NpcDefinition[];
  readonly triggers: readonly TriggerDefinition[];
  readonly conversations: readonly ConversationDefinition[];
  readonly items: readonly ItemDefinition[];
  readonly clues: readonly ClueDefinition[];
  readonly deductions: readonly Deduction[];
}

/** A story package: its levels in order, and any rules of its own. */
export interface StoryManifest {
  readonly id: string;
  readonly levels: readonly LevelDefinition[];
  /** Registers conditions and effects the story needs beyond the engine's own. */
  readonly rules?: (registry: RuleRegistry<NpcRuleContext>) => void;
}

export type LoadResult =
  | { readonly ok: true; readonly level: ResolvedLevel }
  | { readonly ok: false; readonly errors: readonly string[] };
