import { invoke, isTauri } from '@tauri-apps/api/core';
import { AWARDS } from '../../logic/awards.ts';
import { CHEATS } from '../../logic/cheats.ts';
import { bestCatBonusPct, catName, catRarity, TOTAL_CAT_COMBINATIONS, undiscoveredCatCombos } from '../../logic/collection.ts';
import { ACCESSORIES } from '../../logic/data/accessories.ts';
import { RARITIES } from '../../logic/data/cats.ts';
import type { IconName } from '../../logic/data/iconNames.ts';
import { incomeRate, profitMult } from '../../logic/economy.ts';
import { fmt, durationParts, fmtCompact, fmtDuration } from '../../logic/format.ts';
import { parseSaveData, restartedState, type State } from '../../logic/state.ts';
import { hex } from '../art/color.ts';
import { drawCat } from '../art/drawCat.ts';
import { C, CX, CY, EDGE, GOLD, MUTED, RED, VIEW_H, VIEW_W } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { clearSave } from '../save.ts';

const TILES: [icon: IconName, label: string, value: (s: State) => string][] = [
  ['coins', 'Income per second', (s) => fmt(incomeRate(s))],
  ['chart', 'Profit multiplier', (s) => { const p = profitMult(s); return `x${p < 1000 ? p.toFixed(2) : fmtCompact(p)}`; }],
  ['heart', 'Best cat bonus', (s) => `+${bestCatBonusPct(s)}`],
  ['halo', 'Angel Cats', (s) => fmtCompact(s.angels)],
  ['star', 'Ascensions', (s) => fmtCompact(s.ascensions)],
  ['paw', 'Strays caught', (s) => fmtCompact(s.strays)],
];

const COLLECTIONS: [icon: IconName, label: string, color: number, done: (s: State) => number, total: number][] = [
  ['catFace', 'Cats collected', C.pink, (s) => TOTAL_CAT_COMBINATIONS - undiscoveredCatCombos(s).length, TOTAL_CAT_COMBINATIONS],
  ['pinkBow', 'Accessories', C.orange, (s) => ACCESSORIES.filter((_, k) => s.accessories[k]).length, ACCESSORIES.length],
  ['trophy', 'Awards', C.gold, (s) => s.awards.filter(Boolean).length, AWARDS.length],
];

const GAP = 12;
/** Two columns: the empire on the left, time and collections on the right. */
const MAIN_W = 688;
const SIDE_X = CX + MAIN_W + GAP;
const SIDE_W = 1048 - MAIN_W - GAP;

/** Favorite cat and lifetime earnings. */
function hero(game: GameScene, top: number) {
  const { ui } = game;
  ui.box(CX, top, MAIN_W, 172);
  const cat = game.s.cats[game.s.favorite] ?? game.s.cats[0];
  const rarity = RARITIES[catRarity(cat)].color;
  ui.disc(CX + 94, top + 86, 66, rarity);
  ui.own(drawCat(game, CX + 94, top + 94, 40, cat));
  ui.txt(CX + 190, top + 26, catName(cat), 17, hex(rarity), true);
  ui.txt(CX + 190, top + 62, 'Lifetime earnings', 15, MUTED);
  const lifetime = ui.txt(CX + 190, top + 80, '', 48, GOLD, true);
  return () => lifetime.setText(fmt(game.s.lifetime));
}

/** How long the player has played, and how long ago the game started. */
function clock(game: GameScene, top: number) {
  const { ui } = game;
  ui.box(SIDE_X, top, SIDE_W, 172);
  ui.disc(SIDE_X + 52, top + 61, 32);
  ui.icon(SIDE_X + 52, top + 61, 21, 'pocketWatch');
  const left = SIDE_X + 102;
  ui.txt(left, top + 22, 'Time played', 15, MUTED);
  // Up to two numbers, each followed by its unit in smaller type on the same baseline.
  const line = ui.own(game.add.container(left, top + 40));
  const parts = ui.within(line, () => [0, 1].map(() => ({ value: ui.txt(0, 0, '', 42, '#ffffff', true), unit: ui.txt(0, 21, '', 19, MUTED, true) })));
  ui.rect(SIDE_X + SIDE_W / 2, top + 122, SIDE_W - 40, 1, 0xffffff, 0, EDGE);
  ui.icon(SIDE_X + 31, top + 147, 10, 'shop');
  ui.txt(SIDE_X + 50, top + 147, 'In business for', 15, MUTED).setOrigin(0, 0.5);
  const since = ui.txt(SIDE_X + SIDE_W - 20, top + 147, '', 16, '#ffffff', true).setOrigin(1, 0.5);
  return () => {
    const { s } = game;
    const played = durationParts(s.playSeconds);
    let x = 0;
    parts.forEach(({ value, unit }, k) => {
      value.setText(played[k] ? String(played[k].value) : '').setX(x);
      unit.setText(played[k]?.unit ?? '').setX(x + value.width + 5);
      x = unit.x + unit.width + 13;
    });
    line.setScale(Math.min(1, (SIDE_X + SIDE_W - 20 - left) / (x - 13)));
    since.setText(fmtDuration((Date.now() - s.startedAt) / 1000));
  };
}

function statTiles(game: GameScene, top: number) {
  const { ui } = game;
  const w = (MAIN_W - GAP * 2) / 3;
  const values = TILES.map(([icon, label], k) => {
    const x = CX + (k % 3) * (w + GAP);
    const y = top + Math.floor(k / 3) * 94;
    ui.box(x, y, w, 82);
    ui.disc(x + 38, y + 41, 22);
    ui.icon(x + 38, y + 41, 14, icon);
    ui.txt(x + 72, y + 16, label, 14, MUTED);
    return ui.txt(x + 72, y + 35, '', 22, '#ffffff', true);
  });
  return () => values.forEach((value, k) => {
    value.setText(TILES[k][2](game.s));
    value.setScale(Math.min(1, (w - 84) / value.width));
  });
}

function collectionBars(game: GameScene, top: number) {
  const { ui } = game;
  ui.box(SIDE_X, top, SIDE_W, 176);
  const barX = SIDE_X + 54;
  const barW = SIDE_W - 74;
  const bars = COLLECTIONS.map(([icon, label, color], k) => {
    const y = top + 14 + k * 52;
    ui.icon(SIDE_X + 30, y + 22, 13, icon);
    ui.txt(barX, y + 4, label, 14, '#ffffff', true);
    const count = ui.txt(barX + barW, y + 4, '', 14, MUTED, true).setOrigin(1, 0);
    return { count, setBar: ui.bar(barX, y + 29, barW, 8, color) };
  });
  return () => bars.forEach((bar, k) => {
    const [, , , done, total] = COLLECTIONS[k];
    const n = done(game.s);
    bar.count.setText(`${n} / ${total}`);
    bar.setBar(n / total);
  });
}

/** A quiet clickable tile: icon, name and what it does. It lights up in its color on hover. */
function actionTile(game: GameScene, x: number, y: number, w: number, icon: IconName, title: string, detail: string, color: number, onClick: () => void) {
  const { ui } = game;
  const h = 88;
  const tile = ui.rect(x + w / 2, y + h / 2, w, h, C.dark, 12).setStrokeStyle(1.5, C.cardLight).setInteractive({ useHandCursor: true });
  ui.rect(x + 36, y + h / 2, 42, 42, C.card, 21);
  ui.icon(x + 36, y + h / 2, 14, icon);
  ui.txt(x + 68, y + 22, title, 16, hex(color), true);
  ui.txt(x + 68, y + 45, detail, 13, MUTED);
  tile.on('pointerover', () => tile.setStrokeStyle(2, color));
  tile.on('pointerout', () => tile.setStrokeStyle(1.5, C.cardLight));
  tile.on('pointerdown', () => {
    game.sfx.play('click');
    onClick();
  });
}

export function profileView(game: GameScene) {
  const { ui } = game;
  ui.title('Profile', 'Your cat empire at a glance.');
  const top = CY + 48;
  const updates = [hero(game, top), clock(game, top), statTiles(game, top + 184), collectionBars(game, top + 184)];

  // save file
  const lowerTop = top + 372;
  const lowerH = 180;
  ui.box(CX, lowerTop, MAIN_W, lowerH);
  ui.txt(CX + 20, lowerTop + 14, 'Save file', 19, '#ffffff', true);
  // Doubles as the result line of the actions below.
  const status = ui.txt(CX + 20, lowerTop + 42, 'Keep a copy so you never lose your progress.', 14, MUTED);
  const tileW = (MAIN_W - 32 - GAP * 2) / 3;
  const tileX = (k: number) => CX + 16 + k * (tileW + GAP);
  const tileY = lowerTop + 76;

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.save,application/json';
  fileInput.setAttribute('aria-label', 'Load cat-capitalist.save');
  Object.assign(fileInput.style, { width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' });
  ui.own(game.add.dom(-20, -20, fileInput).setAlpha(0));

  actionTile(game, tileX(0), tileY, tileW, 'floppy', 'Export', 'Download a backup', C.green, async () => {
    const contents = JSON.stringify(game.s, null, 2);
    if (!isTauri()) {
      const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'cat-capitalist.save';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.setText('Save exported as cat-capitalist.save.').setColor(hex(C.green));
      return;
    }
    try {
      if (await invoke<boolean>('export_save', { contents })) status.setText('Backup saved.').setColor(hex(C.green));
    } catch {
      status.setText('Could not save the file. Try another folder.').setColor(RED);
    }
  });
  actionTile(game, tileX(1), tileY, tileW, 'clipboard', 'Import', 'Load a .save file', C.orange, () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const imported = parseSaveData(await file.text());
      if (!imported) {
        status.setText('Invalid save file. Your current game is unchanged.').setColor(RED);
        return;
      }
      game.s = imported;
      game.buyMode = imported.buyMode;
      game.selectedCat = Math.min(game.selectedCat, imported.cats.length - 1);
      game.save();
      game.sidebar.drawFavorite();
      game.show('businesses');
      ui.toast('Save imported successfully.');
    } catch {
      status.setText('Could not read this file. Your current game is unchanged.').setColor(RED);
    }
  });

  actionTile(game, tileX(2), tileY, tileW, 'yarn', 'New game', 'Start from zero', C.red, () => {
    ui.openPanel('Start over?', 'Your game and bought songs will be lost. Export first to keep a copy.', 300, () => {
      ui.button(VIEW_W / 2 - 100, VIEW_H / 2 + 58, 190, 46, 'Start over', C.red, () => {
        game.s = restartedState(game.s);
        clearSave();
        game.selectedCat = 0;
        game.buyMode = 3;
        game.resetFlyingCats();
        game.save();
        game.sidebar.drawFavorite();
        ui.closePanel();
        game.show('businesses');
        ui.toast('A new game has started.');
      }, 16);
      ui.button(VIEW_W / 2 + 110, VIEW_H / 2 + 58, 160, 46, 'Keep playing', C.grey, () => ui.closePanel(), 16);
    });
  });

  // cheats
  const redeemed = CHEATS.filter((cheat) => game.s.redeemedCheats.includes(cheat.code)).length;
  ui.box(SIDE_X, lowerTop, SIDE_W, lowerH);
  ui.txt(SIDE_X + 20, lowerTop + 14, 'Cheats', 19, '#ffffff', true);
  ui.txt(SIDE_X + 20, lowerTop + 42, redeemed ? `${redeemed} of ${CHEATS.length} codes redeemed` : 'No codes redeemed yet', 14, MUTED);
  // The counter waits for the first code, so it doesn't give away that there are more.
  if (redeemed) CHEATS.forEach((_, k) => ui.own(game.add.circle(SIDE_X + SIDE_W - 26 - (CHEATS.length - 1 - k) * 18, lowerTop + 28, 5, k < redeemed ? C.green : C.dark)));
  actionTile(game, SIDE_X + 16, tileY, SIDE_W - 32, 'gamepad', 'Enter a code', 'Claim one-time rewards', C.orange, () => game.show('cheats'));

  return () => updates.forEach((update) => update());
}
