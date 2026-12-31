import { Material3D, Model3D } from '@pixi/3d';
import type { AnimationState, Container3D, Scene3DSource } from '@pixi/3d';

import { hats, type NpcLook } from '../npc/types';
import type { WalkerPose } from '../sim/walker';
import { blockSizes, type BlockLadder } from './blockModel';
import { figurePose, type FigurePlacement } from './figurePose';

const fadeMs = 200;
/** The walk clip covers about 1.5 m a cycle, so it plays at walking pace and the feet don't slide. */
const walkStride = 1.5;
const hatNodes = { fedora: 'hatFedora', cap: 'hatCap' } as const;

export interface Figure {
  readonly model: Model3D;
  /** Stands between a walker's last two poses, blending into its walk while it moves. */
  place(walker: WalkerMotion, alpha: number, ladders: readonly BlockLadder[], deltaMs: number): FigurePlacement;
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
  /** A coat colour of its own, rather than the model's, and which hat to wear. */
  readonly look?: Partial<NpcLook>;
}

/** A person built from the shared figure model (technical spec section 10). */
export function createFigure({ source, parent, label, speed, look = {} }: FigureOptions): Figure {
  const model = new Model3D({ source, autoPlay: 'idle', label, parent });
  for (const hat of hats) {
    const node = model.getChildByLabel(hatNodes[hat], true);
    if (node) node.visible = hat === look.hat;
  }
  if (look.coat !== undefined) {
    model.materials = { coat: new Material3D({ baseColor: look.coat, roughness: 0.9 }) };
  }
  const idle: AnimationState | undefined = model.player?.getState('idle');
  const walk: AnimationState | undefined = model.player?.getState('walk');
  if (walk) {
    walk.weight = 0;
    walk.loop = true;
    walk.animationSpeed = speed / walkStride;
  }
  let walking = 0;

  return {
    model,
    place(walker, alpha, ladders, deltaMs) {
      const placed = figurePose(walker.previous, walker.pose, alpha, ladders);
      model.position.set(placed.x, placed.y + blockSizes.lift, placed.z);
      model.rotation.y = placed.yaw;

      const step = deltaMs / fadeMs;
      walking = Math.min(1, Math.max(0, walking + (walker.moving ? step : -step)));
      if (idle && walk) {
        if (walking > 0 && !walk.playing) walk.gotoAndPlay(0);
        if (walking < 1 && !idle.playing) idle.gotoAndPlay(0);
        walk.weight = walking;
        idle.weight = 1 - walking;
        if (walking === 0) walk.stop();
        if (walking === 1) idle.stop();
      }
      return placed;
    },
  };
}
