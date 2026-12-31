import { Material3D, Model3D } from '@pixi/3d';
import type { AnimationState, Container3D, Scene3DSource } from '@pixi/3d';

import type { FigureLook } from '../persist/appearance';
import type { WalkerPose } from '../sim/walker';
import { blockSizes, type BlockLadder } from './blockModel';
import { figurePose, type FigurePlacement } from './figurePose';

const fadeMs = 200;
/** The walk clip covers about 1.5 m a cycle, so it plays at walking pace and the feet don't slide. */
const walkStride = 1.5;

export interface Figure {
  readonly model: Model3D;
  /** Changes what they wear. */
  dress(look: FigureLook): void;
  /**
   * Stands between a walker's last two poses, blending into its walk while it moves, or into
   * gestures while it stands talking.
   */
  place(
    walker: WalkerMotion,
    alpha: number,
    ladders: readonly BlockLadder[],
    deltaMs: number,
    talking?: boolean,
  ): FigurePlacement;
}

export interface WalkerMotion {
  readonly previous: WalkerPose;
  readonly pose: WalkerPose;
  readonly moving: boolean;
}

export interface FigureOptions {
  readonly source: Scene3DSource;
  readonly parent: Container3D;
  readonly label: string;
  /** Metres walked per second, which sets the pace of the walk clip. */
  readonly speed: number;
  readonly look?: FigureLook;
}

/** Which of the model's optional meshes a look wears. */
const wornParts = (look: FigureLook): Record<string, boolean> => ({
  hatFedora: look.hat === 'fedora',
  hatCap: look.hat === 'cap',
  hatBowler: look.hat === 'bowler',
  hatCloche: look.hat === 'cloche',
  hairShort: look.hair === 'short',
  hairBob: look.hair === 'bob',
  hairBun: look.hair === 'bun',
  hairLong: look.hair === 'long',
  hairCurls: look.hair === 'curls',
  hairQuiff: look.hair === 'quiff',
  hairPonytail: look.hair === 'ponytail',
  belly: !!look.belly,
  body: !look.curved,
  bodyCurved: !!look.curved,
  glasses: !!look.glasses,
  moustache: !!look.moustache,
  overcoat: look.outfit === 'overcoat',
  dress: look.outfit === 'dress',
  tie: look.accent !== undefined,
});

/** A person built from the shared figure model (technical spec section 10). */
export function createFigure({ source, parent, label, speed, look = {} }: FigureOptions): Figure {
  const model = new Model3D({ source, autoPlay: 'idle', label, parent });
  const dress = (next: FigureLook): void => {
    for (const [name, worn] of Object.entries(wornParts(next))) {
      const node = model.getChildByLabel(name, true);
      if (node) node.visible = worn;
    }
    const colors = Object.entries({ coat: next.coat, skin: next.skin, accent: next.accent }).filter(
      (entry): entry is [string, number] => entry[1] !== undefined,
    );
    model.materials = colors.length
      ? Object.fromEntries(colors.map(([name, color]) => [name, new Material3D({ baseColor: color, roughness: 0.9 })]))
      : undefined;
    const width = next.width ?? 1;
    model.scale.set(width, next.height ?? 1, width);
  };
  dress(look);
  const idle: AnimationState | undefined = model.player?.getState('idle');
  const walk: AnimationState | undefined = model.player?.getState('walk');
  if (walk) {
    walk.weight = 0;
    walk.loop = true;
    walk.animationSpeed = speed / walkStride;
  }
  const talk: AnimationState | undefined = model.player?.getState('talk');
  if (talk) {
    talk.weight = 0;
    talk.loop = true;
  }
  let walking = 0;
  let gesturing = 0;
  const blend = (state: AnimationState, weight: number): void => {
    if (weight > 0 && !state.playing) state.gotoAndPlay(0);
    state.weight = weight;
    if (weight === 0) state.stop();
  };

  return {
    model,
    dress,
    place(walker, alpha, ladders, deltaMs, talking = false) {
      const placed = figurePose(walker.previous, walker.pose, alpha, ladders);
      model.position.set(placed.x, placed.y + blockSizes.lift, placed.z);
      model.rotation.y = placed.yaw;

      const step = deltaMs / fadeMs;
      walking = Math.min(1, Math.max(0, walking + (walker.moving ? step : -step)));
      gesturing = Math.min(1, Math.max(0, gesturing + (talking ? step : -step)));
      if (idle && walk && talk) {
        const standing = 1 - walking;
        blend(walk, walking);
        blend(talk, standing * gesturing);
        blend(idle, standing * (1 - gesturing));
      }
      return placed;
    },
  };
}
