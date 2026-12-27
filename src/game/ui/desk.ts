import type { IconName } from '../../logic/data/iconNames.ts';
import type { Cat } from '../../logic/state.ts';
import { shade } from '../art/color.ts';
import { pen } from '../art/pen.ts';
import type { GameScene } from '../GameScene.ts';
import { stage } from './catStage.ts';
import { peekingCat } from './peekingCat.ts';
import type { ToastIcon } from './Ui.ts';

export const DESK_STAGE_H = 212;
const DESK_W = 330;
const DESK_H = 52;
const WOOD = 0xa9683f;

/** A cat at work: behind a desk on a lit stage, with something standing on either side. `y` is the top of the stage. */
export function deskScene(game: GameScene, x: number, y: number, w: number, look: Cat, left: ToastIcon, right: IconName, tag: string, color: number) {
  const { ui } = game;
  const cx = x + w / 2;
  const edge = y + DESK_STAGE_H - 20 - DESK_H;
  stage(game, x, y, w, DESK_STAGE_H, tag, color, () => {
    const { popUp } = peekingCat(game, cx, edge, 60, look);
    const desk = pen(ui.own(game.add.graphics({ x: cx, y: edge })), 100, 0.4);
    desk.box(0, DESK_H / 200, (DESK_W - 24) / 100, DESK_H / 100, 0.04, shade(WOOD, 0.78), shade(WOOD, 0.45));
    for (const side of [-1, 1]) desk.box(side * 0.76, DESK_H / 200 + 0.03, 1.3, 0.28, 0.04, shade(WOOD, 0.9), shade(WOOD, 0.55));
    desk.box(0, 0.05, DESK_W / 100, 0.12, 0.05, WOOD, shade(WOOD, 0.45));
    const props = [
      typeof left === 'string' ? ui.icon(cx - 122, edge - 20, 24, left) : ui.own(left(cx - 122, edge - 26, 28)),
      ui.icon(cx + 122, edge - 22, 23, right),
    ];
    popUp(140);
    if (ui.reduceMotion) return;
    props.forEach((item) => item.setScale(0));
    game.tweens.add({ targets: props, scale: 1, delay: 420, duration: 320, ease: 'Back.Out' });
  });
}
