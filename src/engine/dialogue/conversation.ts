import type { ResolvedLevel } from '../loader/types';
import type { Notebook } from '../notebook/notebook';
import type { NotebookRecorder } from '../notebook/recorder';
import { detectiveId } from '../sim/detective';
import { minutesToTicks, type Tick } from '../sim/time';
import type { World } from '../sim/world';
import type { ConversationDefinition, DialogueNode, DialogueOption } from './types';

/** How near the detective must be to talk to someone, in metres. */
export const talkRange = 2.5;

/** The conversation someone would have now, if any. */
export function conversationWith(level: ResolvedLevel, world: World, npc: string): ConversationDefinition | undefined {
  return level.conversations.find((item) => item.with === npc && world.peek(item.when ?? [], `conversation ${item.id}`));
}

/** Whether the detective can talk to someone now: near, in sight, and with something to say. */
export function canTalk(level: ResolvedLevel, world: World, npc: string): boolean {
  const { detective, perception } = world;
  const body = world.npcs.body(npc);
  if (!detective || !body || !perception?.sees(detectiveId, npc)) return false;
  const a = detective.position;
  const b = body.position;
  return (
    a.level === b.level &&
    (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= talkRange ** 2 &&
    conversationWith(level, world, npc) !== undefined
  );
}

/** The person nearest the detective that they can talk to. */
export function talkableNpc(level: ResolvedLevel, world: World): string | null {
  const from = world.detective?.position;
  if (!from) return null;
  let nearest: { id: string; distance: number } | null = null;
  for (const id of world.npcs.ids) {
    if (!canTalk(level, world, id)) continue;
    const { x, z } = world.npcs.body(id)!.position;
    const distance = (x - from.x) ** 2 + (z - from.z) ** 2;
    if (!nearest || distance < nearest.distance) nearest = { id, distance };
  }
  return nearest?.id ?? null;
}

export interface ConversationOptions {
  readonly level: ResolvedLevel;
  readonly world: World;
  readonly notebook: Notebook;
  readonly recorder: NotebookRecorder;
  readonly loop: number;
  /** Runs the game on by this many ticks, for options that take time. False if the loop ended. */
  readonly pass: (ticks: Tick) => boolean;
}

/**
 * One conversation under way. Time stands still throughout, except what an option costs. What
 * the other person says is heard like any other line, so it lands in the notebook.
 */
export class Conversation {
  private node: DialogueNode | null = null;

  constructor(
    readonly definition: ConversationDefinition,
    private readonly options: ConversationOptions,
  ) {
    this.options.world.input({ type: 'stop' });
    this.enter(definition.start);
  }

  get npc(): string {
    return this.definition.with;
  }

  /** What they are saying, as a message ID, or null once the conversation is over. */
  get line(): string | null {
    return this.node?.line ?? null;
  }

  /** What the detective can say back now. */
  choices(): readonly DialogueOption[] {
    const { notebook, world } = this.options;
    return (this.node?.options ?? []).filter(
      (option) => (option.needs ?? []).every((key) => notebook.knows(key)) && world.peek(option.when ?? [], this.cause),
    );
  }

  choose(option: DialogueOption): void {
    if (!this.node) return;
    const { world, pass } = this.options;
    world.apply(option.effects ?? [], this.cause);
    this.settle();
    let ongoing = true;
    if (option.minutes) {
      const ticks = minutesToTicks(world.level.time, option.minutes);
      world.npcs.hold(this.npc, world.elapsed + ticks);
      ongoing = pass(ticks);
    }
    if (ongoing && option.next !== undefined) this.enter(option.next);
    else this.node = null;
  }

  private get cause(): string {
    return `conversation ${this.definition.id}`;
  }

  private enter(id: string): void {
    this.node = this.definition.nodes[id];
    const { world } = this.options;
    world.events.emit('heard', { by: detectiveId, from: this.npc, line: this.node.line, to: detectiveId });
    this.settle();
  }

  /** Handles what was just said or done at once, so the next choices reflect what was learned. */
  private settle(): void {
    const { world, recorder, loop } = this.options;
    world.events.process(world.elapsed);
    recorder.record(world, loop);
  }
}
