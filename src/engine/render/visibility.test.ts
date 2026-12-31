import { describe, expect, it } from 'vitest';

import { parseMap } from '../nav/map';
import { isDrawn } from './visibility';

const map = parseMap({
  cellSize: 1,
  storeyHeight: 3,
  legend: {
    s: { area: 'street' },
    S: { area: 'street', marker: 'start' },
    h: { area: 'shop' },
    b: { area: 'booth' },
    r: { area: 'roof' },
  },
  floors: [
    { level: 0, rows: ['Sssssss', '###s###', '#h#s#b#', '###s###'] },
    { level: 1, rows: ['       ', '###    ', '#r#    ', '###    '] },
  ],
  buildings: [
    { id: 'shop', storeys: 1, areas: ['shop', 'roof'] },
    { id: 'booth', storeys: 1, areas: ['booth'], glazed: true },
  ],
  start: { marker: 'start', facing: 'south' },
});

describe('who is drawn', () => {
  it('hides the inside of another building until the detective is in it', () => {
    expect(isDrawn(map, 'shop', 'street')).toBe(false);
    expect(isDrawn(map, 'shop', 'booth')).toBe(false);
    expect(isDrawn(map, 'shop', 'shop')).toBe(true);
    expect(isDrawn(map, 'shop', 'roof')).toBe(true);
  });

  it('shows the street, rooftops and glazed buildings from anywhere', () => {
    expect(isDrawn(map, 'street', 'shop')).toBe(true);
    expect(isDrawn(map, 'roof', 'street')).toBe(true);
    expect(isDrawn(map, 'booth', 'street')).toBe(true);
  });
});
