import Phaser from 'phaser';
import { ACCESSORIES } from '../../logic/data/accessories.ts';
import type { IconName } from '../../logic/data/iconNames.ts';
import { cost } from '../../logic/economy.ts';
import type { Cat } from '../../logic/state.ts';
import { drawBusinessIcon } from '../art/businessIcon.ts';
import { hex, mix } from '../art/color.ts';
import { pen } from '../art/pen.ts';
import { BLEED, C, MUTED, VIEW_H, VIEW_W } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { MANAGER_LOOKS } from './managerIntro.ts';
import { peekingCat } from './peekingCat.ts';
import { tabRowY } from './sidebar.ts';

type Rect = { x: number; y: number; w: number; h: number };
/** Something the player does for real while the step is up. */
type Task = {
  /** 0 to 1, shown as coins filling up. */
  progress: () => number;
  /** Title, text and what to click once the coins are full. */
  ready: { title: string; body: string; target: Rect };
  /** The round thing to click until then. */
  target: { x: number; y: number; r: number };
  done: () => boolean;
};
type Step = {
  title: string;
  body: string;
  /** Line width of the text, where the usual one leaves a word alone on the last line. */
  wrap?: number;
  /** What stays lit. Only a step with a `task` or an `until` lets clicks through to it. */
  focus: Rect;
  /** Cats looking over the card's top edge, `x` from its center. */
  cats: { cat: Cat; x: number; r: number }[];
  /** Middle of the card, and the edge it hangs from. */
  card: { x: number; top?: number; bottom?: number };
  /** The bubble's tail: which side it leaves from, and where along that side. */
  tail: { side: 'left' | 'top' | 'bottom'; at: number };
  task?: Task;
  /** Ends the step early once true, for steps whose lit spot can be clicked. */
  until?: () => boolean;
};

export type Tour = { update: () => void; destroy: () => void };

const CARD_W = 480;
const COINS = 5;
/** Room for the payoff of the first purchase before the tour moves on, in ms. */
const PAYOFF = 900;

const accessory = (icon: IconName) => ACCESSORIES.findIndex((item) => item.icon === icon);

function homeSteps(game: GameScene): Step[] {
  const you = game.s.cats[game.s.favorite] ?? game.s.cats[0];
  const stand = () => game.s.biz[0];
  const owned = stand().owned;
  const price = cost(0, owned, 1);
  return [
    {
      title: 'Your first business',
      body: 'Click the yarn ball to earn money. Fill the coins to afford your next level.',
      focus: { x: 212, y: 104, w: 524, h: 120 },
      cats: [{ cat: you, x: 0, r: 50 }],
      card: { x: 1004, top: 126 },
      tail: { side: 'left', at: 164 },
      task: stand().manager ? undefined : {
        progress: () => game.s.money / price,
        target: { x: 270, y: 158, r: 48 },
        ready: { title: 'Now buy a level', body: 'You can buy more levels of every business to make it pay more.', target: { x: 322, y: 183, w: 240, h: 30 } },
        done: () => stand().owned > owned,
      },
    },
    {
      title: 'Let the cats work',
      body: 'Hire a manager to automate a business, so it keeps earning while you focus on your empire.',
      focus: { x: 10, y: tabRowY('managers') - 17, w: 180, h: 34 },
      cats: [2, 5, 4].map((look, k) => ({ cat: MANAGER_LOOKS[look], x: (k - 1) * 124, r: 41 })),
      card: { x: 466, top: 104 },
      tail: { side: 'left', at: tabRowY('managers') + 6 },
      until: () => game.tab === 'managers',
    },
  ];
}

function heavenSteps(game: GameScene): Step[] {
  const you = game.s.cats[game.s.favorite] ?? game.s.cats[0];
  const angel = { ...you, head: accessory('goldenHalo'), face: -1, neck: accessory('angelWings') };
  return [
    {
      title: 'Welcome to Cat Heaven',
      body: 'Angel Cats give a permanent profit bonus, and each ascension adds more.',
      focus: { x: 890, y: 26, w: 198, h: 44 },
      cats: [{ cat: angel, x: -150, r: 46 }],
      card: { x: 900, top: 124 },
      tail: { side: 'top', at: 989 },
    },
    {
      title: 'When to reset?',
      body: 'Ascending resets your money, businesses, managers and upgrades. Your collection and permanent progress stay. Ascend when the Angel Cats are worth more than the run you leave behind.',
      wrap: 424,
      focus: { x: 604, y: 584, w: 272, h: 68 },
      cats: [{ cat: angel, x: 0, r: 50 }],
      card: { x: 740, bottom: 556 },
      tail: { side: 'bottom', at: 740 },
    },
  ];
}

const STRIPE = 64;
const AWNING_H = 46;
const COUNTER_Y = 424;
/** The crowd behind the counter, from the middle outward on both sides: real managers, in their work clothes. */
const CROWD = [
  { look: 3, x: -194, r: 74 }, { look: 5, x: 194, r: 74 },
  { look: 4, x: -346, r: 61 }, { look: 2, x: 346, r: 61 },
  { look: 6, x: -464, r: 50 }, { look: 7, x: 464, r: 50 },
];

/** The first screen of a new game: the cats behind the counter of their very first stand. */
function showWelcome(game: GameScene, layer: Phaser.GameObjects.Container, onStart: () => void, onSkip: () => void) {
  const { ui } = game;
  const cx = VIEW_W / 2;
  ui.within(layer, () => {
    ui.rect(cx, VIEW_H / 2, VIEW_W + BLEED * 2, VIEW_H + BLEED * 2, C.bg, 0).setInteractive();
    // Warm light inside the stand, falling off into the page's purple.
    pen(ui.own(game.add.graphics({ x: cx, y: 330 })), 100).glow(0, 0, 15, 7.4, 0x6b3f74, 0.62, 30);

    const awning = ui.own(game.add.graphics());
    const count = Math.ceil((VIEW_W + BLEED) / STRIPE / 2) * 2;
    const left = cx - (count * STRIPE) / 2;
    awning.fillStyle(0x08040f, 0.28).fillRect(left, 0, count * STRIPE, AWNING_H + 8);
    for (let k = 0; k < count; k++) awning.fillCircle(left + (k + 0.5) * STRIPE, AWNING_H + 8, STRIPE / 2);
    for (let k = 0; k < count; k++) {
      awning.fillStyle(k % 2 ? 0xffe9cf : C.orange).fillRect(left + k * STRIPE, -BLEED, STRIPE, BLEED + AWNING_H)
        .fillCircle(left + (k + 0.5) * STRIPE, AWNING_H, STRIPE / 2);
    }

    ui.txt(cx, 146, 'Cat Capitalist', 100, hex(C.orange), true).setOrigin(0.5).setShadow(0, 5, '#0a0512', 14, false, true);

    const you = game.s.cats[game.s.favorite] ?? game.s.cats[0];
    const cats = [...CROWD.map(({ look, x, r }) => ({ cat: MANAGER_LOOKS[look], x, r })).reverse(), { cat: you, x: 0, r: 98 }]
      .map(({ cat, x, r }) => ({ ...peekingCat(game, cx + x, COUNTER_Y, r, cat), x }));

    const counter = VIEW_H + BLEED - COUNTER_Y;
    ui.rect(cx, COUNTER_Y + counter / 2, VIEW_W + BLEED * 2, counter, C.card, 0);
    ui.rect(cx, COUNTER_Y + 9, VIEW_W + BLEED * 2, 18, C.cardLight, 0);
    ui.rect(cx, COUNTER_Y + 0.75, VIEW_W + BLEED * 2, 1.5, 0xffffff, 0, 0.22);
    ui.rect(cx, COUNTER_Y + 21, VIEW_W + BLEED * 2, 6, 0x08040f, 0, 0.22);
    // The one closest to the middle shows up last, as the star of the picture.
    cats.forEach(({ popUp, x }) => popUp(120 + (464 - Math.abs(x)) * 0.9));

    // On the counter: what you sell, and what it turns into.
    ui.own(drawBusinessIcon(game, 66, COUNTER_Y - 28, 35, 0));
    ui.icon(VIEW_W - 62, COUNTER_Y - 24, 32, 'coins');

    ui.txt(cx, 508, 'A game about making money so we can spend every last cent on our beloved cats and collect them all.', 22, '#ffffff')
      .setOrigin(0.5).setAlign('center').setWordWrapWidth(680);
    ui.txt(cx, 560, 'Fiscal responsibility has left the building.', 17, MUTED).setOrigin(0.5);
    ui.button(cx, 620, 280, 58, 'Open for business', C.green, onStart, 23);
    ui.button(cx, 680, 130, 34, 'Skip tour', C.grey, onSkip, 15);
  });
}

/** First-run guide. The page stays lit where the step points, and `onFinish` runs once however the tour ends. */
export function runTour(game: GameScene, which: 'home' | 'heaven', onFinish: () => void): Tour {
  const { ui } = game;
  const steps = which === 'home' ? homeSteps(game) : heavenSteps(game);
  const layer = game.add.container(0, 0).setDepth(20);
  let index = -1; // before the first step: the welcome screen
  let welcome: Phaser.GameObjects.Container | undefined;
  let card: Phaser.GameObjects.Container | undefined;
  let refresh: (() => void) | undefined;
  let uncover: (() => void) | undefined;

  // ---- the lit spot ----
  const { worldView } = game.cameras.main;
  const hole: Rect = { x: worldView.x, y: worldView.y, w: worldView.width || VIEW_W, h: worldView.height || VIEW_H };
  const shade = game.add.graphics();
  const drawShade = () => {
    const { x, y, w, h } = hole;
    const r = Math.min(16, w / 2, h / 2);
    const corner = (cx: number, cy: number, from: number) =>
      Array.from({ length: 9 }, (_, k): [number, number] => [cx + Math.cos(from - (k / 8) * (Math.PI / 2)) * r, cy + Math.sin(from - (k / 8) * (Math.PI / 2)) * r]);
    // One outline that walks around the page, steps in, and walks around the hole the other way.
    const inner = [
      ...corner(x + r, y + r, -Math.PI / 2), ...corner(x + r, y + h - r, Math.PI),
      ...corner(x + w - r, y + h - r, Math.PI / 2), ...corner(x + w - r, y + r, 0),
    ];
    const outer: [number, number][] = [[-BLEED, -BLEED], [VIEW_W + BLEED, -BLEED], [VIEW_W + BLEED, VIEW_H + BLEED], [-BLEED, VIEW_H + BLEED], [-BLEED, -BLEED]];
    shade.clear().fillStyle(C.scrim, 0.78).beginPath();
    [...outer, ...inner, inner[0]].forEach(([px, py], k) => (k ? shade.lineTo(px, py) : shade.moveTo(px, py)));
    shade.closePath().fillPath();
    shade.lineStyle(3, C.gold).strokeRoundedRect(x, y, w, h, r);
  };
  // Stops every click except those on a spot the player is meant to try.
  const blocker = game.add.zone(-BLEED, -BLEED, VIEW_W + BLEED * 2, VIEW_H + BLEED * 2).setOrigin(0);
  blocker.setInteractive(new Phaser.Geom.Rectangle(0, 0, VIEW_W + BLEED * 2, VIEW_H + BLEED * 2), (_: unknown, px: number, py: number) => {
    const step = steps[index];
    if (!step?.task && !step?.until) return true;
    const { x, y, w, h } = step.focus;
    return !Phaser.Geom.Rectangle.Contains(new Phaser.Geom.Rectangle(x, y, w, h), px - BLEED, py - BLEED);
  });
  layer.add([shade, blocker]);

  const removeCard = () => {
    if (card) game.tweens.killTweensOf([card, ...card.list]);
    card?.destroy();
    card = undefined;
    refresh = undefined;
  };
  const removeWelcome = () => {
    if (welcome) game.tweens.killTweensOf([welcome, ...welcome.list]);
    welcome?.destroy();
    welcome = undefined;
  };
  const destroy = () => {
    uncover?.();
    game.tweens.killTweensOf(hole);
    removeCard();
    removeWelcome();
    layer.destroy();
  };
  const finish = () => {
    destroy();
    onFinish();
  };

  const showStep = (next: number) => {
    removeCard();
    index = next;
    const step = steps[index];
    if (!step) return finish();
    game.tweens.killTweensOf(hole);
    if (ui.reduceMotion) {
      Object.assign(hole, step.focus);
      drawShade();
    } else game.tweens.add({ targets: hole, ...step.focus, duration: 480, ease: 'Quart.Out', onUpdate: drawShade, onComplete: drawShade });
    drawCard(step);
  };

  const drawCard = (step: Step) => {
    const { task, tail } = step;
    const last = index === steps.length - 1;
    card = game.add.container(0, 0);
    layer.add(card);
    ui.within(card, () => {
      const { x } = step.card;
      const body = ui.txt(x, 0, step.body, 17, '#ffffff').setOrigin(0.5, 0).setAlign('center').setLineSpacing(3).setWordWrapWidth(step.wrap ?? CARD_W - 90);
      const h = 72 + body.height + (task ? 58 : 0) + 78;
      const top = step.card.top ?? step.card.bottom! - h;
      const cats = step.cats.map(({ cat, x: dx, r }) => peekingCat(game, x + dx, top, r, cat));
      ui.dialog(x, top + h / 2, CARD_W, h);
      // The tail overlaps the card a little, so the card's hairline doesn't cut it off.
      const tailColor = tail.side === 'bottom' ? C.card : mix(C.card, 0xffffff, 0.06);
      const [bx, by, dx, dy] = tail.side === 'left' ? [x - CARD_W / 2 + 1.5, tail.at, -1, 0]
        : tail.side === 'top' ? [tail.at, top + 1.5, 0, -1] : [tail.at, top + h - 1.5, 0, 1];
      const pointer = ui.own(game.add.graphics({ x: bx, y: by }));
      pointer.fillStyle(tailColor).fillTriangle(dx * 17, dy * 17, dy * 12, dx * 12, -dy * 12, -dx * 12);
      cats.forEach(({ popUp }, k) => popUp(140 + k * 90));

      const title = ui.txt(x, top + 50, step.title, 25, '#ffffff', true).setOrigin(0.5);
      body.setY(top + 74);
      card!.bringToTop(body);

      const footer = top + h - 40;
      ui.button(x - 150, footer, 124, 40, 'Skip tour', C.grey, finish, 15);
      steps.forEach((_, k) => ui.icon(x + (k - (steps.length - 1) / 2) * 26, footer, 9, 'paw').setAlpha(k === index ? 1 : 0.28));
      // While there is something to try, that is the main action, and Next steps back.
      const next = ui.button(x + 150, footer, 124, 40, '', task ? C.cardLight : C.green, () => showStep(index + 1), 16);
      if (last) next.setLabel('Let’s go!');
      else next.setLabel('Next', 'arrowRight', true);

      if (task) refresh = taskRow(task, x, top + h - 104, title, body);
      else if (step.until) refresh = () => { if (step.until!()) finish(); };
    });
    if (ui.reduceMotion) return;
    card.setAlpha(0);
    game.tweens.add({ targets: card, alpha: 1, duration: 180, ease: 'Quart.Out' });
  };

  /** Coins that fill up as the player earns, and a pulsing outline on what to click. Returns the per-frame refresh. */
  const taskRow = (task: Task, x: number, y: number, title: Phaser.GameObjects.Text, body: Phaser.GameObjects.Text) => {
    const coins = Array.from({ length: COINS }, (_, k) => {
      const cx = x + (k - (COINS - 1) / 2) * 42;
      ui.disc(cx, y, 17);
      return ui.icon(cx, y, 13, 'coin').setAlpha(0.16);
    });
    const outline = ui.own(game.add.graphics());
    const { x: ringX, y: ringY, r: ringR } = task.target;
    // Open at the bottom, where the business shows its level.
    outline.lineStyle(3, C.gold).beginPath().arc(ringX, ringY, ringR, Phaser.Math.DegToRad(138), Phaser.Math.DegToRad(402)).strokePath();
    if (!ui.reduceMotion) game.tweens.add({ targets: outline, alpha: 0.2, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    let filled = 0;
    let ready = false;
    let bought = false;
    return () => {
      if (bought) return;
      if (task.done()) {
        bought = true;
        outline.setVisible(false);
        const at = index;
        game.time.delayedCall(PAYOFF, () => { if (card && index === at) showStep(at + 1); });
        return;
      }
      const now = Math.min(COINS, Math.floor(task.progress() * COINS));
      for (; filled < now; filled++) {
        coins[filled].setAlpha(1);
        ui.pop(coins[filled]);
      }
      if (ready || now < COINS) return;
      ready = true;
      title.setText(task.ready.title);
      body.setText(task.ready.body);
      const { x: tx, y: ty, w, h } = task.ready.target;
      outline.clear().lineStyle(3, C.gold).strokeRoundedRect(tx - 3, ty - 3, w + 6, h + 6, 13);
    };
  };

  if (which === 'home') {
    // The welcome screen covers the page, so drawing it underneath would only cost frames.
    const covered = game.children.list.filter((child) => child !== layer && (child as Phaser.GameObjects.Container).visible) as Phaser.GameObjects.Container[];
    covered.forEach((child) => child.setVisible(false));
    uncover = () => {
      covered.forEach((child) => { if (child.active) child.setVisible(true); });
      uncover = undefined;
    };
    welcome = game.add.container(0, 0);
    layer.add(welcome);
    showWelcome(game, welcome, () => {
      if (index >= 0) return;
      uncover?.();
      showStep(0);
      if (ui.reduceMotion) return removeWelcome();
      layer.bringToTop(welcome!);
      game.tweens.add({ targets: welcome, alpha: 0, duration: 260, ease: 'Quart.Out', onComplete: removeWelcome });
    }, finish);
  } else showStep(0);

  return { update: () => refresh?.(), destroy };
}
