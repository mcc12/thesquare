import { Graphics, Rectangle, Text, type Application, type Container } from 'pixi.js';

import { formatClock, type Tick, type TimeScale } from '../sim/time';
import { uiFont } from './fonts';
import { createCornerButton } from './kit/cornerButton';
import { minTouchTarget, type Insets } from './kit/layout';
import { theme } from './kit/theme';

export interface Watch {
  readonly view: Container;
  /** Sets the hands to the block's time, lit up while waiting. */
  show(time: TimeScale, ticks: Tick, waiting: boolean): void;
}

/** The pocket watch, lowest of the corner buttons so its time reads below. Tapping it waits, or stops waiting. */
export function createWatch(app: Application, insets: () => Insets, onTap: () => void): Watch {
  const view = createCornerButton(app, insets, 'watch', watchCase, onTap, 2);
  const centre = minTouchTarget / 2;
  const hands = new Graphics();
  const label = new Text({
    text: '',
    style: {
      fontFamily: uiFont,
      fontSize: 13,
      fontWeight: '700',
      fill: theme.ink,
      dropShadow: { color: 0x000000, alpha: 0.8, blur: 4, distance: 1 },
    },
    anchor: { x: 0.5, y: 0 },
    position: { x: centre, y: minTouchTarget },
  });
  view.addChild(hands, label);
  view.hitArea = new Rectangle(0, 0, minTouchTarget, minTouchTarget + 16);

  let drawn = '';
  return {
    view,
    show(time, ticks, waiting) {
      const minute = time.startMinute + Math.floor(ticks / time.ticksPerMinute);
      const key = `${minute} ${waiting}`;
      if (key === drawn) return;
      drawn = key;
      const color = waiting ? theme.accent : theme.ink;
      hands.clear();
      hand(hands, centre, (minute % 720) / 720, 8, 2.5, color);
      hand(hands, centre, (minute % 60) / 60, 13, 1.5, color);
      hands.circle(centre, centre + 1, 2).fill(color);
      label.text = formatClock(minute);
      label.style.fill = color;
    },
  };
}

/** A pocket watch's face, with its stem and ring at the top. */
function watchCase(graphics: Graphics, centre: number): void {
  graphics.circle(centre, 5, 3).stroke({ color: theme.ink, width: 1.5 });
  graphics.circle(centre, centre + 1, 16).fill(theme.panel).stroke({ color: theme.ink, width: 2 });
  for (let quarter = 0; quarter < 4; quarter++) hand(graphics, centre, quarter / 4, 14, 1, theme.muted, 11);
}

/** A line out from the middle of the face, `turn` of the way round from twelve o'clock. */
function hand(graphics: Graphics, centre: number, turn: number, length: number, width: number, color: number, from = 0): void {
  const angle = turn * Math.PI * 2;
  const x = Math.sin(angle);
  const y = -Math.cos(angle);
  graphics
    .moveTo(centre + x * from, centre + 1 + y * from)
    .lineTo(centre + x * length, centre + 1 + y * length)
    .stroke({ color, width, cap: 'round' });
}
