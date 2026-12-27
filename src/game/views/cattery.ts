import Phaser from 'phaser';
import { ACCESSORIES, SLOT_LABELS, SLOTS } from '../../logic/data/accessories.ts';
import { BREEDS, COATS, RARITIES } from '../../logic/data/cats.ts';
import { bestCatBonusPct, buyListedCat, catBonusPct, catListing, catName, catRarity, cycleAccessory, TOTAL_CAT_COMBINATIONS, undiscoveredCatCombos, type CatListing } from '../../logic/collection.ts';
import { fmt } from '../../logic/format.ts';
import type { Cat } from '../../logic/state.ts';
import { hex, mix, shade } from '../art/color.ts';
import { drawCat, drawSilhouette } from '../art/drawCat.ts';
import { drawIcon } from '../art/icons.ts';
import { pen } from '../art/pen.ts';
import { C, CX, CY, EDGE, GOLD, MUTED, RED, textRes, VIEW_H, VIEW_W } from '../constants.ts';
import type { GameScene } from '../GameScene.ts';
import { revealCat } from '../ui/catReveal.ts';
import { catStage } from '../ui/catStage.ts';
import { recolor } from '../ui/Ui.ts';

const CAT_COUNT = TOTAL_CAT_COMBINATIONS;

/** The left card: the selected cat and its outfit. */
const CARD_W = 372;
const PAD = 14;
/** Head radius of the portrait, sized so the tallest hat and the cushion both fit the stage. */
const PORTRAIT_R = 68;
const STAGE_H = 242;
const PANEL_H = 600;
/** The collection table: room for the breed names, then eight columns and eight rows. */
const LABEL_W = 92;
const TILE_PITCH_X = 67;
const TILE_PITCH_Y = 64;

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
  // No page title: the sidebar already names the page, and the collection needs the room.
  const top = CY;

  // selected cat, with accessory slots
  ui.box(CX, top, CARD_W, PANEL_H);
  const middle = CX + CARD_W / 2;
  const inner = CARD_W - PAD * 2;
  const catY = top + PAD + 132;
  let portraitHolder!: Phaser.GameObjects.Container;
  let tintCushion!: (rarity: number) => void;
  const setStage = catStage(game, CX + PAD, top + PAD, inner, STAGE_H, catRarity(cat), () => {
    tintCushion = cushion(game, middle, catY, PORTRAIT_R, catRarity(cat));
    portraitHolder = ui.own(game.add.container(middle, catY));
  });
  const catTitle = ui.txt(middle, top + 291, '', 24, '#ffffff', true).setOrigin(0.5);
  const catDetails = ui.txt(middle, top + 315, '', 14, MUTED).setOrigin(0.5);
  ui.rect(middle, top + 358, inner, 52, C.dark, 12);
  ui.rect(middle, top + 358, 1, 32, 0xffffff, 0, EDGE);
  const [catProfit] = [['This cat', ''], ['Best cat, always active', `+${bestCatBonusPct(s)}`]].map(([label, bonus], k) => {
    const x = middle + (k - 0.5) * (inner / 2);
    ui.txt(x, top + 346, label, 13, MUTED).setOrigin(0.5);
    return ui.txt(x, top + 367, bonus, 18, k ? GOLD : '#ffffff', true).setOrigin(0.5);
  });

  const restyle = () => {
    game.save();
    game.sfx.play('equip');
    refreshSelectedCat();
    if (game.s.favorite === game.selectedCat) game.sidebar.drawFavorite();
  };
  ui.txt(CX + PAD + 4, top + 407, 'Outfit', 17, '#ffffff', true).setOrigin(0, 0.5);
  // One tap takes everything off this cat.
  const resetButton = ui.button(CX + CARD_W - PAD - 54, top + 407, 108, 26, 'Remove all', C.cardLight, () => {
    const selected = game.s.cats[game.selectedCat];
    for (const slot of SLOTS) selected[slot] = -1;
    restyle();
  }, 12, 'close');
  // One stepper per slot: arrows at the ends of a single well, and what is worn between them.
  const stepperW = 252;
  const stepperX = CX + CARD_W - PAD - stepperW / 2;
  const steppers = SLOTS.map((slot, k) => {
    const y = top + 443 + k * 38;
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
  const favoriteButton = ui.button(middle, top + 567, inner, 40, '', C.orange, () => {
    game.s.favorite = game.selectedCat;
    game.save();
    game.sfx.play('favorite');
    game.sidebar.drawFavorite();
    refreshSelectedCat();
  });

  // the collection: one row per breed, one column per coat
  const gridX = CX + CARD_W + 12;
  const gridW = 1048 - CARD_W - 12;
  const left = gridX + 18;
  ui.box(gridX, top, gridW, PANEL_H);
  const heading = ui.txt(left, top + 11, 'Collection', 20, '#ffffff', true);
  ui.txt(left + heading.width + 10, top + 11, `${CAT_COUNT - undiscoveredCatCombos(s).length} / ${CAT_COUNT}`, 20, GOLD, true);
  ui.txt(left, top + 37, 'Find mystery cats in the Cat Shop. Cats with a price are sold right here.', 13, MUTED);
  // The key to the tiles' colors, drawn as tiny tiles.
  let keyX = gridX + gridW - 18;
  for (const { name, color } of [...RARITIES].reverse()) {
    keyX -= ui.txt(keyX, top + 23, name, 13, MUTED).setOrigin(1, 0.5).width + 13;
    ui.rect(keyX, top + 23, 13, 13, mix(C.dark, color, 0.3), 4).setStrokeStyle(1.5, color);
    keyX -= 21;
  }
  const columnX = (coat: number) => left + LABEL_W + (coat + 0.5) * TILE_PITCH_X;
  const rowY = (breed: number) => top + 110 + breed * TILE_PITCH_Y;
  const coatLabels = COATS.map(({ name }, coat) => ui.txt(columnX(coat), top + 66, name, 13, MUTED).setOrigin(0.5));
  const breedLabels = BREEDS.map(({ name }, breed) => ui.txt(left, rowY(breed), name, 13, MUTED).setOrigin(0, 0.5).setWordWrapWidth(LABEL_W - 8));

  // The cats never move here, so they are painted once into a picture: drawing 64 of them every frame is slow.
  const density = textRes(game);
  const tableW = COATS.length * TILE_PITCH_X;
  const tableH = BREEDS.length * TILE_PITCH_Y;
  const tableX = left + LABEL_W;
  const tableY = rowY(0) - TILE_PITCH_Y / 2;
  const models = game.make.container({}, false).setScale(density);
  const addModel = (x: number, y: number, r: number, model: Cat) => {
    const drawn = drawCat(game, x - tableX, y - tableY, r, model);
    models.add(drawn);
    return drawn;
  };
  const tiles = ui.own(game.add.container(0, 0));
  const picture = ui.own(game.add.renderTexture(tableX + tableW / 2, tableY + tableH / 2, tableW * density, tableH * density).setScale(1 / density));

  const catCards = BREEDS.flatMap((_, breed) => COATS.map((__, coat) => {
    const index = s.cats.findIndex((owned) => owned.breed === breed && owned.coat === coat);
    const c = index >= 0 ? s.cats[index] : undefined;
    const listing = c ? undefined : catListing(breed, coat);
    const bare: Cat = { breed, coat, head: -1, face: -1, neck: -1 };
    const { color } = RARITIES[catRarity(bare)];
    const cx = columnX(coat);
    const cy = rowY(breed);
    const card = ui.within(tiles, () => ui.rect(cx, cy, TILE_PITCH_X - 5, TILE_PITCH_Y - 5, C.dark, 10));
    if (c || listing) addModel(cx, cy + 5, 20.5, bare).setAlpha(c ? 1 : 0.7);
    if (listing) {
      // The price hangs on the tile's bottom edge, so the cat keeps the size of all the others.
      const fish = listing.currency === 'fish';
      const color = fish ? C.gold : C.diamond;
      const tag = ui.rect(cx, cy + 25, 0, 17, C.dark, 8.5);
      const { label } = ui.iconText(cx, cy + 25, fish ? 'fish' : 'diamond', 6, String(listing.price), 12, hex(color), true);
      tag.setSize(label.width + 34, 17).setRounded(8.5).setOrigin(0.5).setStrokeStyle(1, color, 0.6);
    } else if (!c) {
      models.add(drawSilhouette(game, cx - tableX, cy + 5 - tableY, 20.5, breed, C.card));
      ui.txt(cx, cy + 5, '?', 18, MUTED, true).setOrigin(0.5).setAlpha(0.5);
    }
    const favoriteMark = ui.icon(cx + 23, cy - 21, 7, 'star');
    const newTag = c && game.isNew(`${breed}:${coat}`) ? ui.newTag(cx - 13, cy - 24) : undefined;

    let hovered = false;
    const paint = () => {
      const selected = c !== undefined && index === game.selectedCat;
      // Found cats sit in a tile tinted by their rarity; the others stay in the dark.
      card.setFillStyle(c ? mix(C.dark, color, selected ? 0.3 : hovered ? 0.24 : 0.13) : hovered ? C.unavailable : C.dark);
      if (selected) card.setStrokeStyle(3, C.orange);
      else if (hovered) card.setStrokeStyle(2, c ? color : 0xffffff, c ? 1 : 0.4);
      else if (c) card.setStrokeStyle(1.5, mix(C.dark, color, 0.62));
      else if (listing) card.setStrokeStyle(1, C.cardLight);
      else card.setStrokeStyle();
    };
    const choose = listing ? () => confirmListedCat(game, breed, coat, listing) : c && (() => {
      game.clearNew(`${breed}:${coat}`);
      game.sfx.play('select');
      game.selectedCat = index;
      refreshSelectedCat();
    });
    if (choose) {
      card.setInteractive({ useHandCursor: true });
      card.on('pointerdown', choose);
      card.on('pointerover', () => { hovered = true; paint(); });
      card.on('pointerout', () => { hovered = false; paint(); });
    }
    return () => {
      favoriteMark.setVisible(c !== undefined && index === s.favorite);
      newTag?.setVisible(game.isNew(`${breed}:${coat}`));
      paint();
    };
  }));

  picture.draw(models).render();
  models.destroy();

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
    coatLabels.forEach((label, coat) => recolor(label, coat === selected.coat ? '#ffffff' : MUTED));
    breedLabels.forEach((label, breed) => recolor(label, breed === selected.breed ? '#ffffff' : MUTED));
  }

  refreshSelectedCat();
}
