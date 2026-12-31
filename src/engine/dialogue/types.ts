import type { ConditionSpec, EffectSpec } from '../events/rules';

/** Something the detective can say. Shown only while the notebook and world allow it. */
export interface DialogueOption {
  /** A message ID. */
  readonly text: string;
  /** Clues or deductions the notebook must hold. */
  readonly needs?: readonly string[];
  /** World conditions that must hold. */
  readonly when?: readonly ConditionSpec[];
  /** Game minutes choosing it takes, shown before the player commits. */
  readonly minutes?: number;
  readonly effects?: readonly EffectSpec[];
  /** The node that follows. Without one, the conversation ends. */
  readonly next?: string;
}

export interface DialogueNode {
  /** What the other person says: a message ID. */
  readonly line: string;
  readonly options?: readonly DialogueOption[];
}

/**
 * Talking to one person, as data (technical spec section 7). The first conversation listed for
 * someone whose conditions hold is the one offered.
 */
export interface ConversationDefinition {
  readonly id: string;
  /** The NPC the detective talks to. */
  readonly with: string;
  readonly when?: readonly ConditionSpec[];
  readonly start: string;
  readonly nodes: Readonly<Record<string, DialogueNode>>;
}
