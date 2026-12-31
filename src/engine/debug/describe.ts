import type { NpcReport } from '../npc/controller';
import type { StepDefinition } from '../npc/types';

function describeStep(step: StepDefinition): string {
  switch (step.do) {
    case 'go':
      return `go ${step.to}`;
    case 'approach':
      return `approach ${step.who}`;
    case 'enter':
      return `enter ${step.at}`;
    case 'wait':
      return `wait ${step.minutes}m`;
    case 'wait-until':
      return `wait-until ${Object.values(step.condition).join(' ')}`;
    case 'use':
    case 'reserve':
    case 'release':
      return `${step.do} ${step.target}`;
    case 'say':
      return `say ${step.line}`;
    default:
      return step.do;
  }
}

/** A few lines on one NPC: the task and step, why it is running, and what is waiting. */
export function describeNpc(id: string, { place, active, queued }: NpcReport): string {
  const lines = [`${id} @ ${place ?? 'off block'}`];
  if (active) {
    const step = active.steps[active.step];
    lines.push(
      `  ${active.task} ${Math.min(active.step + 1, active.steps.length)}/${active.steps.length}: ${step ? describeStep(step) : 'done'}`,
      `  why: ${active.cause}`,
    );
  } else {
    lines.push('  idle');
  }
  for (const { task, cause } of queued) lines.push(`  then ${task} (${cause})`);
  return lines.join('\n');
}
