import { undiscoveredCatCombos } from './collection.ts';
import { ownsEveryAccessory } from './data/accessories.ts';
import { PERMANENT_UPGRADES, RETIRED_PERMANENT_UPGRADE_NAMES } from './data/permanentUpgrades.ts';
import { SUPER_MANAGERS } from './data/superManagers.ts';
import { RETIRED_UPGRADE_NAMES, UPGRADES } from './data/upgrades.ts';
import { MUSIC_TRACKS, ownsTrack } from './music.ts';
import type { State } from './state.ts';

const all = (list: unknown[], owned: (boolean | undefined)[]) => list.every((_, k) => owned[k]);

/** Every cat, manager, upgrade, accessory (Specials aside) and song is owned. */
export const isVictory = (s: State) =>
  !undiscoveredCatCombos(s).length &&
  s.biz.every((b) => b.manager) && UPGRADES.every((u, k) => RETIRED_UPGRADE_NAMES.has(u.name) || s.upgrades[k]) && all(SUPER_MANAGERS, s.superManagers) &&
  PERMANENT_UPGRADES.every((u, k) => RETIRED_PERMANENT_UPGRADE_NAMES.has(u.name) || s.permanentUpgrades[k]) && ownsEveryAccessory(s.accessories) &&
  MUSIC_TRACKS.every((track) => ownsTrack(s, track));
