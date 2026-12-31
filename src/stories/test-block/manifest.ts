import type { StoryManifest } from '../../engine/loader/types';
import { level } from './level';

/** A one-level story that proves the engine is not tied to the Sixpenny Block. */
export const manifest: StoryManifest = {
  id: 'test-block',
  levels: [level],
};
