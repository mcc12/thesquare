import { describe, expect, it } from 'vitest';

import { parseMap } from '../nav/map';
import { NavGrid } from '../nav/path';
import { buildBlockModel, isFlat, type BlockPiece, type Vec3 } from './blockModel';
import { cutaway, shownPieces } from './cutaway';
import { pickBlock, walkTargetAt } from './pick';
import { shopMap } from './testSupport';

const map = parseMap(shopMap());
const model = buildBlockModel(map);
const h = map.storeyHeight;
const stub = 0.6;

/** How high the shop pieces that pass a test still reach, or null when none of them show. */
function height(detective: Vec3, camera: Vec3, building: string | undefined, which: (piece: BlockPiece) => boolean): number | null {
  const shown = shownPieces(model.pieces, cutaway(model.pieces, { detective, camera, building }, h));
  const tops = shown.filter((piece) => piece.buildings.includes('shop') && which(piece)).map((piece) => piece.box.max.y);
  return tops.length > 0 ? Math.max(...tops) : null;
}

/** Walls on the ground floor along one row of cells. */
const wallRow = (row: number) => (piece: BlockPiece) =>
  piece.level === 0 && !isFlat(piece.box) && Math.floor((piece.box.min.z + piece.box.max.z) / 2) === row;
const upstairs = (piece: BlockPiece) => piece.level > 0;

describe('cutaway', () => {
  const inside = { x: 2.5, y: 0, z: 3.5 };
  const south = { x: 2.5, y: 15, z: 15 };
  const north = { x: 2.5, y: 15, z: -10 };
  const street = { x: 2.5, y: 0, z: 0.5 };

  it('hides everything above the detective in their building', () => {
    expect(height(inside, south, 'shop', upstairs)).toBeNull();
  });

  it('cuts down the walls on whichever side the camera is', () => {
    expect(height(inside, south, 'shop', wallRow(5))).toBe(stub);
    expect(height(inside, south, 'shop', wallRow(1))).toBe(h);
    expect(height(inside, north, 'shop', wallRow(1))).toBe(stub);
    expect(height(inside, north, 'shop', wallRow(5))).toBe(h);
  });

  it('cuts down a building between the camera and the detective on the street', () => {
    const camera = { x: 2.5, y: 12, z: 10 };

    expect(height(street, camera, undefined, upstairs)).toBeNull();
    expect(height(street, camera, undefined, wallRow(5))).toBe(stub);
    expect(height(street, { x: 2.5, y: 12, z: -10 }, undefined, upstairs)).toBeGreaterThan(h);
  });

  it('cuts down a building that hides the ground near the detective, though not the detective', () => {
    expect(height(street, { x: 2.5, y: 40, z: 10 }, undefined, upstairs)).toBeNull();
  });

  it('opens the ground floor over a detective in the cellar', () => {
    const cellar = { x: 5.5, y: -h, z: 3.5 };

    expect(height(cellar, { x: 5.5, y: 12, z: 12 }, 'shop', (piece) => piece.level >= 0)).toBeNull();
  });

  it('lets a click reach the floor through what has been cut away', () => {
    const camera = { x: 2.5, y: 20, z: 3.6 };
    const down = { x: 0, y: -1, z: 0 };
    const shown = shownPieces(model.pieces, cutaway(model.pieces, { detective: inside, camera, building: 'shop' }, h));
    const hit = pickBlock(shown, camera, down)!;

    expect(walkTargetAt(new NavGrid(map), hit, down)).toEqual({ level: 0, x: 2.5, z: 3.6 });
  });
});
