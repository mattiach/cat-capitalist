import { AWARD_GROUPS, AWARDS, type AwardGroup } from '../../logic/awards.ts';
import type { IconName } from '../../logic/data/iconNames.ts';
import { mix } from '../art/color.ts';
import { C, CX, CY, EDGE, GOLD, MUTED, PAGER_GAP, PAGER_X, PAGER_Y, ROW_TOP } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';

const GROUP_ICONS: Record<AwardGroup, IconName> = { Earnings: 'coin', Empire: 'shop', Collection: 'catFace', Prestige: 'halo', Diamonds: 'diamond' };
/** One page per group. Saves keep using each award's position in AWARDS. */
const PAGES = AWARD_GROUPS.map((group) => ({ group, awards: AWARDS.flatMap((a, k) => (a.group === group ? [k] : [])) }));
const VIEW_WIDTH = 1048;
const FOOTER_Y = PAGER_Y + 14;
const GAP = 10;
/** Every page shares one grid; the largest group fills six rows of it. */
const COLUMNS = 3;
const CARD_W = (VIEW_WIDTH - GAP * (COLUMNS - 1)) / COLUMNS;
const CARD_H = 74;
const MEDAL_R = 27;
const TEXT_X = MEDAL_R * 2 + 34;
const TAB_W = 174;
const TAB_GAP = 6;
/** Survives the rebuild that follows a new award. */
let page = 0;

export function awardsView(game: GameScene) {
  const { s, ui } = game;
  const hasNew = ({ awards }: (typeof PAGES)[number]) => awards.some((k) => game.isNew(k));
  const firstNew = PAGES.findIndex(hasNew);
  if (firstNew >= 0) page = firstNew;
  ui.title('Awards', '');

  const layer = ui.own(game.add.container(0, 0));
  const drawPage = () => {
    layer.removeAll(true);
    ui.within(layer, () => PAGES[page].awards.forEach((k, n) => {
      const a = AWARDS[k];
      const done = s.awards[k];
      const x = CX + (n % COLUMNS) * (CARD_W + GAP);
      const y = ROW_TOP + Math.floor(n / COLUMNS) * (CARD_H + GAP);
      const cy = y + CARD_H / 2;
      const right = x + CARD_W - 18;
      const accent = a.group === 'Diamonds' ? C.diamond : C.gold;
      // Earned awards are raised cards with a lit medal; the rest are quiet wells waiting to be filled.
      if (done) ui.box(x, y, CARD_W, CARD_H);
      else ui.rect(x + CARD_W / 2, cy, CARD_W, CARD_H, C.unavailable, 14).setStrokeStyle(1, 0xffffff, EDGE);
      const medal = ui.disc(x + 18 + MEDAL_R, cy, MEDAL_R, done ? accent : undefined);
      if (done) medal.setFillStyle(mix(C.dark, accent, 0.2));
      if (done) ui.icon(x + 18 + MEDAL_R, cy, MEDAL_R * 0.68, a.icon);
      else ui.icon(x + 18 + MEDAL_R, cy, MEDAL_R * 0.46, 'lock').setAlpha(0.4);

      const reward = ui.txt(right, cy, String(a.fish), 16, done ? MUTED : GOLD, true).setOrigin(1, 0.5);
      const fish = ui.icon(right - reward.width - 14, cy, 9, 'fish').setAlpha(done ? 0.6 : 1);
      if (done) {
        reward.setY(cy - 9);
        fish.setY(cy - 9);
        ui.txt(right, cy + 11, 'claimed', 12, MUTED).setOrigin(1, 0.5);
      }

      const room = CARD_W - TEXT_X - 76;
      const name = ui.txt(x + TEXT_X, cy, a.name, 16, done ? '#ffffff' : MUTED, true);
      const desc = ui.txt(x + TEXT_X, cy, a.desc, 13, MUTED).setWordWrapWidth(room);
      name.setScale(Math.min(1, room / name.width));
      const block = name.displayHeight + desc.height;
      name.setY(cy - block / 2);
      desc.setY(name.y + name.displayHeight);
      if (game.isNew(k)) ui.newTag(x + 18 + MEDAL_R, cy + MEDAL_R - 2);
    }));
  };

  const open = (next: number) => {
    if (next === page || !PAGES[next]) return;
    const dir = next > page ? 1 : -1;
    page = next;
    ui.turnPage(layer, dir, CARD_W + GAP, drawPage);
    refresh();
  };
  const tabs = PAGES.map((entry, k) => {
    const x = CX + VIEW_WIDTH - (PAGES.length - k) * (TAB_W + TAB_GAP) + TAB_GAP + TAB_W / 2;
    const earned = entry.awards.filter((award) => s.awards[award]).length;
    const button = ui.button(x, CY + 14, TAB_W, 34, `${entry.group}  ${earned}/${entry.awards.length}`, C.cardLight, () => open(k), 14, GROUP_ICONS[entry.group]);
    const tag = ui.newTag(x + TAB_W / 2 - 14, CY - 2);
    return { button, tag, entry };
  });

  const unlocked = ui.txt(CX, FOOTER_Y, String(s.awards.filter(Boolean).length), 18, GOLD, true).setOrigin(0, 0.5);
  ui.txt(CX + unlocked.width + 6, FOOTER_Y, `of ${AWARDS.length} unlocked`, 15, MUTED).setOrigin(0, 0.5);
  ui.txt(CX + VIEW_WIDTH, FOOTER_Y, 'Each award pays Golden Fish', 15, MUTED).setOrigin(1, 0.5);
  const showPager = ui.pager(PAGER_X, FOOTER_Y, PAGER_GAP, (dir) => open(page + dir));
  const refresh = () => {
    tabs.forEach(({ button, tag, entry }, k) => {
      button.setColor(k === page ? C.orange : C.cardLight);
      tag.setVisible(k !== page && hasNew(entry));
    });
    showPager(page, PAGES.length, PAGES.slice(0, page).some(hasNew), PAGES.slice(page + 1).some(hasNew));
  };
  drawPage();
  refresh();
}
