import { BUSINESSES } from '../../logic/data/businesses.ts';
import type { IconName } from '../../logic/data/iconNames.ts';
import { SUPER_MANAGERS, SUPER_MULT, type SuperReward } from '../../logic/data/superManagers.ts';
import { superRewardText } from '../../logic/format.ts';
import type { Cat } from '../../logic/state.ts';
import { drawBusinessIcon } from '../art/businessIcon.ts';
import { C, EDGE, GOLD, MUTED, VIEW_H, VIEW_W } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { DESK_STAGE_H, deskScene } from './desk.ts';

// Managers are drawn with the same cat renderer, dressed for the job.
export const MANAGER_LOOKS: Cat[] = [
  { breed: 0, coat: 0, head: -1, face: -1, neck: 1 },
  { breed: 1, coat: 2, head: -1, face: -1, neck: 4 },
  { breed: 5, coat: 0, head: 8, face: -1, neck: -1 },
  { breed: 4, coat: 4, head: 6, face: -1, neck: -1 },
  { breed: 3, coat: 5, head: 0, face: -1, neck: -1 },
  { breed: 1, coat: 3, head: 3, face: -1, neck: -1 },
  { breed: 2, coat: 5, head: -1, face: 2, neck: -1 },
  { breed: 4, coat: 6, head: 11, face: -1, neck: -1 },
  { breed: 0, coat: 1, head: -1, face: 5, neck: -1 },
  { breed: 6, coat: 3, head: -1, face: 9, neck: -1 },
];

// Super managers outrank the regular ones, and dress like it.
export const SUPER_LOOKS: Cat[] = [
  { breed: 4, coat: 6, head: 6, face: -1, neck: -1 },
  { breed: 3, coat: 5, head: -1, face: 2, neck: 7 },
  { breed: 1, coat: 1, head: 8, face: -1, neck: -1 },
  { breed: 5, coat: 0, head: 6, face: 5, neck: -1 },
  { breed: 2, coat: 5, head: -1, face: -1, neck: 4 },
  { breed: 4, coat: 4, head: 8, face: -1, neck: 7 },
  { breed: 7, coat: 3, head: 3, face: 2, neck: -1 },
  { breed: 6, coat: 6, head: 11, face: -1, neck: 10 },
  { breed: 5, coat: 1, head: -1, face: 9, neck: -1 },
  { breed: 7, coat: 7, head: 11, face: 5, neck: 10 },
];

const W = 540;
const CX = VIEW_W / 2;
const INNER = W - 56;

type Intro = {
  name: string;
  personality: string;
  quote: string;
  look: Cat;
  business: number;
  /** Color of the light and of the tag. */
  color: number;
  /** What stands on the desk opposite the business. */
  prop: IconName;
  /** Facts shown side by side under the quote: label, value and an optional icon. */
  facts?: [label: string, value: string, icon?: IconName][];
};

/** A new hire at their desk, introducing themselves in character. */
function showIntro(game: GameScene, { name, personality, quote, look, business, color, prop, facts }: Intro) {
  const { ui } = game;
  const h = facts ? 596 : 522;
  const top = VIEW_H / 2 - h / 2;
  ui.openPanel(name, personality, h, () => {
    const stageY = top + 104;
    deskScene(game, CX - INNER / 2, stageY, INNER, look, (x, y, r) => drawBusinessIcon(game, x, y, r, business), prop, `Now runs the ${BUSINESSES[business].name}`, color);
    ui.txt(CX, stageY + DESK_STAGE_H + 64, `“${quote}”`, 17, '#ffffff').setOrigin(0.5).setAlign('center').setLineSpacing(4).setWordWrapWidth(436);
    if (facts) {
      const y = stageY + DESK_STAGE_H + 148;
      ui.rect(CX, y, INNER, 58, C.dark, 12);
      ui.rect(CX, y, 1, 34, 0xffffff, 0, EDGE);
      facts.forEach(([label, value, icon], k) => {
        const x = CX + (k - 0.5) * (INNER / 2);
        ui.txt(x, y - 13, label, 13, MUTED).setOrigin(0.5);
        if (icon) ui.iconText(x, y + 10, icon, 10, value, 18, GOLD, true);
        else ui.txt(x, y + 10, value, 18, GOLD, true).setOrigin(0.5);
      });
    }
    ui.button(CX, top + h - 54, INNER, 52, 'Welcome aboard!', C.green, () => ui.closePanel(), 20);
  }, undefined, { w: W });
  game.sfx.play('hire');
}

const REWARD_ICONS: Record<SuperReward['kind'], IconName> = { diamond: 'diamond', zoomies: 'bolt', angel: 'halo', fish: 'fish' };

/** Same introduction for a super manager, plus what the hire brings. */
export function showSuperManagerIntro(game: GameScene, i: number) {
  const { name, personality, intro, reward } = SUPER_MANAGERS[i];
  showIntro(game, {
    name, personality, quote: intro, look: SUPER_LOOKS[i], business: i, color: C.gold, prop: 'royalCrown',
    facts: [['Profits, forever', `x${SUPER_MULT}`], ['Hiring bonus', superRewardText(reward), REWARD_ICONS[reward.kind]]],
  });
}

/** `free` is for the manager who joins on their own, and says so. */
export function showManagerIntro(game: GameScene, i: number, free = false) {
  const { manager, intro } = BUSINESSES[i];
  const personality = free ? 'Saw how hard you work and took over for free!' : BUSINESSES[i].personality;
  showIntro(game, { name: manager, personality, quote: intro, look: MANAGER_LOOKS[i], business: i, color: C.pink, prop: 'clipboard' });
}
