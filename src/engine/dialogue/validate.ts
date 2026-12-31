import { expectFields, expectList, expectNumber, expectObject, expectText, isFields, type Fields, type Validator } from '../events/rules';

/** Checks one conversation: who it is with, its conditions, and every node and option. */
export function validateConversation(conversation: Fields, check: Validator): void {
  expectFields(conversation, check, ['id', 'with', 'when', 'start', 'nodes']);
  expectText(conversation, check, 'id');
  expectText(conversation, check, 'with', { kind: 'npc' });
  expectConditions(conversation, check);

  const nodes = expectObject(conversation, check, 'nodes') ?? {};
  const nodeExists = (id: unknown): boolean => typeof id === 'string' && Object.hasOwn(nodes, id);
  expectText(conversation, check, 'start');
  if (typeof conversation.start === 'string' && conversation.start !== '' && !nodeExists(conversation.start)) {
    check.error('start', `no node "${conversation.start}"`);
  }

  for (const [id, node] of Object.entries(nodes)) {
    const nested = check.at('nodes').at(id);
    if (!isFields(node)) {
      check.at('nodes').error(id, 'must be an object');
      continue;
    }
    expectFields(node, nested, ['line', 'options']);
    expectText(node, nested, 'line');
    expectList(node, nested, 'options', { optional: true }).forEach((option, index) => {
      if (!isFields(option)) {
        nested.error(`options[${index}]`, 'must be an object');
        return;
      }
      const inner = nested.at(`options[${index}]`);
      expectFields(option, inner, ['text', 'needs', 'when', 'minutes', 'effects', 'next']);
      expectText(option, inner, 'text');
      expectList(option, inner, 'needs', { optional: true }).forEach((key, at) => {
        if (typeof key !== 'string' || !inner.knows('note', key)) {
          inner.error(`needs[${at}]`, `no clue or deduction "${String(key)}"`);
        }
      });
      expectConditions(option, inner);
      expectNumber(option, inner, 'minutes', { optional: true, min: 0 });
      expectList(option, inner, 'effects', { optional: true }).forEach((spec, at) => inner.effect(spec, `effects[${at}]`));
      if (option.next !== undefined && !nodeExists(option.next)) {
        inner.error('next', `no node "${String(option.next)}"`);
      }
    });
  }
}

function expectConditions(spec: Fields, check: Validator): void {
  expectList(spec, check, 'when', { optional: true }).forEach((condition, index) => check.condition(condition, `when[${index}]`));
}
