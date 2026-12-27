/**
 * Takes the screenshots in `preview/screenshots/` from the real game, each one with its own made-up save.
 *
 * Run from the Cat Capitalist project root:
 *   node preview/scripts/generate-screenshots.js            every screenshot
 *   node preview/scripts/generate-screenshots.js game       only the ones named
 *
 * The game runs on a temporary Vite server in a headless Edge with a throwaway profile, so real saves are never touched.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { createServer } from "vite";
import { checkAwards } from "../../src/logic/awards.ts";
import { ACCESSORIES } from "../../src/logic/data/accessories.ts";
import { BREEDS, COATS } from "../../src/logic/data/cats.ts";
import { PERMANENT_UPGRADES } from "../../src/logic/data/permanentUpgrades.ts";
import { UPGRADES } from "../../src/logic/data/upgrades.ts";
import { cycleTime } from "../../src/logic/economy.ts";
import { MUSIC_TRACKS } from "../../src/logic/music.ts";
import { newState } from "../../src/logic/state.ts";

const edge = process.env.EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const output = resolve("preview", "screenshots");
/** The game's own 16:9 layout, captured at 1920x1080. */
const VIEW = { width: 1280, height: 720, deviceScaleFactor: 1.5, mobile: false };
const HOUR = 3600;

const index = (list, name) => {
  const k = list.findIndex((item) => item.name === name);
  if (k < 0) throw new Error(`Nothing is called "${name}"`);
  return k;
};
const flags = (list, owned) => list.map((_, k) => owned(k));

/** A cat by name, such as `cat("Snow", "Siamese", { head: "Top Hat" })`. */
const cat = (coat, breed, outfit = {}) => ({
  breed: index(BREEDS, breed),
  coat: index(COATS, coat),
  ...Object.fromEntries(["head", "face", "neck"].map((slot) => [slot, outfit[slot] ? index(ACCESSORIES, outfit[slot]) : -1])),
});

/**
 * A believable save. `cats[0]` is the starter and `favorite` the one in the sidebar; whatever the cats wear is owned.
 * Regular accessories up to `shoppedUpTo` dollars are owned too, and `upgrades` counts the cheapest ones.
 */
function save({ levels, managers, upgrades = 0, shoppedUpTo = 0, accessories = [], cats, hours, ...rest }) {
  const now = Date.now();
  const worn = cats.flatMap((c) => [c.head, c.face, c.neck]);
  const named = accessories.map((name) => index(ACCESSORIES, name));
  const cheapest = UPGRADES.map((_, k) => k).sort((a, b) => UPGRADES[a].cost - UPGRADES[b].cost).slice(0, upgrades);
  const s = {
    ...newState(),
    biz: levels.map((owned, i) => ({ owned, progress: 0, running: owned > 0, manager: i < managers })),
    best: levels,
    upgrades: flags(UPGRADES, (k) => cheapest.includes(k)),
    accessories: flags(ACCESSORIES, (k) => worn.includes(k) || named.includes(k) || (!ACCESSORIES[k].special && !ACCESSORIES[k].retired && !ACCESSORIES[k].diamondCost && ACCESSORIES[k].cost <= shoppedUpTo)),
    cats: cats.map((c, k) => (k ? c : { ...c, starter: true })),
    playSeconds: hours * HOUR,
    startedAt: now - hours * 3.2 * HOUR * 1000,
    savedAt: now + HOUR * 1000, // in the future, so the game sees no time away and skips the welcome back panel
    homeTourComplete: true,
    heavenTourComplete: true,
    accessoryTipShown: true,
    cheatsUnlocked: managers > 0,
    ...rest,
  };
  // Somewhere inside each cycle: a finished one would pay out on load and bring the welcome back panel up.
  s.biz.forEach((b, i) => { b.progress = b.owned ? ((i * 0.37 + 0.3) % 1) * 0.9 * cycleTime(i, b.owned, s) : 0; });
  s.diamondsFound = Math.max(s.diamondsFound, s.diamonds);
  // Awards already earned, so no pile of notifications covers the page. Their fish are part of the save's own count.
  const { fish } = s;
  checkAwards(s);
  s.fish = fish;
  return s;
}

const everyCat = BREEDS.flatMap((_, breed) => COATS.map((_, coat) => ({ breed, coat, head: -1, face: -1, neck: -1 })));

/**
 * One entry per screenshot. `clicks` are points of the 1280x720 layout, `wait` is how long the game then runs, and
 * `seed` feeds its random choices: together they decide what the cat is up to in the picture.
 */
const SHOTS = {
  game: {
    save: () => save({
      money: 48.2e9, lifetime: 912e9, fish: 214, diamonds: 3, angels: 0, strays: 14, hours: 9, catShopPurchases: 4,
      levels: [212, 118, 104, 87, 73, 52, 31, 12, 3, 0], managers: 8, upgrades: 19, shoppedUpTo: 40e6,
      cats: [cat("Ginger", "Alley Cat"), cat("Ginger", "Bengal", { head: "Cowboy Hat", face: "Cool Shades", neck: "Cherry Guitar" }), cat("Snow", "Siamese"), cat("Silver", "Scottish Fold"), cat("Charcoal", "British Shorthair")],
      favorite: 1,
    }),
    clicks: [], wait: 5500, seed: 1,
  },
  managers: {
    save: () => save({
      money: 7.86e6, lifetime: 31e6, fish: 65, diamonds: 0, strays: 3, hours: 2,
      levels: [104, 61, 48, 33, 14, 1, 0, 0, 0, 0], managers: 5, upgrades: 7, shoppedUpTo: 300e3,
      cats: [cat("Ginger", "Alley Cat"), cat("Cream", "Siamese", { head: "Pink Bow", neck: "Bow Tie" })],
      favorite: 1,
    }),
    clicks: [[100, 132]], wait: 4800, seed: 1,
  },
  cattery: {
    save: () => save({
      money: 3.47e12, lifetime: 58e12, fish: 388, diamonds: 7, angels: 42, ascensions: 1, strays: 41, hours: 26, catShopPurchases: 13,
      levels: [265, 204, 187, 162, 141, 118, 96, 71, 44, 18], managers: 10, upgrades: 28, shoppedUpTo: 1e12,
      cats: [
        cat("Ginger", "Alley Cat"), cat("Charcoal", "British Shorthair", { head: "Top Hat", face: "Monocle", neck: "Gold Medal" }),
        cat("Chocolate", "Maine Coon", { head: "Wizard Hat", face: "Round Specs", neck: "Cozy Scarf" }),
        cat("Snow", "Alley Cat"), cat("Cream", "Alley Cat"), cat("Golden", "Alley Cat"), cat("Snow", "British Shorthair"), cat("Lilac", "British Shorthair"),
        cat("Charcoal", "Siamese"), cat("Cream", "Siamese"), cat("Ginger", "Scottish Fold"), cat("Silver", "Scottish Fold"), cat("Chocolate", "Scottish Fold"),
        cat("Silver", "Maine Coon"), cat("Snow", "Bengal"), cat("Ginger", "Sphynx"),
      ],
      favorite: 2, permanentUpgrades: flags(PERMANENT_UPGRADES, (k) => k < 3), superManagers: flags(Array(10).fill(), (k) => k < 1),
    }),
    clicks: [[100, 377], [811, 282]], wait: 4500, seed: 4,
  },
  boutique: {
    save: () => save({
      money: 8.64e15, lifetime: 96e15, fish: 1240, diamonds: 16, angels: 180, ascensions: 3, strays: 87, hours: 48, catShopPurchases: 20,
      levels: [318, 251, 230, 208, 185, 160, 134, 109, 83, 57], managers: 10, upgrades: 36, shoppedUpTo: 9e12,
      cats: [cat("Ginger", "Alley Cat"), cat("Lilac", "Sphynx", { head: "Party Hat", face: "Heart Shades", neck: "Rainbow Collar" }), cat("Golden", "Savannah"), cat("Snow", "Maine Coon")],
      favorite: 1, permanentUpgrades: flags(PERMANENT_UPGRADES, (k) => k < 8), superManagers: flags(Array(10).fill(), (k) => k < 4),
    }),
    clicks: [[100, 270]], wait: 3100, seed: 3,
  },
  victory: {
    save: () => save({
      money: 8.8e42, lifetime: 9e45, fish: 9630, diamonds: 128, angels: 1000, ascensions: 12, strays: 240, hours: 160, catShopPurchases: 40,
      levels: Array(10).fill(1000), managers: 10, upgrades: UPGRADES.length, shoppedUpTo: Infinity,
      accessories: ACCESSORIES.filter((a) => a.diamondCost).map((a) => a.name), cats: everyCat, favorite: 63,
      superManagers: Array(10).fill(true), permanentUpgrades: flags(PERMANENT_UPGRADES, () => true), musicOwned: MUSIC_TRACKS.map((t) => t.fileName),
    }),
    clicks: [], wait: 3000, seed: 1,
  },
};

/** Runs in the page before the game: installs the save, fixes the dice and shows the desktop app's exit button. */
const prepare = (state, seed) => `
  localStorage.setItem('cat-capitalist-save', ${JSON.stringify(JSON.stringify(state))});
  let seed = ${seed};
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.isTauri = true;
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
    invoke: async (command) => command.endsWith('is_fullscreen'),
  };
`;

/** A Chrome DevTools Protocol connection: `send` resolves with the command's result. */
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error("Could not reach Edge")); });
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const { id: answered, result, error } = JSON.parse(data);
    const call = waiting.get(answered);
    waiting.delete(answered);
    if (error) call?.fail(new Error(error.message));
    else call?.done(result);
  };
  return (method, params = {}, sessionId) => new Promise((done, fail) => {
    waiting.set(++id, { done, fail });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

async function shoot(send, address, name) {
  const { save: makeSave, clicks, wait, seed } = SHOTS[name];
  // A context of its own keeps every shot's save apart.
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  const evaluate = async (expression) => (await page("Runtime.evaluate", { expression, returnByValue: true })).result.value;
  const mouse = (type, [x, y], button = "none") => page("Input.dispatchMouseEvent", { type, x, y, button, clickCount: button === "none" ? 0 : 1 });

  await page("Page.enable");
  await page("Emulation.setDeviceMetricsOverride", VIEW);
  await page("Page.addScriptToEvaluateOnNewDocument", { source: prepare(makeSave(), seed) });
  await page("Page.navigate", { url: address });
  for (let tries = 0; !(await evaluate("!!document.querySelector('canvas')")); tries++) {
    if (tries > 150) throw new Error(`${name}: the game did not start`);
    await sleep(200);
  }
  await sleep(1500);
  for (const point of clicks) {
    await mouse("mouseMoved", point);
    await sleep(100);
    await mouse("mousePressed", point, "left");
    await sleep(60);
    await mouse("mouseReleased", point, "left");
    await sleep(300);
  }
  await mouse("mouseMoved", [640, 90]); // off every button, so nothing is drawn as hovered
  await sleep(wait);
  const { data } = await page("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(output, `${name}.png`), Buffer.from(data, "base64"));
  await send("Target.disposeBrowserContext", { browserContextId });
  console.log(`preview/screenshots/${name}.png`);
}

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SHOTS);
const unknown = names.filter((name) => !SHOTS[name]);
if (unknown.length) throw new Error(`Unknown screenshot: ${unknown.join(", ")}. Choose from ${Object.keys(SHOTS).join(", ")}.`);

mkdirSync(output, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "cat-capitalist-preview-"));
const server = await createServer({ logLevel: "error", server: { port: 1433, strictPort: false } });
let browser;
try {
  await server.listen();
  browser = spawn(edge, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--mute-audio", "about:blank"], { stdio: "ignore" });
  const portFile = join(profile, "DevToolsActivePort");
  for (let tries = 0; !existsSync(portFile) || !readFileSync(portFile, "utf8").includes("\n"); tries++) {
    if (tries > 100) throw new Error("Edge did not start. Set EDGE_PATH if it is installed elsewhere.");
    await sleep(200);
  }
  const [port, path] = readFileSync(portFile, "utf8").split("\n");
  const send = await connect(`ws://127.0.0.1:${port}${path}`);
  // One at a time: a page in the background gets no animation frames.
  for (const name of names) await shoot(send, server.resolvedUrls.local[0], name);
  const closed = new Promise((done) => browser.once("exit", done));
  await send("Browser.close");
  await closed;
} finally {
  browser?.kill();
  await server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
