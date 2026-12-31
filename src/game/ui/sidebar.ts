import Phaser from 'phaser';
import { ACCESSORIES } from '../../logic/data/accessories.ts';
import { RARITIES } from '../../logic/data/cats.ts';
import { RETIRED_UPGRADE_NAMES, UPGRADES } from '../../logic/data/upgrades.ts';
import { canAffordAccessory, catListing, catName, catRarity, findableCatCombos } from '../../logic/collection.ts';
import { angelsToClaim } from '../../logic/prestige.ts';
import { canVisitCatShop, catShopPrice } from '../../logic/catShop.ts';
import { managerCost, superManagersOpen } from '../../logic/economy.ts';
import { DIAMOND_CATS } from '../../logic/data/diamonds.ts';
import { FISH_CATS } from '../../logic/data/cats.ts';
import { anyInvestmentReady, investorsOpen } from '../../logic/investors.ts';
import { affordableForever, affordableSuper } from '../../logic/tips.ts';
import { hex, mix } from '../art/color.ts';
import { idleCat } from '../art/idleCat.ts';
import { BLEED, C, EDGE, MUTED, VIEW_H } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { TABS, type Tab } from '../views/index.ts';
import { recolor } from './Ui.ts';

const NAV_TABS = TABS.filter((tab) => tab.id !== 'cheats');
/** Each of these starts a new group of rows, set apart by a gap and a thin line. */
const SECTION_STARTS = ['upgrades', 'cattery'].map((id) => NAV_TABS.findIndex((tab) => tab.id === id));
const SECTION_GAP = 14;
/** Width of the game's name: nearly the whole sidebar. */
const TITLE_W = 186;
export const CAT_CARD = { x: 12, y: 494, w: 176, h: 214 };
/** Middle of the free space between the title and the cat card; the rows are centered on it. */
const NAV_MIDDLE = 286;
/** Row position; the list stays centered. */
const navY = (k: number) => {
  const rows = NAV_TABS.length;
  const row = k;
  const gaps = SECTION_STARTS.filter((start) => k >= start).length;
  return NAV_MIDDLE - ((rows - 1) * 31 + SECTION_STARTS.length * SECTION_GAP) / 2 + row * 31 + gaps * SECTION_GAP;
};
export const tabRowY = (id: Tab) => navY(NAV_TABS.findIndex((tab) => tab.id === id));
/** The open tab is a raised row with an orange name, so its icon keeps its own colors. */
const ACTIVE = mix(C.side, C.cardLight, 0.8);
const HOVER = mix(C.side, 0xffffff, 0.08);

export type Sidebar = { refresh: () => void; drawFavorite: () => void };

/** Tab navigation with "something to do" badges, plus the favorite cat card. */
export function createSidebar(game: GameScene): Sidebar {
  const { ui } = game;
  game.add.rectangle(100 - BLEED / 2, VIEW_H / 2, 200 + BLEED, VIEW_H + BLEED * 2, C.side);
  game.add.rectangle(199.5, VIEW_H / 2, 1, VIEW_H + BLEED * 2, 0xffffff, EDGE);
  // One line across the sidebar: it stands out through weight, height and two colors instead of size.
  const words = ([['Cat', '#ffe9cf'], ['Capitalist', hex(C.orange)]] as const).map(([word, color]) =>
    ui.txt(0, 44, word, 26, color, true).setFontStyle('700').setShadow(0, 3, '#0a0512', 4, false, true).setOrigin(0, 0.5));
  const gap = 6;
  const fit = TITLE_W / (words[0].width + gap + words[1].width);
  words.forEach((word) => word.setScale(fit, fit * 1.25));
  words[0].setX(100 - TITLE_W / 2);
  words[1].setX(words[0].x + words[0].displayWidth + gap * fit);

  SECTION_STARTS.forEach((start) => game.add.rectangle(100, navY(start) - 15.5 - SECTION_GAP / 2, 152, 1, 0xffffff, EDGE));

  const nav = NAV_TABS.map(({ id, label, icon }, k) => {
    const y = navY(k);
    const bg = ui.rect(100, y, 176, 29, C.side, 10).setInteractive({ useHandCursor: true });
    const tabIcon = ui.icon(34, y, 10, icon);
    const lockIcon = ui.icon(34, y, 10, 'lock').setVisible(false);
    const labelText = ui.txt(52, y, label, 15, '#ffffff', true).setOrigin(0, 0.5);
    bg.on('pointerdown', () => {
      if (id === 'heaven' && !game.canVisitHeaven()) return;
      if (id === 'catShop' && !canVisitCatShop(game.s)) return;
      if (id === 'superManagers' && !superManagersOpen(game.s)) return;
      if (id === 'investors' && !investorsOpen(game.s)) return;
      if ((id === 'boutique' || id === 'awards') && !game.hasManager()) return;
      game.sfx.play('tab');
      game.show(id);
    });
    const item = { id, bg, label, labelText, tabIcon, lockIcon, badge: game.add.circle(176, y, 4.5, C.pink), locked: false, hovered: false };
    bg.on('pointerover', () => { item.hovered = true; });
    bg.on('pointerout', () => { item.hovered = false; });
    return item;
  });

  const catCard = ui.box(CAT_CARD.x, CAT_CARD.y, CAT_CARD.w, CAT_CARD.h).setInteractive({ useHandCursor: true });
  catCard.on('pointerdown', () => {
    game.selectedCat = game.s.favorite;
    game.sfx.play('tab');
    game.show('cattery');
  });
  catCard.on('pointerover', () => catCard.setStrokeStyle(2, C.orange));
  catCard.on('pointerout', () => catCard.setStrokeStyle(1, 0xffffff, EDGE));
  ui.txt(100, 512, 'Your cat', 14, MUTED).setOrigin(0.5);
  const name = ui.txt(100, 684, '', 15, '#ffffff', true).setOrigin(0.5).setAlign('center').setWordWrapWidth(160);
  let portrait: Phaser.GameObjects.Container | undefined;

  const drawFavorite = () => {
    const cat = game.s.cats[game.s.favorite] ?? game.s.cats[0];
    portrait?.destroy();
    const effects = ACCESSORIES.flatMap((item, i) => game.s.accessories[i] && item.effect ? [item.effect] : []);
    portrait = idleCat(game, 100, 610, 48, cat, effects);
    name.setText(catName(cat)).setColor(hex(RARITIES[catRarity(cat)].color));
  };
  drawFavorite();

  const refresh = () => {
    const s = game.s;
    const badges: Record<Tab, boolean> = {
      businesses: false,
      managers: s.biz.some((b, i) => !b.manager && b.owned > 0 && s.money >= managerCost(s, i)),
      superManagers: affordableSuper(s) >= 0,
      investors: anyInvestmentReady(s, Date.now()),
      upgrades: UPGRADES.some((u, k) => !RETIRED_UPGRADE_NAMES.has(u.name) && !s.upgrades[k] && s.money >= u.cost) || affordableForever(s) >= 0,
      cattery: [...DIAMOND_CATS, ...FISH_CATS].some((c) => s[catListing(c.breed, c.coat)!.currency] >= c.price && !s.cats.some((owned) => owned.breed === c.breed && owned.coat === c.coat)),
      catShop: canVisitCatShop(s) && s.money >= catShopPrice(s) && findableCatCombos(s).length > 0,
      boutique: ACCESSORIES.some((_, k) => !s.accessories[k] && canAffordAccessory(s, k)),
      music: false,
      awards: false,
      heaven: game.canVisitHeaven() && angelsToClaim(s) >= Math.max(10, s.angels),
      cheats: false,
      profile: false,
    };
    nav.forEach((item) => {
      const { id, bg, labelText, tabIcon, lockIcon, badge } = item;
      const locked = (id === 'heaven' && !game.canVisitHeaven()) || (id === 'catShop' && !canVisitCatShop(s)) || (id === 'superManagers' && !superManagersOpen(s)) || (id === 'investors' && !investorsOpen(s)) ||
        ((id === 'boutique' || id === 'awards') && !game.hasManager());
      if (locked !== item.locked) {
        if (locked) {
          bg.disableInteractive();
          item.hovered = false;
        }
        else bg.setInteractive({ useHandCursor: true });
        tabIcon.setVisible(!locked);
        lockIcon.setVisible(locked);
      }
      item.locked = locked;
      const active = id === game.tab || (id === 'profile' && game.tab === 'cheats');
      bg.setFillStyle(active ? ACTIVE : item.hovered ? HOVER : C.side);
      lockIcon.setAlpha(0.45);
      recolor(labelText, active ? hex(C.orange) : locked ? MUTED : '#ffffff').setAlpha(locked ? 0.5 : 1);
      // Pink dot: something known you can act on.
      badge.setVisible(!locked && badges[id]);
    });
  };

  refresh();
  return { refresh, drawFavorite };
}
