import type Phaser from 'phaser';
import { C, VIEW_H, VIEW_W } from '../constants.ts';

/** Soft shadows by use: `pad` is how far the blur reaches past the shape, `radius` its corners. */
const SHADOWS = {
  card: { radius: 14, blur: 12, pad: 24, drop: 5, alpha: 0.5 },
  button: { radius: 10, blur: 6, pad: 12, drop: 3, alpha: 0.45 },
  modal: { radius: 24, blur: 40, pad: 64, drop: 18, alpha: 0.65 },
} as const;
export type ShadowKind = keyof typeof SHADOWS;

/** The sheen is baked this much larger than shown, so its corners stay clean when the camera zooms in. */
const SHEEN_SCALE = 3;
const SHEEN_MIDDLE = 8;

function bake(scene: Phaser.Scene, key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, w, h)!;
  paint(texture.getContext());
  texture.refresh();
  return key;
}

/** Blurred drop shadow for a w x h shape centered on (x, y). Add it before the shape it belongs to. */
export function softShadow(scene: Phaser.Scene, x: number, y: number, w: number, h: number, kind: ShadowKind) {
  const { radius, blur, pad, drop, alpha } = SHADOWS[kind];
  const slice = pad + radius + 2;
  const size = slice * 2 + 4;
  const key = bake(scene, `shadow-${kind}`, size, size, (ctx) => {
    // The shape itself is painted off canvas: only its shadow lands on the texture.
    ctx.shadowColor = '#08040f';
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = size * 2;
    ctx.beginPath();
    ctx.roundRect(pad - size * 2, pad, size - pad * 2, size - pad * 2, radius);
    ctx.fill();
  });
  return scene.add.nineslice(x, y + drop, key, undefined, w + pad * 2, h + pad * 2, slice, slice, slice, slice).setAlpha(alpha);
}

/** Light falling on a rounded surface from above: strongest at the top edge, gone at the bottom. Goes over the surface. */
export function sheen(scene: Phaser.Scene, x: number, y: number, w: number, h: number, radius: number, alpha: number) {
  const slice = radius * SHEEN_SCALE;
  const size = slice * 2 + SHEEN_MIDDLE;
  const key = bake(scene, `sheen-${radius}`, size, size, (ctx) => {
    const light = ctx.createLinearGradient(0, 0, 0, size);
    light.addColorStop(0, 'rgba(255,255,255,1)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, slice);
    ctx.fill();
  });
  return scene.add.nineslice(x, y, key, undefined, w * SHEEN_SCALE, h * SHEEN_SCALE, slice, slice, slice, slice).setScale(1 / SHEEN_SCALE).setAlpha(alpha);
}

/** A pool of light, w x h around (x, y), fading out smoothly to its edge. Tint it to color the light. */
export function spotlight(scene: Phaser.Scene, x: number, y: number, w: number, h: number) {
  const size = 256;
  const key = bake(scene, 'spotlight', size, size, (ctx) => {
    const light = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    // Eased by hand: a straight fade shows a hard spot in the middle and a visible rim.
    for (let k = 0; k <= 8; k++) light.addColorStop(k / 8, `rgba(255,255,255,${(Math.cos((k / 8) * Math.PI) + 1) / 2})`);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, size, size);
  });
  return scene.add.image(x, y, key).setDisplaySize(w, h);
}

/** The page behind everything: night purple, a little lighter where the content starts, with fine noise against banding. */
export function backdrop(scene: Phaser.Scene) {
  const w = VIEW_W / 2;
  const h = VIEW_H / 2;
  const key = bake(scene, 'backdrop', w, h, (ctx) => {
    const hexOf = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
    ctx.fillStyle = hexOf(C.bg);
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.62, 0, 0, w * 0.62, 0, w * 0.7);
    glow.addColorStop(0, hexOf(C.bgGlow));
    glow.addColorStop(1, `${hexOf(C.bgGlow)}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    const image = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < image.data.length; i += 4) {
      const grain = Math.random() * 3 - 1.5;
      for (let ch = 0; ch < 3; ch++) image.data[i + ch] += grain;
    }
    ctx.putImageData(image, 0, 0);
  });
  return scene.add.image(VIEW_W / 2, VIEW_H / 2, key).setDisplaySize(VIEW_W, VIEW_H);
}
