import type Phaser from 'phaser';
import type { Cat } from '../../logic/state.ts';
import { drawGrip } from '../art/drawCat.ts';
import { idleCat } from '../art/idleCat.ts';
import type { GameScene } from '../GameScene.ts';

/** How far below a cat's middle the edge it looks over is, in head radii: just under the mouth. */
const EDGE_LINE = 0.66;

/**
 * A living cat looking over an edge at height `y`, with its front paws on it. Add the head, then whatever has the
 * edge, then call `popUp`, which adds the paws and brings the cat up from behind after `delay` ms.
 */
export function peekingCat(game: GameScene, x: number, y: number, r: number, cat: Cat) {
  const { ui } = game;
  const rest = y - EDGE_LINE * r;
  const head = ui.own(idleCat(game, x, rest, r, cat));
  const popUp = (delay: number) => {
    const paws: Phaser.GameObjects.Graphics[] = [-1, 1].map((side) => ui.own(drawGrip(game, r, cat).setPosition(x + side * 0.56 * r, y).setAngle(side * -5)));
    if (ui.reduceMotion) return;
    head.y = rest + r * 2.3;
    game.tweens.add({ targets: head, y: rest, delay, duration: 420, ease: 'Back.Out', easeParams: [1.3] });
    paws.forEach((paw) => paw.setScale(1, 0));
    game.tweens.add({ targets: paws, scaleY: 1, delay: delay + 170, duration: 200, ease: 'Quart.Out' });
  };
  return { popUp };
}
