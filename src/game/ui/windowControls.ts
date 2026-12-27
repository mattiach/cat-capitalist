import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { IconName } from '../art/icons.ts';
import { C, VIEW_H, VIEW_W } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { peekingCat } from './peekingCat.ts';

const EXIT_W = 480;
const EXIT_H = 258;

/** Desktop only: F11 or the header button enter fullscreen; while fullscreen, that button and Esc ask before leaving the game. */
export function createWindowControls(game: GameScene) {
  if (!isTauri()) return;
  const { ui } = game;
  const win = getCurrentWindow();
  const setFullscreen = (value: boolean) => void win.setFullscreen(value);

  const confirmExit = () => {
    if (ui.hasPanel || game.touring) return;
    const top = VIEW_H / 2 - EXIT_H / 2 + 34; // lower than centered, to balance the cat above the edge
    const w = EXIT_W - 56;
    const half = (w - 12) / 2;
    const you = game.s.cats[game.s.favorite] ?? game.s.cats[0];
    let cat: ReturnType<typeof peekingCat> | undefined;
    ui.openPanel('Leave Cat Capitalist?', 'Your progress is saved and your managers keep working.', EXIT_H, () => {
      cat?.popUp(120);
      ui.button(VIEW_W / 2, top + 152, w, 52, 'Keep playing', C.green, () => ui.closePanel(), 20);
      ui.button(VIEW_W / 2 - (half + 12) / 2, top + 210, half, 44, 'Windowed', C.grey, () => { ui.closePanel(); setFullscreen(false); }, 16);
      ui.button(VIEW_W / 2 + (half + 12) / 2, top + 210, half, 44, 'Exit game', C.orange, () => { game.save(); void win.close(); }, 16);
    }, undefined, { w: EXIT_W, top, behind: () => { cat = peekingCat(game, VIEW_W / 2, top, 56, you); } });
  };

  game.buyBox.setX(0);
  const headerButton = (icon: IconName, onClick: () => void) => {
    const box = game.add.container(0, 0).setVisible(false);
    ui.within(box, () => {
      ui.button(1244, 48, 40, 40, '', C.grey, onClick, 19, icon);
    });
    return box;
  };
  const closeButton = headerButton('close', confirmExit);
  const fullscreenButton = headerButton('fullscreen', () => setFullscreen(true));

  let fullscreen = false;
  const syncFullscreen = async () => {
    fullscreen = await win.isFullscreen();
    closeButton.setVisible(fullscreen);
    fullscreenButton.setVisible(!fullscreen);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'F11') {
      event.preventDefault();
      setFullscreen(!fullscreen);
    } else if (event.key === 'Escape' && fullscreen) {
      confirmExit();
    }
  };
  void syncFullscreen();
  window.addEventListener('resize', syncFullscreen);
  window.addEventListener('keydown', onKey);
  game.events.once('destroy', () => {
    window.removeEventListener('resize', syncFullscreen);
    window.removeEventListener('keydown', onKey);
  });
}
