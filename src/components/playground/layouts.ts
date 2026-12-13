// A playground's layout: the situation its component is shown in (the owner, 2026-11-28). A device, the frame
// drawn around the content, the part of that frame shown (its crop) and its size. Predefined layouts are named;
// a playground's spec names one and may change any of its settings. Shared by the server (render.ts) and the
// browser; the frames are drawn by playground.css.

export type PlaygroundDevice = 'none' | 'mobile' | 'tablet' | 'desktop';
/** none: the component on the stage; screen: a plain window; phone, tablet: the device's outline. */
export type PlaygroundFrame = 'none' | 'screen' | 'phone' | 'tablet';
/** The part of a device shown: all of it, its top (the bottom edge cut), or its bottom (the top edge cut). */
export type PlaygroundCrop = 'none' | 'top' | 'bottom';

export interface PlaygroundLayout {
  device: PlaygroundDevice;
  frame: PlaygroundFrame;
  crop: PlaygroundCrop;
  /** The frame's size in CSS pixels; a figure wider than its block is zoomed to fit (features.ts, withFit). */
  width?: number;
  height?: number;
  /** A status bar at the top of a device (time, signal), or its home indicator at the bottom. */
  statusBar?: boolean;
  homeBar?: boolean;
}

export const LAYOUTS = {
  /** The component alone on the stage: buttons, chips, a menu, a dialog in place. */
  stage: { device: 'none', frame: 'none', crop: 'none' },
  /** A plain window around a page: a side sheet beside its content. */
  screen: { device: 'desktop', frame: 'screen', crop: 'none', width: 420, height: 280 },
  /** A phone's top, its bottom edge cut: app bars, a screen under a dialog. */
  'phone-top': { device: 'mobile', frame: 'phone', crop: 'top', width: 360, height: 480, statusBar: true },
  /** A phone's bottom, its top edge cut: bottom sheets, navigation bars, snackbars. */
  'phone-bottom': { device: 'mobile', frame: 'phone', crop: 'bottom', width: 420, height: 420, homeBar: true },
  /** A whole phone. */
  phone: { device: 'mobile', frame: 'phone', crop: 'none', width: 360, height: 720, statusBar: true, homeBar: true },
  /** A tablet's side: navigation rails and drawers, side sheets. */
  'tablet-side': { device: 'tablet', frame: 'tablet', crop: 'top', width: 600, height: 420, statusBar: true },
} as const satisfies Record<string, PlaygroundLayout>;

export type PlaygroundLayoutName = keyof typeof LAYOUTS;
/** A layout by name, or a name and the settings it changes. */
export type PlaygroundLayoutRef = PlaygroundLayoutName | ({ name: PlaygroundLayoutName } & Partial<PlaygroundLayout>);

export function resolveLayout(ref: PlaygroundLayoutRef = 'stage'): PlaygroundLayout {
  if (typeof ref === 'string') return { ...LAYOUTS[ref] };
  const { name, ...changes } = ref;
  return { ...LAYOUTS[name], ...changes };
}

// The visitor's time (src/client/clock.ts), and M3's figure's Wi-Fi, signal and battery icons.
const STATUS_BAR = '<div class="playground__status" aria-hidden="true"><span data-clock>9:30</span><svg class="status-icons" viewBox="0 0 46 16" width="46" height="16" fill="currentColor"><path d="M8 15 .4 5.6a12 12 0 0 1 15.2 0z"/><path d="M18 15 30 3v12z"/><rect x="36.5" y=".5" width="3" height="1.5" rx=".5" opacity=".38"/><path d="M35 3.5A1.5 1.5 0 0 1 36.5 2h3A1.5 1.5 0 0 1 41 3.5V8h-6z" opacity=".38"/><path d="M35 8h6v5.5a1.5 1.5 0 0 1-1.5 1.5h-3a1.5 1.5 0 0 1-1.5-1.5z"/></svg></div>';
const HOME_BAR = '<div class="playground__home" aria-hidden="true"><span></span></div>';

/** The content in its layout's frame (server and browser): nothing around it on the stage. */
export function renderFrame(layout: PlaygroundLayout, content: string): string {
  if (layout.frame === 'none') return content;
  const size = [layout.width ? `--playground-frame-width:${layout.width}px` : '', layout.height ? `--playground-frame-height:${layout.height}px` : ''].filter(Boolean).join(';');
  return `<div class="playground__frame playground__frame--${layout.frame} playground__frame--crop-${layout.crop}" data-device="${layout.device}"${size ? ` style="${size}"` : ''}>`
    + (layout.statusBar ? STATUS_BAR : '') + `<div class="playground__screen">${content}</div>` + (layout.homeBar ? HOME_BAR : '') + '</div>';
}
