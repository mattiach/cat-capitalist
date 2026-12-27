import { ACCESSORIES } from './data/accessories.ts';
import { FISH_CATS } from './data/cats.ts';
import { DIAMOND_CATS, DIAMOND_GOAL } from './data/diamonds.ts';
import { INVESTORS, type Investor } from './data/investors.ts';
import { PERMANENT_UPGRADES, RETIRED_PERMANENT_UPGRADE_NAMES } from './data/permanentUpgrades.ts';
import { angelMult } from './prestige.ts';
import { spend, type State } from './state.ts';

export type InvestorStatus = 'available' | 'investing' | 'ready' | 'cooldown';

/** The tab follows the hired super managers, which ascending keeps. */
export const INVESTORS_REQUIRED_SUPERS = 1;
export const investorsOpen = (s: State) => s.superManagers.filter(Boolean).length >= INVESTORS_REQUIRED_SUPERS;

const ownsCats = (s: State, list: { breed: number; coat: number }[]) =>
  list.every(({ breed, coat }) => s.cats.some((cat) => cat.breed === breed && cat.coat === coat));

/** False once everything sold for this currency is owned. Diamonds also count until the last award for finding them. */
export const needsCurrency = (s: State, currency: 'fish' | 'diamonds') => !(currency === 'fish'
  ? ownsCats(s, FISH_CATS) && PERMANENT_UPGRADES.every((u, k) => s.permanentUpgrades[k] || RETIRED_PERMANENT_UPGRADE_NAMES.has(u.name))
  : s.diamondsFound >= DIAMOND_GOAL && ownsCats(s, DIAMOND_CATS) && ACCESSORIES.every((a, k) => s.accessories[k] || !a.diamondCost || a.retired));

/** What the offer trades for right now. Undefined when it pays money: always, or because its currency has no use left. */
export const activeTrade = (s: State, { trade }: Investor) => (trade && needsCurrency(s, trade.currency) ? trade : undefined);

/** Angel Cats multiply the profit like they multiply business profits; trades pay the same at any point. */
export const investorProfit = (s: State, investor: Investor) => activeTrade(s, investor) ? 0 : investor.cost * investor.profitRate * angelMult(s.angels);
export const investorReturn = (s: State, investor: Investor) => activeTrade(s, investor) ? 0 : investor.cost + investorProfit(s, investor);

/** Everything is worked out from absolute times, so investments and cooldowns keep running while the game is closed. */
export function investorStatus(s: State, id: string, now: number): InvestorStatus {
  const { readyAt, cooldownUntil } = s.investments[id] ?? {};
  if (readyAt !== undefined) return now >= readyAt ? 'ready' : 'investing';
  return cooldownUntil !== undefined && now < cooldownUntil ? 'cooldown' : 'available';
}

/** Seconds until the current wait ends, 0 if nothing is running. */
export function investorTimeLeft(s: State, id: string, now: number) {
  const { readyAt, cooldownUntil } = s.investments[id] ?? {};
  return Math.max(0, ((readyAt ?? cooldownUntil ?? now) - now) / 1000);
}

/** Pays the capital now and starts the wait. */
export function startInvestment(s: State, investor: Investor, now: number) {
  if (!investorsOpen(s) || investorStatus(s, investor.id, now) !== 'available' || !spend(s, investor.cost)) return false;
  s.investments[investor.id] = { readyAt: now + investor.minutes * 60000 };
  return true;
}

/** Pays the capital back with the profit; only the profit counts as earnings. A trade pays its fish or Diamonds instead, if they are still of use. */
export function collectInvestment(s: State, investor: Investor, now: number) {
  if (investorStatus(s, investor.id, now) !== 'ready') return false;
  // Worked out before paying: these very Diamonds can be the last ones needed.
  const trade = activeTrade(s, investor);
  const back = investorReturn(s, investor);
  const profit = investorProfit(s, investor);
  if (trade) s[trade.currency] += trade.amount;
  if (trade?.currency === 'diamonds') s.diamondsFound += trade.amount;
  s.money += back;
  s.lifetime += profit;
  s.investments[investor.id] = investor.cooldownMinutes ? { cooldownUntil: now + investor.cooldownMinutes * 60000 } : {};
  return true;
}

/** Starts every offer the money covers, priciest first so Diamonds and big returns come before pocket change. */
export const investAll = (s: State, now: number) => [...INVESTORS].reverse().filter((investor) => startInvestment(s, investor, now));

export const readyInvestments = (s: State, now: number) => INVESTORS.filter((investor) => investorStatus(s, investor.id, now) === 'ready');
export const anyInvestmentReady = (s: State, now: number) => INVESTORS.some((investor) => investorStatus(s, investor.id, now) === 'ready');
