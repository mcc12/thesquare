import { clueLearned } from '../events/coreRules';
import type { ResolvedLevel } from '../loader/types';
import { detectiveId } from '../sim/detective';
import type { World } from '../sim/world';
import type { Notebook, NoteEntry } from './notebook';

/**
 * Writes what the detective perceives into the notebook. Call `record` after each world step. The
 * world is rebuilt every loop, so the notebook stays outside it.
 */
export class NotebookRecorder {
  private world: World | null = null;
  private cursor = 0;

  constructor(
    private readonly notebook: Notebook,
    private readonly level: ResolvedLevel,
    /** Told of each clue and deduction the first time it is learned, by its message ID. */
    private readonly onLearn: (text: string) => void = () => {},
  ) {}

  /** Records the tick just run. Returns the keys of any clues and deductions newly learned. */
  record(world: World, loop: number): NoteEntry['key'][] {
    if (world !== this.world) {
      this.world = world;
      this.cursor = 0;
    }
    const tick = world.elapsed - 1;
    const learned: string[] = [];
    const log = world.events.log;
    for (; this.cursor < log.length; this.cursor++) {
      const { type, payload, tick: at } = log[this.cursor];
      if (type === 'heard' && payload.by === detectiveId && typeof payload.line === 'string') {
        const from = String(payload.from);
        this.notebook.hear(loop, from, payload.line, String(world.facts.get(`${from}.place`)), at);
      } else if (type === clueLearned) {
        const clue = this.level.clues.find((item) => item.id === payload.clue);
        if (clue && this.notebook.learn(loop, 'clue', clue.id, clue.text, at)) {
          learned.push(clue.id);
          this.onLearn(clue.text);
        }
      }
    }

    for (const id of world.npcs.ids) {
      if (!world.perception?.sees(detectiveId, id)) continue;
      const place = world.facts.get(`${id}.place`);
      if (typeof place === 'string') {
        this.notebook.sight(loop, id, place, tick);
      }
    }

    if (learned.length > 0) {
      for (const deduction of this.notebook.deduce(loop, this.level.deductions, tick)) {
        learned.push(deduction.id);
        this.onLearn(deduction.text);
      }
    }
    return learned;
  }
}
