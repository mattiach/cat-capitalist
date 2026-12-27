import Phaser from 'phaser';
import { ACCESSORIES, SLOT_LABELS, SLOTS } from '../../logic/data/accessories.ts';
import { BREEDS, COATS, RARITIES } from '../../logic/data/cats.ts';
import { breedsFound, bestCatBonusPct, buyListedCat, catBonusPct, catListing, catName, catRarity, coatsFound, cycleAccessory, TOTAL_CAT_COMBINATIONS, undiscoveredCatCombos, type CatListing } from '../../logic/collection.ts';
import { fmt } from '../../logic/format.ts';
import type { Cat } from '../../logic/state.ts';
import { hex, mix, shade } from '../art/color.ts';
import { drawCat } from '../art/drawCat.ts';
import { drawIcon } from '../art/icons.ts';
import { pen } from '../art/pen.ts';
import { C, CX, CY, EDGE, GOLD, MUTED, RED, VIEW_H, VIEW_W } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { revealCat } from '../ui/catReveal.ts';
import { catStage } from '../ui/catStage.ts';
import { recolor } from '../ui/Ui.ts';

const CAT_COUNT = TOTAL_CAT_COMBINATIONS;
const MYSTERY_CAT = { breed: 0, coat: 1, head: -1, face: -1, neck: -1 };

const PER_PAGE = 28;
/** The left card: the selected cat and its outfit. */
const CARD_W = 400;
const PAD = 14;
/** Head radius of the portrait, sized so the tallest hat and the cushion both fit the stage. */
const PORTRAIT_R = 54;
const STAGE_H = 192;

/** Confirmation for a listed cat, so a misclick can't spend Diamonds or Golden Fish. */
function confirmListedCat(game: GameScene, breed: number, coat: number, { price, currency }: CatListing) {
  const fish = currency === 'fish';
  const icon = fish ? 'fish' : 'diamond';
  const color = fish ? GOLD : hex(C.diamond);
  const { ui } = game;
  const preview: Cat = { breed, coat, head: -1, face: -1, neck: -1 };
  const cx = VIEW_W / 2;
  const w = 480;
  const h = 500;
  const top = VIEW_H / 2 - h / 2;
  ui.openPanel(fish ? 'Golden Fish Cat' : 'Diamond Cat', 'This cat can be yours right now, no luck needed.', h, () => {
    catStage(game, cx - w / 2 + 28, top + 104, w - 56, 190, catRarity(preview), () => {
      cushion(game, cx, top + 190, 56, catRarity(preview));
      ui.own(drawCat(game, cx, top + 190, 56, preview));
    });
    ui.txt(cx, top + 330, catName(preview), 26, '#ffffff', true).setOrigin(0.5);
    ui.txt(cx, top + 360, `+${catBonusPct(preview)} profit bonus`, 17, GOLD).setOrigin(0.5);
    ui.txt(cx, top + 400, `You have ${fmt(game.s[currency]).slice(1)} ${fish ? 'Golden Fish' : game.s.diamonds === 1 ? 'Diamond' : 'Diamonds'}`, 15, color).setOrigin(0.5);
    ui.button(cx, top + h - 54, w - 56, 52, `Buy for ${price}`, game.s[currency] >= price ? C.green : C.unavailable, () => {
      const purchase = buyListedCat(game.s, breed, coat);
      if (!purchase) return ui.floatText(cx, top + h - 72, fish ? 'Not enough Golden Fish!' : 'Not enough Diamonds!', RED);
      game.save();
      revealCat(game, purchase.cat, purchase.reward);
      game.rebuild();
    }, 20, icon);
  }, undefined, { w });
}

/** A plump cushion under a cat of head radius `r` centered on (x, y), tinted by rarity. Returns a setter for the tint. */
function cushion(game: GameScene, x: number, y: number, r: number, rarity: number) {
  const g = game.ui.own(game.add.graphics({ x, y }));
  const tint = (next: number) => {
    const fabric = mix(C.cardLight, RARITIES[next].color, 0.42);
    const p = pen(g.clear(), r);
    p.glow(0, 1.32, 4.2, 0.36, 0x000000, 0.5);
    p.ellipse(0, 1.06, 3.7, 0.62, shade(fabric, 0.72), shade(fabric, 0.45));
    p.ellipse(0, 0.95, 3.7, 0.6, fabric);
    p.ellipse(0, 0.92, 3, 0.42, mix(fabric, 0xffffff, 0.16));
    p.glow(0, 0.93, 2.3, 0.34, 0x000000, 0.36); // where the cat sinks in
  };
  tint(rarity);
  return tint;
}

const rarityLine = (cat: Cat) => `${RARITIES[BREEDS[cat.breed].rarity].name} breed, ${RARITIES[COATS[cat.coat].rarity].name.toLowerCase()} coat`;

export function catteryView(game: GameScene) {
  const { s, ui } = game;
  game.selectedCat = Phaser.Math.Clamp(game.selectedCat, 0, s.cats.length - 1);
  const cat = s.cats[game.selectedCat];
  const top = CY + 50;
  ui.title('Cat Lounge', 'Your highest cat bonus always applies, even when a lower-bonus cat is your favorite.');

  // selected cat, with accessory slots
  ui.box(CX, top, CARD_W, 550);
  const middle = CX + CARD_W / 2;
  const inner = CARD_W - PAD * 2;
  const catY = top + PAD + 112;
  let portraitHolder!: Phaser.GameObjects.Container;
  let tintCushion!: (rarity: number) => void;
  const setStage = catStage(game, CX + PAD, top + PAD, inner, STAGE_H, catRarity(cat), () => {
    tintCushion = cushion(game, middle, catY, PORTRAIT_R, catRarity(cat));
    portraitHolder = ui.own(game.add.container(middle, catY));
  });
  const catTitle = ui.txt(middle, top + 241, '', 24, '#ffffff', true).setOrigin(0.5);
  const catDetails = ui.txt(middle, top + 265, '', 14, MUTED).setOrigin(0.5);
  ui.rect(middle, top + 308, inner, 52, C.dark, 12);
  ui.rect(middle, top + 308, 1, 32, 0xffffff, 0, EDGE);
  const [catProfit] = [['This cat', ''], ['Best cat, always active', `+${bestCatBonusPct(s)}`]].map(([label, bonus], k) => {
    const x = middle + (k - 0.5) * (inner / 2);
    ui.txt(x, top + 296, label, 13, MUTED).setOrigin(0.5);
    return ui.txt(x, top + 317, bonus, 18, k ? GOLD : '#ffffff', true).setOrigin(0.5);
  });

  const restyle = () => {
    game.save();
    game.sfx.play('equip');
    refreshSelectedCat();
    if (game.s.favorite === game.selectedCat) game.sidebar.drawFavorite();
  };
  ui.txt(CX + PAD + 4, top + 357, 'Outfit', 17, '#ffffff', true).setOrigin(0, 0.5);
  // One tap takes everything off this cat.
  const resetButton = ui.button(CX + CARD_W - PAD - 54, top + 357, 108, 26, 'Remove all', C.cardLight, () => {
    const selected = game.s.cats[game.selectedCat];
    for (const slot of SLOTS) selected[slot] = -1;
    restyle();
  }, 12, 'close');
  // One stepper per slot: arrows at the ends of a single well, and what is worn between them.
  const stepperW = 272;
  const stepperX = CX + CARD_W - PAD - stepperW / 2;
  const steppers = SLOTS.map((slot, k) => {
    const y = top + 393 + k * 38;
    ui.txt(CX + PAD + 4, y, SLOT_LABELS[slot], 15, MUTED).setOrigin(0, 0.5);
    ui.rect(stepperX, y, stepperW, 34, C.dark, 10);
    const label = ui.txt(stepperX, y, '', 14, '#ffffff', true).setOrigin(0.5);
    const buttons = ([-1, 1] as const).map((dir) => ui.button(stepperX + dir * (stepperW / 2 - 20), y, 40, 34, '', C.cardLight, () => {
      cycleAccessory(game.s, game.selectedCat, slot, dir);
      restyle();
    }, 15, dir < 0 ? 'arrowLeft' : 'arrowRight'));
    const iconSpot = ui.own(game.add.container(0, y));
    /** Shows the worn accessory, picture and name centered as a pair. */
    const show = (accessory: number) => {
      const worn = ACCESSORIES[accessory] as (typeof ACCESSORIES)[number] | undefined;
      iconSpot.removeAll(true);
      recolor(label, worn ? '#ffffff' : MUTED).setText(worn?.name ?? 'None').setX(stepperX);
      if (!worn) return;
      label.setX(stepperX + 14);
      iconSpot.add(drawIcon(game, 0, 0, 11, worn.icon)).setX(label.x - label.width / 2 - 18);
    };
    return { slot, buttons, show };
  });
  const favoriteButton = ui.button(middle, top + 517, inner, 40, '', C.orange, () => {
    game.s.favorite = game.selectedCat;
    game.save();
    game.sfx.play('favorite');
    game.sidebar.drawFavorite();
    refreshSelectedCat();
  });

  // where cats come from
  const ax = CX + 412;
  const aw = 1048 - 412;
  const textX = ax + 20;
  const right = ax + aw - 20;
  ui.box(ax, top, aw, 132);
  ui.txt(textX, top + 11, 'Finding Cats', 20, '#ffffff', true);
  let tallyX = right;
  for (const [label, count] of [['Coats', `${coatsFound(s)}/${COATS.length}`], ['Breeds', `${breedsFound(s)}/${BREEDS.length}`]]) {
    const value = ui.txt(tallyX, top + 15, count, 15, '#ffffff', true).setOrigin(1, 0);
    tallyX -= value.width + 6;
    tallyX -= ui.txt(tallyX, top + 15, label, 15, MUTED).setOrigin(1, 0).width + 20;
  }
  // The odds drawn to scale: each rarity as wide as its chance.
  const oddsW = aw - 40;
  let oddsX = textX;
  let keyX = textX;
  for (const { name, weight, color } of RARITIES) {
    const w = (oddsW - 9) * (weight / 100);
    ui.rect(oddsX + w / 2, top + 48, w, 8, color, 4);
    oddsX += w + 3;
    keyX += ui.txt(keyX, top + 57, `${name} ${weight}%`, 14, hex(color), true).width + 18;
  }
  ui.txt(textX, top + 83, 'Mystery cats come from the Cat Shop. Cats with a price tag are sold right here for Golden Fish or Diamonds, which the Investors trade for.', 14, MUTED)
    .setWordWrapWidth(oddsW);

  // collection grid
  const gridTop = top + 144;
  ui.box(ax, gridTop, aw, 406);
  const heading = ui.txt(textX, gridTop + 9, 'Collection', 20, '#ffffff', true);
  ui.txt(textX + heading.width + 10, gridTop + 9, `${CAT_COUNT - undiscoveredCatCombos(s).length} / ${CAT_COUNT}`, 20, GOLD, true);
  ui.txt(textX, gridTop + 34, 'Edges show rarity. Dark cats are still to be found.', 13, MUTED);
  let catPage = Math.floor((cat.breed * COATS.length + cat.coat) / PER_PAGE);
  const pageCount = Math.ceil(CAT_COUNT / PER_PAGE);
  const showPager = ui.pager(right - 129, gridTop + 30, 84, (dir) => {
    catPage = Phaser.Math.Clamp(catPage + dir, 0, pageCount - 1);
    refreshSelectedCat();
    ui.dealIn(gridColumns, dir);
  });
  const gridColumns = Array.from({ length: 7 }, () => ui.own(game.add.container(0, 0)));
  const catCards = Array.from({ length: CAT_COUNT }, (_, slot) => ui.within(gridColumns[(slot % PER_PAGE) % 7], () => {
    const breed = Math.floor(slot / COATS.length);
    const coat = slot % COATS.length;
    const page = Math.floor(slot / PER_PAGE);
    const index = s.cats.findIndex((owned) => owned.breed === breed && owned.coat === coat);
    const c = index >= 0 ? s.cats[index] : undefined;
    const listing = c ? undefined : catListing(breed, coat);
    const bare: Cat = { breed, coat, head: -1, face: -1, neck: -1 };
    const { color } = RARITIES[catRarity(bare)];
    const cx = textX + 39.5 + ((slot % PER_PAGE) % 7) * 86.2;
    const cy = gridTop + 99 + Math.floor((slot % PER_PAGE) / 7) * 84;
    const card = ui.rect(cx, cy, 79, 78, C.dark, 12).setVisible(false);
    const parts: (Phaser.GameObjects.Container | Phaser.GameObjects.Text)[] = [
      ui.own(drawCat(game, cx, listing ? cy - 5 : cy + 6, listing ? 20 : 25, c || listing ? bare : MYSTERY_CAT)).setAlpha(c ? 1 : listing ? 0.7 : 0.16),
    ];
    if (listing) {
      const fish = listing.currency === 'fish';
      const { icon, label } = ui.iconText(cx, cy + 27, fish ? 'fish' : 'diamond', 7, String(listing.price), 14, fish ? GOLD : hex(C.diamond), true);
      parts.push(icon, label);
    }
    const favoriteMark = ui.icon(cx + 28, cy - 27, 8, 'star');
    const newTag = c && game.isNew(`${breed}:${coat}`) ? ui.newTag(cx - 18, cy - 28) : undefined;

    let hovered = false;
    let shown = false;
    const paint = () => {
      const selected = c !== undefined && index === game.selectedCat;
      // Found cats sit in a tile tinted by their rarity; the others stay in the dark.
      card.setFillStyle(c ? mix(C.dark, color, selected ? 0.3 : hovered ? 0.24 : 0.13) : hovered ? C.unavailable : C.dark);
      if (selected) card.setStrokeStyle(3, C.orange);
      else if (hovered) card.setStrokeStyle(2, c ? color : 0xffffff, c ? 1 : 0.4);
      else if (c) card.setStrokeStyle(1.5, mix(C.dark, color, 0.62));
      else card.setStrokeStyle(1, listing ? C.cardLight : 0xffffff, listing ? 1 : 0.05);
    };
    const choose = listing ? () => confirmListedCat(game, breed, coat, listing) : c && (() => {
      game.clearNew(`${breed}:${coat}`);
      game.sfx.play('select');
      game.selectedCat = index;
      refreshSelectedCat();
    });
    if (choose) {
      card.on('pointerdown', choose);
      card.on('pointerover', () => { hovered = true; paint(); });
      card.on('pointerout', () => { hovered = false; paint(); });
    }
    return () => {
      const visible = page === catPage;
      if (visible !== shown) {
        shown = visible;
        hovered = false;
        card.setVisible(visible);
        if (choose && visible) card.setInteractive({ useHandCursor: true });
        else card.disableInteractive();
      }
      parts.forEach((part) => part.setVisible(visible));
      favoriteMark.setVisible(visible && c !== undefined && index === s.favorite);
      newTag?.setVisible(visible && game.isNew(`${breed}:${coat}`));
      paint();
    };
  }));

  function refreshSelectedCat() {
    const selected = game.s.cats[game.selectedCat];
    if (!selected) return;
    const rarity = catRarity(selected);
    portraitHolder.removeAll(true);
    portraitHolder.add(drawCat(game, 0, 0, PORTRAIT_R, selected));
    setStage(rarity);
    tintCushion(rarity);
    catTitle.setText(catName(selected));
    catDetails.setText(rarityLine(selected));
    catProfit.setText(`+${catBonusPct(selected)}`);
    steppers.forEach(({ slot, buttons, show }) => {
      show(selected[slot]);
      const hasOptions = s.accessories.some((owned, i) => owned && ACCESSORIES[i].slot === slot && !ACCESSORIES[i].retired);
      buttons.forEach((button) => {
        button.setDisabled(!hasOptions);
        button.setColor(hasOptions ? C.cardLight : C.unavailable);
      });
    });
    const dressed = SLOTS.some((slot) => selected[slot] >= 0);
    resetButton.setVisible(dressed);
    resetButton.setDisabled(!dressed);
    const isFavorite = s.favorite === game.selectedCat;
    favoriteButton.setLabel(isFavorite ? 'Your Favorite' : 'Set as Favorite', 'star');
    favoriteButton.setColor(isFavorite ? C.unavailable : C.orange);
    catCards.forEach((refreshCard) => refreshCard());
    showPager(catPage, pageCount);
  }

  refreshSelectedCat();
}
