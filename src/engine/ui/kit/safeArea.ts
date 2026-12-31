import type { Insets } from './layout';

/** Reads the phone's notch and home bar insets, which only CSS knows (`.safe-area-probe`). */
export function createSafeAreaReader(): () => Insets {
  const probe = document.createElement('div');
  probe.className = 'safe-area-probe';
  probe.setAttribute('aria-hidden', 'true');
  document.body.append(probe);
  return () => {
    const style = getComputedStyle(probe);
    const px = (value: string): number => parseFloat(value) || 0;
    return { top: px(style.paddingTop), right: px(style.paddingRight), bottom: px(style.paddingBottom), left: px(style.paddingLeft) };
  };
}
