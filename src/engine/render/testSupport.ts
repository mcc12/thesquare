import type { MapDefinition } from '../nav/map';

/**
 * A two-storey shop drawn only at street level: a window and a door at the front, a partition
 * with a door to the back room, and a stair from the back room east down to a cellar.
 */
export const shopMap = (): MapDefinition => ({
  cellSize: 1,
  storeyHeight: 3,
  legend: {
    s: { area: 'street' },
    S: { area: 'street', marker: 'start' },
    h: { area: 'shop' },
    b: { area: 'back' },
    '1': { area: 'back', marker: 'stair-head' },
    c: { area: 'cellar' },
    '2': { area: 'cellar', marker: 'stair-foot' },
  },
  floors: [
    {
      level: 0,
      rows: [
        'ssssSssss',
        '#=#+#####',
        '#hhh#bbb#',
        '#hhh+1  #',
        '#hhh#bbb#',
        '#########',
      ],
    },
    {
      level: -1,
      rows: [
        '         ',
        '    #####',
        '    #ccc#',
        '    #c#2#',
        '    #ccc#',
        '    #####',
      ],
    },
  ],
  links: [{ id: 'cellar-stair', kind: 'stair', between: ['stair-head', 'stair-foot'] }],
  buildings: [{ id: 'shop', storeys: 2, areas: ['shop', 'back', 'cellar'] }],
  start: { marker: 'start', facing: 'south' },
});
