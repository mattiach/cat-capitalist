import type Phaser from 'phaser';

/** Logical 16:9 layout shown by the camera; the canvas matches the window in physical pixels. */
export const VIEW_W = 1280;
export const VIEW_H = 720;
/** Text texture density for the current camera zoom: enough to stay sharp, capped to limit memory. */
export const textRes = (scene: Phaser.Scene) => Math.min(4, Math.max(2, Math.ceil(scene.cameras.main.zoom)));
/** How far full-bleed surfaces reach past the 16:9 view, for windows of any other shape. */
export const BLEED = 3000;
/** Top-left of the content area (right of the sidebar, below the header): 1048 x 600. */
export const CX = 216;
export const CY = 108;
/** Every paginated page shares these: list rows and the pager below them. */
export const ROW_TOP = CY + 42;
export const ROW_W = 516;
export const ROW_H = 72;
export const ROW_GAP = 82;
export const ROWS_PER_COLUMN = 6;
export const PAGER_X = CX + 524;
export const PAGER_Y = CY + 558;
export const PAGER_GAP = 84;
/** The "buy everything shown" button: right end of the pager row, or of the title row on unpaginated pages. */
export const BUY_ALL_X = CX + 1048 - 75;

export const FONT = 'Fredoka, "Trebuchet MS", "Segoe UI", sans-serif';
export const C = {
  bg: 0x1a1027, bgGlow: 0x35214e, side: 0x140c1f, card: 0x35244b, cardLight: 0x523a70, dark: 0x1c1129,
  orange: 0xffad55, green: 0x3ddc91, pink: 0xff78a8, grey: 0x5c4a73, gold: 0xffcf5a, red: 0xff6b6b,
  /** Something that can't be bought right now: a well in the card rather than a raised button. */
  unavailable: 0x271a38, diamond: 0x5ce1ff, scrim: 0x0a0512,
};
/** Hairline around cards and other quiet surfaces: white at this opacity. */
export const EDGE = 0.09;
/** Fredoka's heavy cut for titles, numbers and buttons; everything else is regular. */
export const BOLD = '600';
export const MUTED = '#c9b8e0';
export const GOLD = '#ffd166';
export const RED = '#ff6b6b';

export const BUY_MODES = [1, 10, 100, 'MAX'] as const;
