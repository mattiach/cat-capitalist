import { catRarity, findableCatCombos, TOTAL_CAT_COMBINATIONS } from '../../logic/collection.ts';
import { buyMysteryCat, catShopPrice } from '../../logic/catShop.ts';
import { BREEDS, COATS, RARITIES } from '../../logic/data/cats.ts';
import { fmt } from '../../logic/format.ts';
import { hex } from '../art/color.ts';
import { drawCat } from '../art/drawCat.ts';
import { C, CX, CY, GOLD, MUTED, RED } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { revealCat } from '../ui/catReveal.ts';

const GAP = 12;
const OFFER_W = 520;
const SIDE_X = CX + OFFER_W + GAP;
const SIDE_W = 1048 - OFFER_W - GAP;
const BARE = { head: -1, face: -1, neck: -1 };
/** How many of the breed and coat combinations belong to each rarity. */
const RARITY_TOTALS = RARITIES.map((_, r) => BREEDS.flatMap((_, breed) => COATS.map((_, coat) => catRarity({ breed, coat, ...BARE }))).filter((rarity) => rarity === r).length);

export function catShopView(game: GameScene) {
  const { ui } = game;
  ui.title('Cat Shop', 'A mystery cat for your collection. Each purchase costs more than the last.');
  const top = CY + 50;

  // the offer
  const middle = CX + OFFER_W / 2;
  ui.box(CX, top, OFFER_W, 550);
  ui.disc(middle, top + 144, 104);
  ui.own(drawCat(game, middle, top + 156, 62, { breed: 0, coat: 1, ...BARE })).setAlpha(0.16);
  ui.txt(middle, top + 146, '?', 92, hex(C.pink), true).setOrigin(0.5);
  ui.txt(middle, top + 284, 'Mystery Cat', 30, '#ffffff', true).setOrigin(0.5);
  ui.txt(middle, top + 330, 'A breed and coat you don\'t have yet.\nYou find out which one when you buy it.', 16, MUTED).setOrigin(0.5).setAlign('center');
  const priceText = ui.txt(middle, top + 396, '', 36, GOLD, true).setOrigin(0.5);
  const buyButton = ui.button(middle, top + 460, 320, 54, '', C.orange, () => {
    const result = buyMysteryCat(game.s);
    if (!result) return ui.floatText(middle, top + 426, 'Not enough money!', RED);
    game.save();
    revealCat(game, result.cat, result.reward);
  }, 20);
  const missing = ui.txt(middle, top + 512, '', 14, MUTED).setOrigin(0.5);

  // collection progress
  ui.box(SIDE_X, top, SIDE_W, 112);
  ui.txt(SIDE_X + 24, top + 18, 'Collection', 20, '#ffffff', true);
  const total = ui.txt(SIDE_X + SIDE_W - 24, top + 18, '', 20, GOLD, true).setOrigin(1, 0);
  const totalBar = ui.bar(SIDE_X + 24, top + 64, SIDE_W - 48, 16, C.gold);

  const rarityTop = top + 124;
  ui.box(SIDE_X, rarityTop, SIDE_W, 288);
  ui.txt(SIDE_X + 24, rarityTop + 18, 'Found by rarity', 20, '#ffffff', true);
  const rarities = RARITIES.map((rarity, r) => {
    const y = rarityTop + 66 + r * 54;
    const name = ui.txt(SIDE_X + 24, y, rarity.name, 15, hex(rarity.color), true);
    ui.txt(SIDE_X + 24 + name.width + 10, y, `${rarity.weight}% chance`, 15, MUTED);
    const count = ui.txt(SIDE_X + SIDE_W - 24, y, '', 15, MUTED, true).setOrigin(1, 0);
    return { count, setBar: ui.bar(SIDE_X + 24, y + 26, SIDE_W - 48, 8, rarity.color) };
  });

  const factsTop = rarityTop + 300;
  const factW = (SIDE_W - GAP) / 2;
  const facts = (['shoppingBag', 'paw'] as const).map((icon, k) => {
    const x = SIDE_X + k * (factW + GAP);
    ui.box(x, factsTop, factW, 126);
    ui.disc(x + 46, factsTop + 63, 26);
    ui.icon(x + 46, factsTop + 63, 17, icon);
    ui.txt(x + 84, factsTop + 34, k ? 'Mystery cats left' : 'Bought here', 14, MUTED);
    return ui.txt(x + 84, factsTop + 55, '', 28, '#ffffff', true);
  });

  let shownCats = -1;
  let left = 0;
  return () => {
    const { s } = game;
    if (s.cats.length !== shownCats) {
      shownCats = s.cats.length;
      left = findableCatCombos(s).length;
      const found = RARITIES.map((_, r) => new Set(s.cats.filter((cat) => catRarity(cat) === r).map((cat) => `${cat.breed}:${cat.coat}`)).size);
      const discovered = found.reduce((sum, n) => sum + n, 0);
      total.setText(`${discovered} / ${TOTAL_CAT_COMBINATIONS}`);
      totalBar(discovered / TOTAL_CAT_COMBINATIONS);
      rarities.forEach(({ count, setBar }, r) => {
        count.setText(`${found[r]} / ${RARITY_TOTALS[r]}`);
        setBar(found[r] / RARITY_TOTALS[r]);
      });
    }
    facts[0].setText(String(s.catShopPurchases));
    facts[1].setText(String(left));
    const price = catShopPrice(s);
    const affordable = s.money >= price;
    const toGo = fmt(Math.max(0, price - s.money));
    priceText.setText(left ? fmt(price) : 'All found!');
    missing.setText(!left ? 'The remaining cats are sold in the Cat Lounge.' : affordable || toGo === fmt(price) ? '' : `${toGo} to go`);
    if (left) {
      buyButton.setLabel('Buy Mystery Cat', 'paw');
      buyButton.setDisabled(!affordable);
      buyButton.setColor(affordable ? C.orange : C.unavailable);
    } else buyButton.setOwned('Nothing left to buy');
  };
}
