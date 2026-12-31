import { defineCoreRules } from '../events/coreRules';
import { RuleRegistry } from '../events/rules';
import { defineNpcRules } from '../npc/npcRules';
import type { NpcRuleContext } from '../npc/types';
import { resolveLevel } from './resolve';
import type { FlagValues, LevelDefinition, LoadResult, ResolvedLevel, StoryManifest } from './types';
import { validateLevel } from './validate';

/** The engine's conditions and effects, then the story's own. */
export function createRuleRegistry(story?: Pick<StoryManifest, 'rules'>): RuleRegistry<NpcRuleContext> {
  const rules = defineNpcRules(defineCoreRules(new RuleRegistry<NpcRuleContext>()));
  story?.rules?.(rules);
  return rules;
}

export interface LoadOptions {
  readonly rules: RuleRegistry<NpcRuleContext>;
  /** Flags exported by the previous level. Every flag in `flags.uses` needs a value. */
  readonly flags?: FlagValues;
}

/** Validates a level, then resolves it for the flags from the previous level. */
export function loadLevel(level: unknown, options: LoadOptions): LoadResult {
  const errors = validateLevel(level, options.rules);
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  const definition = level as LevelDefinition;
  const given = options.flags ?? {};
  const uses = definition.flags?.uses ?? [];
  const missing = uses.filter((flag) => typeof given[flag] !== 'boolean');
  if (missing.length > 0) {
    return { ok: false, errors: missing.map((flag) => `flags: needs a value for "${flag}" from the previous level`) };
  }
  const flags = Object.fromEntries(uses.map((flag) => [flag, given[flag]]));
  return { ok: true, level: resolveLevel(definition, flags) };
}

/** Like `loadLevel`, but throws with every error listed. */
export function loadLevelOrThrow(level: unknown, options: LoadOptions): ResolvedLevel {
  const result = loadLevel(level, options);
  if (!result.ok) {
    const id = typeof (level as { id?: unknown } | null)?.id === 'string' ? ` "${(level as { id: string }).id}"` : '';
    throw new Error(`Level${id} has errors:\n${result.errors.map((error) => `  ${error}`).join('\n')}`);
  }
  return result.level;
}

/** Types a level written in TypeScript, so editors catch mistakes as they are typed. */
export const defineLevel = (level: LevelDefinition): LevelDefinition => level;
