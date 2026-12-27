import { fmt } from '../../logic/format.ts';
import { buyTrack, changeVolume, currentTrack, MUSIC_TRACKS, ownsTrack, selectTrack, stepTrack, toggleMusic, trackCost, trackPrice, VOLUME_STEP, type Track } from '../../logic/music.ts';
import { C, CX, CY, EDGE, GOLD, MUTED, PAGER_GAP, RED, ROW_W } from '../constants.ts';
import type { IconName } from '../art/icons.ts';
import type { GameScene } from '../GameScene.ts';
import { recolor, type Button } from '../ui/Ui.ts';

/** Two columns of five fill the page; the pager only appears past ten tracks. */
const ROWS_PER_COLUMN = 5;
const PAGE_SIZE = ROWS_PER_COLUMN * 2;
const MUSIC_ROW_GAP = 82;
const PLAYER_H = 96;
/** One list for the whole collection: free tunes first, then by price. */
const ORDERED = [...MUSIC_TRACKS].sort((a, b) => trackPrice(a) - trackPrice(b));

export function musicView(game: GameScene) {
  const { ui, music } = game;
  music.probeTracks();
  const collected = ui.title('Music Store', '');
  const applied = () => {
    game.save();
    music.sync(game.s);
    game.sfx.sync(game.s);
  };

  // now playing
  const top = CY + 50;
  const middle = top + PLAYER_H / 2;
  ui.box(CX, top, 1048, PLAYER_H);
  ui.disc(CX + 48, middle, 32);
  ui.icon(CX + 48, middle, 21, 'headphones');
  const nowPlaying = ui.txt(CX + 94, top + 22, '', 20, '#ffffff', true);
  const status = ui.txt(CX + 94, top + 50, '', 14, MUTED);
  const step = (dir: 1 | -1) => {
    if (!stepTrack(game.s, dir, music.missing)) return;
    applied();
    ui.toast(`Now playing: ${currentTrack(game.s)!.title}`, 'music');
  };
  const shuffle = ui.button(CX + 506, middle, 44, 44, '', C.cardLight, () => {
    game.s.musicShuffle = !game.s.musicShuffle;
    applied();
    game.sfx.play('toggle');
  }, 17, 'shuffle');
  ui.button(CX + 560, middle, 44, 44, '', C.cardLight, () => step(-1), 17, 'previous');
  const toggle = ui.button(CX + 640, middle, 104, 48, '', C.orange, () => {
    toggleMusic(game.s);
    applied();
    game.sfx.play('toggle');
  }, 16);
  ui.button(CX + 720, middle, 44, 44, '', C.cardLight, () => step(1), 17, 'next');

  ui.rect(CX + 768, middle, 1, PLAYER_H - 32, 0xffffff, 0, EDGE);
  // volume levels: the buttons step, a click on the bar jumps there; changing either one plays a tick, so the new level can be heard
  const volumeControl = (y: number, icon: IconName, which: 'musicVolume' | 'sfxVolume') => {
    ui.icon(CX + 798, y, 10, icon);
    const change = (steps: number) => {
      changeVolume(game.s, which, steps);
      applied();
      game.sfx.play('tick');
    };
    ui.button(CX + 830, y, 26, 26, '-', C.cardLight, () => change(-1), 17);
    const barX = CX + 854;
    const barW = 100;
    // Taller than the bar it sits under, so it is easy to hit; all but invisible, since Phaser ignores clicks at zero alpha.
    ui.rect(barX + barW / 2, y, barW, 28, C.card, 0, 0.001).setInteractive({ useHandCursor: true })
      .on('pointerdown', (pointer: Phaser.Input.Pointer) => change(Math.round((pointer.worldX - barX) / barW / VOLUME_STEP) - Math.round(game.s[which] / VOLUME_STEP)));
    const setBar = ui.bar(barX, y - 5, barW, 10, C.orange);
    ui.button(CX + 978, y, 26, 26, '+', C.cardLight, () => change(1), 15);
    const label = ui.txt(CX + 1030, y, '', 13, MUTED, true).setOrigin(1, 0.5);
    return () => {
      setBar(game.s[which]);
      label.setText(`${Math.round(game.s[which] * 100)}%`);
    };
  };
  const volumeLabels = [volumeControl(middle - 19, 'note', 'musicVolume'), volumeControl(middle + 19, 'bell', 'sfxVolume')];

  const pageCount = Math.max(1, Math.ceil(ORDERED.length / PAGE_SIZE));
  let page = 0;
  let rows: { track: Track; button: Button; card: Phaser.GameObjects.Rectangle; heading: Phaser.GameObjects.Text; state: Phaser.GameObjects.Text }[] = [];
  const pageLayer = ui.own(game.add.container(0, 0));
  const rowClick = (track: Track, x: number, y: number) => {
    const s = game.s;
    if (music.missing.has(track.fileName)) return;
    if (!ownsTrack(s, track)) {
      if (!buyTrack(s, track.fileName)) return ui.floatText(x, y, 'Not enough money!', RED);
      selectTrack(s, track.fileName);
      applied();
      drawPage(); // the owned count in the heading
      return ui.toast(`${track.title} is yours!`, 'music', 'note', 'musicBuy');
    }
    if (currentTrack(s) === track) {
      toggleMusic(s);
      game.sfx.play('toggle');
    } else {
      selectTrack(s, track.fileName);
      ui.toast(`Now playing: ${track.title}`, 'music');
    }
    applied();
  };
  const drawPage = () => {
    pageLayer.removeAll(true);
    ui.within(pageLayer, () => {
      const tracks = ORDERED.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
      // ponytail: one heading per column, named after its first track; fine while free tunes fill exactly one column
      [tracks[0], tracks[ROWS_PER_COLUMN]].forEach((first, col) => {
        if (!first) return;
        const heading = trackPrice(first) ? `Store Tunes · ${MUSIC_TRACKS.filter((t) => trackPrice(t) && ownsTrack(game.s, t)).length}/${MUSIC_TRACKS.filter(trackPrice).length} owned` : 'Free Tunes';
        ui.txt(CX + col * (ROW_W + 16) + 4, top + 120, heading, 16, '#ffffff', true).setOrigin(0, 0.5);
      });
      rows = tracks.map((track, n) => {
        const x = CX + (n < ROWS_PER_COLUMN ? 0 : ROW_W + 16);
        const y = top + 138 + (n % ROWS_PER_COLUMN) * MUSIC_ROW_GAP;
        const { card, heading, sub, buttonX, buttonY } = ui.itemRow(x, y, 'note', track.title, '');
        const button = ui.button(buttonX, buttonY, 140, 36, '', C.green, () => rowClick(track, buttonX, y), 15);
        return { track, button, card, heading, state: sub };
      });
    });
  };
  const showPager = pageCount > 1
    ? ui.pager(CX + 1048 - PAGER_GAP - 45, top + 118, PAGER_GAP, (dir) => { page = Math.min(pageCount - 1, Math.max(0, page + dir)); ui.turnPage(pageLayer, dir, 532, drawPage); })
    : undefined;

  drawPage();
  if (!MUSIC_TRACKS.length) ui.txt(CX + 524, CY + 320, 'No tracks listed yet. Add some to src/logic/data/music.json.', 18, MUTED).setOrigin(0.5);

  return () => {
    const s = game.s;
    const current = currentTrack(s);
    const missing = current !== undefined && music.missing.has(current.fileName);
    volumeLabels.forEach((refresh) => refresh());
    collected.setText(`${MUSIC_TRACKS.filter((item) => ownsTrack(s, item)).length}/${MUSIC_TRACKS.length} tunes collected · yours forever, even after ascending`);
    nowPlaying.setText(current?.title ?? 'No music available');
    nowPlaying.setScale(Math.min(1, 370 / nowPlaying.width));
    status.setText(missing ? `File missing: music/${current.fileName}` : !current ? '' : !s.musicOn ? 'Paused' : !music.playing ? 'Starts on your next click' : s.musicShuffle ? 'Playing · shuffle on' : 'Playing');
    recolor(status, missing ? RED : MUTED);
    shuffle.setColor(s.musicShuffle ? C.orange : C.cardLight);
    toggle.setLabel(s.musicOn ? 'Pause' : 'Play', s.musicOn ? 'pause' : 'play');
    toggle.setDisabled(!current || missing);
    toggle.setColor(!current || missing ? C.unavailable : C.orange);
    showPager?.(page, pageCount);
    rows.forEach(({ track, button, card, heading, state }) => {
      const owned = ownsTrack(s, track);
      const unavailable = music.missing.has(track.fileName);
      const active = track === current;
      const price = trackCost(s, track);
      const playing = active && s.musicOn;
      state.setText(unavailable ? `File missing: music/${track.fileName}` : playing ? 'Now playing' : active ? 'Selected · paused' : owned ? '' : 'Not owned yet');
      // Nothing to say about a tune that is simply there: its title takes the middle of the row.
      heading.setY(state.text ? state.y - 24 : state.y - 11);
      card.setStrokeStyle(active ? 2 : 1, active ? C.orange : 0xffffff, active ? 1 : EDGE);
      recolor(state, unavailable ? RED : active ? GOLD : MUTED);
      if (unavailable) button.setLabel('Unavailable');
      else if (!owned) button.setLabel(`Buy ${fmt(price)}`, 'coin');
      else button.setLabel(playing ? 'Pause' : 'Play', playing ? 'pause' : 'play');
      button.setDisabled(unavailable);
      // Gold sells what you don't own; the tune in the player stands out, the rest stay quiet.
      button.setColor(unavailable ? C.unavailable : !owned ? (s.money >= price ? C.gold : C.unavailable) : active ? C.orange : C.cardLight);
    });
  };
}
