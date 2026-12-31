import { BUSINESSES } from './data/businesses.ts';
import type { IconName } from './data/iconNames.ts';
import { PERMANENT_UPGRADES, RETIRED_PERMANENT_UPGRADE_NAMES } from './data/permanentUpgrades.ts';
import { SUPER_MANAGERS, SUPER_MULT } from './data/superManagers.ts';
import { managerCost, permanentUpgradeLock, superManagersOpen } from './economy.ts';
import { fmtCompact } from './format.ts';
import { readyInvestments } from './investors.ts';
import { angelMult, angelsToClaim, canAscend, canVisitHeaven } from './prestige.ts';
import type { State } from './state.ts';

export const FREE_MANAGER_LEVEL = 25;
const EARLY_LIFETIME = 1e9;
const MANAGER_TIP_DELAY = 90;
const MANAGER_TIP_REPEAT = 240;

/** A player who reaches level 25 on the first business without a manager gets that manager for free. */
export function autoHireFirstManager(s: State) {
  const first = s.biz[0];
  if (first.manager || first.owned < FREE_MANAGER_LEVEL) return false;
  first.manager = true;
  s.cheatsUnlocked = true;
  return true;
}

/** The cheapest manager worth suggesting in the early game, or -1. */
export function managerTipTarget(s: State) {
  if (s.ascensions > 0 || s.lifetime >= EARLY_LIFETIME) return -1;
  let best = -1;
  s.biz.forEach((b, i) => {
    if (b.owned && !b.manager && (best < 0 || managerCost(s, i) < managerCost(s, best))) best = i;
  });
  return best;
}

/** True on the whole seconds a tip should show, counted since the player last hired or the target changed. */
export const managerTipDue = (seconds: number) =>
  seconds >= MANAGER_TIP_DELAY && (seconds - MANAGER_TIP_DELAY) % MANAGER_TIP_REPEAT === 0;

export function managerTipMessage(s: State, i: number, price: string) {
  const { manager, name } = BUSINESSES[i];
  return s.money >= managerCost(s, i)
    ? `${manager} can run your ${name} for ${price}. Open Managers to hire them!`
    : `Save ${price} to hire ${manager}: your ${name} will then earn on its own.`;
}

export const accessoryTipDue = (s: State) =>
  !s.accessoryTipShown && s.ascensions === 0 && s.accessories.some(Boolean);

/** First Super Manager the player can hire right now, or -1. */
export const affordableSuper = (s: State) => superManagersOpen(s)
  ? SUPER_MANAGERS.findIndex((m, i) => !s.superManagers[i] && s.biz[i].owned > 0 && s.money >= m.cost) : -1;

/** First Forever upgrade the Golden Fish cover right now, or -1. */
export const affordableForever = (s: State) => canVisitHeaven(s)
  ? PERMANENT_UPGRADES.findIndex((u, k) => !RETIRED_PERMANENT_UPGRADE_NAMES.has(u.name) && !s.permanentUpgrades[k] && s.fish >= u.cost && !permanentUpgradeLock(s, k)) : -1;

/** Ascending is worth a nudge once it would at least double profits. */
const ASCEND_TIP_GAIN = 2;
/** Seconds between any two hints, the first one included: they stay occasional. */
export const HINT_GAP = 300;
/** Seconds before the same hint can come back. */
export const HINT_REPEAT = 1200;

/** A gentle nudge; `tab` is where it points, so it stays quiet while that tab is open. */
export type Hint = { id: 'ascend' | 'invest' | 'super' | 'fish'; tab: 'heaven' | 'investors' | 'superManagers' | 'upgrades'; icon: IconName; message: string };

/** Every hint that applies right now, most important first. */
export function dueHints(s: State, now: number): Hint[] {
  const hints: Hint[] = [];
  const claim = angelsToClaim(s);
  const gain = angelMult(claim);
  if (canAscend(s) && gain >= ASCEND_TIP_GAIN) {
    const times = gain < 1000 ? gain.toFixed(gain < 10 ? 1 : 0) : fmtCompact(gain);
    hints.push({ id: 'ascend', tab: 'heaven', icon: 'halo', message: `Feeling stuck? Ascend in Cat Heaven for +${fmtCompact(claim)} Angel Cats: profits x${times}!` });
  }
  const ready = readyInvestments(s, now);
  if (ready.length) {
    hints.push({ id: 'invest', tab: 'investors', icon: 'briefcase', message: ready.length === 1
      ? `${ready[0].name} has your returns ready. Collect them in Investors!`
      : `${ready.length} investments are ready to collect in Investors.` });
  }
  const sup = affordableSuper(s);
  if (sup >= 0) {
    hints.push({ id: 'super', tab: 'superManagers', icon: 'royalCrown', message: `${SUPER_MANAGERS[sup].name} can make your ${BUSINESSES[sup].name} earn x${SUPER_MULT}. Hire them in Super Managers!` });
  }
  const forever = affordableForever(s);
  if (forever >= 0) {
    hints.push({ id: 'fish', tab: 'upgrades', icon: 'fish', message: `You have enough Golden Fish for ${PERMANENT_UPGRADES[forever].name}. Find it in the Fur Emporium, Forever tab.` });
  }
  return hints;
}

/** The first hint not about the open tab and not shown in the last HINT_REPEAT seconds. `shown` maps ids to the clock they last showed at. */
export const pickHint = (hints: Hint[], openTab: string, clock: number, shown: Partial<Record<Hint['id'], number>>) =>
  hints.find((hint) => hint.tab !== openTab && clock - (shown[hint.id] ?? -Infinity) >= HINT_REPEAT);
