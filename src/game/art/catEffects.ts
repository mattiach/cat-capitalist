import Phaser from 'phaser';
import type { Accessory } from '../../logic/data/accessories.ts';
import { drawIcon } from './icons.ts';
import { pen } from './pen.ts';

const { Between, FloatBetween, DegToRad } = Phaser.Math;

export type CatEffect = NonNullable<Accessory['effect']>;

/** Where an effect plays: two layers centered on the head, one behind the cat and one in front of it. */
type Stage = {
  scene: Phaser.Scene;
  behind: Phaser.GameObjects.Container;
  front: Phaser.GameObjects.Container;
  /** The head's radius. Effects stay within about 1.8 of it, the width of the sidebar card. */
  r: number;
  /** Reduced motion: only the light and a still picture, fading in and out. */
  calm: boolean;
  /** Both stop by themselves when the portrait is destroyed. */
  animate: (config: Phaser.Types.Tweens.TweenBuilderConfig) => Phaser.Tweens.Tween;
  later: (ms: number, fn: () => void) => void;
};

/** Light that swells behind the cat and fades again. */
function aura({ scene, behind, r, animate }: Stage, color: number, alpha: number, hold: number) {
  const light = scene.add.graphics().setAlpha(0);
  pen(light, r).glow(0, -0.1, 3.4, 3.2, color, alpha, 26);
  behind.add(light);
  animate({ targets: light, alpha: 1, duration: 350, hold, yoyo: true, ease: 'Sine.InOut', onComplete: () => light.destroy() });
}

/** Stars popping one after another around the head. */
function sparkles(stage: Stage) {
  const { scene, front, r, animate } = stage;
  aura(stage, 0xffdf7a, 0.5, 1100);
  const count = 9;
  const turn = Math.random() * 360;
  for (let k = 0; k < count; k++) {
    const a = DegToRad(turn + (k * 2 * 360) / count); // every other spot, so neighbors don't light up in a row
    const reach = FloatBetween(1.05, 1.4);
    const star = scene.add.graphics({ x: Math.cos(a) * reach * r, y: (Math.sin(a) * reach * 0.95 - 0.1) * r });
    pen(star, r).star(0, 0, k % 3 ? 0.17 : 0.27, k % 3 ? 0.04 : 0.065, k % 2 ? 0xffffff : 0xffdf7a, undefined, 4);
    star.setScale(0);
    front.add(star);
    animate({ targets: star, scale: 1, duration: 260, delay: k * 110, hold: 220, yoyo: true, ease: 'Back.Out', onComplete: () => star.destroy() });
    animate({ targets: star, angle: 90, duration: 740, delay: k * 110 });
  }
}

/** Flames licking up from behind the head, with embers rising in front. */
function fire(stage: Stage) {
  const { scene, behind, front, r, animate } = stage;
  aura(stage, 0xff7a2f, 0.6, 1500);
  const count = 9;
  for (let k = 0; k < count; k++) {
    const a = DegToRad(-200 + (k * 220) / (count - 1));
    const size = r * (k % 2 ? 0.36 : 0.48);
    // Pivoted on its base, so the flicker stretches it upward.
    const flame = drawIcon(scene, 0, -size * 0.8, size, 'flame');
    const root = scene.add.container(Math.cos(a) * 1.02 * r, (Math.sin(a) * 0.86 + 0.08) * r, [flame]).setScale(0).setAngle(Math.cos(a) * 16);
    behind.add(root);
    animate({ targets: root, scale: 1, duration: 280, delay: k * 45, ease: 'Back.Out' });
    animate({ targets: flame, scaleY: 1.22, scaleX: 0.9, y: -size, duration: Between(130, 200), yoyo: true, repeat: 6, ease: 'Sine.InOut' });
    animate({ targets: root, scale: 0, duration: 320, delay: 1700 + k * 40, ease: 'Sine.In', onComplete: () => root.destroy() });
  }
  for (let k = 0; k < 12; k++) {
    const ember = scene.add.circle(FloatBetween(-1.2, 1.2) * r, FloatBetween(0, 0.8) * r, r * FloatBetween(0.03, 0.06), k % 2 ? 0xffc53d : 0xff8a3c).setAlpha(0);
    front.add(ember);
    const delay = 150 + k * 120;
    animate({ targets: ember, alpha: { from: 1, to: 0 }, y: ember.y - r * FloatBetween(1, 1.5), x: ember.x + r * FloatBetween(-0.2, 0.2), duration: 1000, delay, ease: 'Sine.Out', onComplete: () => ember.destroy() });
  }
}

const BANDS = [0xff5a5f, 0xff9a3c, 0xffd93c, 0x5bd77a, 0x4da3ff, 0xa77bff];

/** A rainbow sweeping over the cat from one side to the other, ending in clouds. */
function rainbow(stage: Stage) {
  const { scene, behind, front, r, calm, animate, later } = stage;
  aura(stage, 0xffffff, 0.28, 1700);
  const y = 0.42 * r;
  const arc = scene.add.graphics({ y });
  behind.add(arc);
  const ends = { from: 180, to: calm ? 360 : 180 };
  const draw = () => {
    arc.clear();
    if (ends.to - ends.from < 1) return;
    BANDS.forEach((color, k) => {
      arc.lineStyle(0.085 * r, color, 0.95).beginPath().arc(0, 0, (1.62 - k * 0.08) * r, DegToRad(ends.from), DegToRad(ends.to)).strokePath();
    });
  };
  draw();
  const clouds = [-1, 1].map((s) => {
    const cloud = scene.add.graphics({ x: s * 1.42 * r, y: y + 0.04 * r }).setScale(0);
    const p = pen(cloud, r);
    for (const [cx, cy, size] of [[-0.18, 0.02, 0.13], [0.18, 0.02, 0.13], [0, -0.05, 0.18]]) p.circle(cx, cy, size, 0xffffff);
    front.add(cloud);
    return cloud;
  });
  const appear = (k: number, delay: number) => animate({ targets: clouds[k], scale: 1, duration: 260, delay, ease: 'Back.Out' });
  const vanish = (k: number, delay: number) => animate({ targets: clouds[k], scale: 0, duration: 220, delay, ease: 'Sine.In', onComplete: () => clouds[k].destroy() });
  appear(0, 0);
  appear(1, calm ? 0 : 520);
  if (calm) {
    later(2200, () => {
      vanish(0, 0);
      vanish(1, 0);
      animate({ targets: arc, alpha: 0, duration: 400, onComplete: () => arc.destroy() });
    });
    return;
  }
  animate({ targets: ends, to: 360, duration: 650, delay: 100, ease: 'Sine.InOut', onUpdate: draw });
  for (let k = 0; k < 7; k++) {
    const a = DegToRad(200 + k * 23);
    const glint = scene.add.graphics({ x: Math.cos(a) * 1.42 * r, y: y + Math.sin(a) * 1.42 * r }).setScale(0);
    pen(glint, r).star(0, 0, 0.15, 0.035, 0xffffff, undefined, 4);
    front.add(glint);
    animate({ targets: glint, scale: 1, angle: 60, duration: 240, delay: 700 + k * 130, yoyo: true, ease: 'Sine.Out', onComplete: () => glint.destroy() });
  }
  vanish(0, 2150);
  vanish(1, 2650);
  animate({ targets: ends, from: 360, duration: 650, delay: 2100, ease: 'Sine.InOut', onUpdate: draw, onComplete: () => arc.destroy() });
}

const EFFECTS: Record<CatEffect, (stage: Stage) => void> = { sparkle: sparkles, fire, rainbow };

/** Plays one of the effects that accessories unlock around the cat, for about two and a half seconds. */
export const playCatEffect = (stage: Stage, effect: CatEffect) => EFFECTS[effect](stage);
