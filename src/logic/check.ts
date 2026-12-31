import { deepStrictEqual } from 'node:assert';
import { readdirSync } from 'node:fs';
import { accessoryCost } from './collection.ts';
import { buyMysteryCat, canVisitCatShop, catShopPrice } from './catShop.ts';
import { spend } from './state.ts';
// Run with: node src/logic/check.ts
import { AWARD_GROUPS, AWARDS, checkAwards } from './awards.ts';
import { addCatToCollection, bestCatBonus, buyAccessory, buyListedCat, catBonus, catListing, catRarity, collectionBonus, cycleAccessory, findableCatCombos } from './collection.ts';
import { BREEDS, COATS, FISH_CATS } from './data/cats.ts';
import { DIAMOND_CATS, DIAMOND_GOAL, STRAY_DIAMOND_CHANCE } from './data/diamonds.ts';
import { buyTrack, changeVolume, currentTrack, MUSIC_TRACKS, ownsTrack, selectTrack, stepTrack, toggleMusic, trackCost, trackPrice } from './music.ts';
import { CHEATS, redeemCheat } from './cheats.ts';
import { ACCESSORIES, isPremiumAccessory, SLOTS } from './data/accessories.ts';
import { BUSINESSES, MAX_BUSINESS_LEVEL, MILESTONES } from './data/businesses.ts';
import { CAT_SHOP_BUSINESS_COUNT, CAT_SHOP_BUSINESS_LEVEL, CAT_SHOP_EARLY_MULTIPLIER, CAT_SHOP_EARLY_PURCHASES, CAT_SHOP_PRICE_MULTIPLIER } from './data/catShop.ts';
import { PERMANENT_UPGRADES, RETIRED_PERMANENT_UPGRADE_NAMES } from './data/permanentUpgrades.ts';
import { INVESTORS } from './data/investors.ts';
import { SUPER_MANAGERS, SUPER_MULT, SUPER_ZOOMIES_TIME } from './data/superManagers.ts';
import { RETIRED_UPGRADE_NAMES, UPGRADES } from './data/upgrades.ts';
import { activeTrade, collectInvestment, investAll, investorProfit, investorReturn, investorsOpen, investorStatus, startInvestment } from './investors.ts';
import { buy, buyPermanentUpgrade, buyUpgrade, cost, cycleTime, hire, hireSuper, incomeRate, managerCost, maxAffordable, permanentUpgradeLock, profitMult, revenue, superManagersOpen, tick, ZOOMIES_MULT, ZOOMIES_TIME, zoomiesDuration } from './economy.ts';
import { fmt, fmtCompact, fmtDuration, fmtTime, superRewardText } from './format.ts';
import { accessoryTipDue, affordableForever, affordableSuper, autoHireFirstManager, dueHints, FREE_MANAGER_LEVEL, HINT_REPEAT, managerTipDue, managerTipTarget, pickHint } from './tips.ts';
import { noticeText } from './notices.ts';
import { angelMult, angelsToClaim, ascend, ascendFish, canAscend, lifetimeForAngels, MAX_ANGELS, minAscendClaim } from './prestige.ts';
import { isVictory } from './victory.ts';
import { gainDiamonds, load, newState, parseSaveData, restartedState, type State } from './state.ts';
import { catchStray } from './strays.ts';
import { claimNewUnlocks, sectionsWithNew, syncUnlocks } from './unlocks.ts';

const ok = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

const s = newState();
ok(s.biz[0].owned === 1 && s.cats.length === 1, 'starts with one yarn stand and one cat');

// manual cycle pays once (starter cat keeps the base multiplier at 1.0x) and stops
s.biz[0].running = true;
ok(near(tick(s, 0.6), 1) && !s.biz[0].running, 'manual cycle pays once');
ok(tick(s, 5) === 0, 'idle business earns nothing');

// bulk cost matches sum of single costs, max buy never overspends
const sum = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].reduce((a, k) => a + cost(1, k, 1), 0);
ok(Math.abs(cost(1, 0, 10) - sum) < 1e-6, 'bulk cost = sum of singles');
for (const money of [0, 59, 60, 1234, 1e9]) {
  const n = maxAffordable(1, 3, money);
  ok(cost(1, 3, n) <= money && cost(1, 3, n + 1) > money, `max buy exact for ${money}`);
}
ok(!buy(s, 1, 1), 'cannot buy without money');

// milestones: faster cycles, and fish only the first time ever
ok(cycleTime(0, 25) === 0.3 && cycleTime(0, 50) === 0.15, 'milestones double speed');
s.money = 1e9;
buy(s, 0, 49);
ok(s.fish === 10 && s.best[0] === 50, 'two milestones = 10 fish');
s.biz[0].owned = 1;
buy(s, 0, 49);
ok(s.fish === 10, 'no fish for re-reaching milestones');

// managers run multiple cycles per tick; zoomies only boosts while it lasts
const m = newState();
m.money = managerCost(m, 0);
ok(hire(m, 0) && m.money === 0, 'hire manager');
m.boost = 0.6;
ok(near(tick(m, 1.2), 1 * 7 + 1) && m.boost === 0, 'zoomies boost split at its end');

// first discovery of a Legendary pays its fish
const c = newState();
c.fish = 100;
addCatToCollection(c, { breed: 7, coat: 0, head: -1, face: -1, neck: -1 }, () => 0);
ok(c.fish === 120, 'legendary cat first discovery reward');

// accessories: equip cycles through owned ones for that slot only
c.money = 1e6;
ok(buyAccessory(c, 0) && !buyAccessory(c, 0), 'buy pink bow once');
cycleAccessory(c, 0, 'head', 1);
ok(ACCESSORIES[c.cats[0].head].name === 'Pink Bow', 'equip bow');
cycleAccessory(c, 0, 'head', 1);
ok(c.cats[0].head === -1, 'cycle back to none');

// strays and awards
ok(catchStray(c, 0.05).includes('Fish') && c.fish === 125, 'stray fish');
ok(catchStray(c, 0.2).includes('ZOOMIES') && c.boost === 30, 'stray zoomies');
const got = checkAwards(c).map((a) => a.name);
ok(got.includes('New Friend') && got.includes('Pure Gold') && !got.includes('First Purr') && checkAwards(c).length === 0, 'awards once');
ok(c.fish === 120 + 5 + 15 + 50 + 15 + 5, 'awards pay fish'); // New Friend, Pure Gold, First Sparkle for the Legendary's Diamond, Lucky Paws for the stray

// prestige keeps the collection
c.lifetime = lifetimeForAngels(300);
const next = ascend(c);
ok(next.angels === 300 && next.money === 0 && next.cats.length === 2 && next.fish === c.fish + 85, 'ascend');

ok(fmt(1234) === '$1,234' && fmt(1.5e6) === '$1.50 M' && fmt(2e9) === '$2.00 B', 'fmt');
ok(fmtTime(3661) === '01:01:01', 'fmtTime');
ok(load('garbage').money === 0 && load(null).biz.length === 10, 'bad save falls back to new game');
ok(load(JSON.stringify({ money: 5, biz: newState().biz })).cats.length === 1, 'old save gets new fields');

// permanent upgrades: requirements, top price, independent speed bonuses
const p = newState();
p.fish = 1e3;
ok(Math.max(...PERMANENT_UPGRADES.slice(0, 5).map((u) => u.cost)) < PERMANENT_UPGRADES[5].cost, 'Lightning Paws is the priciest');
ok(!buyPermanentUpgrade(p, 0), 'first ascension required');
p.ascensions = PERMANENT_UPGRADES[5].ascensions;
ok(permanentUpgradeLock(p, 5) === 'Requires Quick Paws' && !buyPermanentUpgrade(p, 5), 'previous tier required');
ok(buyPermanentUpgrade(p, 4) && buyPermanentUpgrade(p, 5) && !buyPermanentUpgrade(p, 5) && p.fish === 1e3 - 150, 'tiers buy once');
for (const [i] of p.biz.entries()) {
  ok(near(cycleTime(i, 25, p), BUSINESSES[i].time / 2 / 1.05 / 1.1), `speed bonuses and milestone stack on business ${i}`);
}
// late-game permanent upgrades: priced above the early ones, gated in tiers, and they stack
const lateUpgrades = PERMANENT_UPGRADES.slice(6, 11);
ok(PERMANENT_UPGRADES.every((u) => u.ascensions <= 1) && PERMANENT_UPGRADES.every((u) => u.requires === undefined || u.name === 'Ninth Life Vault' || PERMANENT_UPGRADES[u.requires].cost < u.cost), 'permanent upgrade requirements are reachable after one ascension');
ok(PERMANENT_UPGRADES.find((u) => u.name === 'Ninth Life Vault')?.cost === 400, 'Ninth Life Vault costs 400 Golden Fish');
ok(lateUpgrades.length >= 3 && lateUpgrades.every((u) => u.cost > PERMANENT_UPGRADES[5].cost && u.ascensions === 1 && (u.profit ?? u.speed ?? 0) > 1), 'late upgrades are expensive, gated and useful');
const lateBuyer = newState();
lateBuyer.fish = 1e4;
lateBuyer.ascensions = 100;
const incomeBefore = profitMult(lateBuyer);
const whiskers = PERMANENT_UPGRADES.findIndex((u) => u.name === 'Golden Whiskers');
const fortune = PERMANENT_UPGRADES.findIndex((u) => u.name === 'Feline Fortune');
ok(!buyPermanentUpgrade(lateBuyer, fortune) && permanentUpgradeLock(lateBuyer, fortune) === 'Requires Golden Whiskers', 'late tiers buy in order');
ok(buyPermanentUpgrade(lateBuyer, whiskers) && buyPermanentUpgrade(lateBuyer, fortune), 'late tiers unlock in turn');
ok(near(profitMult(lateBuyer), incomeBefore * 6), 'profit upgrades multiply together');
ok(ascend({ ...lateBuyer, lifetime: lifetimeForAngels(10) }).permanentUpgrades[fortune], 'late upgrades survive ascending');
const turbo = newState();
turbo.permanentUpgrades[PERMANENT_UPGRADES.findIndex((u) => u.name === 'Turbo Tail')] = true;
ok(near(cycleTime(0, 1, turbo), 0.6 / 1.25), 'Turbo Tail speeds up cycles');
const quick = newState();
quick.permanentUpgrades[5] = true;
ok(near(cycleTime(0, 1, quick), 0.6 / 1.1), 'Lightning Paws alone is 10% faster');
const grandfathered = load(JSON.stringify({ biz: newState().biz, permanentUpgrades: [true, true] }));
ok(managerCost(grandfathered, 0) === Math.ceil(BUSINESSES[0].managerCost * 0.9), 'upgrades bought before the rebalance still work');

// ascending needs a meaningful reward
const a = newState();
a.lifetime = lifetimeForAngels(1);
ok(angelsToClaim(a) === 1 && !canAscend(a) && ascend(a) === a, 'one Angel Cat cannot ascend');
a.lifetime = lifetimeForAngels(2);
ok(angelsToClaim(a) === 2 && canAscend(a), 'two Angel Cats can ascend');
const veteran = newState();
veteran.angels = 500;
veteran.lifetime = lifetimeForAngels(509);
ok(minAscendClaim(veteran) === 10 && !canAscend(veteran), 'ascension requirement is capped at 10 Angel Cats');
veteran.lifetime = lifetimeForAngels(510);
ok(canAscend(veteran), '10 Angel Cats can ascend even with 500 already owned');
for (let n = 1; n <= MAX_ANGELS; n += 7) {
  const probe = newState();
  probe.lifetime = lifetimeForAngels(n);
  ok(angelsToClaim(probe) === n, `lifetimeForAngels(${n}) round-trips`);
}

// cheats: the description changed, the code did not; LION still leaves Heaven usable
const zoomies = CHEATS.find((cheat) => cheat.code === 'ZOOMIES')!;
ok(zoomies.reward === 'Better together, paws close and hearts closer!', 'zoomies description');
const lion = newState();
lion.angels = 10;
ok(redeemCheat(lion, 'lion').ok && canAscend(lion) && lion.money === 1e9, 'LION makes ascending possible, pays $1 B');
const capped = { ...newState(), angels: 990, lifetime: lifetimeForAngels(5000) };
ok(angelsToClaim(capped) === 10 && canAscend(capped) && ascend(capped).angels === MAX_ANGELS && !canAscend({ ...ascend(capped), lifetime: 1e40 }), 'Angel Cats stop at the cap');
const won = newState();
redeemCheat(won, 'lion');
ok(!isVictory(won), 'LION alone is not a victory');
won.superManagers = SUPER_MANAGERS.map(() => true);
won.permanentUpgrades = PERMANENT_UPGRADES.map(() => true);
ok(isVictory(won) && !isVictory({ ...won, cats: won.cats.slice(0, -1) }), 'victory needs everything');
ok(isVictory({ ...won, awards: AWARDS.map(() => false) }), 'awards are not required for victory when all collections, shops, songs and managers are complete');
ok(!isVictory({ ...won, upgrades: won.upgrades.map((_, i) => i === 0 ? false : true) }), 'victory requires all Fur Emporium upgrades');
ok([...RETIRED_UPGRADE_NAMES].every((name) => UPGRADES.some((u) => u.name === name)), 'every retired upgrade name matches an upgrade');
ok(isVictory({ ...won, upgrades: UPGRADES.map((u) => !RETIRED_UPGRADE_NAMES.has(u.name)) }), 'retired upgrades are never needed to win');
const richUnlocks = { ...newState(), money: 1e40, unlocks: {} as NonNullable<ReturnType<typeof newState>['unlocks']> };
syncUnlocks(richUnlocks);
ok(UPGRADES.every((u, k) => (`upgrades:${k}` in richUnlocks.unlocks) !== RETIRED_UPGRADE_NAMES.has(u.name)), 'retired upgrades never show as new');
const richFish = { ...newState(), ascensions: 1, fish: 1e4, permanentUpgrades: PERMANENT_UPGRADES.map((u) => !RETIRED_PERMANENT_UPGRADE_NAMES.has(u.name)), unlocks: {} as NonNullable<ReturnType<typeof newState>['unlocks']> };
syncUnlocks(richFish);
ok(PERMANENT_UPGRADES.every((u, k) => (`upgrades:p${k}` in richFish.unlocks) !== RETIRED_PERMANENT_UPGRADE_NAMES.has(u.name)), 'retired Forever upgrades never show as new');
ok(affordableForever(richFish) === -1 && !dueHints(richFish, 0).some((hint) => hint.id === 'fish'), 'retired Forever upgrades are never suggested');
ok(affordableForever({ ...richFish, permanentUpgrades: [] }) >= 0, 'Forever upgrades on sale are still suggested');
ok(!isVictory({ ...won, permanentUpgrades: won.permanentUpgrades.map((_, i) => i === 0 ? false : true) }), 'victory requires all Forever upgrades');
ok(!isVictory({ ...won, accessories: won.accessories.map((_, i) => i === 0 ? false : true) }), 'victory requires all Boutique items');
ok(!isVictory({ ...won, musicOwned: [] }), 'victory requires all songs');
ok(!isVictory({ ...won, biz: won.biz.map((biz, i) => i === 0 ? { ...biz, manager: false } : biz) }), 'victory requires all business managers');
ok(!isVictory({ ...won, superManagers: won.superManagers.map((_, i) => i === 0 ? false : true) }), 'victory requires all super managers');
ok(isVictory({ ...won, accessories: ACCESSORIES.map((a) => !a.special) }) && ACCESSORIES.some((a) => a.special), 'Specials are never needed to win');
const gifted = newState();
const gift = redeemCheat(gifted, 'CAT');
ok(gift.ok && 'cat' in gift && gifted.cats.at(-1) === gift.cat, 'CAT returns the cat to reveal');
const gooseSave = newState();
gooseSave.money = 1e9;
const pond = ACCESSORIES.findIndex((item) => item.reward?.kind === 'cat');
const purchase = buyAccessory(gooseSave, pond);
ok(purchase && gooseSave.cats.at(-1) === purchase.gift?.cat, 'cat accessories return the cat to reveal');

// unlock feedback: latches, clears once, survives saves, and never floods old saves
const u = newState();
syncUnlocks(u);
ok(u.unlocks?.['businesses:0'] === 'seen' && sectionsWithNew(u).size === 0, 'new game has nothing to flag');
u.money = 5e3;
syncUnlocks(u);
ok(sectionsWithNew(u).has('boutique') && u.unlocks?.['boutique:0'] === 'new' && u.unlocks?.['upgrades:0'] === undefined, 'first affordable accessory is new');
u.money = 0;
syncUnlocks(u);
ok(u.unlocks?.['boutique:0'] === 'new', 'stays new after the money is spent');
ok(claimNewUnlocks(u, 'boutique').includes('boutique:0') && !sectionsWithNew(u).has('boutique'), 'visiting a tab clears it');
u.money = 5e3;
syncUnlocks(u);
ok(claimNewUnlocks(u, 'boutique').length === 0, 'seen items do not come back');
const reloaded = load(JSON.stringify(u));
syncUnlocks(reloaded);
ok(reloaded.unlocks?.['boutique:0'] === 'seen' && reloaded.unlocks?.['managers:0'] === 'new', 'status survives a reload');
u.lifetime = lifetimeForAngels(10);
const reborn = ascend(u);
syncUnlocks(reborn);
ok(reborn.unlocks?.['boutique:0'] === 'seen' && reborn.money === 0, 'status survives an ascension');
const legacy = load(JSON.stringify({ money: 1e9, biz: newState().biz, cats: newState().cats }));
ok(legacy.unlocks === undefined, 'legacy saves load without unlock data');
syncUnlocks(legacy);
ok(sectionsWithNew(legacy).size === 0 && legacy.unlocks?.['boutique:0'] === 'seen', 'legacy progress counts as seen');
ok(parseSaveData(JSON.stringify({ biz: newState().biz, unlocks: { x: 'nope' } })) === undefined, 'bad unlock data is rejected');

// diamonds: start at zero, rare stray reward, survive saves and ascending, no conversion back
const d = newState();
ok(d.diamonds === 0, 'new games start with 0 diamonds');
ok(catchStray(d, 0.5).includes('wallet') && catchStray(d, 0.98).includes('wallet') && d.diamonds === 0, 'most strays pay no diamond');
ok(catchStray(d, 1 - STRAY_DIAMOND_CHANCE / 2).includes('Diamond') && d.diamonds === 1, 'rare stray pays a diamond');
d.lifetime = lifetimeForAngels(10);
const dNext = ascend(d);
ok(dNext.diamonds === 1 && dNext.money === 0, 'diamonds survive ascending');
const dLoaded = load(JSON.stringify(dNext));
ok(dLoaded.diamonds === 1, 'diamonds survive a reload');
const oldSave = load(JSON.stringify({ money: 5, fish: 9, biz: newState().biz }));
ok(oldSave.fish === 9 && oldSave.diamonds === 0 && oldSave.musicOwned.length === 0 && oldSave.musicSelected === null && oldSave.musicOn, 'old saves get safe defaults');
ok(parseSaveData(JSON.stringify({ biz: newState().biz, diamonds: -1 })) === undefined && parseSaveData(JSON.stringify({ biz: newState().biz, diamonds: 1.5 })) === undefined, 'bad diamond counts are rejected');

// diamond discovery reward: Legendary only, once per cat
const legendary = newState();
const rollNothing = () => 0;
addCatToCollection(legendary, { breed: 0, coat: 0, head: -1, face: -1, neck: -1 }, rollNothing);
addCatToCollection(legendary, { breed: 0, coat: 2, head: -1, face: -1, neck: -1 }, rollNothing);
ok(legendary.diamonds === 0, 'common cats pay no diamond');
const firstFind = addCatToCollection(legendary, { breed: 7, coat: 0, head: -1, face: -1, neck: -1 }, rollNothing);
ok(legendary.diamonds === 1 && firstFind?.diamonds === 1, 'first Legendary discovery pays a diamond');
ok(addCatToCollection(legendary, { breed: 7, coat: 0, head: -1, face: -1, neck: -1 }, rollNothing) === undefined && legendary.diamonds === 1, 'no second reward for the same cat');
ok(load(JSON.stringify(legendary)).diamonds === 1, 'loading grants nothing');

// diamond-priced cats: price checks, one purchase, kept after ascending, no diamond refund
const shopper = newState();
const listing = DIAMOND_CATS.at(-1)!;
ok(BREEDS[listing.breed] && COATS[listing.coat] && DIAMOND_CATS.every((item) => item.price > 0), 'diamond cats point at real breeds and coats');
shopper.diamonds = listing.price - 1;
ok(buyListedCat(shopper, listing.breed, listing.coat) === undefined && shopper.cats.length === 1 && shopper.diamonds === listing.price - 1, 'not enough diamonds');
ok(buyListedCat(shopper, 0, 1) === undefined, 'unlisted cats cannot be bought');
shopper.diamonds = listing.price * 2;
const bought = buyListedCat(shopper, listing.breed, listing.coat, rollNothing);
ok(bought !== undefined && shopper.cats.length === 2 && shopper.diamonds === listing.price && !bought.reward?.diamonds, 'buys a diamond cat with no diamond refund');
ok(buyListedCat(shopper, listing.breed, listing.coat) === undefined && shopper.diamonds === listing.price && shopper.cats.length === 2, 'no duplicate purchase');
shopper.lifetime = lifetimeForAngels(10);
ok(ascend(shopper).cats.length === 2 && load(JSON.stringify(ascend(shopper))).cats.length === 2, 'diamond cats survive ascending and reloading');

// boutique: diamond prices stay within 1-3, diamond rewards stay at 1, and gifts never hand them out
const priced = ACCESSORIES.filter((a) => a.diamondCost);
const paying = ACCESSORIES.filter((a) => a.reward?.kind === 'diamond');
ok(priced.length >= 3 && priced.some((a) => a.diamondCost === 1) && priced.every((a) => a.diamondCost! >= 1 && a.diamondCost! <= 12), 'a Diamond collection from 1 to 12 diamonds');
for (const slot of SLOTS) {
  const prices = ACCESSORIES.filter((a) => a.slot === slot && !a.diamondCost).map((a) => a.cost);
  ok(prices.length >= 15 && Math.min(...prices) < 100 && Math.max(...prices) >= 1e13 && ACCESSORIES.some((a) => a.slot === slot && a.diamondCost), `${slot} items run from pocket money to diamonds`);
}
ok(new Set(ACCESSORIES.map((a) => a.name)).size === ACCESSORIES.length && new Set(ACCESSORIES.map((a) => a.icon)).size === ACCESSORIES.length, 'every item has its own name and drawing');
ok(BUSINESSES[0].managerCost === 800, 'the first manager costs $800');
ok(paying.length >= 2 && paying.length <= 3 && paying.every((a) => a.reward!.amount === 1), 'two or three items pay one diamond');
const bq = newState();
const pin = ACCESSORIES.indexOf(priced[0]);
bq.money = 1e30;
ok(!buyAccessory(bq, pin) && bq.money === 1e30 && !bq.accessories[pin], 'money cannot buy a diamond item');
bq.diamonds = priced[0].diamondCost!;
ok(buyAccessory(bq, pin) && bq.diamonds === 0 && bq.money === 1e30 && !buyAccessory(bq, pin), 'diamonds buy it once');
const chest = ACCESSORIES.indexOf(paying[0]);
const foundBefore = bq.diamondsFound;
ok(buyAccessory(bq, chest) && bq.diamonds === 1 && bq.diamondsFound === foundBefore + 1 && !buyAccessory(bq, chest) && bq.diamonds === 1, 'a paying item pays one diamond, once');
const gifting = newState();
gifting.accessories = ACCESSORIES.map((a) => !isPremiumAccessory(a));
const meow = redeemCheat(gifting, 'MEOW');
ok(!meow.ok && ACCESSORIES.every((a, i) => !isPremiumAccessory(a) || !gifting.accessories[i]), 'MEOW never hands out diamond items');

// cat gifts from accessories respect rarity odds
const oddsSeen = Array.from({ length: 400 }, () => {
  const g = newState();
  g.money = 1e9;
  const result = buyAccessory(g, pond);
  return result && result.gift ? catRarity(result.gift.cat) : 0;
});
ok(oddsSeen.filter((rarity) => rarity === 3).length < 60, 'cat gifts follow rarity odds');

// diamond awards count every diamond found, spent or not, and older saves keep what they had
const hoard = newState();
gainDiamonds(hoard, 5);
hoard.diamonds = 0;
const hoardNames = checkAwards(hoard).map((award) => award.name);
ok(hoardNames.includes('First Sparkle') && hoardNames.includes('Shiny Handful') && !hoardNames.includes('Gem Collector'), 'diamond awards track found diamonds');
ok(load(JSON.stringify({ biz: newState().biz, diamonds: 4 })).diamondsFound === 4, 'older saves count their diamonds as found');
for (const n of [1, 5, 10, 50, 100]) ok(AWARDS.some((award) => award.desc === `Find ${n} ${n === 1 ? 'Diamond' : 'Diamonds'}`), `an award for ${n} diamonds`);
ok(AWARDS.every((award) => AWARD_GROUPS.includes(award.group)) && new Set(AWARDS.map((award) => award.name)).size === AWARDS.length, 'awards are grouped and unique');

// late game: ascension fish are capped
ok(ascendFish(1e12) === 150 && ascendFish(100) === 50, 'ascension fish are capped');

// music: free default, fish purchases, selection survives saves, stale data falls back
const mu = newState();
ok(new Set(MUSIC_TRACKS.map((item) => item.fileName)).size === MUSIC_TRACKS.length && new Set(MUSIC_TRACKS.map((item) => item.title)).size === MUSIC_TRACKS.length, 'distinct tracks');
ok(readdirSync('public/music').filter((file) => !file.startsWith('.')).every((file) => MUSIC_TRACKS.some((item) => item.fileName === file)), 'every file in public/music is listed');
const prices = MUSIC_TRACKS.map(trackPrice).filter(Boolean);
ok(prices.every((price, k) => !k || price > prices[k - 1]) && Math.max(...prices) <= 200e3, 'track prices climb, never past $200 K');
ok(MUSIC_TRACKS.filter((item) => ownsTrack(mu, item)).length === Math.floor(MUSIC_TRACKS.length / 2), 'half the tracks are free from the start');
const free = MUSIC_TRACKS[0];
const paid = MUSIC_TRACKS.find((item) => trackPrice(item) > 0)!;
ok(currentTrack(mu) === free, 'first track is the default');
ok(selectTrack(mu, MUSIC_TRACKS[2].fileName) && currentTrack(mu) === MUSIC_TRACKS[2], 'free tracks can be selected right away');
mu.musicSelected = null;
ok(!selectTrack(mu, paid.fileName) && mu.musicSelected === null, 'cannot select an unowned track');
mu.fish = 1e6;
mu.money = trackPrice(paid) - 1;
ok(!buyTrack(mu, paid.fileName) && mu.money === trackPrice(paid) - 1 && mu.fish === 1e6, 'tracks cost money, not fish');
mu.money = trackPrice(paid);
ok(buyTrack(mu, paid.fileName) && mu.money === 0 && mu.fish === 1e6, 'buying a track deducts its price');
mu.money = 1e6;
ok(!buyTrack(mu, paid.fileName) && mu.money === 1e6 && mu.musicOwned.length === 1, 'track buys once');
ok(!buyTrack(mu, free.fileName) && mu.musicOwned.length === 1, 'free tracks are not bought');
ok(selectTrack(mu, paid.fileName) && currentTrack(mu) === paid, 'select an owned track');
toggleMusic(mu);
const muLoaded = load(JSON.stringify(mu));
ok(muLoaded.musicOwned.includes(paid.fileName) && muLoaded.musicSelected === paid.fileName && !muLoaded.musicOn, 'music survives a reload');
mu.musicShuffle = false;
ok(stepTrack(mu, 1) && currentTrack(mu) === free && stepTrack(mu, -1) && currentTrack(mu) === paid, 'switching wraps through owned tracks');
mu.lifetime = lifetimeForAngels(10);
ok(ascend(mu).musicOwned.includes(paid.fileName), 'music survives ascending');

// audio levels: clamped, clean, kept with purchased music through ascending, reloading and restarting
const au = newState();
ok(au.musicVolume > 0 && au.sfxVolume > 0, 'audio is on by default');
au.sfxVolume = 0.7;
changeVolume(au, 'sfxVolume', 1);
changeVolume(au, 'sfxVolume', 1);
ok(au.sfxVolume === 0.9, 'volume steps stay clean');
for (let k = 0; k < 20; k++) changeVolume(au, 'musicVolume', -1);
ok(au.musicVolume === 0, 'volume stops at zero');
for (let k = 0; k < 20; k++) changeVolume(au, 'sfxVolume', 1);
ok(au.sfxVolume === 1, 'volume stops at full');
au.musicOwned = [paid.fileName];
au.lifetime = lifetimeForAngels(10);
const auNext = ascend(au);
ok(auNext.musicVolume === 0 && auNext.sfxVolume === 1, 'audio levels survive ascending');
const auLoaded = load(JSON.stringify(auNext));
ok(auLoaded.musicVolume === 0 && auLoaded.sfxVolume === 1 && auLoaded.musicOwned.includes(paid.fileName), 'audio levels and tracks survive a reload');
const auNew = restartedState({ ...auLoaded, money: 1e9, fish: 50 });
ok(auNew.money === 0 && auNew.fish === 0 && auNew.ascensions === 0 && auNew.musicOwned.length === 0 && auNew.musicSelected === null && auNew.sfxVolume === 1, 'a new game clears bought songs and keeps audio levels');
const oldAudio = load(JSON.stringify({ biz: newState().biz, musicOwned: ['midnight-purring.mp3'], musicSelected: 'midnight-purring.mp3' }));
ok(oldAudio.musicVolume === newState().musicVolume && oldAudio.sfxVolume === newState().sfxVolume && currentTrack(oldAudio) === free, 'older saves get default levels, and old placeholder tracks fall back');
const badAudio = load(JSON.stringify({ biz: newState().biz, money: 7, musicVolume: 'loud', sfxVolume: 9 }));
ok(badAudio.money === 7 && badAudio.musicVolume === newState().musicVolume && badAudio.sfxVolume === 1, 'bad audio levels never cost a save');
const stale = newState();
stale.musicSelected = 'deleted-song.mp3';
ok(currentTrack(stale) === free && !buyTrack(stale, 'deleted-song.mp3'), 'tracks removed from the list fall back to the default');

// early-game tips
const tipped = newState();
ok(managerTipTarget(tipped) === 0 && !autoHireFirstManager(tipped), 'a new game suggests the first manager and hires nobody');
tipped.biz[0].owned = FREE_MANAGER_LEVEL;
ok(autoHireFirstManager(tipped) && tipped.biz[0].manager && tipped.money === 0, 'level 25 hires the first manager for free');
ok(!autoHireFirstManager(tipped), 'the free manager is granted once');
ok(managerTipTarget(tipped) === -1, 'no tip without an unmanaged business');
ok(!managerTipDue(89) && managerTipDue(90) && !managerTipDue(91) && managerTipDue(330), 'manager tips stay occasional');
ok(!accessoryTipDue(tipped), 'no accessory tip before the first accessory');
tipped.accessories[0] = true;
ok(accessoryTipDue(tipped), 'first accessory triggers the tip');
tipped.accessoryTipShown = true;
ok(!accessoryTipDue(tipped), 'the accessory tip shows once');
ok(fmtCompact(999) === '999' && fmtCompact(1299) === '1.2K' && fmtCompact(2.5e6) === '2.5M' && fmtCompact(1e40).length <= 8, 'compact numbers stay short');

// stepping-stone permanent upgrades
const perkIndex = (effect: string) => PERMANENT_UPGRADES.findIndex((u) => u.effect === effect);
const perked = newState();
const basePrice = catShopPrice(perked);
for (const [effect, factor] of [['catShop10', 0.9], ['catShop20', 0.8], ['catShop30', 0.7]] as const) {
  perked.permanentUpgrades[perkIndex(effect)] = true;
  ok(near(catShopPrice(perked), basePrice * factor), `${effect} sets the Cat Shop discount`);
}
const shopCost = accessoryCost(perked, 0);
perked.permanentUpgrades[perkIndex('shop20')] = true;
ok(accessoryCost(perked, 0) < shopCost && trackCost(perked, MUSIC_TRACKS.at(-1)!) === Math.ceil(trackPrice(MUSIC_TRACKS.at(-1)!) * 0.8), 'shop discount covers Boutique and Music Store');
perked.permanentUpgrades[perkIndex('managerDiscount15')] = true;
ok(managerCost(perked, 0) === Math.ceil(BUSINESSES[0].managerCost * 0.85), 'top manager discount applies');
PERMANENT_UPGRADES.forEach((u) => ok(u.requires === undefined || PERMANENT_UPGRADES[u.requires].ascensions <= u.ascensions, `${u.name} requires something reachable first`));

// lucky purchases
const realRandom = Math.random;
const lucky = newState();
lucky.money = 1000;
Math.random = () => 0;
spend(lucky, 500);
ok(lucky.fish === 0, 'no lucky fish without the upgrade');
lucky.permanentUpgrades[perkIndex('luckyFish1')] = true;
spend(lucky, 400);
ok(lucky.fish === 5 && lucky.foundFish === 5, 'a lucky purchase finds a fish');
lucky.money = 1e6;
spend(lucky, 10);
ok(lucky.fish === 5, 'pocket-change purchases never pay out');
lucky.permanentUpgrades[perkIndex('luckyFishDouble')] = true;
spend(lucky, 1e5);
ok(lucky.fish === 15, 'Golden Net doubles the find');
Math.random = () => 0.5;
spend(lucky, 1e5);
ok(lucky.fish === 15, 'an unlucky roll finds nothing');
Math.random = realRandom;

// shuffle only ever picks owned tracks
const shuffled = newState();
shuffled.musicShuffle = true;
for (let k = 0; k < 40; k++) {
  ok(stepTrack(shuffled, 1) && ownsTrack(shuffled, currentTrack(shuffled)!), 'shuffle stays on owned tracks');
}
ok(newState().musicVolume === 0.6 && newState().sfxVolume === 1, 'music defaults to 60%, sounds to 100%');

ok(BUSINESSES.every((b) => b.personality && b.intro) && new Set(BUSINESSES.map((b) => b.personality)).size === BUSINESSES.length, 'every manager has their own personality');

// songs and shuffle persist in the save data, for localStorage and .save files alike
const saved = newState();
saved.musicOwned = [paid.fileName];
saved.musicShuffle = true;
const savedBack = parseSaveData(JSON.stringify(saved))!;
ok(savedBack.musicOwned.includes(paid.fileName) && savedBack.musicShuffle, 'bought songs and shuffle survive a save');
ok(restartedState(savedBack).musicShuffle, 'the shuffle preference survives a new game');
ok(parseSaveData(JSON.stringify({ ...saved, musicShuffle: 'yes' }))!.musicShuffle === true, 'a bad shuffle value falls back to on');

console.log('logic ok');

// super managers: locked until Tuna Cannery, need the business owned, boost for good, reward once, survive ascending
const sm = newState();
sm.money = 1e30;
ok(!hireSuper(sm, 0), 'super managers locked before Tuna Cannery');
const diamondsBefore = sm.diamonds;
buy(sm, 5, 1);
ok(sm.diamonds === diamondsBefore + 1 && superManagersOpen(sm), 'first Tuna Cannery pays a Diamond and opens the tab');
ok(!hireSuper(sm, 9), 'no super manager for a business not owned');
const yarnBefore = revenue(sm, 0);
ok(hireSuper(sm, 0) && near(revenue(sm, 0) / yarnBefore / (sm.boost > 0 ? ZOOMIES_MULT : 1), SUPER_MULT) && sm.boost === SUPER_ZOOMIES_TIME, 'super manager boosts profit and pays Zoomies');
ok(!hireSuper(sm, 0), 'super manager hired once');
buy(sm, 2, 1);
const angelsBefore = sm.angels;
const claimBefore = angelsToClaim(sm);
ok(hireSuper(sm, 2) && sm.angels === angelsBefore + 1 && angelsToClaim(sm) === claimBefore, 'gifted Angel Cat does not shrink the claim');
sm.lifetime = 1e20;
const smAfter = ascend(sm);
ok(smAfter.superManagers[0] && superManagersOpen(smAfter) && !smAfter.biz[5].owned, 'super managers and the tab survive ascending');
const tunaDiamonds = smAfter.diamonds;
smAfter.money = 1e30;
buy(smAfter, 5, 1);
ok(smAfter.diamonds === tunaDiamonds, 'Tuna Cannery Diamond pays only once');
ok(parseSaveData(JSON.stringify({ ...newState(), superManagers: 'x' })) === undefined && load(JSON.stringify({ ...newState(), superManagers: undefined })).superManagers.length === 0, 'save parsing covers super managers');
console.log('super manager checks ok');

// investors: gated by super managers, capital up front, absolute times, cooldown after collecting
const inv = newState();
const [fast, slow] = INVESTORS.filter((item) => !item.trade);
inv.money = fast.cost * 20;
ok(!investorsOpen(inv) && !startInvestment(inv, fast, 0), 'investors locked with no super managers');
inv.superManagers[0] = true;
ok(investorsOpen(inv), 'investors open with one super manager');
const invBroke = newState();
invBroke.superManagers = [true, true];
invBroke.money = fast.cost - 1;
ok(!startInvestment(invBroke, fast, 0) && invBroke.money === fast.cost - 1 && investorStatus(invBroke, fast.id, 0) === 'available', 'no investing without the money');
const invMoney = inv.money;
ok(startInvestment(inv, fast, 1000) && inv.money === invMoney - fast.cost && investorStatus(inv, fast.id, 1000) === 'investing', 'investing takes the capital');
ok(!startInvestment(inv, fast, 2000) && inv.money === invMoney - fast.cost, 'no investing twice at once');
ok(startInvestment(inv, slow, 1000) && investorStatus(inv, fast.id, 1000) === 'investing' && investorStatus(inv, slow.id, 1000) === 'investing', 'investments run side by side');
const fastDone = 1000 + fast.minutes * 60000;
ok(!collectInvestment(inv, fast, fastDone - 1) && investorStatus(inv, fast.id, fastDone) === 'ready' && investorStatus(inv, slow.id, fastDone) === 'investing', 'ready only at the end, independently');
const reopened = load(JSON.stringify(inv));
const longAfter = fastDone + 7 * 24 * 3600000;
ok(investorStatus(reopened, fast.id, longAfter) === 'ready' && investorStatus(reopened, slow.id, longAfter) === 'ready', 'finished offline, collectable on reopening, never expires');
const moneyBefore = reopened.money;
const earnedBefore = reopened.lifetime;
ok(collectInvestment(reopened, fast, longAfter) && near(reopened.money - moneyBefore, investorReturn(reopened, fast)) && near(reopened.lifetime - earnedBefore, investorProfit(reopened, fast)), 'collecting pays capital plus profit, only the profit is earnings');
ok(!collectInvestment(reopened, fast, longAfter), 'collects once');
const cooled = { ...INVESTORS.find((item) => item.cooldownMinutes)! };
const cd = newState();
cd.superManagers = [true, true];
cd.money = cooled.cost * 3;
startInvestment(cd, cooled, 0);
const cdCollect = cooled.minutes * 60000 + 5000;
ok(investorStatus(cd, cooled.id, cdCollect) === 'ready' && collectInvestment(cd, cooled, cdCollect), 'cooldown offer collects');
const cdEnd = cdCollect + cooled.cooldownMinutes * 60000;
ok(investorStatus(cd, cooled.id, cdEnd - 1) === 'cooldown' && !startInvestment(cd, cooled, cdEnd - 1), 'cooldown starts at collection and blocks restarting');
const cdReload = load(JSON.stringify(cd));
ok(investorStatus(cdReload, cooled.id, cdEnd) === 'available' && startInvestment(cdReload, cooled, cdEnd), 'cooldown runs out offline, then it can restart');
ok(INVESTORS.every((item) => item.minutes >= 5 && item.minutes <= 60) && new Set(INVESTORS.map((item) => item.id)).size === INVESTORS.length, 'investor durations in range, ids unique');
ok(INVESTORS.some((item) => !item.cooldownMinutes) && INVESTORS.every((item) => item.trade ? item.trade.amount > 0 : investorProfit(newState(), item) > 0), 'cooldowns optional, every offer profits');
for (const currency of ['fish', 'diamonds'] as const) {
  const trader = INVESTORS.find((item) => item.trade?.currency === currency)!;
  const tr = newState();
  tr.superManagers = [true];
  tr.money = trader.cost;
  const done = trader.minutes * 60000;
  ok(startInvestment(tr, trader, 0) && tr.money === 0 && collectInvestment(tr, trader, done) && tr.money === 0 && tr.lifetime === 0 && tr[currency] === trader.trade!.amount && (currency === 'fish' || tr.diamondsFound === trader.trade!.amount), `trading money pays ${currency}, no money back`);
}
// trades: once nothing is left to buy with their currency, they pay money like any other offer
{
  const fishTrader = INVESTORS.find((item) => item.trade?.currency === 'fish')!;
  const diamondTrader = INVESTORS.find((item) => item.trade?.currency === 'diamonds')!;
  const owns = (list: { breed: number; coat: number }[]) => list.map(({ breed, coat }) => ({ breed, coat, head: -1, face: -1, neck: -1 }));
  const rich = () => ({ ...newState(), superManagers: [true], money: 1e30 });
  const fishDone = () => ({ ...rich(), cats: owns(FISH_CATS), permanentUpgrades: PERMANENT_UPGRADES.map((u) => !RETIRED_PERMANENT_UPGRADE_NAMES.has(u.name)) });
  const diamondsDone = () => ({ ...rich(), cats: owns(DIAMOND_CATS), accessories: ACCESSORIES.map((a) => Boolean(a.diamondCost)), diamondsFound: DIAMOND_GOAL });
  const trades = (state: State, item: typeof fishTrader) => activeTrade(state, item) !== undefined;

  ok(trades(rich(), fishTrader) && trades(rich(), diamondTrader), 'trades pay their currency while something is left to buy');
  ok(!trades(fishDone(), fishTrader) && trades(fishDone(), diamondTrader), 'fish trades turn to money on their own, retired upgrades aside');
  ok(!trades(diamondsDone(), diamondTrader) && trades(diamondsDone(), fishTrader), 'Diamond trades turn to money on their own');
  FISH_CATS.forEach((_, k) => ok(trades({ ...fishDone(), cats: owns(FISH_CATS.filter((__, i) => i !== k)) }, fishTrader), 'one Golden Fish cat missing keeps the fish trades'));
  const lastUpgrade = fishDone();
  lastUpgrade.permanentUpgrades[0] = false;
  ok(trades(lastUpgrade, fishTrader), 'one permanent upgrade missing keeps the fish trades');
  DIAMOND_CATS.forEach((_, k) => ok(trades({ ...diamondsDone(), cats: owns(DIAMOND_CATS.filter((__, i) => i !== k)) }, diamondTrader), 'one Diamond cat missing keeps the Diamond trades'));
  const lastPiece = diamondsDone();
  lastPiece.accessories[ACCESSORIES.findIndex((a) => a.diamondCost)] = false;
  ok(trades(lastPiece, diamondTrader), 'one Diamond accessory missing keeps the Diamond trades');
  ok(trades({ ...diamondsDone(), diamondsFound: DIAMOND_GOAL - 1 }, diamondTrader), 'Diamond trades go on until the last Diamond award');

  for (const [make, currency] of [[fishDone, 'fish'], [diamondsDone, 'diamonds']] as const) {
    for (const trader of INVESTORS.filter((item) => item.trade?.currency === currency)) {
      const paid = { ...make(), angels: 10, money: trader.cost };
      const profit = investorProfit(paid, trader);
      ok(profit > 0 && near(investorReturn(paid, trader), trader.cost + profit), `${trader.name} offers money back with a profit`);
      ok(startInvestment(paid, trader, 0) && paid.money === 0, `${trader.name} still takes the capital`);
      // Counted from here: with every upgrade owned, paying the capital is a purchase that can find a lucky fish.
      const before = { fish: paid.fish, diamonds: paid.diamonds, found: paid.diamondsFound };
      ok(collectInvestment(paid, trader, trader.minutes * 60000), `${trader.name} pays at the end`);
      ok(near(paid.money, trader.cost + profit) && near(paid.lifetime, profit), `${trader.name} pays capital plus profit, only the profit is earnings`);
      ok(paid.fish === before.fish && paid.diamonds === before.diamonds && paid.diamondsFound === before.found, `${trader.name} pays no fish or Diamonds any more`);
    }
  }
  // Bought the last thing while the trade was running: it pays money at the end.
  const midway = { ...rich(), money: fishTrader.cost };
  startInvestment(midway, fishTrader, 0);
  Object.assign(midway, { cats: fishDone().cats, permanentUpgrades: fishDone().permanentUpgrades });
  ok(collectInvestment(midway, fishTrader, fishTrader.minutes * 60000) && midway.fish === 0 && midway.money > fishTrader.cost, 'a trade under way pays money if its currency lost its use');
  // The Diamond that completes the last award is still paid as a Diamond, and as nothing else.
  const finishing = { ...diamondsDone(), diamondsFound: DIAMOND_GOAL - 1, money: diamondTrader.cost };
  startInvestment(finishing, diamondTrader, 0);
  ok(collectInvestment(finishing, diamondTrader, diamondTrader.minutes * 60000) && finishing.diamonds === diamondTrader.trade!.amount && finishing.money === 0, 'the last Diamond needed is paid as a Diamond only');
}
const invOld = load(JSON.stringify({ money: 5, biz: newState().biz }));
ok(Object.keys(invOld.investments).length === 0 && invOld.superManagers.length === 0 && invOld.giftedAngels === 0, 'old saves load with no investments');
ok(parseSaveData(JSON.stringify({ biz: newState().biz, investments: { penny: { readyAt: 'soon' } } })) === undefined, 'bad investment data is rejected');
const invAsc = newState();
invAsc.superManagers = [true, true];
invAsc.money = fast.cost;
startInvestment(invAsc, fast, 0);
invAsc.lifetime = lifetimeForAngels(10);
ok(Object.keys(ascend(invAsc).investments).length === 0 && investorsOpen(ascend(invAsc)), 'ascending cancels investments, keeps the tab');

// rebalance: upgrades cheaper, super managers dearer and rising, every upgrade within the late game's reach
ok(UPGRADES[0].cost < 600e3 && UPGRADES.every((u) => u.cost <= 1e44), 'upgrades cost less than before');
ok(SUPER_MANAGERS[0].cost === 1e9 && SUPER_MANAGERS[9].cost === 60e18 && SUPER_MANAGERS.every((m, i) => !i || m.cost > SUPER_MANAGERS[i - 1].cost), 'super managers are pricier and rise steadily');
console.log('investor and rebalance checks ok');

// Angel Cats boost investor profits, never trades; Invest all starts what the money covers, priciest first
{
  const angelic = { ...newState(), angels: 100 };
  const trade = INVESTORS.find((item) => item.trade)!;
  ok(near(investorProfit(angelic, fast) / investorProfit(newState(), fast), angelMult(100)) && near(investorReturn(angelic, fast), fast.cost + investorProfit(angelic, fast)), 'Angel Cats multiply investor profits');
  ok(investorProfit(angelic, trade) === 0 && investorReturn(angelic, trade) === 0, 'trades pay the same with Angel Cats');
  const all = newState();
  all.superManagers = [true];
  all.money = fast.cost + slow.cost;
  const started = investAll(all, 0);
  ok(started.map((item) => item.id).join() === [slow.id, fast.id].join() && all.money === 0, 'Invest all starts the priciest it can afford first');
  ok(investAll(all, 0).length === 0, 'Invest all never starts an offer twice');
  const pricey = newState();
  pricey.superManagers = [true];
  pricey.money = slow.cost - 1;
  ok(investAll(pricey, 0).map((item) => item.id).join() === fast.id, 'Invest all skips what it cannot afford');
}

// hints: ascend only when it pays, quiet on their own tab, never repeated too soon
{
  const h = newState();
  ok(dueHints(h, 0).length === 0 && affordableSuper(h) === -1 && affordableForever(h) === -1, 'a new game gets no hints');
  h.lifetime = lifetimeForAngels(5);
  ok(canAscend(h) && !dueHints(h, 0).some((hint) => hint.id === 'ascend'), 'no ascend hint for a small claim');
  h.lifetime = lifetimeForAngels(40);
  const ascendHint = dueHints(h, 0).find((hint) => hint.id === 'ascend');
  ok(ascendHint !== undefined && ascendHint.message.includes('+40 Angel Cats'), 'ascend hint once ascending doubles profits');
  h.fish = 1e4;
  h.ascensions = 1;
  ok(dueHints(h, 0).map((hint) => hint.id).join() === 'ascend,fish', 'fish hint after the ascend hint');
  const hints = dueHints(h, 0);
  ok(pickHint(hints, 'heaven', 5000, {})?.id === 'fish', 'the open tab gets no hint');
  ok(pickHint(hints, 'businesses', 5000, { ascend: 5000 - HINT_REPEAT + 1 })?.id === 'fish' && pickHint(hints, 'businesses', 5000, { ascend: 5000 - HINT_REPEAT })?.id === 'ascend', 'a hint waits HINT_REPEAT before coming back');
  const ready = newState();
  ready.superManagers = [true];
  ready.money = fast.cost;
  startInvestment(ready, fast, 0);
  ok(dueHints(ready, fast.minutes * 60000).some((hint) => hint.id === 'invest' && hint.tab === 'investors'), 'ready investments get a hint');
  const supers = newState();
  supers.money = 1e30;
  buy(supers, 5, 1);
  ok(affordableSuper(supers) === 0 && dueHints(supers, 0).some((hint) => hint.id === 'super'), 'an affordable Super Manager gets a hint');
}

// merged notifications: names while they fit, then counts, and rewards always add up
{
  const named = (...names: string[]) => names.map((name) => ({ name }));
  ok(noticeText('levelUp', named('A')) === 'A leveled up!', 'one level up names the business');
  ok(noticeText('levelUp', named('A', 'A', 'A')) === 'A leveled up ×3!', 'the same business again adds a tally');
  ok(noticeText('upgrade', named('A', 'B')) === 'A and B purchased!', 'two upgrades are both named');
  ok(noticeText('upgrade', named('A', 'B', 'C')) === '3 upgrades purchased!', 'more upgrades are counted');
  ok(noticeText('award', [{ name: 'A', amount: 5 }, { name: 'B', amount: 10 }, { name: 'C', amount: 5 }]) === '3 awards  +20 Fish', 'award fish add up');
  ok(noticeText('fish', [{ name: 'A', amount: 5 }]) === '+5 Golden Fish · A' && noticeText('fish', [{ name: 'A', amount: 5 }, { name: 'A', amount: 5 }]) === '+10 Golden Fish · 2 rewards', 'fish add up');
  ok(noticeText('diamond', [{ name: 'A', amount: 1 }]) === '+1 Diamond · A!' && noticeText('diamond', [{ name: 'A', amount: 1 }, { name: 'B', amount: 2 }]) === '+3 Diamonds!', 'diamonds add up');
  console.log('merged notification checks ok');
}

// play time: kept through ascending and saves, bad values fall back
{
  ok(fmtDuration(90061) === '1 day 1 h' && fmtDuration(59) === '0 min' && fmtDuration(3600) === '1 h' && fmtDuration(86399) === '23 h 59 min' && fmtDuration(123 * 86400) === '123 days', 'durations in their two largest units');
  const played = { ...newState(), playSeconds: 1234, startedAt: 1000, lifetime: lifetimeForAngels(10) };
  const after = load(JSON.stringify(ascend(played)));
  ok(after.playSeconds === 1234 && after.startedAt === 1000, 'play time survives ascending and saves');
  ok(restartedState(played).playSeconds === 0 && restartedState(played).startedAt > 1000, 'a new game restarts the clock');
  const legacyTime = load(JSON.stringify({ biz: newState().biz, playSeconds: 'x', startedAt: -5 }));
  ok(legacyTime.playSeconds === 0 && legacyTime.startedAt > 0, 'bad play time never costs a save');
  console.log('investor boost, hint and play time checks ok');
}

// listed cats (Diamond or Golden Fish) are never handed out by luck, and fish cats cost fish
{
  const { FISH_CATS } = await import('./data/cats.ts');
  const { buyListedCat, catListing, randomUndiscoveredCat } = await import('./collection.ts');
  const lucky = newState();
  for (let i = 0; i < 500; i++) {
    const cat = randomUndiscoveredCat(lucky);
    if (!cat) break;
    ok(!catListing(cat.breed, cat.coat), 'random cats are never listed cats');
    lucky.cats.push(cat);
  }
  const fishShopper = newState();
  const fishListing = FISH_CATS[0];
  fishShopper.fish = fishListing.price;
  ok(buyListedCat(fishShopper, fishListing.breed, fishListing.coat) !== undefined && fishShopper.fish < fishListing.price + 10, 'fish cats are bought with Golden Fish');
  console.log('listed cat checks ok');
}

// saves: every field comes back exactly as it was, and broken data is refused before it can replace a good game
{
  const bow = ACCESSORIES.findIndex((a) => a.slot === 'head' && !a.retired);
  const shades = ACCESSORIES.findIndex((a) => a.slot === 'face' && !a.retired);
  const bell = ACCESSORIES.findIndex((a) => a.slot === 'neck' && !a.retired);
  const full: State = {
    money: 123.5, lifetime: 4e15, angels: 42, giftedAngels: 2, fish: 77, diamonds: 3, diamondsFound: 9,
    musicOwned: [paid.fileName], musicSelected: paid.fileName, musicOn: false, musicShuffle: false, musicVolume: 0.3, sfxVolume: 0.4,
    boost: 12.5,
    biz: BUSINESSES.map((_, i) => ({ owned: i + 2, progress: i / 10, running: i % 2 === 0, manager: i % 3 === 0 })),
    upgrades: [true, false, true], investments: { [fast.id]: { readyAt: 5000 }, [slow.id]: { cooldownUntil: 9000 } },
    permanentUpgrades: [true, false, true], superManagers: [false, true], accessories: ACCESSORIES.map((_, i) => i % 2 === 0),
    redeemedCheats: ['MONEY'], cheatsUnlocked: true, awards: [false, true, true], best: BUSINESSES.map((_, i) => i + 5),
    cats: [{ breed: 0, coat: 0, head: -1, face: -1, neck: -1, starter: true }, { breed: 3, coat: 5, head: bow, face: shades, neck: bell }],
    catShopPurchases: 4, favorite: 1, strays: 8, ascensions: 2, savedAt: 1111, playSeconds: 222, startedAt: 333, buyMode: 1,
    homeTourComplete: true, heavenTourComplete: true, yarnBonusAt: 444, yarnBonusSpawned: true, yarnBonusClaimed: true,
    accessoryTipShown: true, victoryShown: true, foundFish: 5, unlocks: { 'businesses:0': 'seen', 'boutique:1': 'new' },
  };
  const fresh = newState();
  for (const key of Object.keys(fresh) as (keyof State)[]) {
    ok(JSON.stringify(full[key]) !== JSON.stringify(fresh[key]), `the full test save must give ${key} a value of its own`);
  }
  deepStrictEqual(load(JSON.stringify(full)), full, 'a save comes back exactly as it was');
  deepStrictEqual(load(JSON.stringify(load(JSON.stringify(full)))), full, 'saving twice changes nothing');

  const refused = (change: object) => parseSaveData(JSON.stringify({ ...full, ...change })) === undefined;
  ok(!refused({}) && !refused({ buyMode: 0 }) && !refused({ buyMode: 3 }), 'good saves are accepted, whatever the buy mode');
  const biz = (change: object) => full.biz.map((b, i) => (i === 3 ? { ...b, ...change } : b));
  const cats = (change: object) => [full.cats[0], { ...full.cats[1], ...change }];
  const broken: Record<string, unknown[]> = {
    money: ['1', null], lifetime: ['1', null], angels: ['1', null], fish: ['1', null], boost: ['1', null], giftedAngels: [1.5, -1, null],
    biz: ['x', [], full.biz.slice(1), biz({ owned: 1.5 }), biz({ progress: null }), biz({ running: 'x' }), biz({ manager: 1 }), [...full.biz.slice(1), null]],
    upgrades: ['x', [1]], permanentUpgrades: ['x', [1]], superManagers: ['x', [1]], accessories: ['x', [1]], awards: ['x', [1]],
    buyMode: [-1, 4, 1.5, 'x'], homeTourComplete: [1], heavenTourComplete: [1], yarnBonusAt: ['x'], yarnBonusSpawned: [1], yarnBonusClaimed: [1],
    best: ['x', [], full.best.slice(1), full.best.map(() => -1), full.best.map(() => 0.5), full.best.map(() => 'x')],
    cats: ['x', [], [null], cats({ breed: 'x' }), cats({ coat: 0.5 }), cats({ head: -2 }), cats({ face: 0.5 }), cats({ neck: 'x' }), cats({ starter: 1 })],
    favorite: [-1, full.cats.length, 0.5, 'x'], redeemedCheats: ['x', [1]], cheatsUnlocked: ['x'],
    diamonds: [-1, 0.5, 'x'], diamondsFound: [-1, 0.5, 'x'], musicOwned: ['x', [1]], musicSelected: [5], musicOn: [1],
    investments: [[], { a: 1 }, { a: { readyAt: 'x' } }, { a: { cooldownUntil: 'x' } }], unlocks: [[], { a: 'old' }],
    strays: [0.5, 'x'], ascensions: [0.5, 'x'], catShopPurchases: [-1, 0.5, 'x'], savedAt: ['x', null],
  };
  for (const [key, values] of Object.entries(broken)) {
    for (const value of values) ok(refused({ [key]: value }), `a save with ${key} = ${JSON.stringify(value)?.slice(0, 60)} is refused`);
  }
  for (const raw of ['', '{', '[]', 'null', '5', '"x"']) ok(parseSaveData(raw) === undefined, `${raw || 'nothing'} is not a save`);

  // cats and items the game doesn't know can't be drawn: they go, everything else stays
  const alien = { breed: BREEDS.length, coat: 0, head: -1, face: -1, neck: -1 };
  const cleaned = load(JSON.stringify({ ...full, cats: [full.cats[0], alien, { ...alien, breed: 0, coat: COATS.length }, { ...alien, breed: -1 }, full.cats[1]], favorite: 4 }));
  deepStrictEqual(cleaned, full, 'unknown cats are left out and the favorite stays the same cat');
  ok(load(JSON.stringify({ ...full, cats: [...full.cats, alien], favorite: 2 })).favorite === 0, 'an unknown favorite falls back to the first cat');
  ok(refused({ cats: [alien], favorite: 0 }), 'a save with only unknown cats is refused');
  const retired = ACCESSORIES.findIndex((a) => a.slot === 'neck' && a.retired);
  const undressed = load(JSON.stringify({ ...full, cats: cats({ head: ACCESSORIES.length, neck: retired }) })).cats[1];
  ok(undressed.head === -1 && undressed.face === shades && undressed.neck === -1, 'unknown and retired items come off, the rest stays on');

  // older saves
  const moved = load(JSON.stringify({ ...full, cats: cats({ head: shades, face: -1, neck: -1 }) })).cats[1];
  ok(moved.head === -1 && moved.face === shades && moved.neck === -1, 'an item that changed slot moves to the new one');
  const taken = load(JSON.stringify({ ...full, cats: cats({ head: shades, face: shades, neck: -1 }) })).cats[1];
  ok(taken.head === -1 && taken.face === shades, 'an item that changed slot never pushes another one out');
  const gaps = load(JSON.stringify({ ...full, upgrades: [null, true], accessories: [null, true], awards: [null, true], permanentUpgrades: [null, true], superManagers: [null, true] }));
  for (const key of ['upgrades', 'accessories', 'awards', 'permanentUpgrades', 'superManagers'] as const) deepStrictEqual(gaps[key], [false, true], `gaps in ${key} read as not owned`);
  const { cheatsUnlocked: _, ...beforeCheats } = full;
  const idle = full.biz.map((b) => ({ ...b, manager: false }));
  ok(load(JSON.stringify(beforeCheats)).cheatsUnlocked && !load(JSON.stringify({ ...beforeCheats, biz: idle })).cheatsUnlocked && load(JSON.stringify({ ...beforeCheats, biz: idle, redeemedCheats: ['LION'] })).cheatsUnlocked, 'cheats unlock in older saves with a manager or LION');
  ok(load(JSON.stringify({ ...full, cats: [{ breed: 0, coat: 0, head: -1, face: -1, neck: -1 }], favorite: 0 })).cats[0].starter === true, 'the first cat of an older save is the starter');
  console.log('save checks ok');
}

// earnings: what a cycle pays reaches the player, and every multiplier counts exactly once
{
  const e = newState();
  Object.assign(e.biz[1], { owned: 3, manager: true });
  Object.assign(e.biz[2], { owned: 2, running: true });
  e.money = 10;
  e.lifetime = 100;
  const paidOut = tick(e, 7); // two whole Milk Bar cycles of 3 s, one Box Factory cycle of 6 s
  ok(paidOut === 2 * 3 * BUSINESSES[1].revenue + 2 * BUSINESSES[2].revenue, 'a tick pays every finished cycle');
  ok(e.money === 10 + paidOut && e.lifetime === 100 + paidOut, 'earnings go to the money and to the lifetime total');
  ok(near(e.biz[1].progress, 1) && e.biz[1].manager && !e.biz[2].running && e.biz[2].progress === 0, 'managers keep the started cycle, manual ones stop');
  ok(near(tick(e, 2), 45), 'the started cycle finishes on time');
  ok(near(incomeRate(e), revenue(e, 1) / cycleTime(1, 3, e)), 'income per second counts managed businesses only');
  const away = newState();
  Object.assign(away.biz[1], { owned: 30, manager: true });
  ok(Math.abs(tick(away, 86400) / (incomeRate(away) * 86400) - 1) < 1e-3, 'a day away pays a day of income');

  const own = UPGRADES.findIndex((u) => u.target === 1);
  const every = UPGRADES.findIndex((u) => u.target === -1);
  const up = newState();
  up.biz[1].owned = 1;
  const [yarn, milk] = [revenue(up, 0), revenue(up, 1)];
  up.money = UPGRADES[own].cost - 1;
  ok(!buyUpgrade(up, own) && !up.upgrades[own] && up.money === UPGRADES[own].cost - 1, 'no upgrade without the money');
  up.money = UPGRADES[own].cost;
  ok(buyUpgrade(up, own) && up.upgrades[own] && up.money === 0, 'an upgrade costs its price');
  ok(near(revenue(up, 1), milk * 3) && near(revenue(up, 0), yarn), 'an upgrade triples its own business only');
  up.money = 1e60;
  ok(!buyUpgrade(up, own) && up.money === 1e60, 'an upgrade buys once');
  ok(buyUpgrade(up, every) && near(revenue(up, 1), milk * 9) && near(revenue(up, 0), yarn * 3), 'shared upgrades triple everything');
  ok(load(JSON.stringify(up)).upgrades[own], 'upgrades survive a reload');
  up.lifetime = lifetimeForAngels(10);
  ok(ascend(up).upgrades.length === 0, 'ascending resets upgrades');

  const boosted = { ...newState(), angels: 10 };
  boosted.cats.push({ breed: 7, coat: 0, head: -1, face: -1, neck: -1 }, { breed: 0, coat: 2, head: -1, face: -1, neck: -1 });
  ok(bestCatBonus(boosted) === catBonus(boosted.cats[1]) && catBonus(boosted.cats[1]) > catBonus(boosted.cats[2]) && catBonus(boosted.cats[0]) === 0, 'only the best cat counts, and the starter gives nothing');
  boosted.accessories[ACCESSORIES.findIndex((a) => a.bonus === undefined)] = true;
  ok(near(collectionBonus(boosted), bestCatBonus(boosted) + 0.03), 'an accessory adds 3%');
  boosted.permanentUpgrades[whiskers] = true;
  const calm = angelMult(10) * (1 + collectionBonus(boosted)) * PERMANENT_UPGRADES[whiskers].profit!;
  ok(near(profitMult(boosted), calm) && near(revenue(boosted, 0), calm), 'angels, collection and permanent upgrades multiply');
  boosted.boost = 1;
  ok(near(profitMult(boosted) / calm, ZOOMIES_MULT), 'Zoomies multiply on top');

  const b = newState();
  b.money = 1e300;
  ok(!buy(b, 0, 0) && !buy(b, 0, 1.5) && !buy(b, 0, -1) && b.biz[0].owned === 1, 'only whole amounts can be bought');
  b.biz[0].owned = MAX_BUSINESS_LEVEL - 2;
  const last = cost(0, MAX_BUSINESS_LEVEL - 2, 2);
  b.money = last * 1.5;
  ok(maxAffordable(0, MAX_BUSINESS_LEVEL - 2, 1e300) === 2 && buy(b, 0, 50) && b.biz[0].owned === MAX_BUSINESS_LEVEL && near(b.money / last, 0.5), 'the last levels cost only what they are');
  ok(!buy(b, 0, 1) && maxAffordable(0, MAX_BUSINESS_LEVEL, 1e300) === 0, 'nothing to buy past the top level');
  const staff = newState();
  staff.money = 1e30;
  ok(!hire(staff, 3) && staff.money === 1e30 && !staff.cheatsUnlocked, 'no manager for a business not owned');
  ok(hire(staff, 0) && staff.cheatsUnlocked && !hire(staff, 0) && staff.money === 1e30 - managerCost(staff, 0), 'a manager is hired once and opens the cheats');
  ok(fmt(999_999_999) === '$1.00 B' && fmt(999_990_000) === '$999.99 M' && fmt(999_999) === '$999,999' && fmt(1e15) === '$1.00 Qa' && fmt(999.9999e33) === '$1.00e+36' && fmt(1e36) === '$1.00e+36', 'amounts never read as 1000 of a unit');
  console.log('earnings checks ok');
}

// Cat Shop: opens with enough businesses, sells one new cat at a time, and never charges for nothing
{
  const shop = newState();
  shop.money = 1e30;
  shop.biz.forEach((b, i) => { b.owned = i < CAT_SHOP_BUSINESS_COUNT ? CAT_SHOP_BUSINESS_LEVEL : 0; });
  shop.biz[0].owned--;
  ok(!canVisitCatShop(shop) && buyMysteryCat(shop) === undefined && shop.money === 1e30 && shop.cats.length === 1, 'the Cat Shop is closed one level short');
  shop.biz[0].owned++;
  ok(canVisitCatShop(shop), 'the Cat Shop opens');
  const first = catShopPrice(shop);
  shop.money = first - 1;
  ok(buyMysteryCat(shop) === undefined && shop.money === first - 1 && shop.catShopPurchases === 0, 'no mystery cat without the money');
  shop.money = first;
  const sale = buyMysteryCat(shop, () => 0)!;
  ok(sale.price === first && shop.cats.at(-1) === sale.cat && shop.cats.length === 2 && sale.reward !== undefined && shop.catShopPurchases === 1, 'a mystery cat joins the collection at its price');
  const climb = (purchases: number) => catShopPrice({ ...newState(), catShopPurchases: purchases + 1 }) / catShopPrice({ ...newState(), catShopPurchases: purchases });
  ok(near(climb(0), CAT_SHOP_EARLY_MULTIPLIER) && near(climb(CAT_SHOP_EARLY_PURCHASES - 1), CAT_SHOP_EARLY_MULTIPLIER) && near(climb(CAT_SHOP_EARLY_PURCHASES), CAT_SHOP_PRICE_MULTIPLIER), 'prices climb gently first, then steeply');
  const total = findableCatCombos(shop).length;
  for (let k = 0; k < total; k++) {
    shop.money = 1e300;
    const next = buyMysteryCat(shop)!;
    ok(!catListing(next.cat.breed, next.cat.coat), 'the Cat Shop never sells a listed cat');
  }
  ok(new Set(shop.cats.map((cat) => `${cat.breed}:${cat.coat}`)).size === shop.cats.length && findableCatCombos(shop).length === 0, 'every mystery cat is a new one');
  shop.money = 1e300;
  ok(buyMysteryCat(shop) === undefined && shop.money === 1e300 && shop.catShopPurchases === total + 1, 'a complete collection is never charged');
  console.log('cat shop checks ok');
}

// cheats: each code pays what it says, once, however it is typed
{
  const ch = newState();
  const wrong = JSON.stringify(ch);
  ok(!redeemCheat(ch, '  ').redeemed && !redeemCheat(ch, 'nope').redeemed && JSON.stringify(ch) === wrong, 'empty and unknown codes change nothing');
  const rich = redeemCheat(ch, ' money ');
  ok(rich.ok && rich.redeemed && ch.money === 1e5 && ch.lifetime === 1e5 && ch.redeemedCheats.join() === 'MONEY', 'MONEY pays $100,000');
  const again = redeemCheat(ch, 'MONEY');
  ok(!again.ok && !again.redeemed && ch.money === 1e5 && ch.redeemedCheats.length === 1, 'a code works once');
  ok(redeemCheat(ch, 'GoldenFish').ok && ch.fish === 10, 'GOLDENFISH pays 10 fish');
  ok(redeemCheat(ch, 'zoomies').ok && ch.boost === ZOOMIES_TIME, 'ZOOMIES starts the boost');
  const long = { ...newState(), boost: 500 };
  ok(redeemCheat(long, 'ZOOMIES').ok && long.boost === 500, 'ZOOMIES never shortens a longer boost');
  ok(redeemCheat(ch, 'MEOW').ok && ch.accessories.filter(Boolean).length === 1, 'MEOW unlocks one accessory');
  ok(redeemCheat(ch, 'CAT').ok && ch.cats.length === 2 && (ch.cats[1].breed !== 0 || ch.cats[1].coat !== 0), 'CAT unlocks a cat not owned yet');
  ch.lifetime = lifetimeForAngels(10);
  ok(!redeemCheat(ascend(ch), 'MONEY').redeemed && !redeemCheat(load(JSON.stringify(ch)), 'MONEY').redeemed, 'used codes stay used after ascending and reloading');

  // LION: tops everything up and pays only the awards and milestones not reached yet
  const pride = newState();
  pride.awards[0] = true;
  pride.best[0] = MILESTONES[0];
  pride.ascensions = 5;
  ok(redeemCheat(pride, 'LION').ok && pride.fish === AWARDS.slice(1).reduce((sum, award) => sum + award.fish, 0) + BUSINESSES.length * MILESTONES.length - 1, 'LION pays the missing awards, and one fish per missing milestone');
  ok(pride.biz.every((b) => b.owned === MAX_BUSINESS_LEVEL && b.manager) && pride.best.every((n) => n === MAX_BUSINESS_LEVEL) && pride.ascensions === 5 && pride.cheatsUnlocked, 'LION maxes the businesses and lowers nothing');
  ok(new Set(pride.cats.map((cat) => `${cat.breed}:${cat.coat}`)).size === BREEDS.length * COATS.length && pride.cats.length === BREEDS.length * COATS.length, 'LION completes the collection without doubles');
  ok(pride.superManagers.length === 0 && pride.permanentUpgrades.length === 0 && sectionsWithNew(pride).size === 0, 'LION leaves the permanent bonuses to earn and flags nothing as new');
  console.log('cheat checks ok');
}

// rewards: discoveries, accessories, strays, super managers and awards pay exactly what they promise
{
  const bare = { head: -1, face: -1, neck: -1 };
  const find = (breed: number, coat: number, s = newState()) => ({ s, reward: addCatToCollection(s, { breed, coat, ...bare }, () => 0)! });
  const rarityOf = (breed: number, coat: number) => catRarity({ breed, coat, ...bare });
  for (const breed of [1, 7]) {
    const [r0, r1, r2] = [0, 1, 2].map((coat) => rarityOf(breed, coat));
    ok(find(breed, 0).s.fish === 5 * (r0 + 1), 'a first discovery can pay fish');
    const cash = find(breed, 1).s;
    ok(cash.money === [250, 1e3, 5e3, 25e3][r1] && cash.lifetime === cash.money, 'a first discovery can pay cash');
    ok(find(breed, 2).s.boost === [8, 10, 15, 20][r2], 'a first discovery can pay Zoomies');
  }
  ok(find(1, 2, { ...newState(), boost: 58 }).s.boost === 60, 'discovery Zoomies stop at a minute');
  const dressed = find(1, 3).s;
  ok(dressed.accessories.filter(Boolean).length === 1 && ACCESSORIES[dressed.accessories.indexOf(true)].cost <= ACCESSORIES[0].cost && dressed.fish === 0, 'a first discovery can give a cheap accessory');
  const wardrobe = newState();
  wardrobe.accessories = ACCESSORIES.map(() => true);
  ok(find(1, 3, wardrobe).s.fish === 5, 'with nothing left to wear, a first discovery pays 5 fish');

  const pays = (kind: string, before: Partial<State> = {}) => {
    const k = ACCESSORIES.findIndex((a) => a.reward?.kind === kind && !a.retired && !a.diamondCost);
    const s = { ...newState(), ...before, money: ACCESSORIES[k].cost };
    ok(Boolean(buyAccessory(s, k)), `${ACCESSORIES[k].name} can be bought`);
    return { s, amount: ACCESSORIES[k].reward!.amount! };
  };
  const cashback = pays('money');
  ok(cashback.s.money === cashback.amount && cashback.s.lifetime === cashback.amount, 'cash accessories pay their amount');
  const fishy = pays('fish');
  ok(fishy.s.fish === fishy.amount && fishy.s.money === 0, 'fish accessories pay their amount');
  const zippy = pays('boost');
  ok(zippy.s.boost === zippy.amount && pays('boost', { boost: 59 }).s.boost === 60, 'boost accessories add Zoomies, up to a minute');

  const wallet = (change: Partial<State>) => {
    const s = { ...newState(), ...change };
    const before = s.money;
    catchStray(s, 0.5);
    ok(s.lifetime === s.money - before && s.strays === 1, 'a wallet counts as earnings, a stray as caught');
    return s.money - before;
  };
  ok(wallet({}) === 100 && wallet({ money: 1e6 }) === 150e3, 'a wallet holds 15% of the money, at least $100');
  const busy = newState().biz.map((b, i) => (i === 5 ? { ...b, owned: 10, manager: true } : b));
  ok(near(wallet({ biz: busy }) / (incomeRate({ ...newState(), biz: busy }) * 120), 1), 'a wallet can hold two minutes of income');
  ok(near(wallet({ biz: busy, money: 1e12 }) / 150e9, 1), 'a wallet pays the best of the two');
  const perky = newState();
  for (const effect of ['zoomies10', 'zoomies20']) perky.permanentUpgrades[PERMANENT_UPGRADES.findIndex((u) => u.effect === effect)] = true;
  catchStray(perky, 0.2);
  ok(perky.boost === ZOOMIES_TIME + 20 && zoomiesDuration(perky) === ZOOMIES_TIME + 20, 'Zoomies upgrades make strays last longer');

  SUPER_MANAGERS.forEach(({ name, cost: price, reward }, i) => {
    const s = newState();
    s.best[5] = 1;
    s.biz[i].owned = 1;
    s.money = price;
    ok(hireSuper(s, i) && s.money === 0, `${name} costs the listed price`);
    ok(s.diamonds === Number(reward.kind === 'diamond') && s.angels === Number(reward.kind === 'angel') && s.giftedAngels === s.angels && s.boost === (reward.kind === 'zoomies' ? SUPER_ZOOMIES_TIME : 0) && s.fish === (reward.kind === 'fish' ? reward.amount : 0), `${name} pays "${superRewardText(reward)}" and nothing else`);
    if (reward.kind === 'angel') ok(hireSuper(Object.assign(s, { angels: MAX_ANGELS, giftedAngels: 0, superManagers: [], money: price }), i) && s.angels === MAX_ANGELS && s.giftedAngels === 0, 'gifted Angel Cats stop at the cap');
  });

  // awards: nothing one step short, unlocked right on the target
  const flags = (n: number) => Array.from({ length: n }, () => true);
  const levels = (n: number, of = BUSINESSES.map((_, i) => i)) => ({ biz: newState().biz.map((b, i) => ({ ...b, owned: of.includes(i) ? n : 0 })) });
  const managed = (n: number) => ({ biz: newState().biz.map((b, i) => ({ ...b, manager: i < n })) });
  const family = (n: number) => ({ cats: Array.from({ length: n }, () => ({ breed: 0, coat: 0, ...bare })) });
  const breeds = (n: number) => ({ cats: Array.from({ length: n }, (_, breed) => ({ breed, coat: 0, ...bare })) });
  const targets: [award: string, target: number, state: (n: number) => Partial<State>][] = [
    ...([['First Purr', 1e3], ['Pocket Change', 1e5], ['Millionaire Meow', 1e6], ['Billionaire Paws', 1e9], ['Trillion Treats', 1e12], ['Cosmic Fortune', 1e15], ['Golden Empire', 1e18], ['Galactic Purrfection', 1e24], ['Yarn Universe', 1e30], ['Decillion Dreams', 1e33]] as const)
      .map(([name, n]): [string, number, (n: number) => Partial<State>] => [name, n, (lifetime) => ({ lifetime })]),
    ['Yarn Tycoon', 100, (n) => levels(n, [0])], ['Box Baron', 100, (n) => levels(n, [2])], ['Tuna Magnate', 200, (n) => levels(n, [BUSINESSES.findIndex((b) => b.name === 'Tuna Cannery')])], ['Cats in Space', 1, (n) => levels(n, [9])],
    ['Double Time', 25, levels], ['Speed Demon', 100, levels], ['Five Hundred Club', 500, (n) => levels(n, [4])],
    ['Small Business', 3, (n) => levels(1, [0, 1, 2].slice(0, n))],
    ['Middle Manager', 1, managed], ['Team Builder', 5, managed], ['Full Staff', 10, managed],
    ['Shiny New Toy', 1, (n) => ({ upgrades: flags(n) })], ['Big Spender', 10, (n) => ({ upgrades: flags(n) })],
    ['Super Boss', 1, (n) => ({ superManagers: flags(n) })], ['Boardroom Royalty', 10, (n) => ({ superManagers: flags(n) })],
    ['Fancy Feline', 3, (n) => ({ accessories: flags(n) })], ['Fashion Week', 25, (n) => ({ accessories: flags(n) })],
    ['New Friend', 2, family], ['Cat Person', 5, family], ['Cat Dozen', 12, family], ['Crazy Cat Person', 16, family],
    ['Breed Hunter', 4, breeds], ['Breed Master', BREEDS.length, breeds],
    ['Lucky Paws', 1, (strays) => ({ strays })], ['Stray Whisperer', 10, (strays) => ({ strays })], ['Stray Saint', 100, (strays) => ({ strays })],
    ['Mystery Box', 1, (catShopPurchases) => ({ catShopPurchases })],
    ['Nine Lives', 1, (ascensions) => ({ ascensions })], ['Born Again', 3, (ascensions) => ({ ascensions })], ['Five Lives', 5, (ascensions) => ({ ascensions })], ['Old Soul', 10, (ascensions) => ({ ascensions })],
    ['Heavenly Choir', 100, (angels) => ({ angels })], ['Angel Half-Choir', 500, (angels) => ({ angels })], ['Angel Army', 900, (angels) => ({ angels })],
    ['Forever Fan', 10, (n) => ({ permanentUpgrades: flags(n) })],
    ['First Sparkle', 1, (diamondsFound) => ({ diamondsFound })], ['Shiny Handful', 5, (diamondsFound) => ({ diamondsFound })], ['Gem Collector', 10, (diamondsFound) => ({ diamondsFound })], ['Diamond Hoard', 50, (diamondsFound) => ({ diamondsFound })], ['Living Legend', 100, (diamondsFound) => ({ diamondsFound })],
  ];
  for (const [name, target, state] of targets) {
    const award = AWARDS.find((item) => item.name === name)!;
    const short = target >= 1e3 ? target * 0.999 : target - 1;
    ok(!award.check({ ...newState(), ...state(short) }) && award.check({ ...newState(), ...state(target) }), `${name} unlocks exactly at ${target}`);
  }
  console.log('reward checks ok');
}
