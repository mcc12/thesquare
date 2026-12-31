import { defineLevel } from '../../engine/loader/load';

/**
 * A tiny level for testing the engine, unrelated to the Sixpenny Block. At 23:10 the fixer fetches
 * a device from a crate in the alley, then plants it in the cellar. Twenty minutes after it is armed
 * it explodes. Reported early enough, the constable catches him in the alley and the device is
 * seized. The grocer's routine is noise.
 *
 * The detective's actions are applied as effects by tests until interactions exist:
 * - `npc-add-task` of a `chat` task keeps someone talking, delaying what they were about to do
 * - emitting `fixer-reported` sends the constable to wait for the fixer in the alley
 */
export const level = defineLevel({
  id: 'test-block',
  seed: 'test-block',
  time: { start: '23:00', ticksPerMinute: 100 },
  loop: {
    endsAfter: [{ type: 'device-explodes' }, { type: 'device-safe' }],
    aftermathMinutes: 4,
    hardLimitMinutes: 60,
    win: [
      { type: 'fact', key: 'device.state', equals: 'safe' },
      { type: 'fact', key: 'fixer.detained', equals: true },
    ],
  },
  places: [{ id: 'street' }, { id: 'shop' }, { id: 'alley' }, { id: 'cellar' }],
  travel: {
    defaultMinutes: 2,
    routes: [
      { from: 'street', to: 'shop', minutes: 1 },
      { from: 'street', to: 'alley', minutes: 1 },
      { from: 'alley', to: 'cellar', minutes: 1 },
    ],
  },
  facts: { 'device.state': 'hidden', 'fixer.detained': false, 'shop.open': false },
  npcs: [
    {
      id: 'fixer',
      place: 'street',
      tasks: {
        fetch: {
          priority: 50,
          steps: [
            { do: 'go', to: 'alley' },
            { do: 'use', target: 'crate', minutes: 2 },
            {
              do: 'effects',
              effects: [
                { type: 'set-fact', key: 'device.state', value: 'collected' },
                { type: 'emit', event: 'device-collected' },
              ],
            },
          ],
        },
        plant: {
          priority: 50,
          steps: [
            { do: 'go', to: 'cellar' },
            { do: 'use', target: 'boiler', minutes: 3 },
            {
              do: 'effects',
              effects: [
                { type: 'set-fact', key: 'device.state', value: 'armed' },
                { type: 'emit', event: 'device-armed' },
              ],
            },
          ],
        },
        chat: { priority: 60, steps: [{ do: 'wait', minutes: 5 }] },
      },
      schedule: [
        { task: 'fetch', at: '23:10' },
        { task: 'plant', after: { event: { type: 'device-collected' }, minutes: 1 } },
      ],
    },
    {
      id: 'grocer',
      place: 'street',
      tasks: {
        open: {
          priority: 20,
          steps: [
            { do: 'go', to: 'shop' },
            { do: 'effects', effects: [{ type: 'set-fact', key: 'shop.open', value: true }] },
          ],
        },
        sweep: {
          priority: 20,
          steps: [
            { do: 'go', to: 'street' },
            { do: 'wait', minutes: 5 },
            { do: 'go', to: 'shop' },
          ],
        },
        chat: { priority: 30, steps: [{ do: 'wait', minutes: 3 }] },
      },
      schedule: [
        { task: 'open', at: '23:00' },
        { task: 'sweep', at: '23:20' },
      ],
    },
    {
      id: 'constable',
      place: 'street',
      tasks: {
        patrol: {
          priority: 10,
          steps: [
            { do: 'go', to: 'alley' },
            { do: 'wait', minutes: 3 },
            { do: 'go', to: 'street' },
            { do: 'wait', minutes: 3 },
          ],
        },
        arrest: {
          priority: 90,
          steps: [
            { do: 'go', to: 'alley' },
            { do: 'wait-until', condition: { type: 'fact', key: 'fixer.place', equals: 'alley' }, timeoutMinutes: 15 },
            {
              do: 'effects',
              effects: [
                { type: 'set-fact', key: 'fixer.detained', value: true },
                { type: 'npc-cancel-task', npc: 'fixer', task: 'fetch' },
                { type: 'npc-cancel-task', npc: 'fixer', task: 'plant' },
                { type: 'emit', event: 'fixer-detained' },
              ],
            },
          ],
        },
      },
      schedule: [
        { task: 'patrol', at: '23:00' },
        { task: 'patrol', at: '23:30' },
        { task: 'arrest', after: { event: { type: 'fixer-reported' } } },
      ],
    },
  ],
  triggers: [
    { id: 'fuse', when: { type: 'device-armed' }, then: [{ type: 'emit', event: 'fuse-burnt', afterMinutes: 20 }] },
    {
      id: 'explode',
      when: { type: 'fuse-burnt' },
      if: [{ type: 'fact', key: 'device.state', equals: 'armed' }],
      then: [
        { type: 'set-fact', key: 'device.state', value: 'exploded' },
        { type: 'emit', event: 'device-explodes' },
      ],
    },
    {
      id: 'seize',
      when: { type: 'fixer-detained' },
      if: [{ type: 'fact', key: 'device.state', notEquals: 'armed' }],
      then: [
        { type: 'set-fact', key: 'device.state', value: 'safe' },
        { type: 'emit', event: 'device-safe' },
      ],
    },
  ],
});
