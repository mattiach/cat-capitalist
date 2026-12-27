import { CHEATS, redeemCheat } from '../../logic/cheats.ts';
import type { IconName } from '../../logic/data/iconNames.ts';
import { hex } from '../art/color.ts';
import { BOLD, BUY_ALL_X, C, CX, CY, EDGE, MUTED } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { revealCat } from '../ui/catReveal.ts';

const ICONS: Record<string, IconName> = { MONEY: 'banknote', GOLDENFISH: 'fish', ZOOMIES: 'heart', MEOW: 'pinkBow', CAT: 'catFace', LION: 'royalCrown' };
const GAP = 12;
const INPUT_EDGE = '#80669a';
const FORM_H = 172;
const CARD_W = (1048 - GAP * 2) / 3;
const CARD_H = 178;

export function cheatsView(game: GameScene) {
  const { ui } = game;
  const count = ui.title('Cheats', '').setX(BUY_ALL_X - 75);
  ui.button(BUY_ALL_X + 10, CY + 14, 130, 34, 'Profile', C.grey, () => {
    game.sfx.play('tab');
    game.show('profile');
  }, 15, 'arrowLeft');

  // code form
  const top = CY + 48;
  const formX = CX + 440;
  const inputW = 420;
  const inputH = 52;
  ui.box(CX, top, 1048, FORM_H);
  ui.disc(CX + 62, top + FORM_H / 2, 38);
  ui.icon(CX + 62, top + FORM_H / 2, 25, 'gamepad');
  ui.txt(CX + 120, top + 48, 'Got a code?', 24, '#ffffff', true);
  ui.txt(CX + 120, top + 82, 'Each one works once, and its reward is saved with your game.', 15, MUTED).setWordWrapWidth(280);

  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 24;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', 'Cheat code');
  Object.assign(input.style, {
    width: `${inputW}px`, height: `${inputH}px`, boxSizing: 'border-box', padding: '0 18px',
    border: `2px solid ${INPUT_EDGE}`, borderRadius: '12px', outline: 'none',
    background: hex(C.dark), color: '#ffffff', font: `${BOLD} 20px Fredoka, sans-serif`, caretColor: hex(C.orange),
    letterSpacing: '1px', textAlign: 'center', textTransform: 'uppercase',
  });
  input.addEventListener('focus', () => { input.style.borderColor = hex(C.orange); });
  input.addEventListener('blur', () => { input.style.borderColor = INPUT_EDGE; });
  input.placeholder = 'Type it here';
  const inputY = top + 68;
  // Placed by its corner: Phaser centers by a measured width that leaves out the border, and sometimes the padding.
  ui.own(game.add.dom(formX, inputY - inputH / 2, input).setOrigin(0));

  // Room for three lines: LION has a lot to say.
  const status = ui.txt(formX, top + 106, 'Uppercase or lowercase, both work.', 15, MUTED).setWordWrapWidth(584);

  // one card per code: the reward is known, the code stays hidden until it is used
  const cards = CHEATS.map((cheat, index) => {
    const x = CX + (index % 3) * (CARD_W + GAP);
    const y = top + FORM_H + GAP + Math.floor(index / 3) * (CARD_H + GAP);
    const middle = x + CARD_W / 2;
    const card = ui.box(x, y, CARD_W, CARD_H);
    const disc = ui.own(game.add.circle(middle, y + 50, 31, C.dark));
    ui.icon(middle, y + 50, 20, ICONS[cheat.code] ?? 'star');
    const badge = [ui.own(game.add.circle(middle + 25, y + 73, 12, C.dark).setStrokeStyle(2, C.green)), ui.icon(middle + 25, y + 73, 7, 'check')];
    const code = ui.txt(middle, y + 107, cheat.code, 20, hex(C.green), true).setOrigin(0.5);
    // Always five dots, so the length gives nothing away.
    const hidden = [-2, -1, 0, 1, 2].map((k) => ui.own(game.add.circle(middle + k * 18, y + 107, 5, C.grey)));
    ui.txt(middle, y + 142, cheat.reward, 15, '#ffffff').setOrigin(0.5).setWordWrapWidth(CARD_W - 40).setAlign('center');
    return (used: boolean) => {
      card.setStrokeStyle(used ? 1.5 : 1, used ? C.green : 0xffffff, used ? 0.75 : EDGE);
      disc.setStrokeStyle(2, used ? C.green : C.cardLight);
      [...badge, code].forEach((part) => part.setVisible(used));
      hidden.forEach((dot) => dot.setVisible(!used));
    };
  });

  const submit = () => {
    const result = redeemCheat(game.s, input.value);
    status.setText(result.message).setColor(result.ok ? hex(C.green) : hex(C.pink));
    game.sfx.play(result.ok ? 'confirm' : 'error');
    if (!result.redeemed) return;
    input.value = '';
    if (result.ok) ui.burst(formX + inputW / 2, inputY, C.gold);
    game.save();
    if (result.cat) revealCat(game, result.cat);
  };
  ui.button(formX + inputW + 12 + 76, inputY, 152, inputH, 'Redeem', C.orange, submit);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    }
  });

  let shown = -1;
  return () => {
    const { redeemedCheats } = game.s;
    if (redeemedCheats.length === shown) return;
    shown = redeemedCheats.length;
    CHEATS.forEach(({ code }, k) => cards[k](redeemedCheats.includes(code)));
    count.setText(`${CHEATS.filter(({ code }) => redeemedCheats.includes(code)).length} of ${CHEATS.length} codes redeemed`);
  };
}
