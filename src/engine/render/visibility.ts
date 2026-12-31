import type { BlockMap } from '../nav/map';

/**
 * Whether someone standing in `area` is drawn while the detective is in `viewer`'s. What goes on
 * inside another building stays hidden until the detective goes in (technical spec section 13),
 * unless it is glazed or they are out on its roof.
 */
export function isDrawn(map: BlockMap, area: string, viewer: string): boolean {
  const info = map.areas.get(area);
  if (!info?.building || info.building === map.areas.get(viewer)?.building) return true;
  const building = map.buildings.find(({ id }) => id === info.building)!;
  return building.glazed === true || info.level >= building.storeys;
}
