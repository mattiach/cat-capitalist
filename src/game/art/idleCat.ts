import Phaser from 'phaser';
import { ACCESSORIES } from '../../logic/data/accessories.ts';
import type { Cat } from '../../logic/state.ts';
import { BOLD, FONT, textRes } from '../constants.ts';
import { playCatEffect, type CatEffect } from './catEffects.ts';
import { buildCat, drawPaw, RESTING_FACE, type Eyes, type FaceState } from './drawCat.ts';
import { drawIcon, type IconName } from './icons.ts';
import { pen } from './pen.ts';

const { Between, FloatBetween } = Phaser.Math;
const side = () => (Math.random() < 0.5 ? -1 : 1);
const CENTER = { x: 0, y: 0 };
const { eyes, mouth, blush, pupil: REST_PUPIL, jaw } = RESTING_FACE;
const RESET: Partial<FaceState> = { eyes, mouth, blush, pupil: REST_PUPIL, jaw };
/** How long a smile outlasts the gesture that caused it, in ms. Shorter than the pause before the next one. */
const AFTERGLOW = 1200;
const isShut = (eyes: Eyes) => eyes === 'closed' || eyes === 'happy';

type Gesture = (done: () => void) => void;

/**
 * A cat portrait that feels alive. Always: breathing, a slow sway, blinks, ear flicks, and a face that turns toward
 * whatever the cat looks at. After random pauses it does one random gesture, and hovering its head pets it.
 * `effects` are the ones its owner's accessories unlocked; one of them plays every now and then.
 * Everything stops when the returned container is destroyed.
 */
export function idleCat(scene: Phaser.Scene, x: number, y: number, r: number, cat: Cat, effects: CatEffect[] = []) {
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  // rotate around the neck, not the middle of the face
  const neck = r * 0.9;
  const { container: body, face, ears, base, turn } = buildCat(scene, 0, -neck, r, cat);
  const rig = scene.add.container(0, 0, [body]); // gestures move this one
  const idle = scene.add.container(0, neck, [rig]); // breathing and swaying move this one
  const shadow = scene.add.graphics({ y: 1.08 * r });
  pen(shadow, r).glow(0, 0, 1.5, 0.2, 0x000000, 0.3);
  const behind = scene.add.container(0, 0);
  const front = scene.add.container(0, 0);
  const root = scene.add.container(x, y, [behind, shadow, idle, front]);

  const alive = () => root.scene !== undefined;
  const later = (ms: number, fn: () => void) => scene.time.delayedCall(ms, () => alive() && fn());
  const tweens = new Set<Phaser.Tweens.Tween>();
  const animate = (config: Phaser.Types.Tweens.TweenBuilderConfig) => {
    const tween = scene.tweens.add(config);
    tweens.add(tween);
    const forget = () => tweens.delete(tween);
    tween.once(Phaser.Tweens.Events.TWEEN_COMPLETE, forget).once(Phaser.Tweens.Events.TWEEN_STOP, forget);
    return tween;
  };

  // ---- expressions ----
  let mood: Eyes = 'open'; // what the eyes are, or are about to be
  let pupil = REST_PUPIL;
  let lidTween: Phaser.Tweens.Tween | undefined;
  const moveLid = (from: number, to: number, duration: number, then?: () => void) => {
    lidTween?.stop();
    const lid = { value: from };
    lidTween = animate({ targets: lid, value: to, duration, ease: 'Sine.InOut', onUpdate: () => face.set({ lid: lid.value }), onComplete: () => { face.set({ lid: to }); then?.(); } });
  };
  /** Changes the face. The eyelids travel between two looks instead of jumping; surprise and winks are instant. */
  const express = ({ eyes, pupil: wanted, ...rest }: Partial<FaceState>) => {
    if (wanted !== undefined) pupil = wanted;
    if (Object.keys(rest).length) face.set(rest);
    if (eyes === undefined || eyes === mood) return;
    const from = mood;
    mood = eyes;
    if (isShut(from) && !isShut(eyes)) {
      face.set({ eyes, lid: 0 });
      moveLid(0, 1, eyes === 'wide' ? 70 : 150);
    } else if (eyes === 'wide' || eyes === 'wink' || isShut(from) || from === 'wink') {
      lidTween?.stop();
      face.set({ eyes, lid: 1 });
    } else {
      moveLid(face.state.lid, eyes === 'half' ? 0.5 : 0, eyes === 'half' ? 260 : 80, () => {
        face.set({ eyes, lid: eyes === 'open' ? 0 : 1 });
        if (eyes === 'open') moveLid(0, 1, 120);
      });
    }
  };
  const blink = (shutMs = 40, speed = 1) => {
    if (mood !== 'open') return;
    moveLid(face.state.lid, 0, 70 * speed, () => later(shutMs, () => mood === 'open' && moveLid(0, 1, 120 * speed)));
  };

  // ---- ears ----
  const flick = (k: number) => {
    if (!calm) animate({ targets: ears[k], angle: (k ? 1 : -1) * FloatBetween(9, 15), duration: 70, yoyo: true, repeat: Between(0, 1), ease: 'Sine.Out' });
  };
  /** `droop` in degrees outward; `height` 1 = as drawn. */
  const poseEars = (droop: number, height: number, duration = 180) =>
    ears.forEach((ear, k) => animate({ targets: ear, angle: (k ? 1 : -1) * droop, scaleY: height, duration, ease: 'Sine.Out' }));

  // ---- things that float off the cat ----
  const rise = (thing: Phaser.GameObjects.Container, hold: number) => {
    front.add(thing);
    if (calm) {
      animate({ targets: thing, alpha: 0, delay: hold + 600, duration: 500, onComplete: () => thing.destroy() });
      return;
    }
    thing.setScale(0);
    animate({ targets: thing, scale: 1, duration: 260, ease: 'Back.Out' });
    animate({ targets: thing, x: thing.x + FloatBetween(-8, 8), y: thing.y - r * 0.6, delay: hold, duration: 1300, ease: 'Sine.Out' });
    animate({ targets: thing, alpha: 0, delay: hold + 700, duration: 600, onComplete: () => thing.destroy() });
  };
  const float = (name: IconName, s = 1) => rise(drawIcon(scene, s * r * FloatBetween(0.7, 0.95), -r * 0.85, r * 0.26, name).setAngle(FloatBetween(-12, 12)), 0);
  /** A small speech bubble next to the head. */
  const say = (text: string) => {
    const label = scene.add.text(0, 0, text, { fontFamily: FONT, fontSize: `${Math.round(r * 0.32)}px`, color: '#2b1e2f', fontStyle: BOLD, resolution: textRes(scene) }).setOrigin(0.5);
    const w = label.width + r * 0.32;
    const h = r * 0.5;
    const bubble = scene.add.graphics();
    bubble.fillStyle(0xffffff).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bubble.fillTriangle(-w * 0.28, h * 0.36, -w * 0.02, h * 0.4, -w * 0.32, h * 0.85);
    rise(scene.add.container(r * 0.95, -r * 1.1, [bubble, label]), 450);
  };

  // ---- gaze: pupils and face ease toward whatever the cat is looking at ----
  let lookAt = () => CENTER;
  /** Direction from the eyes to a point given in head radii. */
  const toward = (px: number, py: number) => {
    const dy = py + 0.08;
    const d = Math.hypot(px, dy) || 1;
    const k = Math.min(1, d / 1.5); // right on the face = look almost straight
    return { x: (px / d) * k, y: (dy / d) * k };
  };
  const pointer = () => {
    // In world coordinates: the pointer's own x/y are canvas pixels, which differ under camera zoom.
    const p = scene.input.activePointer.positionToCamera(scene.cameras.main) as Phaser.Math.Vector2;
    return { x: (p.x - x) / r, y: (p.y - y) / r };
  };
  const cursor = () => {
    const p = pointer();
    return toward(p.x, p.y);
  };

  let busy = false; // a gesture is playing
  let next: Phaser.Time.TimerEvent | undefined;
  let wasHovered = false;
  let clock = Math.random() * 10;
  let breath = 0;
  let sleepy = 0; // eases toward 1 while asleep: slower, deeper breaths
  let asleep = false;
  const onUpdate = (_: number, delta: number) => {
    const { state } = face;
    const ease = 1 - Math.exp(-delta / 75);
    const t = lookAt();
    const dx = (t.x - state.gazeX) * ease;
    const dy = (t.y - state.gazeY) * ease;
    const dp = (pupil - state.pupil) * ease;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dp) > 0.002) {
      face.set({ gazeX: state.gazeX + dx, gazeY: state.gazeY + dy, pupil: state.pupil + dp });
      if (!calm) turn(state.gazeX, state.gazeY);
    }

    const p = pointer();
    const hovered = Math.hypot(p.x, p.y) < 0.95;
    if (hovered && !wasHovered && !busy) {
      wasHovered = true;
      perform(petted);
    } else if (!hovered) wasHovered = false;

    if (calm) return;
    clock += delta / 1000;
    sleepy += ((asleep ? 1 : 0) - sleepy) * (1 - Math.exp(-delta / 600));
    breath += (delta / 1000) * (1.85 - 0.75 * sleepy);
    const air = Math.sin(breath);
    idle.setScale(1 - 0.005 * air, 1 + (0.013 + 0.012 * sleepy) * air).setAngle((Math.sin(clock * 0.7) + Math.sin(clock * 0.43 + 1) * 0.7) * (1 - 0.7 * sleepy));
    // The shadow follows the head: narrower as it hops, aside as it leans.
    const lift = -(body.y + neck) / r;
    shadow.setScale(1 - lift * 0.9, 1).setX(rig.x + rig.angle * r * 0.008).setAlpha(1 - lift);
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  root.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
    [...tweens].forEach((tween) => tween.remove());
    tweens.clear();
  });

  // ---- movement ----
  // Head moves toward `to`, pauses, and eases back. A slight overshoot on the way out gives it weight.
  const move = (to: { angle?: number; x?: number }, hold: number, done: () => void) => {
    if (calm) later(hold + 600, done);
    else animate({ targets: rig, ...to, duration: Between(380, 600), hold, yoyo: true, ease: Phaser.Math.Easing.Back.Out, easeParams: [1.2], onComplete: done });
  };
  /** Crouches, springs up `height` radii, and squashes on landing. */
  const hop = (height: number, done?: () => void) => {
    if (calm) {
      if (done) later(300, done);
      return;
    }
    animate({ targets: rig, scaleX: 1.05, scaleY: 0.94, duration: 80, yoyo: true, ease: 'Sine.Out' });
    animate({
      targets: body, y: -neck - r * height, delay: 80, duration: 150, yoyo: true, ease: 'Quad.Out',
      onComplete: () => animate({ targets: rig, scaleX: 1.04, scaleY: 0.96, duration: 80, yoyo: true, ease: 'Sine.Out', onComplete: done }),
    });
  };
  const shake = (angle: number, times: number, done?: () => void) => {
    if (calm) {
      if (done) later(300, done);
      return;
    }
    animate({ targets: rig, angle: { from: -angle, to: angle }, duration: 80, yoyo: true, repeat: times, ease: 'Sine.InOut', onComplete: () => { rig.angle = 0; done?.(); } });
  };
  const openJaw = (to: number, duration: number, then?: () => void) => {
    const jaw = { value: face.state.jaw };
    animate({ targets: jaw, value: to, duration, ease: 'Sine.InOut', onUpdate: () => face.set({ jaw: jaw.value }), onComplete: then });
  };

  // The paw comes out on the side where nothing is held.
  const placement = cat.neck >= 0 ? ACCESSORIES[cat.neck].placement : undefined;
  const pawSide = () => (placement?.startsWith('right') ? -1 : placement?.startsWith('left') ? 1 : side());

  // ---- gestures ----
  const petted: Gesture = (done) => { // happy for as long as the pointer stays, up to a few seconds
    express({ eyes: 'happy', mouth: 'smile', blush: true });
    poseEars(12, 0.94);
    lookAt = cursor;
    let rounds = 0;
    const purr = () => {
      float('heart', rounds % 2 ? -1 : 1);
      if (!calm) animate({ targets: rig, angle: (rounds % 2 ? -1 : 1) * 5, x: { from: rig.x, to: (rounds % 2 ? -1 : 1) * r * 0.03 }, duration: 620, ease: 'Sine.InOut' });
      later(700, () => {
        if (++rounds < 6 && (wasHovered || rounds < 2)) purr();
        else if (calm) done();
        else animate({ targets: rig, angle: 0, x: 0, duration: 300, ease: 'Sine.InOut', onComplete: done });
      });
    };
    purr();
  };

  const watchCursor: Gesture = (done) => {
    express({ pupil: 1.7 });
    lookAt = cursor;
    if (Math.random() < 0.5) later(Between(600, 1200), () => move({ angle: FloatBetween(4, 8) * side() }, Between(600, 1400), () => later(Between(400, 1200), done)));
    else later(Between(2500, 5000), done);
  };

  const wave: Gesture = (done) => {
    const s = pawSide();
    const paw = drawPaw(scene, r, cat, true).setPosition(s * 0.5 * r, 0.55 * r).setAngle(s * 12).setScale(0.8);
    body.addAt(paw, body.getIndex(base)); // behind the head, in front of any wings
    express({ eyes: 'happy', mouth: 'smile', blush: true });
    say(['hi!', 'hello!', 'hey!'][Between(0, 2)]);
    move({ angle: -s * 5 }, 1300, () => undefined);
    animate({
      targets: paw, angle: s * 62, scale: 1, duration: 320, ease: 'Back.Out',
      onComplete: () => animate({
        targets: paw, angle: s * 40, duration: 170, yoyo: true, repeat: 3, ease: 'Sine.InOut',
        onComplete: () => animate({ targets: paw, angle: s * 12, scale: 0.8, duration: 260, ease: 'Sine.In', onComplete: () => { paw.destroy(); done(); } }),
      }),
    });
  };

  const wash: Gesture = (done) => { // licks a paw, then rubs its cheek with it
    const s = pawSide();
    const paw = drawPaw(scene, r, cat, false).setPosition(s * 0.42 * r, 1.45 * r).setAngle(-s * 14).setAlpha(0).setScale(0.9);
    body.add(paw);
    express({ eyes: 'half', mouth: 'blep' });
    lookAt = () => ({ x: s * 0.3, y: 0.8 });
    animate({ targets: paw, alpha: 1, duration: 120 });
    animate({
      targets: paw, y: 1.2 * r, duration: 300, ease: 'Sine.Out',
      onComplete: () => {
        animate({ targets: rig, angle: s * 3, duration: 170, yoyo: true, repeat: 2, ease: 'Sine.InOut' });
        animate({
          targets: paw, y: 1.13 * r, duration: 170, yoyo: true, repeat: 2, ease: 'Sine.InOut',
          onComplete: () => {
            express({ eyes: 'closed', mouth: 'smile' });
            animate({ targets: rig, angle: s * 7, duration: 280, yoyo: true, repeat: 2, ease: 'Sine.InOut' });
            animate({
              targets: paw, x: s * 0.66 * r, y: 0.92 * r, angle: s * 6, duration: 280, yoyo: true, repeat: 2, ease: 'Sine.InOut',
              onComplete: () => {
                animate({ targets: paw, y: 1.45 * r, duration: 240, ease: 'Sine.In' });
                animate({ targets: paw, alpha: 0, delay: 120, duration: 120, onComplete: () => { paw.destroy(); done(); } });
              },
            });
          },
        });
      },
    });
  };

  const butterfly: Gesture = (done) => { // one lands on the nose, and flies off again
    const wings = [-1, 1].map((s) => {
      const wing = scene.add.graphics();
      const p = pen(wing, r);
      p.ellipse(s * 0.12, -0.07, 0.22, 0.2, 0x7cc8ff, 0x2f6fb0);
      p.ellipse(s * 0.1, 0.08, 0.16, 0.14, 0xb79bff, 0x6a4bb8);
      return wing;
    });
    const trunk = scene.add.graphics();
    pen(trunk, r).ellipse(0, 0, 0.05, 0.26, 0x2b1e2f);
    const s = side();
    const nose = { x: 0, y: 0.12 };
    const fly = scene.add.container(s * 1.7 * r, -1.1 * r, [...wings, trunk]).setAlpha(0).setScale(1.6);
    front.add(fly);
    const flap = animate({ targets: wings, scaleX: 0.25, duration: 90, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    const path = (points: [number, number][], duration: number, ease: string, then: () => void) => {
      const at = { t: 0 };
      const xs = points.map(([px]) => px);
      const ys = points.map(([, py]) => py);
      animate({
        targets: at, t: 1, duration, ease, onComplete: then,
        onUpdate: () => fly.setPosition(Phaser.Math.Interpolation.CatmullRom(xs, at.t) * r, (Phaser.Math.Interpolation.CatmullRom(ys, at.t) + Math.sin(at.t * 22) * 0.04) * r),
      });
    };
    animate({ targets: fly, alpha: 1, duration: 250 });
    express({ pupil: 2 });
    poseEars(-4, 1.06);
    lookAt = () => toward(fly.x / r, fly.y / r);
    path([[s * 1.7, -1.1], [s * 0.9, -0.5], [-s * 1.1, -0.9], [-s * 1.2, 0.1], [nose.x, nose.y]], 2800, 'Sine.InOut', () => {
      flap.timeScale = 0.3;
      express({ eyes: 'wide', pupil: 1.8 });
      lookAt = () => ({ x: 0, y: 0.9 });
      later(1300, () => {
        flap.timeScale = 1;
        lookAt = () => toward(fly.x / r, fly.y / r);
        express({ eyes: 'open', mouth: 'smile', pupil: 1.6 });
        animate({ targets: fly, alpha: 0, delay: 850, duration: 350 });
        path([[nose.x, nose.y], [-s * 0.5, -0.7], [-s * 1, -1], [-s * 1.7, -1.5]], 1200, 'Sine.In', () => {
          flap.remove();
          fly.destroy();
          later(300, done);
        });
      });
    });
  };

  const groove: Gesture = (done) => { // bobs along to a tune only it can hear
    express({ eyes: 'happy', mouth: 'smile' });
    let beat = 0;
    const step = () => {
      const s = beat % 2 ? -1 : 1;
      if (beat % 2 === 0) float('note', beat % 4 ? -1 : 1);
      flick(beat % 2);
      animate({ targets: rig, angle: s * 7, x: s * r * 0.05, duration: 300, ease: 'Sine.InOut' });
      animate({
        targets: body, y: -neck + r * 0.05, duration: 150, yoyo: true, ease: 'Sine.InOut',
        onComplete: () => (++beat < 8 ? step() : animate({ targets: rig, angle: 0, x: 0, duration: 300, ease: 'Sine.InOut', onComplete: done })),
      });
    };
    step();
  };

  const sneeze: Gesture = (done) => {
    express({ eyes: 'half', mouth: 'open', jaw: 0.3 });
    openJaw(1, 600);
    animate({
      targets: rig, scaleY: 1.05, angle: FloatBetween(-3, 3), duration: 650, ease: 'Sine.InOut',
      onComplete: () => {
        express({ eyes: 'closed' });
        poseEars(16, 0.9, 80);
        say('achoo!');
        animate({ targets: rig, scaleY: 0.9, scaleX: 1.06, duration: 80, ease: 'Quad.Out' });
        animate({ targets: rig, scaleY: 1, scaleX: 1, angle: 0, delay: 90, duration: 420, ease: 'Back.Out' });
        later(600, () => {
          express({ eyes: 'open', mouth: 'neutral' });
          shake(3, 1, () => later(300, done));
        });
      },
    });
  };

  /** Likelihood, gesture, and whether it still makes sense when the player asked for reduced motion. */
  const gestures: [weight: number, gesture: Gesture, calm: boolean][] = [
    [1, (done) => move({ angle: FloatBetween(6, 12) * side() }, Between(700, 2200), done), false], // head tilt
    [1, (done) => { // glance aside: eyes lead, head follows a little
      const s = side();
      const where = { x: s, y: FloatBetween(-0.4, 0.4) };
      lookAt = () => where;
      flick(s > 0 ? 1 : 0);
      move({ angle: FloatBetween(1, 3) * s, x: r * FloatBetween(0.04, 0.08) * s }, Between(600, 1500), done);
    }, true],
    [1, (done) => { // curious: round pupils, one side then the other
      const s = side();
      express({ pupil: 1.8 });
      poseEars(-4, 1.06);
      move({ angle: FloatBetween(6, 10) * s }, Between(400, 900), () => move({ angle: -FloatBetween(5, 9) * s }, Between(400, 900), done));
    }, true],
    [1, (done) => { // slow "I trust you" blink
      blink(Between(350, 600), 3);
      later(1500, done);
    }, true],
    [0.5, (done) => later(Between(1500, 3000), done), true], // just sit
    [2, watchCursor, true],
    [0.7, (done) => { // a quick curious look, then back to center
      const where = { x: side(), y: FloatBetween(-0.25, 0.25) };
      lookAt = () => where;
      later(Between(500, 1000), () => {
        lookAt = () => CENTER;
        later(250, done);
      });
    }, true],
    [0.7, (done) => { // a quick head shake, ears and all
      flick(0);
      flick(1);
      shake(4, 2, done);
    }, false],
    [0.7, (done) => { // long stretch and release
      express({ eyes: 'closed' });
      poseEars(10, 0.95, 400);
      animate({
        targets: rig, scaleX: 1.07, scaleY: 0.93, duration: 450, hold: 250, ease: 'Sine.InOut', yoyo: true,
        onComplete: () => hop(0.05, done),
      });
    }, false],
    [1, (done) => { // happy purr
      express({ eyes: 'happy', mouth: 'smile', blush: true });
      float('heart');
      later(500, () => float('heart', -1));
      later(1000, () => float('heart'));
      move({ angle: FloatBetween(4, 7) * side() }, Between(1200, 2000), done);
    }, true],
    [1, (done) => { // yawn
      express({ eyes: 'closed', mouth: 'yawn', jaw: 0.15 });
      poseEars(14, 0.92, 500);
      openJaw(1, 500, () => later(700, () => openJaw(0.15, 400)));
      const finish = () => {
        express(RESET);
        later(700, done);
      };
      if (calm) later(1700, finish);
      else animate({ targets: rig, scaleX: 1.04, scaleY: 1.04, angle: FloatBetween(-4, 4), duration: 500, hold: 700, yoyo: true, ease: 'Sine.InOut', onComplete: finish });
    }, true],
    [1, (done) => { // meow
      express({ mouth: 'open', jaw: 0.3, eyes: Math.random() < 0.5 ? 'happy' : 'open' });
      say(['mew!', 'meow!', 'mrrp?'][Between(0, 2)]);
      openJaw(1, 140, () => later(260, () => openJaw(0.3, 160)));
      hop(0.05);
      later(Between(750, 950), done);
    }, true],
    [1, (done) => { // doze off, head sinking, then wake up with a start
      express({ eyes: 'half' });
      poseEars(9, 0.95, 900);
      const lean = FloatBetween(5, 8) * side();
      if (!calm) animate({ targets: rig, angle: lean, duration: 1600, delay: 500, ease: 'Sine.InOut' });
      later(900, () => {
        express({ eyes: 'closed' });
        asleep = true;
        const naps = Between(2, 4);
        for (let k = 0; k < naps; k++) later(k * 1200, () => float('sleep'));
        later(naps * 1200 + 300, () => {
          asleep = false;
          express({ eyes: 'wide' });
          poseEars(-4, 1.08, 90);
          if (!calm) animate({ targets: rig, angle: 0, duration: 220, ease: 'Back.Out' });
          hop(0.08);
          later(650, done);
        });
      });
    }, true],
    [1, (done) => { // blep: forgot the tongue out
      express({ mouth: 'blep' });
      later(Between(2000, 4000), done);
    }, true],
    [1, (done) => { // surprise
      express({ eyes: 'wide', pupil: 2.2 });
      poseEars(-5, 1.1, 90);
      float('exclaim');
      hop(0.16);
      later(Between(900, 1300), done);
    }, true],
    [0.8, (done) => { // wink
      express({ eyes: 'wink', mouth: 'smile' });
      float('sparkle');
      move({ angle: FloatBetween(5, 8) }, 500, done);
    }, true],
    [0.8, (done) => { // sniffs around: the whole face twitches
      const where = { x: FloatBetween(-0.6, 0.6), y: -0.5 };
      express({ pupil: 1.6 });
      lookAt = () => where;
      const nose = { value: 0 };
      later(350, () => animate({
        targets: nose, value: 1, duration: 90, yoyo: true, repeat: 6, repeatDelay: 40, ease: 'Sine.InOut',
        onUpdate: () => turn(face.state.gazeX, face.state.gazeY - nose.value * 0.6), onComplete: () => later(300, done),
      }));
    }, false],
    [0.8, (done) => { // giggle
      express({ eyes: 'happy', mouth: 'smile', blush: true });
      say('hehe');
      hop(0.06, () => hop(0.06, () => hop(0.06, () => later(300, done))));
    }, false],
    [1, wave, false],
    [1, wash, false],
    [1, butterfly, false],
    [0.8, groove, false],
    [0.6, sneeze, false],
  ];

  const relax = () => {
    const { mouth, blush } = face.state;
    if (mouth === 'smile') { // the eyes open first, and the smile fades after them
      express({ ...RESET, mouth, blush });
      later(AFTERGLOW, () => !busy && express({ mouth: RESET.mouth, blush: false }));
    } else express(RESET);
    poseEars(0, 1);
    lookAt = () => CENTER;
  };
  const perform = (gesture: Gesture) => {
    next?.remove();
    busy = true;
    gesture(() => {
      relax();
      busy = false;
      scheduleGesture();
    });
  };
  const choices = gestures.filter(([, , quiet]) => quiet || !calm);
  const total = choices.reduce((sum, [weight]) => sum + weight, 0);
  let last: Gesture | undefined;
  const pick = (): Gesture => {
    let roll = Math.random() * total;
    const [, gesture] = choices.find(([weight]) => (roll -= weight) < 0) ?? choices[0];
    return gesture === last && gesture !== watchCursor ? pick() : (last = gesture); // never the same trick twice in a row
  };
  const scheduleGesture = () => {
    next = later(Between(1400, 3800), () => perform(pick()));
  };

  const scheduleBlink = () =>
    later(Between(1800, 5500), () => {
      blink();
      if (Math.random() < 0.25) later(320, () => blink()); // double blink
      scheduleBlink();
    });
  const scheduleFlick = () =>
    later(Between(3000, 8000), () => {
      if (!busy) flick(Between(0, 1));
      scheduleFlick();
    });
  const scheduleEffect = (from: number, to: number) => later(Between(from, to), () => {
    playCatEffect({ scene, behind, front, r, calm, animate, later }, effects[Between(0, effects.length - 1)]);
    if (!busy) { // between gestures, the cat notices
      express({ pupil: 2 });
      lookAt = () => ({ x: 0, y: -0.7 });
      poseEars(-4, 1.06);
      later(1200, () => !busy && relax());
    }
    scheduleEffect(9000, 16000);
  });

  scheduleBlink();
  scheduleFlick();
  scheduleGesture();
  if (effects.length) scheduleEffect(3000, 6000);
  return root;
}
