import type { SuperReward } from './data/superManagers.ts';
const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function fmt(n: number) {
  if (n < 1e6) return '$' + Math.floor(n).toLocaleString('en-US');
  let tier = Math.floor(Math.log10(n) / 3);
  // $999,999,999 rounds up to 1000.00 M: that is $1.00 B.
  if (Number((n / 1000 ** tier).toFixed(2)) >= 1000) tier++;
  if (tier >= SUFFIX.length) return '$' + n.toExponential(2);
  return `$${(n / 1000 ** tier).toFixed(2)} ${SUFFIX[tier]}`;
}

export const fmtTime = (sec: number) =>
  new Date(Math.ceil(Math.max(0, sec)) * 1000).toISOString().slice(11, 19);

/** A span of time in its two largest units, such as 6 h 27 min or 11 days 4 h. A second unit of zero is left out. */
export function durationParts(sec: number): { value: number; unit: string }[] {
  const minutes = Math.floor(Math.max(0, sec) / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  const parts = days ? [{ value: days, unit: days === 1 ? 'day' : 'days' }, { value: hours, unit: 'h' }]
    : hours ? [{ value: hours, unit: 'h' }, { value: minutes % 60, unit: 'min' }] : [{ value: minutes, unit: 'min' }];
  return parts.filter(({ value }, k) => !k || value);
}

export const fmtDuration = (sec: number) => durationParts(sec).map(({ value, unit }) => `${value} ${unit}`).join(' ');

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Short form for tight spots: truncated, never rounded up, at most one decimal. */
export function fmtCompact(n: number) {
  if (n < 1000) return String(Math.floor(n));
  const tier = Math.floor(Math.log10(n) / 3);
  if (tier >= SUFFIX.length) return n.toExponential(1);
  return `${Math.floor((n / 1000 ** tier) * 10) / 10}${SUFFIX[tier]}`;
}

export const superRewardText = (reward: SuperReward) =>
  reward.kind === 'diamond' ? '1 Diamond' : reward.kind === 'angel' ? '1 Angel Cat' : reward.kind === 'zoomies' ? '60 s of Zoomies' : `${reward.amount} Golden Fish`;
