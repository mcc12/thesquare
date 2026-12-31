import { Container, Graphics, Text, type Application } from 'pixi.js';

import { uiFont } from '../fonts';
import { layoutStack, type Focusable, type Item } from './items';
import { panelRect, safeRect, sideRects, type Insets, type Rect } from './layout';
import { createScrollView, type ScrollView } from './scrollView';
import { fontSize } from './textSize';
import { theme } from './theme';

export interface ScreenContent {
  readonly title?: string;
  /** Scrolls when it doesn't fit. */
  readonly body: readonly Item[];
  /** Stays put below the body. */
  readonly footer?: readonly Item[];
}

/** A picture sharing the screen with a `side` panel, such as the detective being dressed. */
export interface Picture {
  readonly view: Container;
  layout(rect: Rect): void;
  destroy(): void;
}

export interface ScreenDefinition {
  /** Builds the contents afresh, in the current language. Called when opened and on every refresh. */
  build(): ScreenContent;
  readonly maxWidth?: number;
  /** `side` puts the panel beside or below a `picture`. */
  readonly placement?: 'center' | 'bottom' | 'side';
  readonly picture?: Picture;
  /** How dark the game behind goes, from 0 to 1. */
  readonly dim?: number;
  /** What Escape does. Screens without it must be answered. */
  readonly dismiss?: () => void;
  /** Tidies up after the screen closes. */
  readonly closed?: () => void;
}

export interface ScreenHandle {
  /** Rebuilds the screen, keeping its scroll position and keyboard focus. */
  refresh(): void;
  close(): void;
  /** Scrolls the body so this is at the top, such as a field being typed in on a phone. */
  scrollToTop(view: Container): void;
}

export interface Screens {
  /** Whether any screen is open. Time stands still and the world takes no input while one is. */
  readonly isOpen: boolean;
  open(definition: ScreenDefinition): ScreenHandle;
  refresh(): void;
  onChange(listener: (open: boolean) => void): void;
}

interface OpenScreen {
  readonly definition: ScreenDefinition;
  readonly root: Container;
  readonly backdrop: Graphics;
  readonly panel: Graphics;
  readonly scroll: ScrollView;
  readonly holder: Container;
  content: ScreenContent | null;
  focus: number;
}

const forward = new Set(['ArrowDown', 'ArrowRight']);
const backward = new Set(['ArrowUp', 'ArrowLeft']);

/** A stack of modal screens drawn over the game, only the top one showing. */
export function createScreens(app: Application, insets: () => Insets): Screens {
  const layer = new Container({ label: 'screens' });
  app.stage.addChild(layer);
  const open: OpenScreen[] = [];
  const listeners: ((open: boolean) => void)[] = [];
  const top = (): OpenScreen | undefined => open.at(-1);

  const focusables = (screen: OpenScreen): Focusable[] =>
    [...(screen.content?.body ?? []), ...(screen.content?.footer ?? [])].flatMap((item) => [...(item.focusables?.() ?? [])]);

  const showFocus = (screen: OpenScreen): void => {
    const all = focusables(screen);
    all.forEach((item, index) => item.focus(index === screen.focus));
    const focused = all[screen.focus];
    if (focused && contains(screen.scroll.content, focused.view)) {
      const y = screen.scroll.content.toLocal(focused.view.getGlobalPosition()).y;
      screen.scroll.reveal(y, focused.view.height);
    }
  };

  const layout = (screen: OpenScreen): void => {
    const { content, definition } = screen;
    if (!content) return;
    const { width, height } = app.screen;
    screen.backdrop.clear().rect(0, 0, width, height).fill({ color: theme.backdrop, alpha: definition.dim ?? 0.6 });

    const area = safeRect(width, height, insets());
    const maxWidth = definition.maxWidth ?? 480;
    const inner = Math.min(area.width, maxWidth) - theme.padding * 2;
    screen.holder.removeChildren().forEach((child) => child.destroy({ children: true }));
    let titleHeight = 0;
    if (content.title) {
      const title = new Text({
        text: content.title,
        style: { fontFamily: uiFont, fontSize: fontSize(22), fontWeight: '700', fill: theme.ink, wordWrap: true, wordWrapWidth: inner },
      });
      screen.holder.addChild(title);
      titleHeight = Math.ceil(title.height) + theme.gap;
    }
    const bodyHeight = layoutStack(content.body, inner);
    const footer = content.footer ?? [];
    const footerHeight = footer.length ? layoutStack(footer, inner) + theme.gap : 0;

    const fixed = theme.padding * 2 + titleHeight + footerHeight;
    let rect: Rect;
    if (definition.placement === 'side') {
      const split = sideRects(area, fixed + bodyHeight, maxWidth, theme.gap);
      rect = split.panel;
      definition.picture?.layout(split.picture);
    } else {
      rect = panelRect(area, fixed + bodyHeight, maxWidth, definition.placement);
    }
    const viewHeight = Math.max(0, rect.height - fixed);
    screen.panel
      .clear()
      .roundRect(rect.x, rect.y, rect.width, rect.height, theme.radius)
      .fill({ color: theme.panel, alpha: 0.96 })
      .stroke({ color: theme.edge, width: 1 });
    screen.holder.position.set(rect.x + theme.padding, rect.y + theme.padding);
    screen.scroll.view.position.set(rect.x + theme.padding, rect.y + theme.padding + titleHeight);
    screen.scroll.layout(inner, viewHeight, bodyHeight);
    footer.forEach((item) => {
      item.view.x = rect.x + theme.padding;
      item.view.y += rect.y + theme.padding + titleHeight + viewHeight + theme.gap;
    });
  };

  const build = (screen: OpenScreen): void => {
    for (const item of [...(screen.content?.body ?? []), ...(screen.content?.footer ?? [])]) {
      item.view.destroy({ children: true });
    }
    screen.content = screen.definition.build();
    for (const item of screen.content.body) screen.scroll.content.addChild(item.view);
    for (const item of screen.content.footer ?? []) screen.root.addChild(item.view);
    layout(screen);
    screen.focus = Math.min(screen.focus, focusables(screen).length - 1);
    showFocus(screen);
  };

  const showTop = (): void => {
    for (const screen of open) screen.root.visible = screen === top();
  };

  const close = (screen: OpenScreen): void => {
    const index = open.indexOf(screen);
    if (index < 0) return;
    open.splice(index, 1);
    screen.definition.picture?.destroy();
    screen.root.destroy({ children: true });
    screen.definition.closed?.();
    showTop();
    const uncovered = top();
    if (uncovered) build(uncovered);
    else listeners.forEach((listener) => listener(false));
  };

  window.addEventListener('keydown', (event) => {
    const screen = top();
    if (!screen || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') {
      if (!event.repeat) screen.definition.dismiss?.();
      event.preventDefault();
      return;
    }
    // Long text such as the notebook can also be scrolled by the page.
    const { scroll } = screen;
    const pages: Record<string, number> = {
      PageUp: scroll.offset - scroll.height,
      PageDown: scroll.offset + scroll.height,
      Home: 0,
      End: Number.MAX_SAFE_INTEGER,
    };
    if (event.key in pages) {
      event.preventDefault();
      scroll.scrollTo(pages[event.key]);
      return;
    }
    const all = focusables(screen);
    const step = forward.has(event.key) || (event.key === 'Tab' && !event.shiftKey) ? 1 : backward.has(event.key) || event.key === 'Tab' ? -1 : 0;
    if (step && all.length) {
      event.preventDefault();
      screen.focus = screen.focus < 0 ? (step > 0 ? 0 : all.length - 1) : (screen.focus + step + all.length) % all.length;
      showFocus(screen);
    } else if ((event.key === 'Enter' || event.key === ' ') && all[screen.focus]) {
      event.preventDefault();
      if (!event.repeat) all[screen.focus].activate();
    }
  });

  app.renderer.on('resize', () => {
    const screen = top();
    if (screen) layout(screen);
  });

  return {
    get isOpen() {
      return open.length > 0;
    },
    open(definition) {
      const root = new Container();
      const backdrop = new Graphics({ eventMode: 'static' });
      const panel = new Graphics({ eventMode: 'static' });
      const holder = new Container();
      const scroll = createScrollView();
      root.addChild(backdrop, ...(definition.picture ? [definition.picture.view] : []), panel, holder, scroll.view);
      layer.addChild(root);
      const screen: OpenScreen = { definition, root, backdrop, panel, scroll, holder, content: null, focus: -1 };
      open.push(screen);
      showTop();
      build(screen);
      if (open.length === 1) listeners.forEach((listener) => listener(true));
      return {
        refresh: () => {
          if (open.includes(screen)) build(screen);
        },
        close: () => close(screen),
        scrollToTop: (view) => {
          if (open.includes(screen)) scroll.scrollTo(scroll.content.toLocal(view.getGlobalPosition()).y);
        },
      };
    },
    refresh() {
      const screen = top();
      if (screen) build(screen);
    },
    onChange(listener) {
      listeners.push(listener);
    },
  };
}

function contains(parent: Container, child: Container): boolean {
  for (let node: Container | null = child; node; node = node.parent) {
    if (node === parent) return true;
  }
  return false;
}
