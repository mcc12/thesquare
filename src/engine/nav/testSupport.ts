import type { MapDefinition } from './map';

/**
 * A shop with a cellar on a street, matching the test level's places. The stair markers are
 * above each other.
 */
export const smallMap = (): MapDefinition => ({
  cellSize: 1,
  storeyHeight: 3,
  legend: {
    s: { area: 'street' },
    S: { area: 'street', marker: 'start' },
    h: { area: 'shop' },
    '1': { area: 'shop', marker: 'shop-stair' },
    c: { area: 'cellar' },
    '2': { area: 'cellar', marker: 'cellar-stair' },
  },
  floors: [
    {
      level: 0,
      rows: [
        '#######',
        '#hhh1h#',
        '#hhhhh=',
        '###+###',
        'sssSsss',
      ],
    },
    {
      level: -1,
      rows: [
        '#######',
        '#ccc2c#',
        '#ccccc#',
        '#######',
        '       ',
      ],
    },
  ],
  links: [{ id: 'shop-stair', kind: 'stair', between: ['shop-stair', 'cellar-stair'] }],
  buildings: [{ id: 'shop', storeys: 2, areas: ['shop', 'cellar'] }],
  start: { marker: 'start', facing: 'north' },
});
