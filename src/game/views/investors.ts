import { INVESTORS, type Investor } from '../../logic/data/investors.ts';
import { fmt, fmtTime } from '../../logic/format.ts';
import { activeTrade, collectInvestment, investAll, investorProfit, investorReturn, investorStatus, investorTimeLeft, startInvestment } from '../../logic/investors.ts';
import type { State } from '../../logic/state.ts';
import { hex } from '../art/color.ts';
import { drawCat } from '../art/drawCat.ts';
import { BUY_ALL_X, C, CX, CY, EDGE, GOLD, MUTED, RED, VIEW_H, VIEW_W } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { DESK_STAGE_H, deskScene } from '../ui/desk.ts';
import { recolor } from '../ui/Ui.ts';

const W = 540;
const H = 576;
const INNER = W - 56;
/** What collecting pays, as an icon, a label and its color. */
function payout(s: State, investor: Investor) {
  const trade = activeTrade(s, investor);
  if (trade?.currency === 'fish') return { icon: 'fish', text: `${trade.amount} Golden Fish`, color: '#ffb347' } as const;
  if (trade) return { icon: 'diamond', text: `${trade.amount} ${trade.amount === 1 ? 'Diamond' : 'Diamonds'}`, color: hex(C.diamond) } as const;
  return { icon: 'coins', text: `${fmt(investorReturn(s, investor))} (+${fmt(investorProfit(s, investor))})`, color: GOLD } as const;
}

const STATUS_LABEL = { available: 'Available', investing: 'Investing', ready: 'Ready to collect', cooldown: 'Cooldown' };

/** The details of an offer, and the only way to accept it. */
function confirmInvestment(game: GameScene, investor: Investor) {
  const { ui } = game;
  const top = VIEW_H / 2 - H / 2;
  const cx = VIEW_W / 2;
  const left = cx - INNER / 2;
  const trade = activeTrade(game.s, investor);
  const get = payout(game.s, investor);
  ui.openPanel(investor.name, investor.description, H, () => {
    const stageY = top + 104;
    deskScene(game, left, stageY, INNER, investor.look, 'coins', trade ? get.icon : 'chart', `Ready in ${investor.minutes} min`, trade?.currency === 'diamonds' ? C.diamond : C.gold);

    // The deal at a glance: what goes out, what comes back.
    const dealY = stageY + DESK_STAGE_H + 64;
    ui.rect(cx, dealY, INNER, 68, C.dark, 12);
    ui.icon(cx, dealY, 11, 'arrowRight').setAlpha(0.6);
    const sides = [['You pay', 'coins', fmt(investor.cost), '#ffffff'], ['You get', get.icon, trade ? get.text : fmt(investorReturn(game.s, investor)), get.color]] as const;
    sides.forEach(([label, icon, value, color], k) => {
      const x = cx + (k - 0.5) * (INNER / 2);
      ui.txt(x, dealY - 16, label, 13, MUTED).setOrigin(0.5);
      ui.iconText(x, dealY + 10, icon, 11, value, 20, color, true);
    });
    const details = [
      [trade ? 'Money back' : 'Net profit', trade ? 'None, it is a trade' : `+${fmt(investorProfit(game.s, investor))}`],
      ['Cooldown after collecting', investor.cooldownMinutes ? `${investor.cooldownMinutes} min` : 'None'],
    ];
    details.forEach(([label, value], k) => {
      const y = dealY + 56 + k * 26;
      ui.txt(left + 4, y, label, 15, MUTED).setOrigin(0, 0.5);
      ui.txt(left + INNER - 4, y, value, 15, '#ffffff', true).setOrigin(1, 0.5);
    });
    ui.button(cx, top + H - 54, INNER, 52, trade ? 'Trade' : 'Invest', C.green, () => {
      if (!startInvestment(game.s, investor, Date.now())) return ui.floatText(cx, top + H - 92, 'Not enough money!', RED);
      game.save();
      game.sfx.play('purchase');
      ui.closePanel();
    }, 20);
  }, undefined, { w: W });
}

export function investorsView(game: GameScene) {
  const { ui } = game;
  ui.title('Investors', 'Angel Cats boost every profit. Ascending cancels anything not collected.').setX(BUY_ALL_X - 350);
  ui.button(BUY_ALL_X, CY + 14, 150, 34, 'Invest all', C.green, () => {
    const started = investAll(game.s, Date.now());
    if (!started.length) return ui.floatText(BUY_ALL_X, CY + 40, 'Nothing affordable!', RED);
    game.save();
    ui.toast(started.length === 1 ? `Invested with ${started[0].name}` : `Invested with ${started.length} investors`, 'currency', 'briefcase', 'purchase', undefined, CY + 60);
  }, 15, 'briefcase');
  ui.button(BUY_ALL_X - 164, CY + 14, 150, 34, 'Collect all', C.gold, () => {
    const now = Date.now();
    const collected = INVESTORS.filter((investor) => collectInvestment(game.s, investor, now));
    if (!collected.length) return ui.floatText(BUY_ALL_X - 164, CY + 40, 'Nothing ready!', RED);
    game.save();
    ui.toast(collected.length === 1 ? `${collected[0].name} collected` : `Collected ${collected.length} investments`, 'currency', 'coins', 'collect', undefined, CY + 60);
  }, 15, 'coins');
  const cards = INVESTORS.map((investor, i) => {
    const x = CX + (i % 2) * 532;
    const y = CY + 50 + Math.floor(i / 2) * 136;
    const card = ui.box(x, y, 516, 126);
    ui.own(drawCat(game, x + 50, y + 66, 30, investor.look));
    const fit = (text: Phaser.GameObjects.Text) => text.setScale(Math.min(1, 240 / text.width));
    const get = payout(game.s, investor);
    ui.txt(x + 96, y + 10, investor.name, 17, '#ffffff', true);
    fit(ui.txt(x + 96, y + 33, investor.description, 12, MUTED));
    ui.txt(x + 96, y + 62, 'Pay', 13, MUTED).setOrigin(0, 0.5);
    ui.icon(x + 144, y + 62, 8, 'coins');
    fit(ui.txt(x + 158, y + 62, fmt(investor.cost), 14, '#ffffff', true).setOrigin(0, 0.5));
    ui.txt(x + 96, y + 84, 'Get', 13, MUTED).setOrigin(0, 0.5);
    ui.icon(x + 144, y + 84, 8, get.icon);
    fit(ui.txt(x + 158, y + 84, get.text, 14, get.color, true).setOrigin(0, 0.5));
    fit(ui.txt(x + 96, y + 106, `${investor.minutes} min · ${investor.cooldownMinutes ? `${investor.cooldownMinutes} min cooldown` : 'no cooldown'}`, 12, MUTED).setOrigin(0, 0.5));
    const status = ui.txt(x + 425, y + 22, '', 13, MUTED).setOrigin(0.5);
    const track = ui.rect(x + 425, y + 44, 150, 8, C.dark, 4);
    const bar = ui.own(game.add.graphics());
    const btn = ui.button(x + 425, y + 86, 150, 38, '', C.green, () => {
      const now = Date.now();
      const state = investorStatus(game.s, investor.id, now);
      if (state === 'available') {
        if (game.s.money < investor.cost) return ui.floatText(x + 425, y + 44, 'Not enough money!', RED);
        return confirmInvestment(game, investor);
      }
      const trade = activeTrade(game.s, investor);
      if (state === 'ready' && collectInvestment(game.s, investor, now)) {
        game.save();
        ui.burst(x + 50, y + 66, C.gold);
        if (trade?.currency === 'diamonds') ui.toast(`${investor.name} paid ${get.text}`, 'diamond');
        else ui.toast(`${investor.name} paid ${get.text}`, 'currency', get.icon, trade ? 'fish' : 'collect', undefined, CY + 60);
      }
    }, 15);
    return { investor, trade: activeTrade(game.s, investor), x, y, card, status, track, bar, btn };
  });

  return () => {
    const now = Date.now();
    // Collecting can earn the last award a trade was for: the cards then have new terms to show.
    if (cards.some(({ investor, trade }) => trade !== activeTrade(game.s, investor))) return game.rebuild();
    cards.forEach(({ investor, trade, x, y, card, status, track, bar, btn }) => {
      const state = investorStatus(game.s, investor.id, now);
      const left = investorTimeLeft(game.s, investor.id, now);
      const affordable = game.s.money >= investor.cost;
      recolor(status, state === 'ready' ? GOLD : MUTED).setText(STATUS_LABEL[state]);
      if (state === 'ready') card.setStrokeStyle(2, C.gold);
      else card.setStrokeStyle(1, 0xffffff, EDGE);
      // Nothing under way, nothing to measure: the status then sits right above its button.
      track.setVisible(state !== 'available');
      status.setY(state === 'available' ? y + 44 : y + 22);
      bar.clear();
      const total = state === 'investing' ? investor.minutes * 60 : state === 'cooldown' ? investor.cooldownMinutes * 60 : 0;
      const filled = state === 'ready' ? 1 : total ? (state === 'investing' ? 1 - left / total : left / total) : 0;
      if (filled * 150 >= 1) bar.fillStyle(state === 'cooldown' ? C.grey : state === 'ready' ? C.gold : C.pink).fillRoundedRect(x + 350, y + 40, filled * 150, 8, Math.min(4, filled * 75));
      btn.setLabel(state === 'available' ? (trade ? 'Trade' : 'Invest') : state === 'ready' ? 'Collect' : fmtTime(left));
      btn.setDisabled(state === 'investing' || state === 'cooldown');
      btn.setColor(state === 'ready' ? C.gold : state === 'available' && affordable ? C.green : C.unavailable);
    });
  };
}
