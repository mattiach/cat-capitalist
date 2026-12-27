import Phaser from 'phaser';
import { hex, luma, mix } from '../art/color.ts';
import { noticeText, type NoticeGroup, type NoticeItem } from '../../logic/notices.ts';
import { drawIcon, type IconName } from '../art/icons.ts';
import { BLEED, BOLD, C, CX, CY, EDGE, FONT, MUTED, PAGER_Y, RED, ROW_H, ROW_TOP, ROW_W, textRes, VIEW_H, VIEW_W } from '../constants.ts';
import type { Sfx } from '../sfx.ts';
import type { Cue } from '../sfxCues.ts';
import { sheen, softShadow } from './skin.ts';

export type ToastKind = 'info' | 'tip' | 'hint' | 'important' | 'currency' | 'cat' | 'award' | 'upgrade' | 'music' | 'rare' | 'diamond';

/** Look and sound of each notification. `big` ones get the center-stage banner and sparkles. */
const TOASTS: Record<ToastKind, { title: string; icon: IconName; color: number; cue: Cue; big?: boolean }> = {
  info: { title: 'Meow!', icon: 'paw', color: C.orange, cue: 'notify' },
  currency: { title: 'Payday', icon: 'coin', color: C.green, cue: 'coin' },
  cat: { title: 'Cat news', icon: 'catFace', color: C.pink, cue: 'stray' },
  award: { title: 'Award unlocked', icon: 'trophy', color: C.gold, cue: 'award' },
  upgrade: { title: 'Upgrade', icon: 'arrowUp', color: 0x4da3ff, cue: 'purchase' },
  music: { title: 'Music', icon: 'note', color: 0xb06bff, cue: 'select' },
  tip: { title: 'Cat tip', icon: 'paw', color: C.orange, cue: 'notify', big: true },
  /** The quiet kind of tip: a card on the side, never the banner. */
  hint: { title: 'Cat tip', icon: 'paw', color: C.orange, cue: 'notify' },
  important: { title: 'Important', icon: 'star', color: C.gold, cue: 'rare', big: true },
  rare: { title: 'Rare reward', icon: 'star', color: C.gold, cue: 'rare', big: true },
  diamond: { title: 'Diamond!', icon: 'diamond', color: C.diamond, cue: 'diamond', big: true },
};
const MAX_TOASTS = 3;
const TOAST_TOP = 104;
const TOAST_RIGHT = VIEW_W - 12;
const TOAST_GAP = 10;

/** A named icon, or a function drawing a custom one of radius r at (x, y). */
export type ToastIcon = IconName | ((x: number, y: number, r: number) => Phaser.GameObjects.Container);
type ToastRequest = { message: string; kind: ToastKind; icon?: ToastIcon; cue?: Cue; count?: number; right?: number; top?: number; group?: NoticeGroup; items?: NoticeItem[] };
type ToastCard = { request: ToastRequest; box: Phaser.GameObjects.Container; emoji: Phaser.GameObjects.Container; h: number; right: number; top: number };

const sameGroup = (a: ToastRequest, b: ToastRequest) => a.group !== undefined && a.group === b.group && a.kind === b.kind;
/** Folds `more` into `request`, which then sums up both. One icon can't stand for several things, so the kind's own takes over. */
function mergeToast(request: ToastRequest, more: ToastRequest) {
  request.items = [...request.items!, ...more.items!];
  request.message = noticeText(request.group!, request.items);
  request.icon = undefined;
}

/** Colors a text only when that changes something: Phaser redraws the whole text on every call, and views refresh each frame. */
export function recolor(text: Phaser.GameObjects.Text, color: string) {
  if (text.style.color !== color) text.setColor(color);
  return text;
}

/** Label of a button that can't be used yet; MUTED as a number. */
const MUTED_INK = parseInt(MUTED.slice(1), 16);

export type Button = {
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  setColor: (c: number) => void;
  setDisabled: (disabled: boolean) => void;
  setVisible: (visible: boolean) => void;
  /** Turns the button into a quiet label for something already bought: nothing left to press here. */
  setOwned: (label: string) => void;
  /** Sets the text and an optional icon beside it (or alone, with empty text), centered together. */
  setLabel: (label: string, icon?: IconName, iconAfter?: boolean) => void;
};

/** Widget toolkit for one scene. Objects created inside `within()` are added to that container. */
export class Ui {
  private readonly scene: Phaser.Scene;
  private readonly sfx: Sfx;
  private readonly page: Phaser.GameObjects.Image;
  private veil?: Phaser.GameObjects.Image;
  readonly reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private into?: Phaser.GameObjects.Container;
  private panel?: Phaser.GameObjects.Container;
  get hasPanel() { return !!this.panel; }
  private toastQueue: ToastRequest[] = [];
  private toastCards: ToastCard[] = [];
  private toastsHeld = false;
  private banner?: { request: ToastRequest; box: Phaser.GameObjects.Container; emoji: Phaser.GameObjects.Container; remove: () => void };

  /** `page` is the background behind everything, which `unveil` borrows. */
  constructor(scene: Phaser.Scene, sfx: Sfx, page: Phaser.GameObjects.Image) {
    this.scene = scene;
    this.page = page;
    this.sfx = sfx;
  }

  own<T extends Phaser.GameObjects.GameObject>(o: T) {
    this.into?.add(o);
    return o;
  }

  within<T>(c: Phaser.GameObjects.Container, build: () => T): T {
    const prev = this.into;
    this.into = c;
    try {
      return build();
    } finally {
      this.into = prev;
    }
  }

  txt(x: number, y: number, text: string, size = 18, color = '#ffffff', bold = false) {
    const style = { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? BOLD : '', resolution: textRes(this.scene), padding: { y: 3 } };
    return this.own(this.scene.add.text(x, y, text, style));
  }

  /**
   * Left-aligned text where every digit takes the same width (like tabular numbers),
   * so a changing value doesn't make the characters after it wobble.
   */
  tabular(x: number, y: number, size: number, color: string) {
    const widths = new Map<string, number>();
    const measure = (ch: string) => {
      if (!widths.has(ch)) {
        const probe = this.txt(0, 0, ch, size, color, true);
        widths.set(ch, probe.width);
        probe.destroy();
      }
      return widths.get(ch)!;
    };
    const digit = Math.max(...[...'0123456789'].map(measure));
    const cells: Phaser.GameObjects.Text[] = [];
    return {
      setText: (text: string) => {
        const chars = [...text];
        let cx = x;
        chars.forEach((ch, i) => {
          const w = ch >= '0' && ch <= '9' ? digit : measure(ch);
          cells[i] ??= this.txt(0, y, '', size, color, true).setOrigin(0.5, 0);
          cells[i].setText(ch).setPosition(cx + w / 2, y).setVisible(true);
          cx += w;
        });
        cells.slice(chars.length).forEach((c) => c.setVisible(false));
      },
    };
  }

  rect(x: number, y: number, w: number, h: number, color: number, radius = 12, alpha = 1) {
    const r = this.scene.add.rectangle(x, y, w, h, color, alpha);
    return this.own(radius ? r.setRounded(radius) : r);
  }

  /** Card: soft drop shadow, light from above, hairline edge. (x, y) is the top-left corner. */
  box(x: number, y: number, w: number, h: number, color = C.card) {
    this.own(softShadow(this.scene, x + w / 2, y + h / 2, w, h, 'card'));
    const panel = this.rect(x + w / 2, y + h / 2, w, h, color, 14).setStrokeStyle(1, 0xffffff, EDGE);
    this.own(sheen(this.scene, x + w / 2, y + h / 2, w, h, 14, 0.055));
    return panel;
  }

  /** Round well that holds an item's icon or portrait. */
  disc(x: number, y: number, r: number, edge?: number) {
    const circle = this.own(this.scene.add.circle(x, y, r, C.dark));
    return edge === undefined ? circle : circle.setStrokeStyle(2, edge);
  }

  button(x: number, y: number, w: number, h: number, label: string, color: number, onClick: () => void, size = 17, startIcon?: IconName): Button {
    const shadow = this.own(softShadow(this.scene, x, y, w, h, 'button'));
    const bg = this.rect(x, y, w, h, color, 10).setInteractive({ useHandCursor: true });
    const light = this.own(sheen(this.scene, x, y, w, h, 10, 0.16));
    const text = this.txt(x, y, label, size, '#ffffff', true).setOrigin(0.5);
    let fill = color;
    let disabled = false;
    let owned = false;
    let hovered = false;
    let visible = true;
    let iconName: IconName | undefined;
    let icon: Phaser.GameObjects.Container | undefined;
    let iconInk = 0xffffff;
    const iconRadius = Math.min(size * 0.62, h * 0.34);
    /** Dark on bright fills, white on deep ones, so every label stays readable. */
    const ink = () => owned ? C.green : fill === C.unavailable ? MUTED_INK : luma(fill) >= 0.5 ? C.dark : 0xffffff;
    const scaleAll = (value: number) => {
      [bg, shadow, text, icon].forEach((part) => part?.setScale(value));
      light.setScale(value / 3);
    };
    const drawGlyph = () => {
      const at = icon?.x ?? x;
      icon?.destroy();
      iconInk = ink();
      icon = iconName && drawIcon(this.scene, at, y, iconRadius, iconName, iconInk);
      if (icon) bg.parentContainer?.add(icon);
    };
    /** The look follows from the state above; every setter ends here. */
    const paint = () => {
      // Flat things don't invite a click: bought, disabled and unaffordable buttons lose shadow and light.
      const flat = owned || disabled || fill === C.unavailable;
      bg.setFillStyle(owned ? C.dark : fill, owned ? 0.55 : 1);
      shadow.setVisible(visible && !flat);
      light.setVisible(visible && !flat);
      if (hovered && !disabled) bg.setStrokeStyle(2, 0xffffff, 0.4);
      else if (flat && !owned) bg.setStrokeStyle(1, 0xffffff, EDGE);
      else bg.setStrokeStyle();
      text.setColor(hex(ink())).setAlpha(disabled && !owned ? 0.7 : 1);
      if (icon && iconInk !== ink()) drawGlyph();
      icon?.setAlpha(disabled && !owned ? 0.7 : 1).setVisible(visible);
    };
    const setLabel = (value: string, nextIcon?: IconName, iconAfter = false) => {
      text.setText(value);
      if (nextIcon !== iconName) {
        iconName = nextIcon;
        drawGlyph();
        paint();
      }
      if (!icon) return void text.setX(x);
      const textWidth = value ? text.width + 7 : 0;
      const total = textWidth + iconRadius * 2;
      const left = x - total / 2;
      icon.setX(iconAfter ? left + textWidth + iconRadius : left + iconRadius);
      text.setX(iconAfter ? left + (textWidth - 7) / 2 : left + iconRadius * 2 + 7 + (textWidth - 7) / 2);
    };
    paint();
    if (startIcon) setLabel(label, startIcon);
    const setHover = (value: boolean) => {
      hovered = value;
      if (disabled) return;
      paint();
      if (!value || !this.reduceMotion) scaleAll(value ? 1.02 : 1);
    };
    bg.on('pointerover', () => setHover(true));
    bg.on('pointerout', () => setHover(false));
    bg.on('pointerdown', () => {
      if (disabled) return;
      bg.y = light.y = text.y = y + 1.5;
      if (icon) icon.y = y + 1.5;
      if (!this.reduceMotion) scaleAll(0.97);
      this.scene.time.delayedCall(90, () => {
        if (!bg.active) return;
        bg.y = light.y = text.y = y;
        if (icon?.active) icon.y = y;
        scaleAll(1);
      });
      // A plain click only when the action made no sound of its own, so purchases don't double up.
      const before = this.sfx.plays;
      onClick();
      if (this.sfx.plays === before) this.sfx.play('click');
    });
    const button: Button = {
      bg,
      text,
      setLabel,
      setOwned: (value) => {
        if (owned) return;
        owned = true;
        button.setDisabled(true);
        setLabel(value, 'check');
        paint();
      },
      setColor: (c) => {
        if (c === fill) return;
        fill = c;
        paint();
      },
      setDisabled: (value) => {
        if (disabled === value) return;
        disabled = value;
        if (disabled) {
          hovered = false;
          bg.disableInteractive(true);
          scaleAll(1);
        } else bg.setInteractive({ useHandCursor: true });
        paint();
      },
      setVisible: (value) => {
        if (visible === value) return;
        visible = value;
        bg.setVisible(value);
        text.setVisible(value);
        paint();
      },
    };
    return button;
  }

  /** Rounded progress bar; (x, y) is its top-left corner. Returns a setter taking 0 to 1. */
  bar(x: number, y: number, w: number, h: number, color: number) {
    this.rect(x + w / 2, y + h / 2, w, h, C.dark, h / 2);
    const fill = this.own(this.scene.add.graphics());
    let shown = 0;
    return (fraction: number) => {
      if (fraction === shown) return;
      shown = fraction;
      fill.clear();
      if (fraction > 0) fill.fillStyle(color).fillRoundedRect(x, y, Math.max(h, w * Math.min(1, fraction)), h, h / 2);
    };
  }

  /** The list row used by every paginated list: icon disc, title, subtitle, optional third line, and a spot for its button. */
  itemRow(x: number, y: number, icon: IconName | ((x: number, y: number, r: number) => Phaser.GameObjects.Container), title: string, subtitle: string, withNote = false) {
    const card = this.box(x, y, ROW_W, ROW_H);
    const cy = y + ROW_H / 2;
    this.disc(x + 40, cy, 26);
    const iconObject = typeof icon === 'string' ? this.icon(x + 40, cy, 19, icon) : this.own(icon(x + 40, cy, 19));
    const top = withNote ? y + 8 : y + 13;
    const fit = (text: Phaser.GameObjects.Text) => text.setScale(Math.min(1, 270 / text.width));
    const heading = fit(this.txt(x + 76, top, title, 17, '#ffffff', true));
    const sub = fit(this.txt(x + 76, top + 24, subtitle, 13, MUTED));
    const note = this.txt(x + 76, top + 42, '', 12, MUTED);
    return { card, icon: iconObject, heading, sub, note, buttonX: x + 436, buttonY: cy };
  }

  /** Prev / page label / Next row; a star on an arrow says something new waits on that side. */
  pager(x: number, y: number, gap: number, turn: (dir: 1 | -1) => void) {
    const label = this.txt(x, y, '', 14, MUTED).setOrigin(0.5);
    const prev = this.button(x - gap, y, 90, 30, 'Prev', C.cardLight, () => turn(-1), 13, 'arrowLeft');
    const next = this.button(x + gap, y, 90, 30, 'Next', C.cardLight, () => turn(1), 13);
    next.setLabel('Next', 'arrowRight', true);
    return (page: number, pageCount: number, newBefore = false, newAfter = false, detail = '') => {
      label.setText(`Page ${page + 1} / ${pageCount}${detail}`);
      prev.setLabel('Prev', newBefore ? 'star' : 'arrowLeft');
      next.setLabel('Next', newAfter ? 'star' : 'arrowRight', true);
      prev.setDisabled(page === 0);
      next.setDisabled(page >= pageCount - 1);
      prev.setColor(page === 0 ? C.unavailable : C.cardLight);
      next.setColor(page >= pageCount - 1 ? C.unavailable : C.cardLight);
    };
  }

  /**
   * Softens new content: a piece of the page background over it, from `top` to `bottom`, fading away. Fading the
   * content itself would fade each of its objects on its own, and show the shadows and panels behind every card.
   */
  unveil(top = CY - 12, bottom = VIEW_H + BLEED) {
    const { page, scene } = this;
    if (this.veil) scene.tweens.killTweensOf(this.veil);
    this.veil?.destroy();
    const { width, height } = page.frame;
    const toX = (x: number) => Phaser.Math.Clamp((x - page.x) / page.displayWidth + 0.5, 0, 1) * width;
    const toY = (y: number) => Phaser.Math.Clamp((y - page.y) / page.displayHeight + 0.5, 0, 1) * height;
    const veil = scene.add.image(page.x, page.y, page.texture).setDisplaySize(page.displayWidth, page.displayHeight)
      .setCrop(toX(CX - 16), toY(top), width - toX(CX - 16), toY(bottom) - toY(top)).setAlpha(0.7);
    this.veil = veil;
    // Building the content can take a long frame: the fade waits for it to pass instead of jumping ahead.
    scene.tweens.add({ targets: veil, alpha: 0, delay: 40, duration: 200, ease: 'Sine.Out', onComplete: () => veil.destroy() });
  }

  /**
   * Changes the page of a paginated list: `draw` fills `layer` again, and the new page glides in from the side the
   * player is heading to (`dir`). It moves as one piece under one veil, so it costs the same however full the page is.
   */
  turnPage(layer: Phaser.GameObjects.Container, dir: 1 | -1, draw: () => void) {
    draw();
    if (this.reduceMotion) return;
    this.unveil(ROW_TOP - 8, PAGER_Y - 16);
    this.glideIn(layer, dir);
  }

  /** Slides a container to its place, x = 0, from the side `dir` points to. */
  glideIn(layer: Phaser.GameObjects.Container, dir: 1 | -1) {
    if (this.reduceMotion) return;
    this.scene.tweens.killTweensOf(layer);
    layer.setX(dir * 22);
    this.scene.tweens.add({ targets: layer, x: 0, delay: 40, duration: 260, ease: 'Cubic.Out' });
  }

  /** Named icon, added to the current container. */
  icon(x: number, y: number, r: number, name: IconName) {
    return this.own(drawIcon(this.scene, x, y, r, name));
  }

  /** Icon and text side by side, centered on x as a pair. */
  iconText(x: number, y: number, name: IconName, r: number, text: string, size = 18, color = '#ffffff', bold = false) {
    const label = this.txt(0, y, text, size, color, bold).setOrigin(0, 0.5);
    const total = r * 2 + 8 + label.width;
    const icon = this.icon(x - total / 2 + r, y, r, name);
    label.setX(x - total / 2 + r * 2 + 8);
    return { icon, label };
  }

  /** Big view title on the left, hint on the right. */
  title(title: string, subtitle: string) {
    this.txt(CX, CY - 4, title, 30, '#ffffff', true);
    return this.txt(CX + 1048, CY + 10, subtitle, 15, MUTED).setOrigin(1, 0);
  }

  /** An icon that rises, fades out and removes itself; for brief reactions that shouldn't stay on screen. */
  floatIcon(x: number, y: number, r: number, name: IconName) {
    const icon = drawIcon(this.scene, x, y, r, name).setDepth(12);
    this.scene.tweens.add({ targets: icon, y: y - 44, alpha: 0, duration: 900, ease: 'Sine.Out', onComplete: () => icon.destroy() });
  }

  /** Small gold "NEW" pill for a freshly unlocked item; (x, y) is its center. */
  newTag(x: number, y: number) {
    const pill = this.scene.add.rectangle(0, 0, 36, 16, C.gold).setRounded(8);
    const label = this.scene.add.text(0, 0, 'NEW', { fontFamily: FONT, fontSize: '11px', color: hex(C.dark), fontStyle: BOLD, resolution: textRes(this.scene) }).setOrigin(0.5);
    return this.own(this.scene.add.container(x, y, [pill, label]));
  }

  floatText(x: number, y: number, text: string, color = '#ffd166') {
    if (color === RED) this.sfx.play('error'); // red float text is how every refused action reports itself
    // Above modal panels too, because panels report failed purchases with it.
    const t = this.scene.add.text(x, y, text, { fontFamily: FONT, fontSize: '20px', color, fontStyle: BOLD, resolution: textRes(this.scene) })
      .setOrigin(0.5).setDepth(12).setStroke(hex(C.dark), 4);
    this.scene.tweens.add({ targets: t, y: y - 50, duration: 1100, ease: 'Power2' });
    this.scene.tweens.add({ targets: t, alpha: 0, delay: 600, duration: 500, onComplete: () => t.destroy() });
  }

  /**
   * Game notification. Everyday kinds stack on the right, at most three at a time; rare kinds get one
   * banner at center stage. Extras wait in line, and everything waits while a modal is open.
   * Notifications ignore the pointer, so they never block a click on what's underneath.
   * The sound comes with the notification, so it is heard when it appears. `cue` overrides the kind's usual one.
   */
  toast(message: string, kind: ToastKind = 'info', icon?: ToastIcon, cue?: Cue, right?: number, top?: number) {
    const queued = this.toastQueue.find((request) => request.message === message && request.kind === kind && request.icon === icon && request.cue === cue && request.right === right && request.top === top);
    if (queued) queued.count = (queued.count ?? 1) + 1;
    else this.toastQueue.push({ message, kind, icon, cue, right, top });
    this.pumpToasts();
  }

  /**
   * Notification for things that come in bursts (buying in a hurry, several awards at once). The first shows right
   * away; the ones that follow while it is up, or still in line, update it with a running total instead of queuing.
   */
  notice(group: NoticeGroup, items: NoticeItem[], kind: ToastKind, icon?: ToastIcon, cue?: Cue) {
    if (!items.length) return;
    const request: ToastRequest = { message: noticeText(group, items), kind, icon: items.length > 1 ? undefined : icon, cue, group, items };
    const queued = this.toastQueue.find((other) => sameGroup(other, request));
    if (queued) mergeToast(queued, request);
    else this.toastQueue.push(request);
    this.pumpToasts();
  }

  /** Adds the request to the notification of its group already on screen, if there is one. */
  private joinShown(request: ToastRequest) {
    const card = this.toastCards.find((shown) => sameGroup(shown.request, request));
    const banner = this.banner && sameGroup(this.banner.request, request) ? this.banner : undefined;
    if (card) {
      mergeToast(card.request, request);
      this.redrawCard(card);
    } else if (banner) {
      mergeToast(banner.request, request);
      banner.remove();
      this.showBanner(banner.request, true);
    } else return false;
    this.sfx.play(request.cue ?? TOASTS[request.kind].cue);
    return true;
  }

  /** Keeps notifications in line while something other than a modal covers the page. */
  holdToasts(held: boolean) {
    this.toastsHeld = held;
    if (!held) this.pumpToasts();
  }

  /** Takes the notifications already on screen out of a modal's way. They come back with the time they had left. */
  private hideToasts(hidden: boolean) {
    const { tweens } = this.scene;
    const { box: banner, emoji } = this.banner ?? {};
    for (const part of [...this.toastCards.flatMap((card) => [card.box, card.emoji]), banner, emoji]) {
      if (!part) continue;
      part.setVisible(!hidden);
      tweens.getTweensOf(part).forEach((tween) => (hidden ? tween.pause() : tween.resume()));
    }
  }

  private pumpToasts() {
    if (this.panel || this.toastsHeld) return;
    this.toastQueue = this.toastQueue.filter((request) => {
      if (this.joinShown(request)) return false;
      const big = TOASTS[request.kind].big;
      if (big ? this.banner : this.toastCards.length >= MAX_TOASTS) return true;
      this.sfx.play(request.cue ?? TOASTS[request.kind].cue);
      if (big) this.showBanner(request);
      else this.showCard(request);
      return false;
    });
  }

  /** The shared look: rounded card, colored icon badge, kind title, message. */
  private buildToast({ message, kind, icon, count }: ToastRequest, big: boolean) {
    const style = TOASTS[kind];
    const res = textRes(this.scene);
    const badge = big ? 34 : 24;
    const textX = badge * 2 + 12;
    const title = this.scene.add.text(0, 0, style.title, { fontFamily: FONT, fontSize: big ? '16px' : '12px', color: hex(style.color), fontStyle: BOLD, resolution: res });
    const body = this.scene.add.text(0, 0, count && count > 1 ? `${message} ×${count}` : message, {
      fontFamily: FONT, fontSize: big ? '21px' : '15px', color: '#ffffff', fontStyle: BOLD, resolution: res,
      wordWrap: { width: big ? 400 : 216 },
    });
    const w = Math.max(title.width, body.width) + textX + (big ? 24 : 16);
    const h = Math.max(badge * 2 + 8, title.height + body.height + (big ? 24 : 16));
    title.setPosition(-w / 2 + textX, -(title.height + body.height) / 2);
    body.setPosition(-w / 2 + textX, title.y + title.height);

    const shadow = softShadow(this.scene, 0, 0, w, h, big ? 'modal' : 'card').setAlpha(0.8);
    const card = this.scene.add.rectangle(0, 0, w, h, C.dark).setRounded(16).setStrokeStyle(big ? 2 : 1.5, style.color, 0.85);
    const badgeX = -w / 2 + badge + 6;
    const disc = this.scene.add.circle(badgeX, 0, badge, mix(C.dark, style.color, 0.28));
    const emoji = typeof icon === 'function' ? icon(badgeX, 0, badge * 0.72) : drawIcon(this.scene, badgeX, 0, badge * 0.72, icon ?? style.icon);
    const box = this.scene.add.container(0, 0, [shadow, card, disc, emoji, title, body]).setDepth(11);
    return { box, emoji, w, h, color: style.color };
  }

  private showCard(request: ToastRequest) {
    const { box, emoji, w, h } = this.buildToast(request, false);
    const right = request.right ?? TOAST_RIGHT;
    const top = request.top ?? TOAST_TOP;
    const entry: ToastCard = { request, box, emoji, h, right, top };
    const stack = this.toastCards.filter((item) => item.right === right && item.top === top);
    const y = stack.reduce((sum, item) => sum + item.h + TOAST_GAP, top) + h / 2;
    this.toastCards.push(entry);
    box.setPosition(right - w / 2, y);
    if (!this.reduceMotion) {
      box.setPosition(right + w, y);
      this.scene.tweens.add({ targets: box, x: right - w / 2, duration: 340, ease: 'Back.Out' });
      this.pop(emoji);
    }
    this.fadeCard(entry);
  }

  /** Same card, same place, new text; its time on screen starts over. */
  private redrawCard(entry: ToastCard) {
    // The top edge stays put while the height changes; layoutToasts then settles the whole stack.
    const top = entry.box.y - entry.h / 2;
    this.scene.tweens.killTweensOf([entry.box, entry.emoji]);
    entry.box.destroy();
    const { box, emoji, w, h } = this.buildToast(entry.request, false);
    Object.assign(entry, { box, emoji, h });
    box.setPosition(entry.right - w / 2, top + h / 2);
    this.pop(emoji);
    this.layoutToasts();
    this.fadeCard(entry);
  }

  private fadeCard(entry: ToastCard) {
    const { box } = entry;
    this.scene.tweens.add({
      targets: box, alpha: 0, delay: this.toastQueue.length > 1 ? 2200 : 3400, duration: 260,
      onComplete: () => {
        box.destroy();
        this.toastCards.splice(this.toastCards.indexOf(entry), 1);
        this.layoutToasts();
        this.pumpToasts();
      },
    });
  }

  /** Closes the gap a finished card left, by sliding the rest up. */
  private layoutToasts() {
    const stacks = new Map<string, { top: number; cards: ToastCard[] }>();
    for (const card of this.toastCards) {
      const key = `${card.right}:${card.top}`;
      const stack = stacks.get(key) ?? { top: card.top, cards: [] };
      stack.cards.push(card);
      stacks.set(key, stack);
    }
    for (const stack of stacks.values()) {
      let top = stack.top;
      for (const { box, h } of stack.cards) {
        this.scene.tweens.add({ targets: box, y: top + h / 2, duration: this.reduceMotion ? 0 : 180, ease: 'Quad.Out' });
        top += h + TOAST_GAP;
      }
    }
  }

  /** `update` redraws a banner already up, so it skips the entrance. */
  private showBanner(request: ToastRequest, update = false) {
    const x = CX + 524;
    const y = CY + 40;
    const { box, emoji, w, h, color } = this.buildToast(request, true);
    box.setPosition(x, y);
    if (!this.reduceMotion) {
      box.setScale(update ? 0.94 : 0.4);
      this.scene.tweens.add({ targets: box, scale: 1, duration: update ? 200 : 420, ease: 'Back.Out' });
      this.scene.tweens.add({ targets: emoji, scale: 1.2, angle: { from: -8, to: 8 }, duration: 480, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      if (!update) {
        for (const side of [-1, 1]) this.burst(x + (side * w) / 2, y, color);
        this.burst(x, y - h / 2, C.gold);
      }
    }
    const remove = () => {
      this.scene.tweens.killTweensOf([emoji, box]);
      box.destroy();
      this.banner = undefined;
    };
    this.banner = { request, box, emoji, remove };
    this.scene.tweens.add({
      targets: box, alpha: 0, delay: 4600, duration: 320,
      onComplete: () => {
        remove();
        this.pumpToasts();
      },
    });
  }

  pop(target: Phaser.GameObjects.Container) {
    if (this.reduceMotion) return;
    this.scene.tweens.add({ targets: target, scale: 1.22, duration: 110, yoyo: true, ease: 'Back.Out' });
  }

  /** Small reward burst used for purchases and business milestones. */
  burst(x: number, y: number, color = C.gold) {
    if (this.reduceMotion) return;
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const spark = this.scene.add.circle(x, y, 3, color).setDepth(6);
      this.scene.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * 28,
        y: y + Math.sin(angle) * 28,
        alpha: 0,
        scale: 0.2,
        duration: 360,
        ease: 'Quad.Out',
        onComplete: () => spark.destroy(),
      });
    }
  }

  /**
   * Modal dialog, centered on screen unless `top` says otherwise; `build` adds its content. `behind` adds cats looking
   * over its top edge, and the title moves down to leave room for their paws.
   */
  openPanel(title: string, subtitle: string, h: number, build: () => void, onDismiss?: () => void,
    { w = 760, top = VIEW_H / 2 - h / 2, behind }: { w?: number; top?: number; behind?: () => void } = {}) {
    this.removePanel();
    this.sfx.play('panelOpen');
    this.hideToasts(true);
    const head = top + (behind ? 14 : 0);
    // DOM elements (the cheat code input) draw above the canvas, so they hide behind a modal by hand.
    this.setDomVisible(false);
    this.panel = this.scene.add.container(0, 0).setDepth(10);
    this.within(this.panel, () => {
      this.rect(VIEW_W / 2, VIEW_H / 2, VIEW_W + BLEED * 2, VIEW_H + BLEED * 2, C.scrim, 0, 0.72).setInteractive();
      behind?.();
      this.dialog(VIEW_W / 2, top + h / 2, w, h);
      this.txt(VIEW_W / 2, head + 40, title, 30, '#ffffff', true).setOrigin(0.5);
      this.txt(VIEW_W / 2, behind ? head + 76 : top + 80, subtitle, 16, MUTED).setOrigin(0.5);
      this.button(VIEW_W / 2 + w / 2 - 40, top + 36, 40, 40, '', C.grey, () => onDismiss ? onDismiss() : this.closePanel(), 17, 'close');
      build();
    });
    if (this.reduceMotion) return;
    this.panel.setAlpha(0).setY(14);
    this.scene.tweens.add({ targets: this.panel, alpha: 1, y: 0, duration: 200, ease: 'Quart.Out' });
  }

  /** Raised surface for anything that covers the page: modals and the tour. Centered on (x, y). */
  dialog(x: number, y: number, w: number, h: number) {
    this.own(softShadow(this.scene, x, y, w, h, 'modal'));
    const surface = this.rect(x, y, w, h, C.card, 24).setStrokeStyle(1.5, 0xffffff, 0.16);
    this.own(sheen(this.scene, x, y, w, h, 24, 0.07));
    return surface;
  }

  closePanel() {
    if (this.panel) this.sfx.play('panelClose');
    this.removePanel();
  }

  private removePanel() {
    if (this.panel) this.scene.tweens.killTweensOf([this.panel, ...this.panel.list]);
    this.panel?.destroy();
    this.panel = undefined;
    this.hideToasts(false);
    this.setDomVisible(true);
    // Next frame, so a modal replacing this one holds the queue back.
    this.scene.time.delayedCall(0, () => this.pumpToasts());
  }

  setDomVisible(visible: boolean) {
    const { domContainer } = this.scene.game;
    if (domContainer) domContainer.style.visibility = visible ? '' : 'hidden';
  }
}
