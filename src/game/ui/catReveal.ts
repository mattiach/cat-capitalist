import type Phaser from 'phaser';
import { bestCatBonusPct, catBonusPct, catName, catRarity, type CatUnlockReward } from '../../logic/collection.ts';
import { ACCESSORIES } from '../../logic/data/accessories.ts';
import { RARITIES } from '../../logic/data/cats.ts';
import type { IconName } from '../../logic/data/iconNames.ts';
import type { Cat } from '../../logic/state.ts';
import { shade } from '../art/color.ts';
import { pen, type Pen } from '../art/pen.ts';
import { C, EDGE, GOLD, MUTED, VIEW_H, VIEW_W } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { catStage } from './catStage.ts';
import { peekingCat } from './peekingCat.ts';

/** Indexed by rarity: the rarer the cat, the bigger the moment. */
const REVEAL_CUES = ['catCommon', 'catRare', 'catEpic', 'catLegendary'] as const;

const W = 540;
const CX = VIEW_W / 2;
const INNER = W - 56;
const STAGE_H = 226;
const BOX_W = 190;
const BOX_H = 74;
/** The box rattles, then the cat jumps out of it. */
const RATTLE = 380;

const CARDBOARD = 0xd9a066;
const CARD_EDGE = shade(CARDBOARD, 0.55);

/** Cardboard drawn in pixels around (x, y), the middle of the box's rim. */
function cardboard(game: GameScene, x: number, y: number, draw: (p: Pen) => void) {
  const g = game.ui.own(game.add.graphics({ x, y }));
  draw(pen(g, 100, 0.4));
  return g;
}

/** What a reward looks like, from its label: the rules describe rewards in words only. */
function rewardIcon(label: string): IconName {
  const accessory = ACCESSORIES.find((item) => label === `${item.name} unlocked`);
  if (accessory) return accessory.icon;
  return label.endsWith('Diamond') ? 'diamond' : label.endsWith('Golden Fish') ? 'fish' : label.startsWith('Zoomies') ? 'bolt' : 'coins';
}

/** The first discovery's rewards in one centered line, each with its icon. */
function rewardLine(game: GameScene, y: number, label: string) {
  const { ui } = game;
  const parts: { shift: (dx: number) => void }[] = [];
  const x = ui.txt(0, y, 'First discovery reward', 15, MUTED).setOrigin(0, 0.5);
  parts.push({ shift: (dx) => x.setX(x.x + dx) });
  let end = x.width;
  for (const reward of label.split(' · ')) {
    const icon = ui.icon(end + 26, y, 10, rewardIcon(reward));
    const text = ui.txt(end + 42, y, reward, 15, '#ffffff', true).setOrigin(0, 0.5);
    parts.push({ shift: (dx) => { icon.setX(icon.x + dx); text.setX(text.x + dx); } });
    end = text.x + text.width;
  }
  parts.forEach(({ shift }) => shift(CX - end / 2));
}

/** Full-screen reveal shared by every path that gives the player one new cat. */
export function revealCat(game: GameScene, cat: Cat, reward?: CatUnlockReward) {
  const { ui } = game;
  const rarity = catRarity(cat);
  const { color } = RARITIES[rarity];
  game.selectedCat = game.s.cats.indexOf(cat);
  game.sidebar.drawFavorite();
  if (rarity >= 2) game.cameras.main.flash(400, 255, 220, 140);
  game.sfx.play(REVEAL_CUES[rarity]);

  const h = reward ? 590 : 556;
  const top = VIEW_H / 2 - h / 2;
  ui.openPanel('A new cat joins the family!', 'Say hello to your new friend.', h, () => {
    const stageY = top + 104;
    const rim = stageY + STAGE_H - 24 - BOX_H;
    catStage(game, CX - INNER / 2, stageY, INNER, STAGE_H, rarity, () => {
      const sparks = twinkles(game, CX, stageY + STAGE_H / 2 - 12, 4 + rarity * 4, color);
      const back = cardboard(game, CX, rim, (p) => p.poly([[-0.92, 0.1], [-0.84, -0.12], [0.84, -0.12], [0.92, 0.1]], shade(CARDBOARD, 0.5), CARD_EDGE));
      const { popUp } = peekingCat(game, CX, rim, 62, cat);
      const front = cardboard(game, CX, rim, (p) => {
        p.box(0, BOX_H / 200, BOX_W / 100, BOX_H / 100, 0.04, CARDBOARD, CARD_EDGE);
        p.box(0, BOX_H / 200, 0.3, BOX_H / 100, 0, 0xeec08a);
        for (const side of [-1, 1]) p.poly([[side * 0.95, 0], [side * 1.3, 0.2], [side * 1.22, 0.34], [side * 0.95, 0.12]], shade(CARDBOARD, 0.85), CARD_EDGE);
      });
      popUp(RATTLE, true);
      if (ui.reduceMotion) return;
      game.tweens.add({ targets: [back, front], angle: { from: -2.5, to: 2.5 }, duration: 62, yoyo: true, repeat: 2, ease: 'Sine.InOut', onComplete: () => [back, front].forEach((part) => part.setAngle(0)) });
      sparks(RATTLE + 60, rim);
    });

    ui.txt(CX, stageY + STAGE_H + 39, catName(cat), 28, '#ffffff', true).setOrigin(0.5);
    const statsY = stageY + STAGE_H + 98;
    ui.rect(CX, statsY, INNER, 58, C.dark, 12);
    ui.rect(CX, statsY, 1, 34, 0xffffff, 0, EDGE);
    [['This cat', catBonusPct(cat), '#ffffff'], ['Best cat bonus applied', bestCatBonusPct(game.s), GOLD]].forEach(([label, bonus, ink], k) => {
      const x = CX + (k - 0.5) * (INNER / 2);
      ui.txt(x, statsY - 13, label, 13, MUTED).setOrigin(0.5);
      ui.txt(x, statsY + 10, `+${bonus}`, 20, ink, true).setOrigin(0.5);
    });
    if (reward) rewardLine(game, statsY + 51, reward.label);
    ui.button(CX, top + h - 54, INNER, 52, 'Hello!', C.green, () => ui.closePanel(), 20, 'catLove');
  }, undefined, { w: W });
  // After the panel opens, so it waits in line and gets its own moment once the reveal closes.
  if (reward?.diamonds) ui.toast(`+${reward.diamonds} Diamond for discovering a ${catName(cat)}!`, 'diamond');
}

/** Stars around the cat, more of them the rarer it is. Returns what makes them fly out of the box, at height `fromY`. */
function twinkles(game: GameScene, x: number, y: number, count: number, color: number) {
  const stars = Array.from({ length: count }, (_, k): Phaser.GameObjects.Graphics => {
    // Spread over both sides, clear of the cat in the middle.
    const side = k % 2 ? 1 : -1;
    const j = Math.floor(k / 2);
    const row = j / Math.max(1, Math.ceil(count / 2) - 1);
    const star = game.ui.own(game.add.graphics({ x: x + side * (120 + ((j * 53 + (k % 2) * 24) % 90)), y: y - 66 + row * 122 }));
    pen(star, k % 3 ? 7 : 12).star(0, 0, 1, 0.26, k % 4 ? color : 0xffffff, undefined, 4);
    return star;
  });
  return (delay: number, fromY: number) => stars.forEach((star, k) => {
    const rest = { x: star.x, y: star.y };
    star.setPosition(x, fromY).setScale(0);
    game.tweens.add({ targets: star, ...rest, scale: 1, delay: delay + k * 14, duration: 620, ease: 'Quart.Out' });
    game.tweens.add({ targets: star, alpha: 0.35, delay: delay + 800 + k * 170, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  });
}
