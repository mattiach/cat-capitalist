import { RARITIES } from '../../logic/data/cats.ts';
import { hex } from '../art/color.ts';
import { C } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { spotlight } from './skin.ts';

const TAG_H = 26;

/**
 * A dark stage lit in `color`, with a tag on its bottom edge. (x, y) is the top-left corner, and `build` adds what
 * stands on it. Returns a setter for the tag and the color.
 */
export function stage(game: GameScene, x: number, y: number, w: number, h: number, text: string, color: number, build: () => void) {
  const { ui } = game;
  const cx = x + w / 2;
  ui.rect(cx, y + h / 2, w, h, C.dark, 16);
  const light = ui.own(spotlight(game, cx, y + h / 2, w * 0.96, h * 0.98)).setAlpha(0.42);
  build();
  const tag = ui.rect(cx, y + h, 80, TAG_H, C.gold, TAG_H / 2);
  const label = ui.txt(cx, y + h, '', 14, hex(C.dark), true).setOrigin(0.5);
  const set = (nextText: string, nextColor: number) => {
    light.setTint(nextColor);
    label.setText(nextText);
    tag.setSize(label.width + 28, TAG_H).setRounded(TAG_H / 2).setOrigin(0.5).setFillStyle(nextColor);
  };
  set(text, color);
  return set;
}

/** The stage for one cat, in the color of its rarity and tagged with the rarity's name. Returns a setter for the rarity. */
export function catStage(game: GameScene, x: number, y: number, w: number, h: number, rarity: number, build: () => void) {
  const set = stage(game, x, y, w, h, RARITIES[rarity].name, RARITIES[rarity].color, build);
  return (next: number) => set(RARITIES[next].name, RARITIES[next].color);
}
