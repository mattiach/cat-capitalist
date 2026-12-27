import { fmt, fmtDuration } from '../../logic/format.ts';
import type { Cat } from '../../logic/state.ts';
import { drawIcon } from '../art/icons.ts';
import { C, GOLD, MUTED, VIEW_H, VIEW_W } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { MANAGER_LOOKS } from './managerIntro.ts';
import { peekingCat } from './peekingCat.ts';

const W = 520;
const H = 326;
const CX = VIEW_W / 2;
const TOP = VIEW_H / 2 - H / 2 + 34; // lower than centered, to balance the cats above the edge
const AMOUNT_Y = TOP + 184;
/** Where the header shows the money. */
const PURSE = { x: 270, y: 34 };

const bare = (cat: Cat): Cat => ({ ...cat, head: -1, face: -1, neck: -1 });

/** The player's cat, with up to two of the managers who did the work beside it: the most senior ones. Nobody dresses up for a nap. */
function team(game: GameScene) {
  const { s } = game;
  const hired = s.biz.flatMap((b, i) => (b.manager ? [bare(MANAGER_LOOKS[i])] : [])).slice(-2);
  const you = { cat: bare(s.cats[s.favorite] ?? s.cats[0]), r: 50 };
  if (!hired.length) return [{ ...you, x: 0 }];
  if (hired.length === 1) return [{ ...you, x: -56 }, { cat: hired[0], r: 42, x: 62 }];
  return [{ ...you, x: 0 }, { cat: hired[0], r: 42, x: -134 }, { cat: hired[1], r: 42, x: 134 }];
}

/** Coins jump out of the amount and land on the money in the header. */
function payOut(game: GameScene) {
  game.sfx.play('coin');
  if (game.ui.reduceMotion) return;
  for (let k = 0; k < 9; k++) {
    const x = CX + (k - 4) * 26;
    const coin = drawIcon(game, x, AMOUNT_Y, 12, 'coin').setDepth(12).setScale(0);
    const delay = k * 35;
    game.tweens.add({ targets: coin, scale: 1, y: AMOUNT_Y - 26 - (k % 3) * 12, delay, duration: 200, ease: 'Quart.Out' });
    game.tweens.add({ targets: coin, x: PURSE.x, delay: delay + 200, duration: 480, ease: 'Sine.In' });
    game.tweens.add({ targets: coin, y: PURSE.y, scale: 0.6, delay: delay + 200, duration: 480, ease: 'Quad.In', onComplete: () => coin.destroy() });
  }
}

/** What the managers earned while the game was closed for `away` seconds. */
export function showWelcomeBack(game: GameScene, earned: number, away: number) {
  const { ui } = game;
  const collect = () => {
    ui.closePanel();
    payOut(game);
  };
  let cats: ReturnType<typeof peekingCat>[] = [];
  ui.openPanel('Welcome back!', 'Your managers kept working while you were napping.', H, () => {
    cats.forEach(({ popUp }, k) => popUp(120 + k * 110));
    ui.rect(CX, TOP + 172, W - 56, 104, C.dark, 16);
    ui.txt(CX, TOP + 142, away >= 60 ? `In ${fmtDuration(away)} your cats earned` : 'Your cats earned', 15, MUTED).setOrigin(0.5);
    const amount = ui.txt(CX, AMOUNT_Y, fmt(earned), 52, GOLD, true).setOrigin(0.5);
    const coins = [-1, 1].map((side) => ui.icon(CX + side * (amount.width / 2 + 40), AMOUNT_Y, 20, 'coins'));
    ui.button(CX, TOP + H - 53, W - 56, 54, 'Purrfect!', C.green, collect, 20);
    if (ui.reduceMotion) return;
    const count = { share: 0.3 };
    game.tweens.add({
      targets: count, share: 1, delay: 160, duration: 900, ease: 'Quart.Out',
      onStart: () => amount.active && amount.setText(fmt(earned * count.share)),
      onUpdate: () => amount.active && amount.setText(fmt(earned * count.share)),
      onComplete: () => amount.active && amount.setText(fmt(earned)),
    });
    coins.forEach((icon) => icon.setScale(0));
    game.tweens.add({ targets: coins, scale: 1, delay: 620, duration: 380, ease: 'Back.Out' });
  }, collect, { w: W, top: TOP, behind: () => { cats = team(game).map(({ cat, x, r }) => peekingCat(game, CX + x, TOP, r, cat)); } });
}
